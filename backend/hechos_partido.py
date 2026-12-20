"""Lo que pasó en un partido, para resolver la porra y los boletos: marcador a
los 90 minutos, descanso, primer gol, goleadores del Sevilla, penaltis,
tarjetas...

Se guarda en partidos.hechos al terminar el partido:
    {"goleadores": [...], "goleadores_90": [...], "marcador_90": [s, r],
     "amarillas": n, "respuestas": {"penalti": "si", ...}, "completo": true,
     "fuentes": {"penalti": "espn", ...}}

Para no depender de una sola web, cada dato se busca en varias fuentes y se
coge de la primera que lo tenga bien:
  1. ESPN (minuto de cada gol, goleadores, tarjetas, penaltis)
  2. LiveScore (lo mismo, por si ESPN no tiene el partido o le faltan datos)
  3. football-data.org (marcador final y al descanso; solo LaLiga)
Un marcador solo se da por bueno si los goles de esa fuente cuadran con el
resultado del partido.
"""

import re
import unicodedata
from datetime import datetime, timedelta, timezone

import httpx

from sync_otras import ESPN_CALENDARIO, ESPN_SEVILLA_ID

ESPN_RESUMEN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary"
LIVESCORE = "https://prod-public-api.livescore.com/v1/api/app"
NAVEGADOR = {"User-Agent": "Mozilla/5.0"}

# Lo que hace falta saber para resolver cualquier apuesta
DATOS = (
    "marcador_90", "descanso", "partes", "primer_gol", "goleadores_90", "gol_final", "penalti", "roja",
    "amarillas", "prorroga", "tarjetas",
)
# Estadísticas de cada equipo, [Sevilla, rival]. Las fuentes dan las del partido
# entero: si hubo prórroga no se pueden separar los 90 minutos y esas apuestas se anulan
ESTADISTICAS = ("corners", "tiros", "puerta", "faltas", "fueras", "amarillas")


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


def _ganador(s: int, r: int) -> str:
    return "sevilla" if s > r else "rival" if r > s else "empate"


def _de_goles(goles: list[tuple], gs: int, gr: int) -> dict:
    """Lo que sale de la lista de goles [(periodo, minuto, del_sevilla)], si
    cuadra con el resultado del partido (gs-gr, con la prórroga si la hubo)."""
    a_favor = sum(1 for g in goles if g[2])
    if (a_favor, len(goles) - a_favor) != (gs, gr):
        return {}
    noventa = sorted((g for g in goles if g[0] <= 2), key=lambda g: (g[0], g[1]))
    s90 = sum(1 for g in noventa if g[2])
    s1 = sum(1 for g in goles if g[0] == 1 and g[2])
    r1 = sum(1 for g in goles if g[0] == 1 and not g[2])
    r90 = len(noventa) - s90
    return {
        "marcador_90": [s90, r90],
        "partes": [[s1, r1], [s90 - s1, r90 - r1]],
        "descanso": _ganador(s1, r1),
        "primer_gol": ("sevilla" if noventa[0][2] else "rival") if noventa else "nadie",
    }


