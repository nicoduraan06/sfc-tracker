"""Lo que pasó en un partido, para resolver la porra: goleadores del Sevilla y las
respuestas de las preguntas rápidas (tabla preguntas_porra).

Se guarda en partidos.hechos al terminar el partido:
    {"goleadores": [id de jugador, ...], "respuestas": {"penalti": "si", ...}}

Las preguntas que salen del marcador (ambos marcan, más/menos goles, portería a
cero) se resuelven con el resultado que ya tenemos. El resto necesita el
partido de ESPN (minuto de cada gol, penaltis, tarjetas); si no está, esas
preguntas se quedan sin respuesta y no dan puntos a nadie.
"""

import re
import unicodedata
from datetime import datetime, timedelta

import httpx

from sync_otras import ESPN_CALENDARIO, ESPN_SEVILLA_ID

ESPN_RESUMEN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary"


def _palabras(texto: str) -> list[str]:
    t = unicodedata.normalize("NFD", (texto or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn").split()


def _jugador(nombre: str, dorsal: str | None, plantilla: list[dict]) -> str | None:
    """ESPN y Transfermarkt escriben distinto los nombres ("Peque" / "Peque
    Fernández"): nombre igual, luego dorsal y una palabra en común y, si no, el
    apellido cuando solo lo lleva uno (lo mismo que hace la web con el MVP)."""
    suyo = _palabras(nombre)
    for f in plantilla:
        if _palabras(f["nombre"]) == suyo:
            return f["id"]
    for f in plantilla:
        if dorsal and f["dorsal"] is not None and str(f["dorsal"]) == str(dorsal):
            if set(_palabras(f["nombre"])) & set(suyo):
                return f["id"]
    mismo = [f for f in plantilla if _palabras(f["nombre"])[-1:] == suyo[-1:]]
    if len(mismo) == 1:
        return mismo[0]["id"]
    # "Peque" a secas: que sea una de las palabras de un solo jugador
    con = [f for f in plantilla if len(suyo) == 1 and suyo[0] in _palabras(f["nombre"])]
    return con[0]["id"] if len(con) == 1 else None


def _evento_espn(partido: dict) -> str | None:
    if partido.get("espn_id"):
        return partido["espn_id"]
    inicio = datetime.fromisoformat(partido["fecha"].replace("Z", "+00:00"))
    for url in (f"{ESPN_CALENDARIO}?fixture=true", ESPN_CALENDARIO):
        try:
            eventos = httpx.get(url, timeout=20).json().get("events", [])
        except Exception:  # noqa: BLE001
            continue
        for e in eventos:
            fecha = datetime.fromisoformat(e["date"].replace("Z", "+00:00"))
            if abs(fecha - inicio) < timedelta(hours=3):
                return e["id"]
    return None


def _por_marcador(gs: int, gr: int) -> dict:
    return {
        "ambos_marcan": "si" if gs > 0 and gr > 0 else "no",
        "goles_25": "mas" if gs + gr >= 3 else "menos",
        "porteria_cero": "si" if gr == 0 else "no",
    }


def hechos_partido(partido: dict, plantilla: list[dict]) -> dict | None:
    """partido: fila de `partidos` ya terminada. None si aún no se puede saber
    (ESPN no lo da por terminado)."""
    gs, gr = partido["goles_sevilla"], partido["goles_rival"]
    if gs is None or gr is None:
        return None
    respuestas = _por_marcador(gs, gr)
    hechos = {"goleadores": [], "respuestas": respuestas, "espn": False}

    evento = _evento_espn(partido)
    if not evento:
        return hechos
    try:
        d = httpx.get(ESPN_RESUMEN, params={"event": evento}, timeout=20).json()
    except Exception:  # noqa: BLE001
        return hechos
    estado = d.get("header", {}).get("competitions", [{}])[0].get("status", {}).get("type", {})
    if estado.get("state") != "post":
        return None

    dorsales = {}
    for ro in d.get("rosters", []):
        for p in ro.get("roster", []):
            dorsales[str(p.get("athlete", {}).get("id"))] = p.get("jersey")

    # Goles en orden, con la prórroga (periodos 3 y 4) pero sin la tanda de penaltis.
    # Las preguntas se resuelven con los 90 minutos, como en las apuestas
    goles = []
    amarillas = 0
    roja = penalti = False
    for k in d.get("keyEvents", []):
        tipo = k.get("type", {}).get("text", "")
        periodo = k.get("period", {}).get("number", 1)
        if periodo > 4:
            continue
        if k.get("scoringPlay"):
            del_sevilla = str(k.get("team", {}).get("id")) == ESPN_SEVILLA_ID
            propia = bool(re.search(r"own goal", tipo, re.I))
            goles.append((periodo, k.get("clock", {}).get("value", 0), del_sevilla, propia, k))
        if periodo > 2:
            continue
        if re.search(r"penalty", tipo, re.I):
            penalti = True
        if re.search(r"red card|second yellow", tipo, re.I):
            roja = True
        elif re.search(r"yellow card", tipo, re.I):
            amarillas += 1
    # Un penalti fallado o parado también es penalti
    if any(re.match(r"penalty conceded", c.get("text", ""), re.I) for c in d.get("commentary", [])):
        penalti = True

    # Si los goles no cuadran con el marcador (ESPN a veces apunta el gol en
    # propia al otro equipo), lo que depende de quién marcó se deja sin resolver
    a_favor = sum(1 for g in goles if g[2])
    cuadran = a_favor == gs and len(goles) - a_favor == gr

    # Goleadores: todos, y aparte los de los 90 minutos (los que cuentan en el boleto)
    hechos["goleadores_90"] = []
    for periodo, _, del_sevilla, propia, k in goles:
        if del_sevilla and not propia:
            for p in k.get("participants", [])[:1]:
                a = p.get("athlete", {})
                jid = _jugador(a.get("displayName", ""), dorsales.get(str(a.get("id"))), plantilla)
                if jid and jid not in hechos["goleadores"]:
                    hechos["goleadores"].append(jid)
                if jid and periodo <= 2 and jid not in hechos["goleadores_90"]:
                    hechos["goleadores_90"].append(jid)

    respuestas["penalti"] = "si" if penalti else "no"
    respuestas["roja"] = "si" if roja else "no"
    respuestas["amarillas"] = "mas" if amarillas >= 5 else "menos"
    hechos["amarillas"] = amarillas
    # El minuto 75 empieza a los 74:00 de juego
    respuestas["gol_final"] = "si" if any(g[0] == 2 and g[1] >= 74 * 60 for g in goles) else "no"
    if cuadran:
        noventa = [g for g in goles if g[0] <= 2]
        s90 = sum(1 for g in noventa if g[2])
        respuestas.update(_por_marcador(s90, len(noventa) - s90))
        hechos["marcador_90"] = [s90, len(noventa) - s90]
        s1 = sum(1 for g in goles if g[0] == 1 and g[2])
        r1 = sum(1 for g in goles if g[0] == 1 and not g[2])
        respuestas["descanso"] = "sevilla" if s1 > r1 else "rival" if r1 > s1 else "empate"
        respuestas["primer_gol"] = ("sevilla" if noventa[0][2] else "rival") if noventa else "nadie"
    hechos["espn"] = True
    return hechos
