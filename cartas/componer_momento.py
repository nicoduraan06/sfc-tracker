"""Compone las cartas de momento sobre marcos/momento-frente.png.

Uso: python cartas/componer_momento.py   (lee momentos.json y deja las cartas en momentos/cartas/)
La foto se escala para llenar el hueco (sin recortar al jugador) y se encuadra con
'foco' (0 = arriba, 1 = abajo). Debajo van título, subtítulo y texto; el año en la cinta roja.
Con "homenaje": true, la carta entera sale en blanco y negro (y en la app, su dorso también).
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

AQUI = Path(__file__).parent
MARCO = Image.open(AQUI / "marcos" / "momento-frente.png").convert("RGBA")
W, H = MARCO.size
HX0, HY0, HX1, HY1 = 65, 227, 958, 872          # hueco de la foto
FUENTE = "C:/Windows/Fonts/bahnschrift.ttf"
ROJO, ORO, TINTA = (190, 16, 40), (150, 110, 30), (40, 40, 40)

def fuente(tam, peso=700):
    f = ImageFont.truetype(FUENTE, tam)
    try:
        f.set_variation_by_axes([peso, 100])
    except Exception:
        pass
    return f

def partir(texto, f, ancho):
    lineas, actual = [], ""
    for p in texto.split():
        prueba = (actual + " " + p).strip()
        if f.getlength(prueba) <= ancho:
            actual = prueba
        else:
            lineas.append(actual)
            actual = p
    return lineas + [actual]

def componer(c, salida):
    carta = Image.new("RGBA", (W, H), (255, 255, 255, 255))
    foto = Image.open(AQUI / "momentos" / "fotos" / c["foto"]).convert("RGB")
    hw, hh = HX1 - HX0, HY1 - HY0
    foto = ImageOps.fit(foto, (hw, hh), Image.LANCZOS, centering=(c.get("foco_x", 0.5), c.get("foco", 0.4)))
    carta.paste(foto, (HX0, HY0))
    carta.alpha_composite(MARCO)
    d = ImageDraw.Draw(carta)

    ancho = 760
    tam = 54
    while fuente(tam).getlength(c["titulo"]) > ancho and tam > 30:
        tam -= 2
    ft = fuente(tam)
    fs = fuente(28, 600)
    sub = c.get("sub", "").upper()
    while sub and fs.getlength(sub) > ancho and fs.size > 18:
        fs = fuente(fs.size - 1, 600)
    for tb in (32, 30, 28, 26, 24):
        fb = fuente(tb, 400)
        lineas = partir(c["texto"], fb, ancho)
        alto = tam + 16 + (fs.size + 30 if sub else 14) + len(lineas) * (tb + 12)
        if alto <= 360:
            break
    y = 955 + (385 - alto) // 2
    d.text((512, y), c["titulo"], font=ft, anchor="ma", fill=ROJO)
    y += tam + 16
    if sub:
        d.text((512, y), sub, font=fs, anchor="ma", fill=ORO)
        y += fs.size + 16
    d.line((412, y, 612, y), fill=(205, 175, 100), width=2)
    y += 14
    for l in lineas:
        d.text((512, y), l, font=fb, anchor="ma", fill=TINTA)
        y += tb + 12
    if c.get("año"):
        d.text((512, 1428), c["año"], font=fuente(40), anchor="mm", fill="white")
    final = carta.convert("RGB")
    if c.get("homenaje"):
        # Cartas de homenaje: la carta entera en blanco y negro
        final = ImageOps.grayscale(final).convert("RGB")
    final.save(salida, quality=92)

if __name__ == "__main__":
    datos = json.loads((AQUI / "momentos.json").read_text(encoding="utf-8"))
    out = AQUI / "momentos" / "cartas"
    out.mkdir(exist_ok=True)
    for c in datos["cartas"]:
        componer(c, out / f"{c['clave']}.jpg")
    print(len(datos["cartas"]), "cartas")
