"""Cuadros de las competiciones de eliminatorias en las que juega el Sevilla.

Copa del Rey (desde dieciseisavos), Supercopa y, si se clasifica, Champions,
Europa League y Conference (desde el play-off, con la clasificación de la fase
de liga). Todo sale de ESPN, sin clave:

  - la API central lista los partidos de la competición entre dos fechas;
  - el resumen de cada partido da equipos, escudos, ronda, ida/vuelta,
    marcador, penaltis y quién pasa.

Los partidos ya terminados se guardan y no se vuelven a pedir. La Copa se
sortea ronda a ronda, así que no hay un cuadro fijo: se ordena hacia atrás
(cada cruce, junto al cruce de la ronda siguiente al que va su ganador) para
que se pueda dibujar como un cuadro de verdad.
"""

import re
import time
from datetime import datetime, timezone

import httpx

from main import get_temporada_id, supabase
from sync_otras import COMPETICIONES, ESPN_RESUMEN, ESPN_SEVILLA_ID, _escudo_transfermarkt

ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer"
ESPN_CENTRAL = "https://sports.core.api.espn.com/v2/sports/soccer/leagues/{slug}/events"
ESPN_CLASIFICACION = "https://site.api.espn.com/apis/v2/sports/soccer/{slug}/standings"

# Rondas, en orden. La de los equipos de "entrada" es la primera que se enseña
RONDAS = [
    (r"semi", "Semifinales", 7),
    (r"quarter", "Cuartos", 6),
    (r"round of 16|rd of 16", "Octavos", 5),
    (r"round of 32|rd of 32", "Dieciseisavos", 4),
    (r"knockout round play|play-?off", "Play-off", 4),
    (r"league phase", "Fase de liga", 0),
    (r"first round", "Primera ronda", 1),
    (r"second round", "Segunda ronda", 2),
    (r"qualif|preliminary", "Previa", 0),
    (r"\bfinal\b", "Final", 8),
]
# Desde qué ronda se enseña el cuadro de cada competición
DESDE = {"esp.copa_del_rey": 4, "esp.super_cup": 0}
DESDE_EUROPA = 4  # play-off (los 8 primeros entran en octavos)


def _ronda(texto: str, es_final: bool) -> tuple[str, int] | None:
    if es_final:
        return "Final", 8
    for patron, nombre, orden in RONDAS:
        if re.search(patron, texto, re.I):
            return nombre, orden
    return None


