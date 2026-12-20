"""Calcula los puntos de la porra y el total de cada usuario.

Por partido:
  * marcador: exacto 3, misma diferencia de goles 2, solo el ganador (o empate) 1
  * goleador: +2 si el jugador que eligió marca para el Sevilla
  * preguntas rápidas: +1 por cada acierto
  * comodín: duplica todo lo del partido

Desde que hay cuotas (Cartagena, 15/12/2026), cada usuario tiene 10 puntos por partido para
repartir entre los boletos que quiera. Cada boleto ganado suma lo apostado ×
la cuota; los perdidos, nada; el comodín duplica lo ganado en el partido. Todo
se mira a los 90 minutos, como en las casas de apuestas. Un boleto que no se
puede resolver porque ninguna fuente da el dato en 7 días se anula y devuelve
lo apostado.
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

# Hasta cuándo se vuelven a mirar las fuentes (ESPN, LiveScore, football-data)
# en un partido al que aún le falta algún dato
DIAS_REVISAR = 7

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


# Una apuesta que no cuenta (el jugador no jugó, o estadísticas de un partido
# con prórroga): el boleto se anula y devuelve lo apostado, como en las casas
NULA = "nula"

# Mercados de estadísticas de equipo: (estadística, de quién). Igual que en cuotas.ts
MERCADOS_STATS = {
    "corners": ("corners", "total"), "corners_sevilla": ("corners", "sevilla"),
    "corners_rival": ("corners", "rival"), "mas_corners": ("corners", "comparar"),
    "tiros": ("tiros", "total"), "tiros_sevilla": ("tiros", "sevilla"), "tiros_rival": ("tiros", "rival"),
    "puerta": ("puerta", "total"), "puerta_sevilla": ("puerta", "sevilla"), "puerta_rival": ("puerta", "rival"),
    "faltas": ("faltas", "total"), "fueras": ("fueras", "total"),
    "amarillas_sevilla": ("amarillas", "sevilla"), "amarillas_rival": ("amarillas", "rival"),
}
DE_JUGADOR = (
    "goleador", "doblete", "puerta_jugador", "puerta_jugador_2", "asistencia", "marca_o_asiste", "tarjeta_jugador",
)


def _margen(o: str, s: int, r: int) -> bool:
    d = s - r
    return {"empate": d == 0, "sevilla_1": d == 1, "sevilla_2": d >= 2, "rival_1": d == -1}.get(o, d <= -2)


def puesto(jugadores: dict, jid: str) -> dict | None:
    """Lo que hizo "el puesto" de un jugador: él y, si lo cambiaron, el que entró
    por él (y el que entró por ese...). Las apuestas de jugador siguen al puesto.
    None si no salió de titular: entonces esa apuesta no cuenta."""
    if jid not in jugadores or not jugadores[jid].get("titular", True):
        return None
    total = {"goles": 0, "asist": 0, "tarjeta": False, "tiros": 0, "puerta": 0}
    vistos = set()
    actual = jid
    while actual in jugadores and actual not in vistos:
        vistos.add(actual)
        j = jugadores[actual]
        total["goles"] += j["goles"]
        total["asist"] += j["asist"]
        total["tarjeta"] = total["tarjeta"] or j["tarjeta"]
        for k in ("tiros", "puerta"):
            if k in j and total.get(k) is not None:
                total[k] += j[k]
            else:
                total[k] = None  # sin el dato de alguno, no se sabe
        actual = j.get("sale_por")
    if total["puerta"] is None:
        del total["puerta"]
    if total["tiros"] is None:
        del total["tiros"]
    return total


def resolver(sel: dict, partido: dict, hechos: dict) -> bool | str | None:
    """¿Salió esta apuesta? None si aún no se puede saber; NULA si no cuenta."""
    m, o = sel["mercado"], sel["opcion"]
    resp = hechos.get("respuestas", {})
    marcador = hechos.get("marcador_90")
    if not marcador and any(c in (partido.get("competicion") or "") for c in SIN_PRORROGA):
        marcador = [partido["goles_sevilla"], partido["goles_rival"]]
    if m in ("1x2", "doble", "exacto", "goles", "goles_sevilla", "goles_rival", "ambos", "porteria",
             "gana_a_cero", "par_impar", "margen"):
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
        if m == "goles_rival":
            return _mas_menos(o, r)
        if m == "ambos":
            return (s > 0 and r > 0) == (o == "si")
        if m == "gana_a_cero":
            return (s > 0 and r == 0) == (o == "si")
        if m == "par_impar":
            return ((s + r) % 2 == 0) == (o == "par")
        if m == "margen":
            return _margen(o, s, r)
        return (r == 0) == (o == "si")

    # Lo que depende de los goles de cada parte
    if m in ("descanso_final", "goles_1t", "parte_mas_goles", "sevilla_ambas_partes"):
        partes = hechos.get("partes")
        if not partes:
            return None
        (s1, r1), (s2, r2) = partes
        if m == "descanso_final":
            a, b = o.split("_")
            return _ganador(s1, r1) == a and _ganador(s1 + s2, r1 + r2) == b
        if m == "goles_1t":
            return _mas_menos(o, s1 + r1)
        if m == "parte_mas_goles":
            g1, g2 = s1 + r1, s2 + r2
            return {"primera": g1 > g2, "segunda": g2 > g1}.get(o, g1 == g2)
        return (s1 > 0 and s2 > 0) == (o == "si")

    # Jugadores del Sevilla: si no salió de titular, la apuesta no cuenta
    if m in DE_JUGADOR:
        jugadores = hechos.get("jugadores")
        if jugadores is None:
            # Sin el detalle de cada jugador, el goleador aún se puede saber
            g = hechos.get("goleadores_90")
            return (o in g) if m == "goleador" and g is not None and o in g else None
        j = puesto(jugadores, o)
        if j is None:
            return NULA
        if m == "goleador":
            return j["goles"] >= 1
        if m == "doblete":
            return j["goles"] >= 2
        if m == "asistencia":
            return j["asist"] >= 1
        if m == "marca_o_asiste":
            return j["goles"] >= 1 or j["asist"] >= 1
        if m == "tarjeta_jugador":
            return bool(j["tarjeta"])
        # Tiros a puerta: las fuentes no separan la prórroga
        if hechos.get("prorroga"):
            return NULA
        if "puerta" not in j:
            return None
        return j["puerta"] >= (1 if m == "puerta_jugador" else 2)

    # Córners, tiros, faltas...: del partido entero, así que con prórroga no cuentan
    if m in MERCADOS_STATS:
        if hechos.get("prorroga"):
            return NULA
        stats = hechos.get("stats")
        if not stats:
            return None
        est, quien = MERCADOS_STATS[m]
        x, y = stats[est]
        if quien == "comparar":
            return _ganador(x, y) == o
        return _mas_menos(o, x + y if quien == "total" else x if quien == "sevilla" else y)

    if m == "amarillas":
        n = hechos.get("amarillas")
        return None if n is None else _mas_menos(o, n)
    if m == "ambos_tarjeta":
        t = hechos.get("tarjetas")
        return None if t is None else (t[0] > 0 and t[1] > 0) == (o == "si")
    if m in ("descanso", "primer_gol", "gol_final", "penalti", "roja"):
        real = resp.get(m)
        return None if real is None else real == o
    return None


def ganancia(apuesta: int, cuota: float) -> int:
    """Lo que suma un boleto ganado (igual que en frontend/src/lib/cuotas.ts)."""
    return int(apuesta * cuota + 0.5)


def resolver_boleto(boleto: dict, partido: dict, hechos: dict, cerrar: bool) -> tuple[int, list] | None:
    """(puntos ganados, acierto de cada selección), o None si aún falta saber
    algo (se vuelve a mirar en la siguiente sincronización). Con cerrar, si
    falta algo el boleto se anula y devuelve lo apostado.
    Si parte del boleto no cuenta (un jugador suplente, estadísticas con
    prórroga), se paga lo demás con la cuota recalculada sin esa parte, que la
    web guarda en boletos.directo durante el partido."""
    directo = (boleto.get("directo") or {}).get("sel") or []
    resultados = []
    for i, s in enumerate(boleto["selecciones"]):
        r = resolver(s, partido, hechos)
        # Lo que se decidió en los 90 minutos (córners, tiros...) vale aunque
        # luego haya prórroga y las fuentes ya no separen los 90 minutos
        vivo = directo[i].get("v") if i < len(directo) and isinstance(directo[i], dict) else None
        if r == NULA and hechos.get("prorroga") and isinstance(vivo, bool):
            r = vivo
        resultados.append(r)
    # Lo que se guarda: True / False, y None para lo que no cuenta o no se supo
    aciertos = [None if x == NULA else x for x in resultados]
    if False in resultados:
        return 0, aciertos
    if None in resultados:
        return (boleto["apuesta"], aciertos) if cerrar else None
    if NULA in resultados:
        if all(r == NULA for r in resultados):
            return boleto["apuesta"], aciertos
        nueva = (boleto.get("directo") or {}).get("cuota")
        return (ganancia(boleto["apuesta"], float(nueva)) if nueva else boleto["apuesta"]), aciertos
    return ganancia(boleto["apuesta"], float(boleto["cuota"])), aciertos


def calcular_boletos(
    porra: dict, partido: dict, hechos: dict | None, cerrar: bool
) -> tuple[int, dict, bool, list] | None:
    """Puntos de la porra de un partido con boletos: (total, detalle, exacto,
    [(boleto, ganado, aciertos)]). None si algún boleto aún no se puede resolver."""
    hechos = hechos or {}
    resueltos = []
    for b in porra["boletos"]:
        r = resolver_boleto(b, partido, hechos, cerrar)
        if r is None:
            return None
        resueltos.append((b, *r))
    total = sum(g for _, g, _ in resueltos)
    if porra.get("comodin"):
        total *= 2
    detalle = {
        "boletos": len(resueltos),
        # Ganado aunque alguna parte no contara (un suplente): ninguna falló
        "ganados": sum(1 for b, g, a in resueltos if g > 0 and True in a and False not in a),
        "apostado": sum(b["apuesta"] for b in porra["boletos"]),
    }
    if porra.get("comodin"):
        detalle["comodin"] = True
    # Cuenta como resultado exacto (logros, Bilardines) solo si apostó a un único
    # marcador y lo acertó: no vale repartir puntos entre varios resultados
    exactos = {s["opcion"] for b in porra["boletos"] for s in b["selecciones"] if s["mercado"] == "exacto"}
    exacto = len(exactos) == 1 and any(
        s["mercado"] == "exacto" and ok is True
        for boleto, _, aciertos in resueltos
        for s, ok in zip(boleto["selecciones"], aciertos)
    )
    return total, detalle, exacto, resueltos


def _actualizar_hechos(partidos: list[dict]) -> None:
    """Guarda en partidos.hechos lo que pasó en los partidos recién terminados."""
    ahora = datetime.now(timezone.utc)
    pendientes = [
        p
        for p in partidos
        if p.get("competicion") != "Amistoso"
        and not (p.get("hechos") or {}).get("completo")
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
            " comodin, puntos_obtenidos, exacto, detalle,"
            " boletos(id, selecciones, apuesta, cuota, ganado, aciertos, directo)"
        )
        .in_("partido_id", list(reales))
        .execute()
        .data
    )

    totales: dict[str, int] = {}
    porras_actualizadas = 0
    for p in porras:
        real = reales[p["partido_id"]]
        if p.get("boletos"):
            partido = filas[p["partido_id"]]
            fecha = datetime.fromisoformat(partido["fecha"].replace("Z", "+00:00"))
            cerrar = fecha < ahora - timedelta(days=DIAS_REVISAR)
            r = calcular_boletos(p, partido, hechos[p["partido_id"]], cerrar)
            if r is None:
                totales[p["usuario_id"]] = totales.get(p["usuario_id"], 0) + (p["puntos_obtenidos"] or 0)
                continue
            puntos, detalle, exacto, resueltos = r
            for b, ganado, aciertos in resueltos:
                if (b["ganado"], b["aciertos"]) != (ganado, aciertos):
                    supabase.table("boletos").update({"ganado": ganado, "aciertos": aciertos}).eq(
                        "id", b["id"]
                    ).execute()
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
