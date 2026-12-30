"""Cierra la ronda de cada liga cuando se han jugado sus partidos.

Cada liga lleva sus propias rondas, desde la 1 (la primera empieza al crearla).
Una ronda dura `partidos_objetivo` partidos oficiales (amistosos no cuentan).
Cuando el último termina y ya tiene los puntos calculados:
  1. se guarda la clasificación final de la liga en `ronda_resultados`
     (de ahí saldrán los Bilardines),
  2. se cierra la ronda y empieza la siguiente, con todos a 0.
La ronda sin liga (liga_id null) es la del comodín, igual para todos: como la
porra es la misma en todas tus ligas, hay uno cada 5 partidos.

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


def _por_cerrar(ronda: dict, partidos: list[dict]) -> bool:
    """¿Se han jugado ya todos sus partidos? (partidos: los terminados, por fecha).
    Si alguno aún no tiene marcador, los puntos no están calculados: se espera."""
    inicio = datetime.fromisoformat(ronda["inicio"])
    suyos = [p for p in partidos if datetime.fromisoformat(p["fecha"]) >= inicio]
    primeros = suyos[: ronda["partidos_objetivo"]]
    return len(primeros) == ronda["partidos_objetivo"] and all(
        p["goles_sevilla"] is not None and p["goles_rival"] is not None for p in primeros
    )


def sync_rondas() -> dict:
    abiertas = (
        supabase.table("rondas")
        .select("id, numero, liga_id, inicio, partidos_objetivo")
        .is_("fin", "null")
        .execute()
        .data
    )
    if not abiertas:
        return {"rondas": "no hay rondas en curso"}

    partidos = (
        supabase.table("partidos")
        .select("fecha, goles_sevilla, goles_rival")
        .eq("estado", "finalizado")
        .neq("competicion", "Amistoso")
        .gte("fecha", min(r["inicio"] for r in abiertas))
        .order("fecha")
        .execute()
        .data
    )

    cerradas = 0
    for ronda in abiertas:
        if not _por_cerrar(ronda, partidos):
            continue
        if ronda["liga_id"]:
            filas = supabase.rpc(
                "puntos_liga_en_ronda", {"p_liga": ronda["liga_id"], "p_ronda": ronda["id"]}
            ).execute().data
            if filas:
                supabase.table("ronda_resultados").upsert(
                    [
                        {
                            "ronda_id": ronda["id"],
                            "liga_id": ronda["liga_id"],
                            "usuario_id": f["usuario_id"],
                            "posicion": f["posicion"],
                            "puntos": f["puntos"],
                        }
                        for f in _posiciones(filas)
                    ]
                ).execute()

        # La ronda se cierra ahora: los partidos que empiecen a partir de este
        # momento ya cuentan en la ronda nueva
        ahora = datetime.now(timezone.utc).isoformat()
        supabase.table("rondas").update({"fin": ahora}).eq("id", ronda["id"]).execute()
        supabase.table("rondas").insert(
            {
                "liga_id": ronda["liga_id"],
                "numero": ronda["numero"] + 1,
                "inicio": ahora,
                "partidos_objetivo": ronda["partidos_objetivo"],
            }
        ).execute()
        cerradas += 1

    return {"rondas_en_curso": len(abiertas), "rondas_cerradas": cerradas}


if __name__ == "__main__":
    print(sync_rondas())
