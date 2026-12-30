"""Publica la app de Android (android/PISALO.apk).

  python publicar_app.py           sube el archivo para descargarlo desde la web
  python publicar_app.py --avisar  notifica a los móviles que tienen una versión anterior

Orden: subir, publicar la web con la misma "version" (frontend/src/lib/instalar.ts) y,
cuando esté en marcha, avisar. Así, al tocar el aviso, ya se puede actualizar.
"""

import re
import sys
from pathlib import Path

import httpx

from main import supabase
from sync_avisos import ONESIGNAL_API_KEY, ONESIGNAL_APP_ID, _liberar, _reservar

RAIZ = Path(__file__).parent.parent
WEB = "https://sfc-tracker.vercel.app"


def version_actual() -> int:
    app = int(re.search(r"versionCode = (\d+)", (RAIZ / "android/app/build.gradle.kts").read_text("utf-8"))[1])
    web = int(re.search(r"version: (\d+)", (RAIZ / "frontend/src/lib/instalar.ts").read_text("utf-8"))[1])
    if app != web:
        sys.exit(f"La app es la versión {app} y la web anuncia la {web}: tienen que ser iguales.")
    return app


def subir() -> None:
    if not any(b.name == "descargas" for b in supabase.storage.list_buckets()):
        supabase.storage.create_bucket("descargas", options={"public": True})
    supabase.storage.from_("descargas").upload(
        "PISALO.apk",
        (RAIZ / "android/PISALO.apk").read_bytes(),
        {"content-type": "application/vnd.android.package-archive", "cache-control": "60", "upsert": "true"},
    )
    print("Subida.")


def avisar(version: int) -> None:
    if "publicada: true" not in (RAIZ / "frontend/src/lib/instalar.ts").read_text("utf-8"):
        sys.exit("La descarga está apagada en la web (publicada: false).")
    filas = supabase.table("apps_android").select("movil").lt("version", version).execute().data
    clave = f"version-app:{version}"
    if not filas or not _reservar(clave):
        print("Nadie a quien avisar, o ya se avisó de esta versión.")
        return
    try:
        r = httpx.post(
            "https://api.onesignal.com/notifications",
            headers={"Authorization": f"Key {ONESIGNAL_API_KEY}"},
            json={
                "app_id": ONESIGNAL_APP_ID,
                "target_channel": "push",
                "include_subscription_ids": [f["movil"] for f in filas],
                "headings": {"en": "⬆️ Hay una versión nueva de PÍSALO"},
                "contents": {"en": "Toca aquí para actualizarla. No pierdes nada."},
                "url": f"{WEB}/?actualizar=1",
                "priority": 10,
            },
            timeout=20,
        )
        r.raise_for_status()
    except httpx.HTTPError:
        _liberar(clave)
        raise
    print(f"Avisados {len(filas)} móviles.", r.json().get("errors") or "")


if __name__ == "__main__":
    v = version_actual()
    avisar(v) if "--avisar" in sys.argv else subir()
