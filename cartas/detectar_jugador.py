"""Detecta al jugador principal de cada foto (máscara de rembg) y guarda su caja normalizada."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from rembg import new_session, remove
from scipy import ndimage

base = Path(sys.argv[1]); salida = Path(sys.argv[2])
cartas = json.loads((base / "simples.json").read_text(encoding="utf-8"))["cartas"]
res = json.loads(salida.read_text(encoding="utf-8")) if salida.exists() else {}
ses = new_session("birefnet-portrait")
for c in cartas:
    f = c["foto"]
    if f in res: continue
    im = Image.open(base / "simples" / "fotos" / f).convert("RGB")
    im.thumbnail((1024, 1024))
    m = np.array(remove(im, session=ses, only_mask=True)) > 128
    lab, n = ndimage.label(m)
    if n == 0:
        res[f] = None; continue
    areas = ndimage.sum(m, lab, range(1, n + 1))
    k = int(np.argmax(areas)) + 1
    comp = lab == k
    ys, xs = np.nonzero(comp)
    h, w = m.shape
    top, bot = ys.min() / h, ys.max() / h
    # centro horizontal: el de la mitad de arriba del cuerpo (cabeza y tronco)
    mitad = ys < ys.min() + (ys.max() - ys.min()) * 0.5
    cx = xs[mitad].mean() / w
    res[f] = {"cx": round(cx, 4), "top": round(top, 4), "bot": round(bot, 4),
              "left": round(xs.min() / w, 4), "right": round(xs.max() / w, 4), "area": round(float(areas.max()) / (h * w), 4)}
    salida.write_text(json.dumps(res, indent=1), encoding="utf-8")
    print(f, res[f], flush=True)
print("fin", flush=True)
