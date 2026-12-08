"""Compone la carta normal (común/rara) sobre el marco marcos/normal-frente.png.

componer(recorte_png, nombre, linea2, dorsal, salida)
El recorte es el jugador sin fondo (RGBA). Se escala para llenar el ancho del
hueco de la foto y se apoya abajo, como la carta de Navas.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = Path(__file__).parent
MARCO = Image.open(AQUI / "marcos" / "normal-frente.png").convert("RGBA")
W, H = MARCO.size
HX0, HY0, HX1, HY1 = 64, 60, 960, 1326          # hueco de la foto
FUENTE = "C:/Windows/Fonts/bahnschrift.ttf"
ROJO = (200, 16, 46)

def fuente(tam, peso=700):
    f = ImageFont.truetype(FUENTE, tam)
    try:
        f.set_variation_by_axes([peso, 100])
    except Exception:
        pass
    return f

def fondo():
    """Gris claro con un brillo suave arriba."""
    g = Image.new("RGB", (W, H), (226, 226, 224))
    luz = Image.new("L", (W, H), 0)
    ImageDraw.Draw(luz).ellipse((W * .1, -H * .15, W * .9, H * .55), fill=255)
    luz = luz.filter(ImageFilter.GaussianBlur(160))
    return Image.composite(Image.new("RGB", (W, H), (250, 250, 248)), g, luz).convert("RGBA")

def ajustar(texto, ancho, tam, peso=700):
    while tam > 20:
        f = fuente(tam, peso)
        if f.getlength(texto) <= ancho:
            return f
        tam -= 2
    return fuente(tam, peso)

def componer(recorte, nombre, linea2, dorsal, salida, alto_max=1.0):
    carta = fondo()
    jug = Image.open(recorte).convert("RGBA")
    jug = jug.crop(jug.getbbox())
    hw, hh = HX1 - HX0, HY1 - HY0
    esc = hw / jug.width
    if jug.height * esc > hh * alto_max:
        esc = hh * alto_max / jug.height
    jug = jug.resize((round(jug.width * esc), round(jug.height * esc)), Image.LANCZOS)
    x = HX0 + (hw - jug.width) // 2
    y = HY1 - jug.height + 20
    sombra = Image.new("RGBA", carta.size, (0, 0, 0, 0))
    sombra.paste((0, 0, 0, 90), (x + 10, y + 16), jug.getchannel("A"))
    carta.alpha_composite(sombra.filter(ImageFilter.GaussianBlur(14)))
    carta.alpha_composite(jug, (x, y))

    if dorsal:
        capa = Image.new("RGBA", carta.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(capa)
        f = fuente(190, 700)
        t = str(dorsal)
        cx, cy = 845, 165
        d.text((cx + 6, cy + 8), t, font=f, anchor="mm", fill=(0, 0, 0, 70), stroke_width=12, stroke_fill=(0, 0, 0, 70))
        capa = capa.filter(ImageFilter.GaussianBlur(6))
        d = ImageDraw.Draw(capa)
        d.text((cx, cy), t, font=f, anchor="mm", fill=ROJO, stroke_width=12, stroke_fill="white")
        carta.alpha_composite(capa)

    carta.alpha_composite(MARCO)
    d = ImageDraw.Draw(carta)
    d.text((512, 1383), nombre.upper(), font=ajustar(nombre.upper(), 760, 62), anchor="mm", fill=ROJO)
    d.text((512, 1428), linea2, font=ajustar(linea2, 760, 30, 400), anchor="mm", fill=(85, 85, 85))
    carta.convert("RGB").save(salida, quality=92)

if __name__ == "__main__":
    import sys
    componer(*sys.argv[1:5], sys.argv[5])


def componer_foto(foto, nombre, linea2, dorsal, salida, foco=(0.5, 0.3), zoom=1.0, caja=None):
    """Carta normal con la foto entera (con su fondo) llenando el hueco.

    foco: punto de la foto que queda en el centro del encuadre (0-1).
    zoom: >1 recorta más cerca del jugador.
    """
    from PIL import ImageEnhance
    carta = Image.new("RGBA", (W, H), (255, 255, 255, 255))
    im = Image.open(foto).convert("RGB")
    hw, hh = HX1 - HX0, HY1 - HY0
    ar = hw / hh
    if caja:
        # encuadre automático: jugador centrado, ocupando ~85 % del alto y con aire sobre la cabeza
        alto_j = (caja["bot"] - caja["top"]) * im.height
        ch = min(im.height, im.width / ar, max(alto_j / 0.85, 560 / ar))
        cw = ch * ar
        cx = min(max(caja["cx"] * im.width, cw / 2), im.width - cw / 2)
        arriba = caja["top"] * im.height - ch * 0.07
        cy = min(max(arriba + ch / 2, ch / 2), im.height - ch / 2)
    else:
        cw = min(im.width, im.height * ar) / zoom
        ch = cw / ar
        cx = min(max(foco[0] * im.width, cw / 2), im.width - cw / 2)
        cy = min(max(foco[1] * im.height, ch / 2), im.height - ch / 2)
    im = im.crop((round(cx - cw / 2), round(cy - ch / 2), round(cx + cw / 2), round(cy + ch / 2)))
    escala = hw / im.width
    im = im.resize((hw, hh), Image.LANCZOS)
    if escala > 1.3:   # fotos pequeñas: un poco de nitidez tras ampliarlas
        im = im.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
    carta.paste(im, (HX0, HY0))
    if dorsal:
        capa = Image.new("RGBA", carta.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(capa)
        f = fuente(190, 700)
        cx2, cy2 = 845, 165
        d.text((cx2 + 6, cy2 + 8), str(dorsal), font=f, anchor="mm", fill=(0, 0, 0, 110), stroke_width=12, stroke_fill=(0, 0, 0, 110))
        capa = capa.filter(ImageFilter.GaussianBlur(6))
        d = ImageDraw.Draw(capa)
        d.text((cx2, cy2), str(dorsal), font=f, anchor="mm", fill=ROJO, stroke_width=12, stroke_fill="white")
        carta.alpha_composite(capa)
    carta.alpha_composite(MARCO)
    d = ImageDraw.Draw(carta)
    d.text((512, 1383), nombre.upper(), font=ajustar(nombre.upper(), 760, 62), anchor="mm", fill=ROJO)
    d.text((512, 1428), linea2, font=ajustar(linea2, 760, 30, 400), anchor="mm", fill=(85, 85, 85))
    carta.convert("RGB").save(salida, quality=92)
    return escala
