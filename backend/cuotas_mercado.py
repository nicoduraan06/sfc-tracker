"""Ajuste del modelo de cuotas con las casas de apuestas.

De The Odds API (https://the-odds-api.com, clave en ODDS_API_KEY) se cogen el
1X2 y el más/menos goles del partido en las casas europeas, se les quita el
margen y se buscan los goles esperados de cada equipo que dan esas mismas
probabilidades. Con eso, lo principal (quién gana, goles, resultado exacto)
queda tan fino como en las casas, y lo demás (córners, jugadores, combinadas)
sigue saliendo del modelo de cuotas.py, pero desde esa base.

Créditos: el plan gratis da 500 al mes y cada consulta gasta 2 (dos mercados,
una región). Se pregunta como mucho cada REFRESCO horas y solo la semana del
partido; la lista de competiciones no gasta.
"""

import math
import os
import statistics
import unicodedata
from datetime import datetime, timedelta, timezone

import httpx

API = "https://api.the-odds-api.com/v4"
REFRESCO = timedelta(hours=8)
VENTANA = timedelta(days=7)  # antes, las casas casi nunca tienen el partido
MINIMO_CREDITOS = 20  # si quedan menos, no se gasta más (por si acaso)

# Cómo se llama cada competición nuestra en la lista de The Odds API
COMPETICIONES = {
    "Primera Division": ("la liga",),
    "LaLiga": ("la liga",),
    "Copa del Rey": ("copa del rey",),
    "Europa League": ("europa league",),
    "Champions League": ("champions league",),
    "Conference League": ("conference league",),
    "Supercopa": ("super cup", "supercopa"),
}


