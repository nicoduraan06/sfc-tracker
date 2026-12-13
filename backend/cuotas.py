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


def opciones_goleadores(jugadores: list[dict], stats: dict[str, dict]) -> dict[str, float]:
    """Por cada jugador, la parte de los goles del Sevilla que se espera que marque
    él (contando con que no siempre juega). Mezcla sus goles de la temporada con lo
    normal en su puesto."""
    PUESTO = {"Offence": 0.16, "Midfield": 0.06, "Defence": 0.025}
    goles_equipo = sum((s.get("goles") or 0) for s in stats.values()) or 1
    minutos_max = max([(s.get("minutos") or 0) for s in stats.values()] + [1])
    partes = {}
    for j in jugadores:
        if j.get("posicion") == "Goalkeeper" or j.get("baja"):
            continue
        s = stats.get(j["id"], {})
        goles, minutos = s.get("goles") or 0, s.get("minutos") or 0
        juega = min(1.0, 0.25 + 0.75 * minutos / minutos_max)
        previa = PUESTO.get(j.get("posicion") or "", 0.04)
        # Cuantos más minutos lleva, más pesan sus goles de verdad
        peso = min(1.0, minutos / 900)
        por_gol = goles / goles_equipo if goles_equipo else 0
        parte = peso * max(por_gol, previa * 0.5) + (1 - peso) * previa
        partes[j["id"]] = parte * juega
    # Entre todos no pueden pasar del 90 % de los goles (hay goles en propia puerta)
    total = sum(partes.values())
    if total > 0.9:
        partes = {k: v * 0.9 / total for k, v in partes.items()}
    return {k: round(v, 4) for k, v in partes.items()}
