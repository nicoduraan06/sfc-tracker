"""Monta las cartas simples con foto entera a partir de simples.json.

Uso: python cartas/componer_simples.py  (fotos en simples/fotos, cartas en simples/cartas)
"""
import json
from pathlib import Path
from componer import componer_foto

aqui = Path(__file__).parent
datos = json.loads((aqui / "simples.json").read_text(encoding="utf-8"))
cajas_f = aqui / "simples_cajas.json"   # dónde está el jugador en cada foto (lo calcula detectar_jugador.py)
cajas = json.loads(cajas_f.read_text(encoding="utf-8")) if cajas_f.exists() else {}
out = aqui / "simples" / "cartas"
out.mkdir(exist_ok=True)
for c in datos["cartas"]:
    esc = componer_foto(aqui / "simples" / "fotos" / c["foto"], c["jugador"], c["linea"], c.get("dorsal"),
                        out / f"{c['clave']}.jpg", tuple(c.get("foco", (0.5, 0.45))), c.get("zoom", 1.0),
                        None if c.get("manual") else cajas.get(c["foto"]))
    if esc > 1.5:
        print(f"{c['clave']}: ampliada x{esc:.1f}")
print(len(datos["cartas"]), "cartas")
