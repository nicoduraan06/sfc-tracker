"""Partidos del Sevilla fuera de LaLiga (Copa, Europa, Supercopa, amistosos).

football-data.org en su plan gratuito solo cubre LaLiga, así que el resto de
competiciones se sacan del calendario público de ESPN (sin clave). Los partidos
de LaLiga se siguen tomando de football-data y aquí se ignoran para no
duplicarlos.
"""

import httpx

from main import get_temporada_id, supabase

ESPN_SEVILLA_ID = "243"
ESPN_CALENDARIO = (
    f"https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/{ESPN_SEVILLA_ID}/schedule"
)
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


def _eventos() -> list[dict]:
    """Partidos ya jugados y próximos de la temporada, sin repetir."""
    eventos = {}
    for params in ({}, {"fixture": "true"}):
        r = httpx.get(ESPN_CALENDARIO, params=params, timeout=20)
        r.raise_for_status()
        for e in r.json().get("events", []):
            eventos[e["id"]] = e
    return list(eventos.values())


def sync_otras_competiciones() -> dict:
    temporada_id = get_temporada_id()
    filas = []

    for e in _eventos():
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
        logos = rival["team"].get("logos") or []

        filas.append(
            {
                "espn_id": e["id"],
                "temporada_id": temporada_id,
                "rival": rival["team"]["displayName"],
                "rival_escudo": logos[0]["href"] if logos else rival["team"].get("logo"),
                "fecha": e["date"],
                "competicion": COMPETICIONES.get(slug, liga.get("name", "Otra")),
                "es_local": sevilla.get("homeAway") == "home",
                "goles_sevilla": _goles(sevilla) if estado != "programado" else None,
                "goles_rival": _goles(rival) if estado != "programado" else None,
                "estado": estado,
            }
        )

    if filas:
        supabase.table("partidos").upsert(filas, on_conflict="espn_id").execute()
    return {"partidos_otras_competiciones": len(filas)}


if __name__ == "__main__":
    print(sync_otras_competiciones())
