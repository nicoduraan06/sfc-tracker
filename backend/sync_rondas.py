"""Cierra la ronda de las ligas cuando se han jugado sus partidos.

Una ronda dura `partidos_objetivo` partidos oficiales (amistosos no cuentan).
Cuando el último termina y ya tiene los puntos calculados:
  1. se guarda la clasificación final de cada liga en `ronda_resultados`
     (de ahí saldrán los Bilardines),
  2. se cierra la ronda y empieza la siguiente, con todos a 0.

Debe ejecutarse después de sync_puntos.
"""

from datetime import datetime, timezone

from main import supabase


def _posiciones(filas: list[dict]) -> list[dict]:
    """Ordena por puntos; con empate se comparte posición."""
    filas = sorted(filas, key=lambda f: (-f["puntos"], f["nombre"].lower()))
    return [
        {**f, "posicion": 1 + sum(1 for o in filas if o["puntos"] > f["puntos"])}
        for f in filas
    ]


def sync_rondas() -> dict:
    actual = (
        supabase.table("rondas")
        .select("id, numero, inicio, partidos_objetivo")
        .is_("fin", "null")
        .order("numero", desc=True)
        .limit(1)
        .execute()
        .data
    )
    if not actual:
        return {"rondas": "no hay ronda en curso"}
    ronda = actual[0]

    jugados = (
        supabase.table("partidos")
        .select("id, fecha, goles_sevilla, goles_rival")
        .eq("estado", "finalizado")
        .neq("competicion", "Amistoso")
        .gte("fecha", ronda["inicio"])
        .order("fecha")
        .execute()
        .data
    )
    objetivo = ronda["partidos_objetivo"]
    if len(jugados) < objetivo:
        return {"ronda": ronda["numero"], "partidos_jugados": f"{len(jugados)}/{objetivo}"}

    # Si el último aún no tiene marcador, los puntos no están calculados: esperar
    if any(p["goles_sevilla"] is None or p["goles_rival"] is None for p in jugados[:objetivo]):
        return {"ronda": ronda["numero"], "esperando": "resultado del último partido"}

    ligas = supabase.table("ligas").select("id").execute().data
    resultados = []
    for liga in ligas:
        filas = supabase.rpc(
            "puntos_liga_en_ronda", {"p_liga": liga["id"], "p_ronda": ronda["id"]}
        ).execute().data
        for f in _posiciones(filas):
            resultados.append(
                {
                    "ronda_id": ronda["id"],
                    "liga_id": liga["id"],
                    "usuario_id": f["usuario_id"],
                    "posicion": f["posicion"],
                    "puntos": f["puntos"],
                }
            )

    if resultados:
        supabase.table("ronda_resultados").upsert(resultados).execute()

    # La ronda se cierra ahora: los partidos que empiecen a partir de este
    # momento ya cuentan en la ronda nueva
    ahora = datetime.now(timezone.utc).isoformat()
    supabase.table("rondas").update({"fin": ahora}).eq("id", ronda["id"]).execute()
    supabase.table("rondas").insert(
        {"numero": ronda["numero"] + 1, "inicio": ahora, "partidos_objetivo": objetivo}
    ).execute()

    return {"ronda_cerrada": ronda["numero"], "clasificaciones_guardadas": len(resultados)}


if __name__ == "__main__":
    print(sync_rondas())
