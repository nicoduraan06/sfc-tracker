"""Pasa las cartas a WebP para la app: cartas/web/{clave}.webp (600x900, con el
fondo de alrededor transparente) y los dorsos.

Uso: python cartas/exportar_web.py
La carpeta web/ no se sube al repositorio (las fotos son de agencias): se sube
tal cual al bucket "cartas" de Supabase Storage.
"""
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

AQUI = Path(__file__).parent
SALIDA = AQUI / "web"
TAM = (600, 900)


def recortar(im: Image.Image) -> Image.Image:
    """Quita el fondo blanco de alrededor de la carta (se rellena desde las esquinas,
    así respeta las esquinas redondeadas y el escudo que sobresale) y la ajusta al borde."""
    rgb = im.convert("RGB")
    marca = (255, 0, 255)
    for esquina in ((0, 0), (rgb.width - 1, 0), (0, rgb.height - 1), (rgb.width - 1, rgb.height - 1)):
        if rgb.getpixel(esquina) != marca:
            ImageDraw.floodfill(rgb, esquina, marca, thresh=40)
    r, g, b = rgb.split()
    es_fondo = ImageChops.multiply(
        ImageChops.multiply(r.point(lambda v: 255 if v == 255 else 0), g.point(lambda v: 255 if v == 0 else 0)),
        b.point(lambda v: 255 if v == 255 else 0),
    )
    alfa = ImageChops.invert(es_fondo).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    salida = im.convert("RGBA")
    salida.putalpha(alfa)
    return salida.crop(alfa.getbbox())


def guardar(origen: Path, destino: Path):
    im = recortar(Image.open(origen)).resize(TAM, Image.LANCZOS)
    im.save(destino, "WEBP", quality=82, method=6)


def main():
    SALIDA.mkdir(exist_ok=True)
    n = 0
    for c in json.loads((AQUI / "simples.json").read_text(encoding="utf-8"))["cartas"]:
        guardar(AQUI / "simples" / "cartas" / f"{c['clave']}.jpg", SALIDA / f"{c['clave']}.webp")
        n += 1
    for c in json.loads((AQUI / "momentos.json").read_text(encoding="utf-8"))["cartas"]:
        guardar(AQUI / "momentos" / "cartas" / f"{c['clave']}.jpg", SALIDA / f"{c['clave']}.webp")
        n += 1
    guardar(AQUI / "marcos" / "normal-dorso.webp", SALIDA / "dorso-simple.webp")
    guardar(AQUI / "marcos" / "momento-dorso.webp", SALIDA / "dorso-momento.webp")
    # Dorso de las cartas de homenaje: el de momento en blanco y negro
    gris = AQUI / "momentos" / "dorso-homenaje.png"
    ImageOps.grayscale(Image.open(AQUI / "marcos" / "momento-dorso.webp").convert("RGB")).save(gris)
    guardar(gris, SALIDA / "dorso-homenaje.webp")
    peso = sum(f.stat().st_size for f in SALIDA.glob("*.webp")) / 1e6
    print(f"{n} cartas + 2 dorsos en {SALIDA} ({peso:.1f} MB)")


if __name__ == "__main__":
    main()
