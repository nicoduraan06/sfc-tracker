"""Reparte los Bilardines (las reglas están en sql/008_bilardines.sql).

* +10 por cada porra exacta (porra de antes) o por ganar un boleto de cuota 10 o más
  (desde la ronda 2), uno por partido.
* El podio de cada liga al cerrar una ronda.

Todo es idempotente (cada premio tiene su clave), así que se puede ejecutar en
cada sincronización: si un reparto falló, se completa en la siguiente. Debe
ir después de sync_puntos y sync_rondas.
"""

from datetime import datetime, timedelta, timezone

from main import supabase


def sync_bilardines() -> dict:
    exactas = supabase.rpc("repartir_exactas").execute().data

    # Las rondas de liga cerradas esta semana (si sync_rondas acaba de cerrarlas, se pagan ahora)
    cerradas = (
        supabase.table("rondas")
        .select("id")
        .not_.is_("liga_id", "null")
        .gte("fin", (datetime.now(timezone.utc) - timedelta(days=7)).isoformat())
        .execute()
        .data
    )
    podios = sum(supabase.rpc("repartir_ronda", {"p_ronda": r["id"]}).execute().data for r in cerradas)

    return {"porras_exactas_pagadas": exactas, "premios_ronda_pagados": podios}


if __name__ == "__main__":
    print(sync_bilardines())
