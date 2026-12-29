"""Sincroniza partidos, clasificación, puntos, rondas, Bilardines, avisos push, noticias
y el seguimiento de los lesionados.

Se puede lanzar a mano (python sync_all.py) o desde GitHub Actions. La
plantilla va aparte, una vez al día (sync_transfermarkt.py).
"""

import time

from main import sync_clasificacion, sync_partidos
from sync_avisos import sync_avisos
from cuotas import sync_cuotas
from sync_bilardines import sync_bilardines
from sync_cuadros import sync_cuadros
from sync_lesiones import sync_lesiones
from sync_mvp import sync_mvp
from sync_noticias import sync_noticias
from sync_otras import sync_otras_competiciones
from sync_porra_temporada import sync_porra_temporada
from sync_puntos import sync_puntos
from sync_resumen import sync_resumen
from sync_rondas import sync_rondas

PASOS = [
    ("partidos", sync_partidos),
    ("otras competiciones", sync_otras_competiciones),
    ("cuadros", sync_cuadros),
    ("mvp", sync_mvp),
    ("clasificacion", sync_clasificacion),
    ("puntos", sync_puntos),
    ("rondas", sync_rondas),
    ("cuotas", sync_cuotas),
    ("bilardines", sync_bilardines),
    ("porra de temporada", sync_porra_temporada),
    ("resumen de temporada", sync_resumen),
    ("avisos", sync_avisos),
    ("noticias", sync_noticias),
    ("lesiones", sync_lesiones),
]

if __name__ == "__main__":
    # Si un paso falla (p. ej. una API caída) se sigue con los demás. Al final se
    # reintentan (casi siempre es un corte de segundos) y, si vuelven a fallar, se
    # marca la ejecución como fallida: GitHub manda un correo por cada una
    def lanzar(pasos: list) -> list:
        fallos = []
        for nombre, paso in pasos:
            try:
                print(f"{nombre}:", paso())
            except Exception as error:  # noqa: BLE001
                print(f"{nombre}: ERROR {error!r}")
                fallos.append((nombre, paso, error))
        return fallos

    fallos = lanzar(PASOS)
    if fallos:
        time.sleep(30)
        fallos = lanzar([(nombre, paso) for nombre, paso, _ in fallos])
    for nombre, _, error in fallos:
        print(f"::error title={nombre}::{type(error).__name__}")  # se ve en el resumen de GitHub
    if fallos:
        raise SystemExit(f"Pasos con error: {', '.join(n for n, _, _ in fallos)}")
