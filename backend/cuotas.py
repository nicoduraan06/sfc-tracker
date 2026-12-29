"""Modelo de cuotas de la porra.

Cada equipo tiene un ataque y una defensa: sus goles a favor y en contra por
partido en su liga (ESPN), relativos a la media de LaLiga y ajustados por
categoría (un equipo de Segunda que marca mucho en Segunda no es tan fuerte en
Primera). Con eso salen los goles esperados de cada equipo en el partido y, con
una distribución de Poisson, la probabilidad de cada marcador.

Aquí solo se calculan los datos del modelo (goles esperados, opciones de cada
jugador de marcar...). Las cuotas de cada mercado y de las combinadas las
calcula la web con esos datos (frontend/src/lib/cuotas.ts), para que la cuota
que se ve y la que se guarda salgan del mismo sitio.
"""

import math
import unicodedata
from datetime import datetime, timedelta, timezone

import httpx

ESPN = "https://site.api.espn.com/apis/v2/sports/soccer"
ESPN_SEVILLA_ID = "243"

# Media de goles por partido de cada equipo en LaLiga (local / visitante)
MEDIA_LOCAL = 1.50
MEDIA_VISITANTE = 1.10
MEDIA = (MEDIA_LOCAL + MEDIA_VISITANTE) / 2

# Cuánto vale marcar (o recibir) un gol en cada categoría comparado con Primera
CATEGORIAS = {"esp.1": (1.0, 1.0), "esp.2": (0.78, 1.25)}
# Equipos sin tabla (Primera Federación y más abajo, en la Copa)
SIN_TABLA = (0.55, 1.70)
# Las tablas exageran: cuánto se fía el modelo de la diferencia entre equipos
# (1 = del todo) y del total de goles. Ajustado comparando con bet365 y otras
# casas (Sevilla-Racing de dic. 2026: 1,59 / 4,62 / 5,85 y más de 2,5 a 1,53)
PESO_DIFERENCIA = 0.75
PESO_TOTAL = 0.40
# Partidos de "regularización": la tabla de pocos partidos engaña
PARTIDOS_PRUDENCIA = 6

# Probabilidades fijas de LaLiga (por partido)
P_PENALTI = 0.30
P_ROJA = 0.20
AMARILLAS_MEDIA = 4.9
# Parte de los goles que llegan en la primera parte, y de los de la segunda que
# llegan del 75 en adelante (con el descuento)
PRIMERA_PARTE = 0.44
FINAL_DE_SEGUNDA = 0.40


