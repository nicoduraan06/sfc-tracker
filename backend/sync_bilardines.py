"""Reparte los Bilardines (las reglas están en sql/008_bilardines.sql).

* +10 por cada porra exacta (porra de antes) o por ganar un boleto de cuota 10 o más
  (desde la ronda 2), uno por partido.
* El podio de cada liga al cerrar una ronda.

Todo es idempotente (cada premio tiene su clave), así que se puede ejecutar en
cada sincronización: si un reparto falló, se completa en la siguiente. Debe
ir después de sync_puntos y sync_rondas.
"""

from main import supabase


def sync_bilardines() -> dict:
    exactas = supabase.rpc("repartir_exactas").execute().data

    # La última ronda cerrada (si sync_rondas acaba de cerrarla, se paga ahora)
    cerradas = (
        supabase.table("rondas")
        .select("id, numero")
        .not_.is_("fin", "null")
        .gte("fin", "2026-12-02")
        .order("numero", desc=True)
        .limit(1)
        .execute()
        .data
    )
    podios = 0
    if cerradas:
        podios = supabase.rpc("repartir_ronda", {"p_ronda": cerradas[0]["id"]}).execute().data

    return {"porras_exactas_pagadas": exactas, "premios_ronda_pagados": podios}


if __name__ == "__main__":
    print(sync_bilardines())
