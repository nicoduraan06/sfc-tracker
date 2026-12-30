"""Cuánto tardó cada aviso en llegar a cada móvil. Solo lee: python ver_avisos.py [cuántos]

Cruza los últimos avisos de OneSignal con los recibos que apunta cada móvil.
"Sin recibo" es que no le ha llegado o que aún no ha abierto la app desde que
existen los recibos (30-12-2026).
En la app de Android puede faltar el recibo aunque el aviso haya llegado: pasó en
un Xiaomi bloqueado. Ahí solo vale mirar el móvil.
"""

import sys
from datetime import datetime, timezone

import httpx

from main import supabase
from sync_avisos import ONESIGNAL_API_KEY, ONESIGNAL_APP_ID

API = "https://api.onesignal.com"


def main(cuantos: int) -> None:
    with httpx.Client(headers={"Authorization": f"Key {ONESIGNAL_API_KEY}"}, timeout=20) as http:
        moviles = {}  # final de la dirección de avisos -> de quién es
        for u in supabase.table("usuarios").select("id, nombre").execute().data:
            r = http.get(f"{API}/apps/{ONESIGNAL_APP_ID}/users/by/external_id/{u['id']}")
            for s in r.json().get("subscriptions", []) if r.status_code == 200 else []:
                if s.get("token") and s.get("enabled"):
                    # Chrome y Safari firman el recibo con el token; la app de Android, con su id
                    moviles[s["token"][-16:]] = moviles[s["id"][-16:]] = f"{u['nombre']} ({s['type']})"
        avisos = http.get(
            f"{API}/notifications", params={"app_id": ONESIGNAL_APP_ID, "limit": cuantos}
        ).json()["notifications"]

    recibos = (
        supabase.table("recibos_avisos")
        .select("aviso, movil, llegado")
        .in_("aviso", [a["id"] for a in avisos])
        .execute()
        .data
    )
    for a in avisos:
        enviado = datetime.fromtimestamp(a["queued_at"], timezone.utc)
        aceptados = sum(p.get("successful", 0) for p in (a.get("platform_delivery_stats") or {}).values())
        suyos = [r for r in recibos if r["aviso"] == a["id"]]
        texto = (a.get("contents") or {}).get("es") or (a.get("contents") or {}).get("en")
        print(f"\n{enviado.astimezone():%d-%m %H:%M:%S}  {texto}")
        print(f"  prioridad {a.get('priority') or 'sin marcar'} · {len(suyos)} recibos de {aceptados} móviles")
        for r in sorted(suyos, key=lambda r: r["llegado"]):
            tarda = (datetime.fromisoformat(r["llegado"]) - enviado).total_seconds()
            print(f"  {moviles.get(r['movil'], 'móvil desconocido')}: {tarda:.0f} s")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 10)
