"""El mejor de cada partido según FotMob (nota por estadísticas), para enseñarlo
junto al MVP que votan los usuarios. LaLiga solo publica su MVP en redes.

Lee la página pública del equipo y la del partido: dos visitas por partido, solo
en las horas siguientes al final. Quien avisa es api/avisos-directo, en el mismo
aviso que el MVP de la afición.
"""

import json
import re
from datetime import datetime, timedelta, timezone

import httpx

from main import supabase

FOTMOB = "https://www.fotmob.com"
SEVILLA = 8302
CABECERAS = {"User-Agent": "PISALO/1.0 (uso personal)"}


def _datos(html: str) -> dict:
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    return json.loads(m[1])["props"]["pageProps"] if m else {}


def _cerca(a: str, b: str) -> bool:
    x, y = (datetime.fromisoformat(f.replace("Z", "+00:00")) for f in (a, b))
    return abs(x - y) < timedelta(hours=3)


def id_del_partido(equipo: dict, fecha: str) -> int | None:
    """El partido de esa fecha, si FotMob ya lo da por terminado."""
    datos = equipo.get("fallback", {}).get(f"team-{SEVILLA}", {})
    for p in (datos.get("fixtures") or {}).get("allFixtures", {}).get("fixtures", []):
        estado = p.get("status") or {}
        if estado.get("finished") and estado.get("utcTime") and _cerca(estado["utcTime"], fecha):
            return p["id"]
    return None


def mejor_del_partido(pagina: dict, fecha: str) -> dict | None:
    cuando = (pagina.get("general") or {}).get("matchTimeUTCDate")
    mejor = ((pagina.get("content") or {}).get("matchFacts") or {}).get("playerOfTheMatch") or {}
    nombre = (mejor.get("name") or {}).get("fullName")
    if not nombre or not cuando or not _cerca(cuando, fecha):
        return None
    return {
        "nombre": nombre,
        "equipo": mejor.get("teamName"),
        "nota": (mejor.get("rating") or {}).get("num"),
        "del_sevilla": mejor.get("teamId") == SEVILLA,
    }


def sync_mvp() -> dict:
    ahora = datetime.now(timezone.utc)
    partidos = (
        supabase.table("partidos")
        .select("id, fecha, mvp_resultados(oficial)")
        .eq("estado", "finalizado")
        .gte("fecha", (ahora - timedelta(hours=24)).isoformat())
        .execute()
        .data
    )
    hechos = {}
    for p in partidos:
        reciente = ahora - datetime.fromisoformat(p["fecha"]) < timedelta(hours=5)
        guardado = p.get("mvp_resultados") or {}
        # En las primeras horas FotMob aún puede corregir las notas
        if guardado.get("oficial") and not reciente:
            continue
        try:
            with httpx.Client(base_url=FOTMOB, headers=CABECERAS, timeout=20, follow_redirects=True) as web:
                numero = id_del_partido(_datos(web.get(f"/teams/{SEVILLA}/overview/sevilla").text), p["fecha"])
                mejor = numero and mejor_del_partido(_datos(web.get(f"/match/{numero}").text), p["fecha"])
        except (httpx.HTTPError, ValueError, KeyError) as error:
            # Es un extra: sin él sale solo el MVP de la afición
            print("FotMob:", error)
            continue
        if mejor and mejor != guardado.get("oficial"):
            supabase.table("mvp_resultados").upsert({"partido_id": p["id"], "oficial": mejor}).execute()
            hechos[p["id"]] = mejor["nombre"]
    return {"mvp": hechos}


if __name__ == "__main__":
    print(sync_mvp())
