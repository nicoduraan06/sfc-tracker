"""Partidos del Sevilla fuera de LaLiga (Copa, Europa, Supercopa, amistosos).

football-data.org en su plan gratuito solo cubre LaLiga, así que el resto de
competiciones se sacan del calendario público de ESPN (sin clave). Los partidos
de LaLiga se siguen tomando de football-data y aquí se ignoran para no
duplicarlos.
"""

import re

import httpx
from transfermarkt_api import TransfermarktError

from main import get_temporada_id, supabase

ESPN_SEVILLA_ID = "243"
ESPN_CALENDARIO = (
    f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/{ESPN_SEVILLA_ID}/schedule"
)
ESPN_RESUMEN = "https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/summary?event={id}"
LIGA_SLUG = "esp.1"

# Nombre de la competición en ESPN (slug) -> nombre que guardamos
COMPETICIONES = {
    "esp.copa_del_rey": "Copa del Rey",
    "esp.super_cup": "Supercopa de España",
    "uefa.champions": "UEFA Champions League",
    "uefa.europa": "UEFA Europa League",
    "uefa.europa.conf": "UEFA Conference League",
    "club.friendly": "Amistoso",
}

# Estado de ESPN (pre / in / post) -> estado de nuestra tabla `partidos`
ESTADOS = {"pre": "programado", "in": "en_directo", "post": "finalizado"}


def _goles(equipo: dict) -> int | None:
    marcador = equipo.get("score")
    if isinstance(marcador, dict):
        marcador = marcador.get("value")
    try:
        return int(float(marcador))
    except (TypeError, ValueError):
        return None


# Un partido suelto de estas decide una eliminatoria (Copa hasta cuartos,
# Supercopa); en las europeas solo la final (el resto, liguilla o ida y vuelta)
UNICO = {"esp.copa_del_rey", "esp.super_cup", "uefa.super_cup"}


def _cabecera(slug: str, evento_id: str) -> dict:
    """La competición del resumen del partido en ESPN (ronda, ida/vuelta, global...)."""
    r = httpx.get(ESPN_RESUMEN.format(slug=slug, id=evento_id), timeout=20)
    r.raise_for_status()
    return r.json()["header"]


# Rondas de ESPN -> cómo las enseñamos
RONDAS = [
    (r"semi", "Semifinales"),
    (r"quarter", "Cuartos"),
    (r"round of 16", "Octavos"),
    (r"round of 32", "Dieciseisavos"),
    (r"knockout round play", "Play-off"),
    (r"league phase", "Fase de liga"),
    (r"first round|round 1\b", "Primera ronda"),
    (r"second round|round 2\b", "Segunda ronda"),
    (r"third round|round 3\b", "Tercera ronda"),
    (r"qualif|preliminary", "Previa"),
    (r"\bfinal\b", "Final"),
]


def _ronda(cabecera: dict, jornada: int | None) -> str | None:
    """"Dieciseisavos", "Semifinales · Vuelta", "Fase de liga · Jornada 3"..."""
    comp = cabecera["competitions"][0]
    serie = comp.get("series") or {}
    if isinstance(serie, list):
        serie = serie[0] if serie else {}
    texto = f"{comp.get('altGameNote') or ''} {cabecera.get('season', {}).get('name') or ''} {serie.get('title') or ''}"
    nombre = "Final" if comp.get("isFinal") else next((n for p, n in RONDAS if re.search(p, texto, re.I)), None)
    if not nombre:
        return None
    if nombre == "Fase de liga" and jornada:
        return f"Fase de liga · Jornada {jornada}"
    ida = int((comp.get("leg") or {}).get("value") or 0)
    if ida in (1, 2) and nombre != "Final":
        return f"{nombre} · {'Ida' if ida == 1 else 'Vuelta'}"
    return nombre


def _eliminatoria(slug: str, cabecera: dict, sevilla_lista: dict, rival_lista: dict) -> dict:
    """Prórroga, penaltis, global y quién pasa, del resumen del partido en ESPN
    (el calendario no trae la ida y vuelta). ESPN da por terminado el partido al
    acabar los 90 aunque la eliminatoria siga empatada: entonces se devuelve
    sin_terminar y se deja en directo (lo cierra el aviso en directo o la
    siguiente sincronización)."""
    comp = cabecera["competitions"][0]
    sevilla = next(t for t in comp["competitors"] if t["team"]["id"] == ESPN_SEVILLA_ID)
    rival = next(t for t in comp["competitors"] if t["team"]["id"] != ESPN_SEVILLA_ID)
    tipo = comp["status"]["type"]
    nombre = tipo.get("name", "")
    periodo = int(comp["status"].get("period") or 0)
    serie = comp.get("series") or {}
    if isinstance(serie, list):
        serie = serie[0] if serie else {}
    ida = int((comp.get("leg") or {}).get("value") or 0)
    ida_y_vuelta = serie.get("totalCompetitions") == 2 or ida > 0
    unico = not ida_y_vuelta and (slug in UNICO or (slug.startswith("uefa.") and bool(comp.get("isFinal"))))
    vuelta = ida_y_vuelta and ida == 2
    prorroga = periodo > 2 or bool(re.search(r"AET|PEN", nombre))
    if not (unico or vuelta):
        return {"prorroga": prorroga}

    def numero(v):
        try:
            return int(float(v))
        except (TypeError, ValueError):
            return None

    gana = next((t for t in (sevilla, rival) if t.get("advance") is True), None)
    if not gana and unico:
        gana = next((t for t in (sevilla, rival) if t.get("winner") is True), None)
    con_tanda = "PEN" in nombre
    datos = {
        "prorroga": prorroga,
        "penaltis_sevilla": numero(sevilla.get("shootoutScore")) if con_tanda else None,
        "penaltis_rival": numero(rival.get("shootoutScore")) if con_tanda else None,
        "global_sevilla": numero(sevilla.get("aggregateScore")) if vuelta else None,
        "global_rival": numero(rival.get("aggregateScore")) if vuelta else None,
        "pasa": (gana is sevilla) if gana else None,
    }
    if tipo.get("state") == "post" and not gana and not re.search(r"AET|PEN", nombre):
        if vuelta:
            empate = datos["global_sevilla"] is not None and datos["global_sevilla"] == datos["global_rival"]
        else:
            empate = _goles(sevilla_lista) == _goles(rival_lista)
        if empate:
            datos["sin_terminar"] = True
    return datos


