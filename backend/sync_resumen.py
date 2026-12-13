"""Aviso push del resumen de temporada (tipo Wrapped, backend/sql/036_resumen_temporada.sql).

Se manda una sola vez, a todos los que tienen activados los avisos de la porra,
cuando se juega la última jornada de LaLiga.
"""

from datetime import datetime, timedelta, timezone

from main import supabase
from sync_avisos import _avisar

WEB = "https://sfc-tracker.vercel.app"


def sync_resumen() -> dict:
    filas = supabase.rpc("resumen_temporada_lista").execute().data
    if not filas:
        return {"resumen": "aún no"}
    t = filas[0]
    # Solo justo al acabar: no se avisa de un resumen de hace meses
    if datetime.now(timezone.utc) - datetime.fromisoformat(t["fin"].replace("Z", "+00:00")) > timedelta(days=7):
        return {"resumen": t["nombre"], "avisos": 0}
    destinatarios = [
        u["id"] for u in supabase.table("usuarios").select("id").eq("avisos_porra", True).execute().data
    ]
    enviados = _avisar(
        f"resumen_temporada:{t['temporada_id']}",
        [(
            "🎁 Tu temporada en PÍSALO",
            f"Ya está aquí tu resumen de la {t['nombre']}: tus puntos, tu mejor boleto, tu jugador fetiche y tu título.",
            f"{WEB}/resumen",
            destinatarios,
        )],
    )
    return {"resumen": t["nombre"], "avisos": enviados}
