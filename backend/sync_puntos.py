"""Calcula los puntos de la porra y el total de cada usuario.

Por partido:
  * marcador: exacto 3, misma diferencia de goles 2, solo el ganador (o empate) 1
  * goleador: +2 si el jugador que eligió marca para el Sevilla
  * preguntas rápidas: +1 por cada acierto
  * comodín: duplica todo lo del partido

Desde que hay cuotas (ronda 2), la porra es un boleto: si sale todo lo que
eligió, suma cuota × 10 puntos (×2 con el comodín); si falla algo, 0. Todo se
mira a los 90 minutos, como en las casas de apuestas.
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

PUNTOS_POR_CUOTA = 10
# Competiciones sin prórroga: ahí el marcador final ya es el de los 90 minutos
SIN_PRORROGA = ("LaLiga", "Primera", "Liga", "Segunda")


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


def _ganador(s: int, r: int) -> str:
    return "sevilla" if s > r else "rival" if r > s else "empate"


def _mas_menos(opcion: str, n: int) -> bool:
    lado, linea = opcion.split("_")
    return n > float(linea) if lado == "mas" else n < float(linea)


def resolver(sel: dict, partido: dict, hechos: dict) -> bool | None:
    """¿Salió esta apuesta? None si no se puede saber."""
    m, o = sel["mercado"], sel["opcion"]
    resp = hechos.get("respuestas", {})
    marcador = hechos.get("marcador_90")
    if not marcador and any(c in (partido.get("competicion") or "") for c in SIN_PRORROGA):
        marcador = [partido["goles_sevilla"], partido["goles_rival"]]
    if m in ("1x2", "doble", "exacto", "goles", "goles_sevilla", "ambos", "porteria"):
        if not marcador:
            return None
        s, r = marcador
        if m == "1x2":
            return _ganador(s, r) == o
        if m == "doble":
            return _ganador(s, r) in o.split("_")
        if m == "exacto":
            return o == f"{s}-{r}"
        if m == "goles":
            return _mas_menos(o, s + r)
        if m == "goles_sevilla":
            return _mas_menos(o, s)
        if m == "ambos":
            return (s > 0 and r > 0) == (o == "si")
        return (r == 0) == (o == "si")
    if not hechos.get("espn"):
        return None
    if m == "goleador":
        return o in hechos.get("goleadores_90", hechos.get("goleadores", []))
    if m == "amarillas":
        n = hechos.get("amarillas")
        return None if n is None else _mas_menos(o, n)
    if m in ("descanso", "primer_gol", "gol_final", "penalti", "roja"):
        real = resp.get(m)
        return None if real is None else real == o
    return None


def calcular_boleto(porra: dict, partido: dict, hechos: dict | None, cerrar: bool) -> tuple[int, dict] | None:
    """Puntos de un boleto y su desglose. None si aún falta saber algo
    (se vuelve a mirar en la siguiente sincronización). Con cerrar, lo que
    no se puede saber anula el boleto."""
    hechos = hechos or {}
    salidas = [resolver(s, partido, hechos) for s in porra["boleto"]]
    detalle = {"aciertos": salidas, "cuota": float(porra["cuota"])}
    if porra.get("comodin"):
        detalle["comodin"] = True
    if False in salidas:
        return 0, detalle
    if None in salidas:
        if not cerrar:
            return None
        detalle["anulado"] = True
        return 0, detalle
    puntos = round(float(porra["cuota"]) * PUNTOS_POR_CUOTA) * (2 if porra.get("comodin") else 1)
    return puntos, detalle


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
    reales, hechos, nuevas, filas = {}, {}, {}, {}
    ahora = datetime.now(timezone.utc)
    for p in partidos:
        filas[p["id"]] = p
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
            " comodin, puntos_obtenidos, exacto, detalle, boleto, cuota"
        )
        .in_("partido_id", list(reales))
        .execute()
        .data
    )

    totales: dict[str, int] = {}
    porras_actualizadas = 0
    for p in porras:
        real = reales[p["partido_id"]]
        if p.get("boleto"):
            partido = filas[p["partido_id"]]
            fecha = datetime.fromisoformat(partido["fecha"].replace("Z", "+00:00"))
            cerrar = fecha < ahora - timedelta(days=DIAS_REVISAR)
            r = calcular_boleto(p, partido, hechos[p["partido_id"]], cerrar)
            if r is None:
                totales[p["usuario_id"]] = totales.get(p["usuario_id"], 0) + (p["puntos_obtenidos"] or 0)
                continue
            puntos, detalle = r
            exacto = any(
                s["mercado"] == "exacto" and ok for s, ok in zip(p["boleto"], detalle["aciertos"])
            )
        else:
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