def _eventos() -> list[dict]:
    """Partidos ya jugados y próximos de la temporada, sin repetir."""
    eventos = {}
    for params in ({}, {"fixture": "true"}):
        r = httpx.get(ESPN_CALENDARIO, params=params, timeout=20)
        r.raise_for_status()
        for e in r.json().get("events", []):
            eventos[e["id"]] = e
    return list(eventos.values())


TM_ESCUDO = "https://tmssl.akamaized.net/images/wappen/head/{}.png"


def _escudo_transfermarkt(nombre: str) -> str | None:
    """Escudo de Transfermarkt para rivales que ESPN no tiene (equipos de Copa
    de categorías inferiores). Se queda con el primer club del primer equipo
    (no filiales ni juveniles)."""
    try:
        from sync_transfermarkt import tm  # aquí dentro: solo hace falta con rivales sin escudo

        for club in tm(f"/clubs/search/{nombre}").get("results", []):
            if not re.search(r"\b(U\d\d|B|II|Juvenil|Youth)$", club["name"]):
                return TM_ESCUDO.format(club["id"])
    except (httpx.HTTPError, TransfermarktError, ValueError, KeyError):
        pass
    return None


def sync_otras_competiciones() -> dict:
    temporada_id = get_temporada_id()
    filas = []

    # Escudos ya guardados, para no volver a buscar en Transfermarkt cada vez
    guardados = {
        p["espn_id"]: p["rival_escudo"]
        for p in supabase.table("partidos")
        .select("espn_id, rival_escudo")
        .not_.is_("espn_id", "null")
        .execute()
        .data
    }

    eventos = sorted(_eventos(), key=lambda e: e["date"])
    cabeceras = {
        e["id"]: _cabecera(e["league"]["slug"], e["id"])
        for e in eventos
        if e.get("league", {}).get("slug", "") not in (LIGA_SLUG, "club.friendly")
    }
    # Jornada de la fase de liga europea: el orden de los partidos de esa fase
    jornadas, cuenta = {}, {}
    for e in eventos:
        cab = cabeceras.get(e["id"])
        if cab and re.search(r"league phase", cab["competitions"][0].get("altGameNote") or "", re.I):
            slug = e["league"]["slug"]
            cuenta[slug] = cuenta.get(slug, 0) + 1
            jornadas[e["id"]] = cuenta[slug]

    for e in eventos:
        liga = e.get("league", {})
        slug = liga.get("slug", "")
        if slug == LIGA_SLUG:
            continue

        comp = e["competitions"][0]
        equipos = comp["competitors"]
        sevilla = next((t for t in equipos if t["team"]["id"] == ESPN_SEVILLA_ID), None)
        rival = next((t for t in equipos if t["team"]["id"] != ESPN_SEVILLA_ID), None)
        if not sevilla or not rival:
            continue

        estado = ESTADOS.get(comp["status"]["type"].get("state"), "programado")
        eliminatoria = {
            "prorroga": False,
            "penaltis_sevilla": None,
            "penaltis_rival": None,
            "global_sevilla": None,
            "global_rival": None,
            "pasa": None,
            # todas las filas con las mismas columnas (el upsert va en bloque)
            **(_eliminatoria(slug, cabeceras[e["id"]], sevilla, rival) if estado != "programado" and e["id"] in cabeceras else {}),
        }
        eliminatoria["ronda"] = _ronda(cabeceras[e["id"]], jornadas.get(e["id"])) if e["id"] in cabeceras else None
        if eliminatoria.pop("sin_terminar", False):
            estado = "en_directo"
        logos = rival["team"].get("logos") or []
        escudo = (
            (logos[0]["href"] if logos else rival["team"].get("logo"))
            or guardados.get(e["id"])
            or _escudo_transfermarkt(rival["team"]["displayName"])
        )

        filas.append(
            {
                "espn_id": e["id"],
                "temporada_id": temporada_id,
                "rival": rival["team"]["displayName"],
                "rival_escudo": escudo,
                "fecha": e["date"],
                "competicion": COMPETICIONES.get(slug, liga.get("name", "Otra")),
                "es_local": sevilla.get("homeAway") == "home",
                "goles_sevilla": _goles(sevilla) if estado != "programado" else None,
                "goles_rival": _goles(rival) if estado != "programado" else None,
                "estado": estado,
                **eliminatoria,
            }
        )

    if filas:
        supabase.table("partidos").upsert(filas, on_conflict="espn_id").execute()
    return {"partidos_otras_competiciones": len(filas)}


if __name__ == "__main__":
    print(sync_otras_competiciones())
