"""Pasa las cartas a WebP para la app: cartas/web/{clave}.webp (600x900) y los dorsos.

Uso: python cartas/exportar_web.py
La carpeta web/ no se sube al repositorio (las fotos son de agencias): se sube
tal cual al bucket "cartas" de Supabase Storage.
"""
import json
from pathlib import Path
from PIL import Image

AQUI = Path(__file__).parent
SALIDA = AQUI / "web"
TAM = (600, 900)


def guardar(origen: Path, destino: Path):
    im = Image.open(origen).convert("RGBA")
    im = im.resize(TAM, Image.LANCZOS)
    if im.getextrema()[3][0] == 255:
        im = im.convert("RGB")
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
    peso = sum(f.stat().st_size for f in SALIDA.glob("*.webp")) / 1e6
    print(f"{n} cartas + 2 dorsos en {SALIDA} ({peso:.1f} MB)")


if __name__ == "__main__":
    main()