def _datos_espn(partido: dict, plantilla: list[dict]) -> dict | None:
    """Datos de ESPN. {} si no tiene el partido; None si aún no ha terminado."""
    gs, gr = partido["goles_sevilla"], partido["goles_rival"]
    evento = _evento_espn(partido)
    if not evento:
        return {}
    try:
        d = httpx.get(ESPN_RESUMEN, params={"event": evento}, timeout=20).json()
    except Exception:  # noqa: BLE001
        return {}
    hechos: dict = {"goleadores": []}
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
    tarjetas = [0, 0]  # amarillas o rojas de cada equipo [Sevilla, rival] (la 2ª amarilla no suma)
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
        if re.search(r"card", tipo, re.I) and not re.search(r"second yellow", tipo, re.I) and not k.get("scoringPlay"):
            tarjetas[0 if str(k.get("team", {}).get("id")) == ESPN_SEVILLA_ID else 1] += 1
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

    hechos["penalti"] = "si" if penalti else "no"
    hechos["roja"] = "si" if roja else "no"
    hechos["amarillas"] = amarillas
    hechos["tarjetas"] = tarjetas
    nombre_estado = estado.get("name", "")
    prorroga = "AET" in nombre_estado or "PEN" in nombre_estado or any(
        k.get("period", {}).get("number", 1) > 2 for k in d.get("keyEvents", [])
    )
    hechos["prorroga"] = prorroga

    # Estadísticas de cada equipo (solo valen si no hubo prórroga)
    if not prorroga:
        por_equipo = {}
        for eq in d.get("boxscore", {}).get("teams", []):
            st = {s["name"]: s.get("displayValue") for s in eq.get("statistics", [])}
            por_equipo["s" if str(eq.get("team", {}).get("id")) == ESPN_SEVILLA_ID else "r"] = st
        claves = {"corners": "wonCorners", "tiros": "totalShots", "puerta": "shotsOnTarget",
                  "faltas": "foulsCommitted", "fueras": "offsides", "amarillas": "yellowCards"}
        try:
            hechos["stats"] = {
                k: [int(float(por_equipo["s"][v])), int(float(por_equipo["r"][v]))] for k, v in claves.items()
            }
        except (KeyError, TypeError, ValueError):
            pass

    # Lo de cada jugador del Sevilla en los 90 minutos, si fue titular y por quién
    # lo cambiaron (las apuestas de jugador solo valen con titulares y pasan al
    # que entra por él). Clave: nuestro id, o
    # "espn:<id>" si no está en la plantilla (un canterano, por ejemplo)
    clave_de: dict[str, str] = {}
    for ro in d.get("rosters", []):
        for p in ro.get("roster", []):
            a = p.get("athlete", {})
            eid = str(a.get("id"))
            clave_de[eid] = _jugador(a.get("displayName", ""), p.get("jersey"), plantilla) or f"espn:{eid}"
    jugadores: dict[str, dict] = {}
    for ro in d.get("rosters", []):
        if str(ro.get("team", {}).get("id")) != ESPN_SEVILLA_ID:
            continue
        for p in ro.get("roster", []):
            st = {s["name"]: s.get("value") or 0 for s in p.get("stats", [])}
            if not (p.get("starter") or p.get("subbedIn") or st.get("appearances") or st.get("subIns")):
                continue  # no salió al campo
            j = {"goles": 0, "asist": 0, "tarjeta": False, "titular": bool(p.get("starter"))}
            if not prorroga:
                j["tiros"] = int(st.get("totalShots", 0))
                j["puerta"] = int(st.get("shotsOnTarget", 0))
            sustituto = (p.get("subbedOutFor") or {}).get("athlete", {}).get("id")
            if p.get("subbedOut") and sustituto:
                j["sale_por"] = clave_de.get(str(sustituto), f"espn:{sustituto}")
            jugadores[clave_de[str(p.get("athlete", {}).get("id"))]] = j
    for k in d.get("keyEvents", []):
        if k.get("period", {}).get("number", 1) > 2 or str(k.get("team", {}).get("id")) != ESPN_SEVILLA_ID:
            continue
        tipo = k.get("type", {}).get("text", "")
        gente = [clave_de.get(str(x.get("athlete", {}).get("id"))) for x in k.get("participants", [])]
        if k.get("scoringPlay") and not re.search(r"own goal", tipo, re.I):
            if gente and gente[0] in jugadores:
                jugadores[gente[0]]["goles"] += 1
            if len(gente) > 1 and gente[1] in jugadores:
                jugadores[gente[1]]["asist"] += 1
        elif re.search(r"card", tipo, re.I) and gente and gente[0] in jugadores:
            jugadores[gente[0]]["tarjeta"] = True
    if jugadores and cuadran:
        hechos["jugadores"] = jugadores
    # El minuto 75 empieza a los 74:00 de juego
    hechos["gol_final"] = "si" if any(g[0] == 2 and g[1] >= 74 * 60 for g in goles) else "no"
    if cuadran:
        hechos.update(_de_goles([(g[0], g[1], g[2]) for g in goles], gs, gr))
    else:
        # Si los goles no cuadran, tampoco nos fiamos de quién los marcó
        hechos.pop("goleadores_90", None)
        hechos.pop("goleadores", None)
    return hechos


# --- LiveScore ---------------------------------------------------------------
# Códigos de sus incidencias: 36 gol, 37 gol de penalti, 38 penalti fallado,
# 39 gol en propia puerta, 43 amarilla, 44 segunda amarilla, 45 roja (62 gol
# anulado, 63 asistencia: no cuentan). Equipo: Nm 1 = local, 2 = visitante.
LS_GOL, LS_PENALTI, LS_PENALTI_FALLADO, LS_PROPIA = 36, 37, 38, 39
LS_AMARILLA, LS_SEGUNDA_AMARILLA, LS_ROJA = 43, 44, 45


def _es_sevilla(nombre: str) -> bool:
    return " ".join(_palabras(nombre)) in ("sevilla", "sevilla fc")


