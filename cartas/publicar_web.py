"""Sube las cartas de cartas/web/ al bucket "cartas" de Supabase Storage.

Uso (con el Python del backend, que tiene httpx y dotenv):
  backend/venv/Scripts/python.exe cartas/publicar_web.py            -> solo las que faltan en el bucket
  backend/venv/Scripts/python.exe cartas/publicar_web.py navas ...  -> esas claves (aunque ya estén: se sustituyen)
  backend/venv/Scripts/python.exe cartas/publicar_web.py --todas    -> todas

Usa la clave secreta de backend/.env. Si se sustituye una imagen que ya estaba,
hay que subir VERSION en frontend/src/lib/cartas.ts para que nadie vea la de la caché.
"""

import os
import sys
from pathlib import Path

import httpx
from dotenv import load_dotenv

AQUI = Path(__file__).parent
load_dotenv(AQUI.parent / "backend" / ".env")
URL = os.environ["SUPABASE_URL"].rstrip("/")
CLAVE = os.environ["SUPABASE_SECRET_KEY"]
BUCKET = "cartas"
CABECERAS = {"Authorization": f"Bearer {CLAVE}", "apikey": CLAVE}


def en_el_bucket(cliente: httpx.Client) -> set[str]:
    nombres, desde = set(), 0
    while True:
        r = cliente.post(
            f"{URL}/storage/v1/object/list/{BUCKET}",
            json={"prefix": "", "limit": 1000, "offset": desde},
        )
        r.raise_for_status()
        pagina = [o["name"] for o in r.json()]
        nombres.update(pagina)
        if len(pagina) < 1000:
            return nombres
        desde += 1000


def main() -> None:
    args = sys.argv[1:]
    archivos = sorted((AQUI / "web").glob("*.webp"))
    with httpx.Client(headers=CABECERAS, timeout=60) as cliente:
        if "--todas" in args:
            subir = archivos
        elif args:
            subir = [a for a in archivos if a.stem in args]
            faltan = set(args) - {a.stem for a in subir}
            if faltan:
                sys.exit(f"No están en cartas/web: {', '.join(sorted(faltan))}")
        else:
            ya = en_el_bucket(cliente)
            subir = [a for a in archivos if a.name not in ya]
        for a in subir:
            r = cliente.post(
                f"{URL}/storage/v1/object/{BUCKET}/{a.name}",
                content=a.read_bytes(),
                headers={"Content-Type": "image/webp", "x-upsert": "true", "Cache-Control": "max-age=31536000"},
            )
            r.raise_for_status()
            print("subida", a.name)
    print(f"{len(subir)} imágenes subidas")


if __name__ == "__main__":
    main()