def _numero(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def _fechas_temporada() -> tuple[str, str]:
    """De julio a junio de la temporada actual."""
    hoy = datetime.now(timezone.utc)
    inicio = hoy.year if hoy.month >= 7 else hoy.year - 1
    return f"{inicio}0701", f"{inicio + 1}0630"


def _ids(slug: str, desde: str, hasta: str) -> list[str]:
    """Ids de todos los partidos de la competición entre esas fechas."""
    ids, pagina = [], 1
    while True:
        r = httpx.get(
            ESPN_CENTRAL.format(slug=slug),
            params={"dates": f"{desde}-{hasta}", "limit": 300, "page": pagina},
            timeout=30,
        )
        r.raise_for_status()
        d = r.json()
        ids += [re.search(r"/events/(\d+)", i["$ref"]).group(1) for i in d.get("items", [])]
        if pagina >= d.get("pageCount", 1):
            return ids
        pagina += 1


def _partido(slug: str, evento_id: str) -> dict | None:
    """Lo que hace falta de un partido para el cuadro (None si no es de eliminatorias)."""
    r = httpx.get(ESPN_RESUMEN.format(slug=slug, id=evento_id), timeout=20)
    r.raise_for_status()
    cab = r.json()["header"]
    comp = cab["competitions"][0]
    serie = comp.get("series") or {}
    if isinstance(serie, list):
        serie = serie[0] if serie else {}
    texto = f"{comp.get('altGameNote') or ''} {cab.get('season', {}).get('name') or ''} {serie.get('title') or ''}"
    ronda = _ronda(texto, bool(comp.get("isFinal")))
    tipo = comp["status"]["type"]
    equipos = []
    for t in comp["competitors"]:
        logos = t["team"].get("logos") or []
        equipos.append(
            {
                "id": t["team"]["id"],
                "nombre": t["team"].get("displayName") or t["team"].get("name"),
                "corto": t["team"].get("shortDisplayName") or t["team"].get("displayName"),
                "escudo": logos[0]["href"] if logos else None,
                "local": t.get("homeAway") == "home",
                "goles": _numero(t.get("score")) if tipo.get("state") != "pre" else None,
                "penaltis": _numero(t.get("shootoutScore")) if "PEN" in tipo.get("name", "") else None,
                "pasa": t.get("advance") is True,
                "gana": t.get("winner") is True,
            }
        )
    return {
        "id": evento_id,
        "fecha": comp.get("date") or cab.get("date"),
        "ronda": ronda[0] if ronda else None,
        "orden": ronda[1] if ronda else -1,
        "ida": int((comp.get("leg") or {}).get("value") or 0),
        "estado": {"pre": "programado", "in": "en_directo"}.get(tipo.get("state"), "finalizado"),
        "terminado": tipo.get("completed") is True,
        "equipos": equipos,
    }


def _cruces(partidos: list[dict]) -> list[dict]:
    """Agrupa los partidos de una ronda en cruces (ida y vuelta juntos)."""
    grupos: dict[tuple, list[dict]] = {}
    for p in partidos:
        clave = tuple(sorted(e["id"] for e in p["equipos"]))
        grupos.setdefault(clave, []).append(p)
    cruces = []
    for ps in grupos.values():
        ps.sort(key=lambda p: p["fecha"] or "")
        primero = ps[0]
        a = next(e for e in primero["equipos"] if e["local"])
        b = next(e for e in primero["equipos"] if not e["local"])
        equipo = lambda e: {k: e[k] for k in ("id", "nombre", "corto", "escudo")}  # noqa: E731
        ultimo = ps[-1]
        # Quién pasa: ESPN lo marca en el último partido del cruce
        ganador = next((e["id"] for e in ultimo["equipos"] if e["pasa"]), None)
        if not ganador and len(ps) == 1 and ultimo["terminado"]:
            ganador = next((e["id"] for e in ultimo["equipos"] if e["gana"]), None)
        jugados = [p for p in ps if p["estado"] != "programado"]
        glob = None
        if len(ps) > 1 and jugados:
            glob = {a["id"]: 0, b["id"]: 0}
            for p in jugados:
                for e in p["equipos"]:
                    glob[e["id"]] += e["goles"] or 0
        cruces.append(
            {
                "a": equipo(a),
                "b": equipo(b),
                "partidos": [
                    {
                        "id": p["id"],
                        "fecha": p["fecha"],
                        "estado": p["estado"],
                        "local": next(e["id"] for e in p["equipos"] if e["local"]),
                        "goles": {e["id"]: e["goles"] for e in p["equipos"]},
                        "penaltis": {e["id"]: e["penaltis"] for e in p["equipos"]}
                        if any(e["penaltis"] is not None for e in p["equipos"])
                        else None,
                    }
                    for p in ps
                ],
                "global": glob,
                "ganador": ganador,
            }
        )
    return cruces


def _ordenar(rondas: list[dict]) -> None:
    """Coloca cada cruce junto al de la ronda siguiente al que va su ganador,
    de la última ronda hacia atrás, para dibujarlo como un cuadro."""
    for i in range(len(rondas) - 2, -1, -1):
        siguiente = rondas[i + 1]["cruces"]
        posicion = {}
        for n, c in enumerate(siguiente):
            for e in (c["a"], c["b"]):
                posicion[e["id"]] = n
        rondas[i]["cruces"].sort(
            key=lambda c: (
                posicion.get(c["ganador"], posicion.get(c["a"]["id"], posicion.get(c["b"]["id"], 999))),
                c["partidos"][0]["fecha"] or "",
            )
        )


def _sevilla(rondas: list[dict], liga: list[dict] | None) -> dict:
    """Cómo va el Sevilla: vivo o eliminado, ronda, próximo rival y partido."""
    for ronda in reversed(rondas):
        cruce = next((c for c in ronda["cruces"] if ESPN_SEVILLA_ID in (c["a"]["id"], c["b"]["id"])), None)
        if not cruce:
            continue
        rival = cruce["b"] if cruce["a"]["id"] == ESPN_SEVILLA_ID else cruce["a"]
        proximo = next((p for p in cruce["partidos"] if p["estado"] != "finalizado"), None)
        if cruce["ganador"] is None:
            return {"estado": "vivo", "ronda": ronda["nombre"], "rival": rival, "proximo": proximo}
        if cruce["ganador"] != ESPN_SEVILLA_ID:
            return {"estado": "eliminado", "ronda": ronda["nombre"], "rival": rival, "proximo": None}
        if ronda["nombre"] == "Final":
            return {"estado": "campeon", "ronda": "Final", "rival": rival, "proximo": None}
        # Ha pasado y aún no hay sorteo de la siguiente
        siguiente = next((n for _, n, o in sorted(RONDAS, key=lambda x: x[2]) if o == ronda["orden"] + 1), None)
        return {"estado": "sorteo", "ronda": siguiente or "Siguiente ronda", "rival": None, "proximo": None}
    if liga:
        fila = next((f for f in liga if f["id"] == ESPN_SEVILLA_ID), None)
        if fila:
            return {"estado": "liga", "ronda": "Fase de liga", "posicion": fila["posicion"], "rival": None, "proximo": None}
    return {"estado": "sin_empezar", "ronda": None, "rival": None, "proximo": None}


def _clasificacion(slug: str) -> list[dict] | None:
    """Clasificación de la fase de liga europea."""
    r = httpx.get(ESPN_CLASIFICACION.format(slug=slug), timeout=20)
    if r.status_code != 200:
        return None
    grupos = r.json().get("children") or []
    if not grupos:
        return None
    filas = []
    for e in grupos[0].get("standings", {}).get("entries", []):
        stats = {s.get("name"): s.get("value") for s in e.get("stats", [])}
        logos = e["team"].get("logos") or []
        filas.append(
            {
                "id": e["team"]["id"],
                "nombre": e["team"].get("displayName"),
                "corto": e["team"].get("shortDisplayName") or e["team"].get("displayName"),
                "escudo": logos[0]["href"] if logos else None,
                "posicion": _numero(stats.get("rank")),
                "pj": _numero(stats.get("gamesPlayed")),
                "puntos": _numero(stats.get("points")),
                "dg": _numero(stats.get("pointDifferential")),
            }
        )
    filas.sort(key=lambda f: f["posicion"] or 99)
    return filas


def _cuadro(slug: str, previo: dict | None) -> dict:
    desde, hasta = _fechas_temporada()
    guardados = {p["id"]: p for p in (previo or {}).get("partidos", []) if p["terminado"]}
    ignorados = set((previo or {}).get("ignorados", []))
    escudos = dict((previo or {}).get("escudos", {}))
    minimo = DESDE.get(slug, DESDE_EUROPA)

    partidos, nuevos_ignorados = [], set(ignorados)
    for evento_id in _ids(slug, desde, hasta):
        if evento_id in ignorados:
            continue
        p = guardados.get(evento_id) or _partido(slug, evento_id)
        if not p or p["orden"] < minimo or p["ronda"] in (None, "Fase de liga", "Previa"):
            if p and p["terminado"]:
                nuevos_ignorados.add(evento_id)
            continue
        partidos.append(p)

    # Escudos que ESPN no tiene (equipos pequeños): de Transfermarkt, que solo
    # deja 2 consultas cada 3 s. Los que no encuentra se reintentan la próxima vez
    for p in partidos:
        for e in p["equipos"]:
            if not e["escudo"]:
                if not escudos.get(e["id"]):
                    time.sleep(1.6)
                    escudos[e["id"]] = _escudo_transfermarkt(e["nombre"])
                e["escudo"] = escudos[e["id"]]

    rondas = []
    for nombre, orden in sorted({(p["ronda"], p["orden"]) for p in partidos}, key=lambda x: x[1]):
        rondas.append({"nombre": nombre, "orden": orden, "cruces": _cruces([p for p in partidos if p["ronda"] == nombre])})
    _ordenar(rondas)
    liga = _clasificacion(slug) if slug.startswith("uefa.") and slug != "uefa.super_cup" else None
    return {
        "rondas": rondas,
        "liga": liga,
        "sevilla": _sevilla(rondas, liga),
        "partidos": partidos,
        "ignorados": sorted(nuevos_ignorados),
        "escudos": escudos,
    }


def sync_cuadros() -> dict:
    temporada_id = get_temporada_id()
    # Competiciones de eliminatorias que juega el Sevilla esta temporada
    nombres = {
        p["competicion"]
        for p in supabase.table("partidos").select("competicion").eq("temporada_id", temporada_id).execute().data
    }
    slugs = {s: n for s, n in COMPETICIONES.items() if n in nombres and s != "club.friendly"}
    previos = {
        c["slug"]: c["datos"]
        for c in supabase.table("cuadros").select("slug, datos").eq("temporada_id", temporada_id).execute().data
    }
    hechos = {}
    for slug, nombre in slugs.items():
        datos = _cuadro(slug, previos.get(slug))
        supabase.table("cuadros").upsert(
            {
                "temporada_id": temporada_id,
                "slug": slug,
                "competicion": nombre,
                "datos": datos,
                "actualizado": datetime.now(timezone.utc).isoformat(),
            },
            on_conflict="temporada_id,slug",
        ).execute()
        hechos[nombre] = f"{sum(len(r['cruces']) for r in datos['rondas'])} cruces, Sevilla: {datos['sevilla']['estado']}"
    return {"cuadros": hechos}


if __name__ == "__main__":
    print(sync_cuadros())