def _evento_livescore(partido: dict) -> tuple[str, int] | None:
    """(id del partido en LiveScore, 1 si el Sevilla es local o 2 si es visitante)."""
    inicio = datetime.fromisoformat(partido["fecha"].replace("Z", "+00:00"))
    # LiveScore da las horas en UTC+1 con este parámetro
    local = inicio.astimezone(timezone(timedelta(hours=1)))
    for dia in (local, local - timedelta(days=1), local + timedelta(days=1)):
        try:
            d = httpx.get(
                f"{LIVESCORE}/date/soccer/{dia:%Y%m%d}/1", params={"MD": 1}, headers=NAVEGADOR, timeout=20
            ).json()
        except Exception:  # noqa: BLE001
            continue
        for s in d.get("Stages", []):
            for e in s.get("Events", []):
                lado = 1 if _es_sevilla(e["T1"][0]["Nm"]) else 2 if _es_sevilla(e["T2"][0]["Nm"]) else 0
                if not lado:
                    continue
                hora = datetime.strptime(str(e["Esd"]), "%Y%m%d%H%M%S").replace(tzinfo=local.tzinfo)
                if abs(hora - inicio) < timedelta(hours=3):
                    return str(e["Eid"]), lado
    return None


def _datos_livescore(partido: dict, plantilla: list[dict]) -> dict | None:
    """Datos de LiveScore. {} si no tiene el partido; None si aún no ha terminado."""
    gs, gr = partido["goles_sevilla"], partido["goles_rival"]
    encontrado = _evento_livescore(partido)
    if not encontrado:
        return {}
    eid, lado = encontrado
    try:
        marcador = httpx.get(f"{LIVESCORE}/scoreboard/soccer/{eid}", params={"locale": "en"}, headers=NAVEGADOR, timeout=20).json()
        d = httpx.get(f"{LIVESCORE}/incidents/soccer/{eid}", params={"locale": "en"}, headers=NAVEGADOR, timeout=20).json()
    except Exception:  # noqa: BLE001
        return {}
    if marcador.get("Eps") not in ("FT", "AET", "AP"):
        return None

    goles, goleadores, goleadores_90 = [], [], []
    amarillas = 0
    tarjetas = [0, 0]
    roja = penalti = False
    for periodo, lista in (d.get("Incs") or {}).items():
        periodo = int(periodo)
        if periodo > 4:  # tanda de penaltis
            continue
        for grupo in lista:
            for i in grupo.get("Incs") or [grupo]:
                tipo = i.get("IT")
                equipo = i.get("Nm") or grupo.get("Nm")
                minuto = i.get("Min") or grupo.get("Min") or 0
                del_sevilla = equipo == lado
                if tipo in (LS_GOL, LS_PENALTI, LS_PROPIA):
                    # En propia puerta, Nm es el equipo al que le sube el gol
                    goles.append((periodo, minuto, del_sevilla))
                    if del_sevilla and tipo != LS_PROPIA:
                        nombre = f"{i.get('Fn', '')} {i.get('Ln', '')}".strip() or i.get("Pn", "")
                        jid = _jugador(nombre, i.get("Pnum"), plantilla)
                        if jid and jid not in goleadores:
                            goleadores.append(jid)
                        if jid and periodo <= 2 and jid not in goleadores_90:
                            goleadores_90.append(jid)
                if periodo > 2:
                    continue
                if tipo in (LS_PENALTI, LS_PENALTI_FALLADO):
                    penalti = True
                elif tipo in (LS_SEGUNDA_AMARILLA, LS_ROJA):
                    roja = True
                    if tipo == LS_ROJA:
                        tarjetas[0 if del_sevilla else 1] += 1
                elif tipo == LS_AMARILLA:
                    amarillas += 1
                    tarjetas[0 if del_sevilla else 1] += 1

    prorroga = marcador.get("Eps") in ("AET", "AP") or any(int(p) > 2 for p in (d.get("Incs") or {}))
    hechos = {
        "prorroga": prorroga,
        "penalti": "si" if penalti else "no",
        "roja": "si" if roja else "no",
        "amarillas": amarillas,
        "tarjetas": tarjetas,
        # Su minuto 75 es el que va de 74:00 a 74:59
        "gol_final": "si" if any(g[0] == 2 and g[1] >= 75 for g in goles) else "no",
    }
    if not prorroga:
        try:
            st = httpx.get(
                f"{LIVESCORE}/statistics/soccer/{eid}", params={"locale": "en"}, headers=NAVEGADOR, timeout=20
            ).json()["Stat"]
            eq = {x["Tnb"]: x for x in st}
            s, r = eq[lado], eq[3 - lado]
            tiros = lambda x: x.get("Shon", 0) + x.get("Shof", 0) + x.get("Shbl", 0)  # noqa: E731
            hechos["stats"] = {
                "corners": [s["Cos"], r["Cos"]],
                "tiros": [tiros(s), tiros(r)],
                "puerta": [s["Shon"], r["Shon"]],
                "faltas": [s["Fls"], r["Fls"]],
                "fueras": [s["Ofs"], r["Ofs"]],
                "amarillas": [s["Ycs"], r["Ycs"]],
            }
        except Exception:  # noqa: BLE001
            pass
    resto = _de_goles(goles, gs, gr)
    if resto:
        hechos.update(resto, goleadores=goleadores, goleadores_90=goleadores_90)
        # El descanso que da LiveScore, por si acaso, debe ser el mismo
        try:
            ht = (int(marcador["Trh1"]), int(marcador["Trh2"]))
            ht = ht if lado == 1 else ht[::-1]
            if _ganador(*ht) != resto["descanso"]:
                hechos.pop("descanso")
        except (KeyError, ValueError):
            pass
    return hechos