def _norm(t: str) -> str:
    t = unicodedata.normalize("NFD", (t or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def _tabla(liga: str) -> dict[str, tuple[float, float]]:
    """Ataque y defensa de cada equipo (id de ESPN) de una liga, relativos a la media."""
    d = httpx.get(f"{ESPN}/{liga}/standings", timeout=20).json()
    filas = {}
    for grupo in d.get("children", []):
        for e in grupo["standings"]["entries"]:
            st = {s["name"]: s.get("value") or 0 for s in e["stats"]}
            pj = st.get("gamesPlayed", 0)
            gf, gc = st.get("pointsFor", 0), st.get("pointsAgainst", 0)
            if not pj:
                continue
            # Se mezcla con la media, más cuanto menos partidos lleve
            n = PARTIDOS_PRUDENCIA
            ataque = (gf + n * MEDIA) / (pj + n) / MEDIA
            defensa = (gc + n * MEDIA) / (pj + n) / MEDIA
            fa, fd = CATEGORIAS[liga]
            filas[e["team"]["id"]] = (ataque * fa, defensa * fd)
    return filas


def fuerzas() -> dict[str, tuple[float, float]]:
    todas = {}
    for liga in CATEGORIAS:
        try:
            todas.update(_tabla(liga))
        except Exception:  # noqa: BLE001 - sin esa tabla, esos equipos van como "sin tabla"
            pass
    return todas


def goles_esperados(
    sevilla_local: bool, rival_id: str | None, tabla: dict, campo_neutral: bool = False
) -> tuple[float, float]:
    """(goles esperados del Sevilla, del rival)."""
    at_s, de_s = tabla.get(ESPN_SEVILLA_ID, (1.0, 1.0))
    at_r, de_r = tabla.get(rival_id or "", SIN_TABLA)
    if campo_neutral:
        base_s = base_r = MEDIA
    elif sevilla_local:
        base_s, base_r = MEDIA_LOCAL, MEDIA_VISITANTE
    else:
        base_s, base_r = MEDIA_VISITANTE, MEDIA_LOCAL
    ls = base_s * (at_s * de_r) ** PESO_DIFERENCIA
    lr = base_r * (at_r * de_s) ** PESO_DIFERENCIA
    # El total se acerca a lo normal y se reparte como dice la diferencia
    base = base_s + base_r
    total = base * ((ls + lr) / base) ** PESO_TOTAL
    return ls * total / (ls + lr), lr * total / (ls + lr)


def _poisson(k: int, lam: float) -> float:
    return math.exp(-lam) * lam**k / math.factorial(k)


def probabilidades_1x2(ls: float, lr: float) -> tuple[float, float, float]:
    """Para comprobar el modelo: (gana el Sevilla, empate, gana el rival)."""
    g = e = p = 0.0
    for s in range(11):
        for r in range(11):
            x = _poisson(s, ls) * _poisson(r, lr)
            if s > r:
                g += x
            elif s == r:
                e += x
            else:
                p += x
    return g, e, p


def opciones_goleadores(jugadores: list[dict], stats: dict[str, dict], partidos_jugados: int) -> dict[str, float]:
    """Por cada jugador, la parte de los goles del Sevilla que se espera que marque
    él en este partido: sus goles cada 90 minutos (mezclados con lo normal en su
    puesto si ha jugado poco). Las apuestas de jugador solo valen si sale de
    titular y siguen a su puesto los 90 minutos (si lo cambian, cuenta lo del que
    entra), así que es su parte si es titular.
    stats: goles y minutos de la temporada sumando todas las competiciones."""
    POR_90 = {"Offence": 0.35, "Midfield": 0.14, "Defence": 0.08}
    PRUDENCIA = 10  # partidos "de su puesto" que se le suponen de entrada
    partidos_jugados = max(partidos_jugados, 1)
    minutos_equipo = partidos_jugados * 90
    goles_equipo = sum((s.get("goles") or 0) for s in stats.values())
    por_partido = max(goles_equipo / partidos_jugados, 1.0)
    partes, juegan = {}, {}
    for j in jugadores:
        if j.get("posicion") == "Goalkeeper" or j.get("baja"):
            continue
        s = stats.get(j["id"], {})
        goles, minutos = s.get("goles") or 0, s.get("minutos") or 0
        previa = POR_90.get(j.get("posicion") or "", 0.08)
        por_90 = (goles + PRUDENCIA * previa) / (minutos / 90 + PRUDENCIA)
        juega = min(0.95, max(0.25, 1.1 * minutos / minutos_equipo))
        partes[j["id"]] = por_90 * juega / por_partido
        juegan[j["id"]] = juega
    # Entre todos no pueden pasar del 92 % de los goles (hay goles en propia
    # puerta); se ajusta con lo que juega cada uno y luego se mira como titular
    total = sum(partes.values())
    escala = min(1.0, 0.92 / total) if total else 1.0
    return {k: round(min(0.8, v * escala / juegan[k]), 4) for k, v in partes.items()}


# --- Estadísticas de cada equipo (córners, tiros...) --------------------------

ESPN_RESUMEN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary"
ESPN_EQUIPO = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/{}/schedule"
# Media de LaLiga por equipo y partido
LIGA = {"corners": 4.8, "tiros": 12.0, "puerta": 4.2, "faltas": 12.5, "fueras": 1.9, "amarillas": 2.4}
ESPN_STATS = {"corners": "wonCorners", "tiros": "totalShots", "puerta": "shotsOnTarget",
              "faltas": "foulsCommitted", "fueras": "offsides", "amarillas": "yellowCards"}
# El de casa saca más córners y tira más; el de fuera ve más tarjetas
EN_CASA = {"corners": 1.08, "tiros": 1.07, "puerta": 1.07, "faltas": 0.97, "fueras": 1.0, "amarillas": 0.9}
PARTIDOS_STATS = 10  # últimos partidos oficiales que se miran de cada equipo
PRUDENCIA_STATS = 4  # partidos "de media" que se mezclan con los suyos
PESO_STATS = 0.8
# Equipos sin datos de ESPN (categorías bajas, en la Copa): hacen menos y reciben más
SIN_DATOS = {"a_favor": 0.7, "en_contra": 1.35}


def _resumenes(equipo_id: str, cuantos: int = PARTIDOS_STATS) -> list[dict]:
    """Los resúmenes de ESPN de los últimos partidos oficiales del equipo."""
    try:
        eventos = httpx.get(ESPN_EQUIPO.format(equipo_id), timeout=20).json().get("events", [])
    except Exception:  # noqa: BLE001
        return []
    jugados = [
        e for e in eventos
        if e["competitions"][0]["status"]["type"].get("completed")
        and "friendly" not in (e.get("league", {}).get("name", "") + e.get("league", {}).get("abbreviation", "")).lower()
    ]
    jugados.sort(key=lambda e: e["date"], reverse=True)
    resumenes = []
    for e in jugados[:cuantos]:
        try:
            resumenes.append(httpx.get(ESPN_RESUMEN, params={"event": e["id"]}, timeout=20).json())
        except Exception:  # noqa: BLE001
            continue
    return resumenes


def medias_equipo(equipo_id: str, resumenes: list[dict]) -> dict[str, tuple[float, float]] | None:
    """Por cada estadística: (a favor, en contra) por partido, mezclado con la media."""
    suma = {k: [0.0, 0.0] for k in LIGA}
    n = 0
    for d in resumenes:
        equipos = d.get("boxscore", {}).get("teams", [])
        if len(equipos) != 2:
            continue
        try:
            st = {
                str(eq["team"]["id"]): {s["name"]: float(s["displayValue"]) for s in eq.get("statistics", [])}
                for eq in equipos
            }
            suyo = st[str(equipo_id)]
            otro = next(v for k, v in st.items() if k != str(equipo_id))
            fila = {k: (suyo[v], otro[v]) for k, v in ESPN_STATS.items()}
        except (KeyError, StopIteration, ValueError, TypeError):
            continue
        for k, (a, b) in fila.items():
            suma[k][0] += a
            suma[k][1] += b
        n += 1
    if n == 0:
        return None
    p = PRUDENCIA_STATS
    return {k: ((a + p * LIGA[k]) / (n + p), (b + p * LIGA[k]) / (n + p)) for k, (a, b) in suma.items()}


def stats_esperadas(
    sevilla: dict | None, rival: dict | None, sevilla_local: bool, neutral: bool
) -> dict[str, list[float]]:
    """[Sevilla, rival] esperado de cada estadística en el partido."""
    # Al de categoría baja se le supone que ataca menos; faltas, fueras y tarjetas, las normales
    sin = {
        k: (LIGA[k] * SIN_DATOS["a_favor"], LIGA[k] * SIN_DATOS["en_contra"])
        if k in ("corners", "tiros", "puerta")
        else (LIGA[k], LIGA[k])
        for k in LIGA
    }
    sev = sevilla or {k: (LIGA[k], LIGA[k]) for k in LIGA}
    riv = rival or sin
    salida = {}
    for k, base in LIGA.items():
        # Las faltas y las tarjetas no dependen tanto de quién sea mejor
        peso = PESO_STATS if k not in ("faltas", "amarillas") else 0.5
        s = base * ((sev[k][0] / base) * (riv[k][1] / base)) ** peso
        r = base * ((riv[k][0] / base) * (sev[k][1] / base)) ** peso
        if not neutral:
            casa, fuera = EN_CASA[k], 2 - EN_CASA[k]
            s, r = (s * casa, r * fuera) if sevilla_local else (s * fuera, r * casa)
        salida[k] = [round(s, 2), round(r, 2)]
    return salida


def props_jugadores(
    jugadores: list[dict], stats: dict[str, dict], partidos_jugados: int,
    resumenes_sevilla: list[dict], esperado: dict[str, list[float]],
) -> dict[str, dict]:
    """Por jugador, si sale de titular (su puesto los 90 minutos): tiros a puerta
    esperados, parte de las asistencias del Sevilla y probabilidad de tarjeta."""
    import hechos_partido

    # Lo que ha hecho cada uno en los partidos de ESPN (minutos estimados: titular 82, suplente 22)
    acum: dict[str, dict] = {}
    for d in resumenes_sevilla:
        for ro in d.get("rosters", []):
            if str(ro.get("team", {}).get("id")) != ESPN_SEVILLA_ID:
                continue
            for p in ro.get("roster", []):
                st = {s["name"]: s.get("value") or 0 for s in p.get("stats", [])}
                if not (p.get("starter") or st.get("subIns")):
                    continue
                jid = hechos_partido._jugador(p.get("athlete", {}).get("displayName", ""), p.get("jersey"), jugadores)
                if not jid:
                    continue
                a = acum.setdefault(jid, {"min": 0.0, "puerta": 0.0, "asist": 0.0, "amarillas": 0.0})
                a["min"] += 82 if p.get("starter") else 22
                a["puerta"] += st.get("shotsOnTarget", 0)
                a["asist"] += st.get("goalAssists", 0)
                a["amarillas"] += st.get("yellowCards", 0)

    PREVIA = {  # por cada 90 minutos, según el puesto
        "Offence": {"puerta": 0.9, "asist": 0.12, "amarillas": 0.10},
        "Midfield": {"puerta": 0.35, "asist": 0.13, "amarillas": 0.18},
        "Defence": {"puerta": 0.15, "asist": 0.06, "amarillas": 0.18},
    }
    PRUDENCIA = 8
    partidos_jugados = max(partidos_jugados, 1)
    goles_equipo = sum((s.get("goles") or 0) for s in stats.values())
    por_partido = max(goles_equipo / partidos_jugados, 1.0)
    # Cuánto más (o menos) se espera que tire el Sevilla hoy que de normal
    puerta_hoy = esperado["puerta"][0] / LIGA["puerta"]
    tarjetas_hoy = esperado["amarillas"][0] / LIGA["amarillas"]

    salida = {}
    for j in jugadores:
        if j.get("posicion") == "Goalkeeper" or j.get("baja"):
            continue
        previa = PREVIA.get(j.get("posicion") or "", PREVIA["Defence"])
        a = acum.get(j["id"], {"min": 0.0, "puerta": 0.0, "asist": 0.0, "amarillas": 0.0})
        minutos = (stats.get(j["id"]) or {}).get("minutos") or 0
        juega = min(0.95, max(0.25, 1.1 * minutos / (partidos_jugados * 90)))
        por_90 = {k: (a[k] + PRUDENCIA * previa[k]) / (a["min"] / 90 + PRUDENCIA) for k in previa}
        salida[j["id"]] = {
            "puerta": round(por_90["puerta"] * puerta_hoy, 3),
            "asist": por_90["asist"] * juega / por_partido,
            "tarjeta": round(1 - math.exp(-por_90["amarillas"] * tarjetas_hoy), 3),
            "juega": juega,
        }
    # No todos los goles tienen asistencia (unos 7 de cada 10)
    total = sum(x["asist"] for x in salida.values())
    escala = min(1.0, 0.7 / total) if total else 1.0
    for x in salida.values():
        x["asist"] = round(min(0.6, x["asist"] * escala / x.pop("juega")), 4)
    return salida


# --- Modelo de cada partido --------------------------------------------------

# Las apuestas con cuotas empiezan en el Cartagena - Sevilla de Copa (15/12/2026).
# Los partidos anteriores siguen con la porra de antes.
APUESTAS_DESDE = "2026-12-14"


def _evento(partido: dict) -> dict | None:
    """El partido en el calendario de ESPN (para saber el id del rival)."""
    inicio = datetime.fromisoformat(partido["fecha"].replace("Z", "+00:00"))
    base = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/243/schedule"
    for url in (f"{base}?fixture=true", base):
        try:
            eventos = httpx.get(url, timeout=20).json().get("events", [])
        except Exception:  # noqa: BLE001
            continue
        for e in eventos:
            fecha = datetime.fromisoformat(e["date"].replace("Z", "+00:00"))
            if abs(fecha - inicio) < timedelta(hours=3):
                return e
    return None


def modelo_partido(
    partido: dict, jugadores: list[dict], stats: dict, partidos_jugados: int, tabla: dict
) -> dict:
    e = _evento(partido)
    rival_id, neutral = None, False
    if e:
        comp = e["competitions"][0]
        rival_id = next(
            (c["team"]["id"] for c in comp["competitors"] if c["team"]["id"] != ESPN_SEVILLA_ID), None
        )
        neutral = bool(comp.get("neutralSite"))
    ls, lr = goles_esperados(partido["es_local"], rival_id, tabla, neutral)
    resumenes_sevilla = _resumenes(ESPN_SEVILLA_ID)
    resumenes_rival = _resumenes(rival_id) if rival_id else []
    esperado = stats_esperadas(
        medias_equipo(ESPN_SEVILLA_ID, resumenes_sevilla),
        medias_equipo(rival_id, resumenes_rival) if rival_id else None,
        partido["es_local"],
        neutral,
    )
    return {
        "sevilla": round(ls, 3),
        "rival": round(lr, 3),
        "primera_parte": PRIMERA_PARTE,
        "final_segunda": FINAL_DE_SEGUNDA,
        "penalti": P_PENALTI,
        "roja": P_ROJA,
        "amarillas": round(sum(esperado["amarillas"]), 2),
        "goleadores": opciones_goleadores(jugadores, stats, partidos_jugados),
        "rival_espn": rival_id,
        "stats": esperado,
        "jugadores": props_jugadores(jugadores, stats, partidos_jugados, resumenes_sevilla, esperado),
    }


def plantilla_cambiada(modelo: dict, movimientos: list[dict]) -> bool:
    """Un fichaje que falta en las apuestas de jugador, o alguien que ya se ha ido
    y sigue en ellas (los porteros y las bajas no salen)."""
    apostables = modelo.get("jugadores") or {}
    for j in (m["jugadores"] for m in movimientos):
        disponible = j["activo"] and j["posicion"] != "Goalkeeper" and not any(b["activa"] for b in j["lesiones"])
        if disponible != (j["id"] in apostables) and (disponible or not j["activo"]):
            return True
    return False


def sync_cuotas(rehacer: bool = False) -> dict:
    """Guarda el modelo del partido de la porra abierta, una sola vez (con
    rehacer, lo vuelve a calcular aunque ya lo tuviera)."""
    from main import get_temporada_id, supabase

    abierta = supabase.rpc("partido_porra_abierta").execute().data
    if not abierta:
        return {"modelo": "sin porra abierta"}
    p = (
        supabase.table("partidos")
        .select("id, fecha, es_local, rival, competicion, modelo")
        .eq("id", abierta)
        .single()
        .execute()
        .data
    )
    if p["modelo"] and not rehacer:
        rehacer = plantilla_cambiada(
            p["modelo"],
            supabase.table("fichajes").select("jugadores(id, activo, posicion, lesiones(activa))")
            .not_.is_("jugador_id", "null").neq("tipo", "renovacion").eq("mas_adelante", False)
            .gte("creado_en", (datetime.now(timezone.utc) - timedelta(days=30)).isoformat())
            .execute().data,
        )
    if p["fecha"] < APUESTAS_DESDE:
        return {"modelo": "porra de antes"}
    if p["modelo"] and not rehacer:
        # Ya hecho: solo se ajusta con las casas de apuestas cuando toca
        return {"modelo": "ya estaba", "mercado": _con_mercado(p, p["modelo"])}

    jugadores = (
        supabase.table("jugadores").select("id, nombre, posicion, dorsal").eq("activo", True).execute().data
    )
    bajas = {
        b["jugador_id"]
        for b in supabase.table("lesiones").select("jugador_id").eq("activa", True).execute().data
    }
    for j in jugadores:
        j["baja"] = j["id"] in bajas
    temporada = get_temporada_id()
    stats: dict[str, dict] = {}
    for s in (
        supabase.table("estadisticas_jugador")
        .select("jugador_id, goles, minutos")
        .eq("temporada_id", temporada)
        .execute()
        .data
    ):
        x = stats.setdefault(s["jugador_id"], {"goles": 0, "minutos": 0})
        x["goles"] += s["goles"] or 0
        x["minutos"] += s["minutos"] or 0
    jugados = (
        supabase.table("partidos")
        .select("id", count="exact")
        .eq("temporada_id", temporada)
        .eq("estado", "finalizado")
        .neq("competicion", "Amistoso")
        .execute()
        .count
    )
    modelo = modelo_partido(p, jugadores, stats, jugados or 1, fuerzas())
    supabase.table("partidos").update({"modelo": modelo}).eq("id", p["id"]).execute()
    return {"modelo": f"{p['rival']}: {modelo['sevilla']}-{modelo['rival']}", "mercado": _con_mercado(p, modelo)}


def _con_mercado(partido: dict, modelo: dict) -> str:
    """Ajusta los goles esperados con las casas de apuestas (cuotas_mercado.py)."""
    from cuotas_mercado import ajustar_con_mercado
    from main import supabase

    try:
        nuevo = ajustar_con_mercado(partido, modelo)
    except Exception as e:  # noqa: BLE001 - sin casas, se queda el modelo propio
        return f"error: {e.__class__.__name__}"
    if nuevo is None:
        return "no toca"
    supabase.table("partidos").update({"modelo": nuevo}).eq("id", partido["id"]).execute()
    m = nuevo.get("mercado", {})
    if "casas" not in m:
        return f"sin el partido en las casas (créditos: {m.get('creditos')})"
    return f"{m['casas']} casas: {nuevo['sevilla']}-{nuevo['rival']} (créditos: {m.get('creditos')})"
