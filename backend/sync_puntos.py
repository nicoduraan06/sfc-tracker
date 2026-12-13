"""Calcula los puntos de la porra y el total de cada usuario.

Por partido:
  * marcador: exacto 3, misma diferencia de goles 2, solo el ganador (o empate) 1
  * goleador: +2 si el jugador que eligió marca para el Sevilla
  * preguntas rápidas: +1 por cada acierto
  * comodín: duplica todo lo del partido
"""

from datetime import datetime, timedelta, timezone

from hechos_partido import hechos_partido
from main import get_temporada_id, supabase

PUNTOS_EXACTO = 3
PUNTOS_DIFERENCIA = 2
PUNTOS_SIGNO = 1
PUNTOS_GOLEADOR = 2
PUNTOS_PREGUNTA = 1

# Las reglas nuevas cuentan desde el partido del Cartagena (Copa, 15/12/2026). En
# los anteriores la diferencia de goles no daba 2 puntos: no se les cambia la nota
REGLAS_NUEVAS = "2026-12-14"

# Hasta cuándo se vuelve a mirar en ESPN un partido sin datos completos
DIAS_REVISAR = 3


def _signo(a: int, b: int) -> int:
    return (a > b) - (a < b)


def puntos_marcador(pron_local, pron_visit, real_local, real_visit, diferencia=True) -> int:
    if pron_local == real_local and pron_visit == real_visit:
        return PUNTOS_EXACTO
    if diferencia and pron_local - pron_visit == real_local - real_visit:
        return PUNTOS_DIFERENCIA
    if _signo(pron_local, pron_visit) == _signo(real_local, real_visit):
        return PUNTOS_SIGNO
    return 0


def calcular(
    porra: dict, real: tuple[int, int], hechos: dict | None, reglas_nuevas: bool = True
) -> tuple[int, dict]:
    """Puntos de una porra y su desglose."""
    detalle = {
        "marcador": puntos_marcador(
            porra["goles_local"], porra["goles_visitante"], *real, diferencia=reglas_nuevas
        )
    }
    hechos = hechos or {}
    if porra.get("goleador_id"):
        detalle["goleador"] = PUNTOS_GOLEADOR if porra["goleador_id"] in hechos.get("goleadores", []) else 0
    respuestas = porra.get("respuestas") or {}
    if respuestas:
        reales = hechos.get("respuestas", {})
        detalle["preguntas"] = sum(
            PUNTOS_PREGUNTA for clave, valor in respuestas.items() if reales.get(clave) == valor
        )
    total = sum(detalle.values())
    if porra.get("comodin"):
        detalle["comodin"] = True
        total *= 2
    return total, detalle


def _actualizar_hechos(partidos: list[dict]) -> None:
    """Guarda en partidos.hechos lo que pasó en los partidos recién terminados."""
    ahora = datetime.now(timezone.utc)
    pendientes = [
        p
        for p in partidos
        if p.get("competicion") != "Amistoso"
        and not (p.get("hechos") or {}).get("espn")
        and datetime.fromisoformat(p["fecha"].replace("Z", "+00:00")) > ahora - timedelta(days=DIAS_REVISAR)
    ]
    if not pendientes:
        return
    plantilla = supabase.table("jugadores").select("id, nombre, dorsal").eq("activo", True).execute().data
    for p in pendientes:
        hechos = hechos_partido(p, plantilla)
        if hechos and hechos != p.get("hechos"):
            supabase.table("partidos").update({"hechos": hechos}).eq("id", p["id"]).execute()
            p["hechos"] = hechos


def sync_puntos():
    temporada_id = get_temporada_id()

    partidos = (
        supabase.table("partidos")
        .select("id, fecha, competicion, es_local, goles_sevilla, goles_rival, espn_id, hechos")
        .eq("temporada_id", temporada_id)
        .eq("estado", "finalizado")
        .execute()
        .data
    )
    _actualizar_hechos(partidos)

    # Resultado real como (local, visitante)
    reales, hechos, nuevas = {}, {}, {}
    for p in partidos:
        if p["goles_sevilla"] is None or p["goles_rival"] is None:
            continue
        if p["es_local"]:
            reales[p["id"]] = (p["goles_sevilla"], p["goles_rival"])
        else:
            reales[p["id"]] = (p["goles_rival"], p["goles_sevilla"])
        hechos[p["id"]] = p.get("hechos")
        nuevas[p["id"]] = p["fecha"] >= REGLAS_NUEVAS

    if not reales:
        return {"porras_actualizadas": 0, "usuarios_actualizados": 0}

    porras = (
        supabase.table("porras")
        .select(
            "id, usuario_id, partido_id, goles_local, goles_visitante, goleador_id, respuestas,"
            " comodin, puntos_obtenidos, exacto, detalle"
        )
        .in_("partido_id", list(reales))
        .execute()
        .data
    )

    totales: dict[str, int] = {}
    porras_actualizadas = 0
    for p in porras:
        real = reales[p["partido_id"]]
        puntos, detalle = calcular(p, real, hechos[p["partido_id"]], nuevas[p["partido_id"]])
        exacto = detalle["marcador"] == PUNTOS_EXACTO
        totales[p["usuario_id"]] = totales.get(p["usuario_id"], 0) + puntos
        if (p["puntos_obtenidos"], p["exacto"], p["detalle"]) != (puntos, exacto, detalle):
            supabase.table("porras").update(
                {"puntos_obtenidos": puntos, "exacto": exacto, "detalle": detalle}
            ).eq("id", p["id"]).execute()
            porras_actualizadas += 1

    usuarios = (
        supabase.table("usuarios")
        .select("id, puntos_totales_temporada_actual")
        .execute()
        .data
    )
    usuarios_actualizados = 0
    for u in usuarios:
        total = totales.get(u["id"], 0)
        if u["puntos_totales_temporada_actual"] != total:
            supabase.table("usuarios").update(
                {"puntos_totales_temporada_actual": total}
            ).eq("id", u["id"]).execute()
            usuarios_actualizados += 1

    return {
        "porras_actualizadas": porras_actualizadas,
        "usuarios_actualizados": usuarios_actualizados,
    }


if __name__ == "__main__":
    print(sync_puntos())
