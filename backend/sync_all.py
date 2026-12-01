"""Sincroniza partidos, clasificación, plantilla, goleadores, puntos, rondas, avisos push y noticias.

Se puede lanzar a mano (python sync_all.py) o desde GitHub Actions.
"""

from main import sync_clasificacion, sync_partidos, sync_plantilla
from sync_avisos import sync_avisos
from sync_noticias import sync_noticias
from sync_otras import sync_otras_competiciones
from sync_puntos import sync_puntos
from sync_rondas import sync_rondas
from sync_stats import sync_goleadores

PASOS = [
    ("partidos", sync_partidos),
    ("otras competiciones", sync_otras_competiciones),
    ("clasificacion", sync_clasificacion),
    ("plantilla", sync_plantilla),
    ("goleadores", sync_goleadores),
    ("puntos", sync_puntos),
    ("rondas", sync_rondas),
    ("avisos", sync_avisos),
    ("noticias", sync_noticias),
]

if __name__ == "__main__":
    # Si un paso falla (p. ej. una API caída) se sigue con los demás, y al final
    # se marca la ejecución como fallida para verlo en GitHub Actions
    fallos = []
    for nombre, paso in PASOS:
        try:
            print(f"{nombre}:", paso())
        except Exception as error:  # noqa: BLE001
            print(f"{nombre}: ERROR {error!r}")
            fallos.append(nombre)
    if fallos:
        raise SystemExit(f"Pasos con error: {', '.join(fallos)}")
