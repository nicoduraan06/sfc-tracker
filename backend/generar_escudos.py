"""Genera frontend/src/lib/escudos.json: nombre de equipo -> URL de su escudo.

Incluye los equipos de LaLiga y todos los rivales del Sevilla en la temporada
(Copa, Europa...). Hay que ejecutarlo al empezar cada temporada (ascensos,
rivales europeos nuevos) y hacer commit del JSON:

    python generar_escudos.py
"""

import json
from pathlib import Path

from main import SEVILLA_FD_ID, TEMPORADA_FD_ANIO, fd_get

SALIDA = Path(__file__).resolve().parent.parent / "frontend/src/lib/escudos.json"


def main():
    escudos = {}

    liga = fd_get("/competitions/PD/teams", {"season": TEMPORADA_FD_ANIO})
    for t in liga["teams"]:
        escudos[t["name"]] = t["crest"]

    partidos = fd_get(f"/teams/{SEVILLA_FD_ID}/matches", {"season": TEMPORADA_FD_ANIO})
    for m in partidos["matches"]:
        for equipo in (m["homeTeam"], m["awayTeam"]):
            if equipo.get("name") and equipo.get("crest"):
                escudos.setdefault(equipo["name"], equipo["crest"])

    SALIDA.write_text(
        json.dumps(dict(sorted(escudos.items())), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"{len(escudos)} escudos guardados en {SALIDA}")


if __name__ == "__main__":
    main()