def _norm(t: str) -> str:
    t = unicodedata.normalize("NFD", (t or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def _clave_competicion(clave_api: str, competicion: str) -> str | None:
    """El id de The Odds API de nuestra competición (p. ej. soccer_spain_la_liga)."""
    nombres = next((v for k, v in COMPETICIONES.items() if _norm(k) in _norm(competicion)), None)
    if not nombres:
        return None
    r = httpx.get(f"{API}/sports", params={"apiKey": clave_api, "all": "true"}, timeout=20)
    r.raise_for_status()
    for s in r.json():
        if not s["key"].startswith("soccer_"):
            continue
        texto = _norm(f"{s.get('title', '')} {s.get('description', '')}")
        if any(n in texto for n in nombres) and ("spain" in s["key"] or "uefa" in s["key"] or "spain" in texto):
            return s["key"]
    return None


def _poisson(k: int, lam: float) -> float:
    return math.exp(-lam) * lam**k / math.factorial(k)


def _probabilidades(ls: float, lr: float, linea: float) -> tuple[float, float, float]:
    """(gana el Sevilla, gana el rival, más de `linea` goles) con Poisson."""
    ps = [_poisson(k, ls) for k in range(13)]
    pr = [_poisson(k, lr) for k in range(13)]
    g = p = mas = 0.0
    for s in range(13):
        for r in range(13):
            x = ps[s] * pr[r]
            if s > r:
                g += x
            elif r > s:
                p += x
            if s + r > linea:
                mas += x
    return g, p, mas


def ajustar(objetivo: tuple[float, float, float], linea: float, inicio: tuple[float, float]) -> tuple[float, float]:
    """Goles esperados (Sevilla, rival) que mejor dan esas probabilidades."""

    def error(ls: float, lr: float) -> float:
        return sum((a - b) ** 2 for a, b in zip(_probabilidades(ls, lr, linea), objetivo))

    mejor = inicio
    for paso in (0.2, 0.05, 0.01, 0.0025):
        mejorado = True
        while mejorado:
            mejorado = False
            base = error(*mejor)
            for ds in (-paso, 0, paso):
                for dr in (-paso, 0, paso):
                    c = (max(0.05, mejor[0] + ds), max(0.05, mejor[1] + dr))
                    e = error(*c)
                    if e < base - 1e-12:
                        mejor, base, mejorado = c, e, True
    return round(mejor[0], 3), round(mejor[1], 3)


def _sin_margen(cuotas: list[float]) -> list[float]:
    inversas = [1 / c for c in cuotas]
    total = sum(inversas)
    return [x / total for x in inversas]


def probabilidades_mercado(evento: dict, sevilla_local: bool) -> dict | None:
    """Mediana de las casas: {sevilla, empate, rival, linea, mas, casas}."""
    unos, lineas = [], {}
    local, visitante = evento["home_team"], evento["away_team"]
    for casa in evento.get("bookmakers", []):
        for m in casa.get("markets", []):
            precios = {o["name"]: o for o in m.get("outcomes", [])}
            if m["key"] == "h2h" and {local, visitante, "Draw"} <= precios.keys():
                l, e, v = _sin_margen([precios[local]["price"], precios["Draw"]["price"], precios[visitante]["price"]])
                unos.append((l, e, v) if sevilla_local else (v, e, l))
            elif m["key"] == "totals" and {"Over", "Under"} <= precios.keys():
                punto = precios["Over"].get("point")
                if punto is not None and punto == precios["Under"].get("point"):
                    mas, _ = _sin_margen([precios["Over"]["price"], precios["Under"]["price"]])
                    lineas.setdefault(float(punto), []).append(mas)
    if not unos or not lineas:
        return None
    # La línea que dan más casas (normalmente 2,5)
    linea = max(lineas, key=lambda k: (len(lineas[k]), -abs(k - 2.5)))
    return {
        "sevilla": round(statistics.median(x[0] for x in unos), 4),
        "empate": round(statistics.median(x[1] for x in unos), 4),
        "rival": round(statistics.median(x[2] for x in unos), 4),
        "linea": linea,
        "mas": round(statistics.median(lineas[linea]), 4),
        "casas": len(unos),
    }


def _es_sevilla(nombre: str) -> bool:
    n = _norm(nombre)
    return "sevilla" in n and "atletico" not in n and "betis" not in n


def ajustar_con_mercado(partido: dict, modelo: dict, forzar: bool = False) -> dict | None:
    """El modelo con los goles esperados de las casas, o None si no toca o no
    se encuentra el partido (entonces se queda como estaba)."""
    clave_api = os.environ.get("ODDS_API_KEY")
    if not clave_api:
        return None
    ahora = datetime.now(timezone.utc)
    inicio = datetime.fromisoformat(partido["fecha"].replace("Z", "+00:00"))
    if not (ahora < inicio < ahora + VENTANA):
        return None
    previo = modelo.get("mercado") or {}
    if not forzar and previo.get("mirado") and ahora - datetime.fromisoformat(previo["mirado"]) < REFRESCO:
        return None
    if previo.get("creditos") is not None and previo["creditos"] < MINIMO_CREDITOS:
        return None

    deporte = _clave_competicion(clave_api, partido.get("competicion") or "")
    if not deporte:
        return None
    r = httpx.get(
        f"{API}/sports/{deporte}/odds",
        params={"apiKey": clave_api, "regions": "eu", "markets": "h2h,totals", "oddsFormat": "decimal"},
        timeout=20,
    )
    r.raise_for_status()
    creditos = r.headers.get("x-requests-remaining")
    nuevo = dict(modelo)
    nuevo["mercado"] = {
        **previo,
        "mirado": ahora.isoformat(),
        "creditos": int(float(creditos)) if creditos else None,
        # Para saber qué pasó si no encuentra el partido
        "deporte": deporte,
        "partidos_api": len(r.json()),
        "del_sevilla": [f"{e['home_team']} - {e['away_team']} {e['commence_time']}" for e in r.json() if _es_sevilla(e["home_team"]) or _es_sevilla(e["away_team"])],
    }
    evento = next(
        (
            e
            for e in r.json()
            if (_es_sevilla(e["home_team"]) or _es_sevilla(e["away_team"]))
            and abs(datetime.fromisoformat(e["commence_time"].replace("Z", "+00:00")) - inicio) < timedelta(hours=6)
        ),
        None,
    )
    probs = evento and probabilidades_mercado(evento, _es_sevilla(evento["home_team"]))
    if not probs:
        return nuevo  # se apunta que se miró, para no gastar en cada sincronización
    # Los goles del modelo propio se guardan aparte, por si hay que comparar
    propio = (modelo.get("propio") or {}).get("sevilla", modelo["sevilla"]), (modelo.get("propio") or {}).get(
        "rival", modelo["rival"]
    )
    ls, lr = ajustar((probs["sevilla"], probs["rival"], probs["mas"]), probs["linea"], propio)
    nuevo["propio"] = {"sevilla": propio[0], "rival": propio[1]}
    nuevo["sevilla"], nuevo["rival"] = ls, lr
    nuevo["mercado"].update(probs)
    return nuevo