# --- football-data.org (solo LaLiga: marcador final y al descanso) ----------


def _datos_football_data(partido: dict) -> dict:
    if "Primera" not in (partido.get("competicion") or "") and "Liga" not in (partido.get("competicion") or ""):
        return {}
    try:
        from main import fd_get

        inicio = datetime.fromisoformat(partido["fecha"].replace("Z", "+00:00"))
        dia = f"{inicio:%Y-%m-%d}"
        ms = fd_get("/teams/559/matches", {"dateFrom": dia, "dateTo": dia})["matches"]
    except Exception:  # noqa: BLE001
        return {}
    for m in ms:
        if m.get("status") != "FINISHED":
            continue
        local = m["homeTeam"]["id"] == 559
        ft, ht = m["score"]["fullTime"], m["score"]["halfTime"]
        s, r = (ft["home"], ft["away"]) if local else (ft["away"], ft["home"])
        if (s, r) != (partido["goles_sevilla"], partido["goles_rival"]):
            return {}
        datos = {"marcador_90": [s, r]}
        datos["prorroga"] = False  # en LaLiga no hay
        if ht and ht.get("home") is not None:
            hs, hr = (ht["home"], ht["away"]) if local else (ht["away"], ht["home"])
            datos["descanso"] = _ganador(hs, hr)
            datos["partes"] = [[hs, hr], [s - hs, r - hr]]
        if s == 0 and r == 0:
            datos["primer_gol"] = "nadie"
        return datos
    return {}


def hechos_partido(partido: dict, plantilla: list[dict]) -> dict | None:
    """partido: fila de `partidos` ya terminada. None si aún no se puede saber
    (ninguna fuente lo da por terminado)."""
    gs, gr = partido["goles_sevilla"], partido["goles_rival"]
    if gs is None or gr is None:
        return None

    fuentes = []
    espn = _datos_espn(partido, plantilla)
    if espn:
        fuentes.append(("espn", espn))
    # Solo se pregunta a las demás si a ESPN le falta algo
    if espn is None or any(k not in espn for k in (*DATOS, "stats")):
        ls = _datos_livescore(partido, plantilla)
        if ls:
            fuentes.append(("livescore", ls))
        if ls is None and not espn:
            return None  # nadie lo da por terminado todavía
        if not all(any(k in f for _, f in fuentes) for k in ("marcador_90", "descanso", "primer_gol")):
            fd = _datos_football_data(partido)
            if fd:
                fuentes.append(("football-data", fd))

    hechos: dict = {"fuentes": {}}
    for clave in (*DATOS, "goleadores", "stats", "jugadores"):
        for nombre, datos in fuentes:
            if clave in datos:
                hechos[clave] = datos[clave]
                hechos["fuentes"][clave] = nombre
                break
    # Lo que sale del marcador; sin el de los 90 minutos, el final si no hubo prórroga posible
    s90, r90 = hechos.get("marcador_90") or (gs, gr)
    respuestas = _por_marcador(s90, r90)
    for clave in ("descanso", "primer_gol", "gol_final", "penalti", "roja"):
        if clave in hechos:
            respuestas[clave] = hechos[clave]
    if "amarillas" in hechos:
        respuestas["amarillas"] = "mas" if hechos["amarillas"] >= 5 else "menos"
    hechos["respuestas"] = respuestas
    hechos.setdefault("goleadores", hechos.get("goleadores_90", []))
    hechos["espn"] = any(n == "espn" for n, _ in fuentes)
    # Con prórroga las estadísticas se anulan: no hace falta esperarlas
    hechos["completo"] = (
        all(k in hechos for k in DATOS)
        and "jugadores" in hechos
        and (hechos["prorroga"] or "stats" in hechos)
    )
    return hechos
