"""Envía las notificaciones push (OneSignal) que no tienen que ser al segundo:

  porra abierta, última llamada, puntos tras el partido, convocatoria,
  fichajes oficiales, lesiones nuevas, vueltas de lesionados, alguien entra en tu
  liga y fin de ronda.

Los del partido en directo (alineación, inicio, goles, expulsión y final) los
manda frontend/src/app/api/avisos-directo cada minuto.
Cada usuario elige qué grupos recibe (directo, porra, club) en la app.
Se ejecuta dentro de sync_all.py, cada 15 minutos.
Cada aviso se registra en la tabla `notificaciones_enviadas` para no repetirlo.

Prueba segura: con la variable AVISOS_SOLO_PARA=<nombre> solo se avisa a ese usuario.
"""

import os
import re
import sys
import unicodedata
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx

from clasificador import es_fiable
from main import get_temporada_id, supabase

ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475"  # público
ONESIGNAL_API_KEY = os.environ.get("ONESIGNAL_API_KEY")  # secreto
WEB = "https://sfc-tracker.vercel.app"
AMISTOSO = "Amistoso"
MADRID = ZoneInfo("Europe/Madrid")
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
FORMATO = "%Y-%m-%dT%H:%M:%SZ"
# Bajas que son enfermedades, no lesiones (otro icono)
ENFERMO = r"(?i)gripe|estómago|gastro|enfermedad|covid|apendicitis|cardíacos"


def _norm(texto: str) -> str:
    t = unicodedata.normalize("NFD", (texto or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def _inicio(p: dict) -> datetime:
    return datetime.fromisoformat(p["fecha"].replace("Z", "+00:00"))


def _equipos(p: dict) -> tuple[str, str]:
    return ("Sevilla FC", p["rival"]) if p["es_local"] else (p["rival"], "Sevilla FC")


def _marcador(p: dict) -> str:
    local, visitante = _equipos(p)
    if p["es_local"]:
        goles_local, goles_visitante = p["goles_sevilla"], p["goles_rival"]
    else:
        goles_local, goles_visitante = p["goles_rival"], p["goles_sevilla"]
    return f"{local} {goles_local}-{goles_visitante} {visitante}"


def _reservar(clave: str) -> bool:
    """Apunta el aviso como enviado. True solo la primera vez (entonces hay que enviarlo)."""
    res = (
        supabase.table("notificaciones_enviadas")
        .upsert({"clave": clave}, on_conflict="clave", ignore_duplicates=True)
        .execute()
    )
    return bool(res.data)


def _liberar(clave: str) -> None:
    supabase.table("notificaciones_enviadas").delete().eq("clave", clave).execute()


def _enviar(titulo: str, texto: str, url: str, destinatarios: list[str]) -> str:
    """Devuelve 'ok', 'definitivo' (rechazado, no reintentar) o 'reintentar'."""
    if not destinatarios:
        return "ok"
    try:
        r = httpx.post(
            "https://api.onesignal.com/notifications",
            headers={"Authorization": f"Key {ONESIGNAL_API_KEY}"},
            json={
                "app_id": ONESIGNAL_APP_ID,
                "target_channel": "push",
                "include_aliases": {"external_id": destinatarios},
                "headings": {"en": titulo, "es": titulo},
                "contents": {"en": texto, "es": texto},
                "url": url,
            },
            timeout=20,
        )
    except httpx.HTTPError as e:
        print("  push: error de red:", e)
        return "reintentar"

    if r.status_code >= 500:
        print("  push: fallo de OneSignal:", r.status_code, r.text)
        return "reintentar"
    if r.status_code >= 400:
        print("  push rechazado:", r.status_code, r.text)
        return "definitivo"
    print(f"  push enviado: {titulo} -> {len(destinatarios)} usuario(s)", r.text[:200])
    return "ok"


def _avisar(clave: str, grupos: list[tuple[str, str, str, list[str]]]) -> int:
    if not _reservar(clave):
        return 0
    resultados = [_enviar(*g) for g in grupos]
    if resultados and all(r == "reintentar" for r in resultados):
        _liberar(clave)  # fallo temporal: se volverá a intentar en la próxima ejecución
        return 0
    return 1


def _aviso_ultima_llamada(p, minutos, sin_porra) -> int:
    local, visitante = _equipos(p)
    cuando = "en 1 hora" if minutos >= 55 else f"en {round(minutos)} minutos"
    return _avisar(
        f"partido_1h:{p['id']}",
        [
            (
                "⏰ ¡Última llamada!",
                f"{local} - {visitante} empieza {cuando} y aún no has hecho tu porra.",
                f"{WEB}/porra",
                sin_porra,
            )
        ],
    )


def _aviso_porra_abierta(p, inicio, sin_porra) -> int:
    local, visitante = _equipos(p)
    madrid = inicio.astimezone(MADRID)
    cuando = f"el {DIAS[madrid.weekday()]} a las {madrid:%H:%M}"
    return _avisar(
        f"porra_abierta:{p['id']}",
        [
            (
                "📅 Porra abierta",
                f"Ya puedes hacer tu porra del {local} - {visitante} ({cuando}).",
                f"{WEB}/porra",
                sin_porra,
            )
        ],
    )


def _aviso_puntos(p, porras, porra_ok) -> int:
    """Tras el partido, los puntos que ha sumado cada uno (el marcador final ya lo
    manda al momento el aviso en directo)."""
    marcador = _marcador(p)
    por_puntos: dict[tuple[int, bool], list[str]] = {}
    for x in porras:
        if x["usuario_id"] in porra_ok:
            clave = (x["puntos_obtenidos"] or 0, bool(x.get("exacto")))
            por_puntos.setdefault(clave, []).append(x["usuario_id"])
    grupos = []
    for (puntos, exacto), ids in por_puntos.items():
        titulo = f"🎯 ¡Resultado exacto! +{puntos}" if exacto else f"🎯 Porra: +{puntos}"
        texto = (
            f"{marcador}. Has sumado {puntos} {'punto' if puntos == 1 else 'puntos'} en tus ligas."
            if puntos
            else f"{marcador}. Esta vez no has sumado en la porra."
        )
        grupos.append((titulo, texto, f"{WEB}/ligas", ids))
    return _avisar(f"resultado:{p['id']}", grupos)


def _avisos_fichajes(ahora, club_ok) -> int:
    """Fichajes oficiales (solo los confirmados, nunca rumores)."""
    noticias = (
        supabase.table("noticias")
        .select("id, titulo, url, fuente")
        .eq("tipo", "fichaje")
        .gte("fecha", (ahora - timedelta(hours=12)).strftime(FORMATO))
        .execute()
        .data
    )
    return sum(
        _avisar(f"fichaje:{n['id']}", [("✍️ Oficial", n["titulo"], n["url"], club_ok)])
        for n in noticias
        if es_fiable(n.get("fuente"))  # nunca un "oficial" de un blog
    )


def _avisos_lesiones(ahora, club_ok) -> int:
    """Bajas nuevas: las que cuenta el club en sus partes y las que registra
    Transfermarkt (se sincroniza cada mañana)."""
    bajas = (
        supabase.table("lesiones")
        .select("jugador_id, motivo, desde, fecha_estimada_vuelta, jugadores(nombre)")
        .eq("activa", True)
        .eq("tipo", "lesion")
        .gte("desde", (ahora - timedelta(days=3)).date().isoformat())
        .execute()
        .data
    )
    enviados = 0
    for b in bajas:
        j = b.get("jugadores") or {}
        # Si ya se avisó de su baja estos días (la contó el club y ahora la
        # registra Transfermarkt con otra fecha), no se repite
        ya = (
            supabase.table("notificaciones_enviadas")
            .select("clave")
            .like("clave", f"lesion:{b['jugador_id']}:%")
            .gte("enviada_en", (ahora - timedelta(days=7)).strftime(FORMATO))
            .execute()
            .data
        )
        if any(x["clave"] != f"lesion:{b['jugador_id']}:{b['desde']}" for x in ya):
            continue
        vuelta = ""
        if b.get("fecha_estimada_vuelta"):
            f = datetime.fromisoformat(b["fecha_estimada_vuelta"])
            vuelta = f". Vuelta prevista: {f.day}/{f.month}"
        enviados += _avisar(
            f"lesion:{b['jugador_id']}:{b['desde']}",
            [
                (
                    f"{'🤒' if re.search(ENFERMO, b['motivo'] or '') else '🩹'} {j.get('nombre', 'Lesión')}",
                    f"{b['motivo']}{vuelta}",
                    f"{WEB}/plantilla/{b['jugador_id']}",
                    club_ok,
                )
            ],
        )
    return enviados


def _avisos_vueltas(ahora, club_ok) -> int:
    """Un lesionado vuelve a entrenar con el grupo o recibe el alta."""
    filas = (
        supabase.table("seguimiento_lesiones")
        .select("jugador_id, desde, estado, jugadores(nombre)")
        .in_("estado", ["grupo", "alta"])
        .gte("actualizado", (ahora - timedelta(days=2)).strftime(FORMATO))
        .execute()
        .data
    )
    enviados = 0
    for s in filas:
        nombre = (s.get("jugadores") or {}).get("nombre", "Un jugador")
        if s["estado"] == "grupo":
            titulo, texto = f"💪 {nombre}", "Ya entrena con el grupo: su vuelta está cerca."
        else:
            titulo, texto = f"✅ {nombre}", "Recibe el alta: vuelve a estar disponible."
        enviados += _avisar(
            f"vuelta:{s['jugador_id']}:{s.get('desde')}:{s['estado']}",
            [(titulo, texto, f"{WEB}/plantilla/{s['jugador_id']}", club_ok)],
        )
    return enviados


def _avisos_ligas(ahora, porra_ok, nombres) -> int:
    """Alguien nuevo entra en una de tus ligas."""
    nuevos = (
        supabase.table("liga_miembros")
        .select("liga_id, usuario_id, ligas(nombre)")
        .gte("unido_en", (ahora - timedelta(hours=2)).strftime(FORMATO))
        .execute()
        .data
    )
    enviados = 0
    for m in nuevos:
        otros = [
            x["usuario_id"]
            for x in supabase.table("liga_miembros")
            .select("usuario_id")
            .eq("liga_id", m["liga_id"])
            .execute()
            .data
            if x["usuario_id"] != m["usuario_id"] and x["usuario_id"] in porra_ok
        ]
        liga = (m.get("ligas") or {}).get("nombre", "tu liga")
        quien = nombres.get(m["usuario_id"], "Alguien")
        enviados += _avisar(
            f"union:{m['liga_id']}:{m['usuario_id']}",
            [("👋 Nuevo rival", f"{quien} se ha unido a {liga}.", f"{WEB}/ligas/{m['liga_id']}", otros)],
        )
    return enviados


def _avisos_rondas(ahora, porra_ok) -> int:
    """Al cerrarse una ronda: tu puesto final en cada una de tus ligas."""
    rondas = (
        supabase.table("rondas")
        .select("id, numero")
        .gte("fin", (ahora - timedelta(days=1)).strftime(FORMATO))
        .execute()
        .data
    )
    enviados = 0
    for r in rondas:
        filas = (
            supabase.table("ronda_resultados")
            .select("usuario_id, posicion, puntos, ligas(nombre)")
            .eq("ronda_id", r["id"])
            .execute()
            .data
        )
        por_usuario: dict[str, list[dict]] = {}
        for f in filas:
            por_usuario.setdefault(f["usuario_id"], []).append(f)
        # Bilardines ganados en esta ronda, para decirlo en el aviso
        premios: dict[str, int] = {}
        for m in (
            supabase.table("movimientos")
            .select("usuario_id, cantidad")
            .like("clave", f"ronda:{r['id']}:%")
            .execute()
            .data
        ):
            premios[m["usuario_id"]] = premios.get(m["usuario_id"], 0) + m["cantidad"]
        for usuario, suyas in por_usuario.items():
            if usuario not in porra_ok:
                continue
            medalla = {1: "🥇", 2: "🥈", 3: "🥉"}
            texto = " · ".join(
                f"{medalla.get(f['posicion'], '')}{f['posicion']}º en {(f.get('ligas') or {}).get('nombre', 'tu liga')}"
                for f in sorted(suyas, key=lambda x: x["posicion"])
            )
            if premios.get(usuario):
                texto += f". Ganas {premios[usuario]} Bilardines 🪙"
            enviados += _avisar(
                f"ronda:{r['id']}:{usuario}",
                [(f"🏆 Fin de la ronda {r['numero']}", f"{texto}. ¡Empieza la siguiente, todos a 0!", f"{WEB}/porra", [usuario])],
            )
    return enviados


COMPETICION_CORTA = {
    "esp.copa_del_rey": "Copa",
    "esp.super_cup": "Supercopa",
    "uefa.champions": "Champions",
    "uefa.europa": "Europa League",
    "uefa.europa.conf": "Conference",
    "uefa.super_cup": "Supercopa de Europa",
}
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]


def _cuando(inicio: datetime) -> str:
    """"jueves 15 de enero a las 21:30" (hora de Madrid)."""
    from zoneinfo import ZoneInfo

    h = inicio.astimezone(ZoneInfo("Europe/Madrid"))
    return f"{DIAS[h.weekday()]} {h.day} de {MESES[h.month - 1]} a las {h:%H:%M}"


def _avisos_cuadros(directo_ok) -> int:
    """Próximo rival en Copa o Europa, cuando ESPN ya tiene el cruce (si el club
    lo publicó antes, ya lo avisó api/avisos-directo con la misma clave)."""
    enviados = 0
    cuadros = supabase.table("cuadros").select("slug, competicion, datos").eq("temporada_id", get_temporada_id()).execute().data
    for c in cuadros:
        s = c["datos"]["sevilla"]
        if s["estado"] != "vivo" or not s.get("rival") or not s.get("proximo"):
            continue
        p = s["proximo"]
        if p["estado"] != "programado":
            continue
        corta = COMPETICION_CORTA.get(c["slug"], c["competicion"])
        en_casa = p["local"] == "243"
        inicio = datetime.fromisoformat(p["fecha"].replace("Z", "+00:00")) if p.get("fecha") else None
        con_hora = inicio and not (inicio.hour == 0 and inicio.minute == 0)
        texto = f"{s['ronda']} de {c['competicion']} · {'en casa' if en_casa else 'fuera'}."
        texto += f" {_cuando(inicio).capitalize()}." if con_hora else " Te avisamos cuando haya fecha y hora."
        enviados += _avisar(
            f"rival:{c['slug']}:{s['ronda']}",
            [(f"🎲 Próximo rival de {corta}: {s['rival']['corto']}", texto, f"{WEB}/competicion/{c['slug']}", directo_ok)],
        )
    return enviados


def _avisos_fechas(ahora, directo_ok) -> int:
    """Día y hora de los partidos de Copa y Europa en cuanto se fijan (y si cambian)."""
    enviados = 0
    partidos = (
        supabase.table("partidos")
        .select("id, rival, fecha, competicion, es_local, ronda")
        .eq("temporada_id", get_temporada_id())
        .eq("estado", "programado")
        .not_.in_("competicion", ["Primera Division", AMISTOSO])
        .gte("fecha", ahora.strftime(FORMATO))
        .execute()
        .data
    )
    for p in partidos:
        inicio = _inicio(p)
        if inicio.hour == 0 and inicio.minute == 0:
            continue  # hora aún sin fijar
        local, visitante = _equipos(p)
        cambio = (
            supabase.table("notificaciones_enviadas").select("clave").like("clave", f"fecha:{p['id']}:%").execute().data
        )
        titulo = "🕒 Cambio de horario" if cambio else "📅 Ya hay fecha y hora"
        ronda = f" ({p['ronda']})" if p.get("ronda") else ""
        enviados += _avisar(
            f"fecha:{p['id']}:{p['fecha']}",
            [(titulo, f"{local} - {visitante}{ronda}: {_cuando(inicio)}.", f"{WEB}/partido/{p['id']}", directo_ok)],
        )
    return enviados


def sync_avisos() -> dict:
    if not ONESIGNAL_API_KEY:
        return {"avisos": "sin ONESIGNAL_API_KEY: no se envía nada"}

    usuarios = (
        supabase.table("usuarios")
        .select("id, nombre, avisos_directo, avisos_porra, avisos_club")
        .execute()
        .data
    )
    solo = os.environ.get("AVISOS_SOLO_PARA")
    if solo:
        usuarios = [u for u in usuarios if u["nombre"] == solo]
    if not usuarios:
        return {"avisos_enviados": 0}

    nombres = {u["id"]: u["nombre"] for u in usuarios}
    # Quién quiere cada grupo de avisos (se eligen en la app, en la porra)
    porra_ok = [u["id"] for u in usuarios if u.get("avisos_porra", True)]
    directo_ok = [u["id"] for u in usuarios if u.get("avisos_directo", True)]
    club_ok = [u["id"] for u in usuarios if u.get("avisos_club", True)]

    ahora = datetime.now(timezone.utc)
    partidos = (
        supabase.table("partidos")
        .select("id, rival, fecha, competicion, es_local, estado, goles_sevilla, goles_rival")
        .eq("temporada_id", get_temporada_id())
        .gte("fecha", (ahora - timedelta(hours=12)).strftime(FORMATO))
        .lte("fecha", (ahora + timedelta(days=4)).strftime(FORMATO))
        .order("fecha")
        .execute()
        .data
    )

    # Solo el siguiente partido tiene porra abierta (ver sql/003)
    abierta = supabase.rpc("partido_porra_abierta").execute().data

    enviados = 0
    for p in partidos:
        inicio = _inicio(p)
        minutos = (inicio - ahora).total_seconds() / 60
        # La API manda 00:00 UTC cuando la liga aún no ha fijado la hora
        hora_confirmada = not (inicio.hour == 0 and inicio.minute == 0)
        if p.get("competicion") == AMISTOSO:
            continue  # sin porra; el directo lo avisa api/avisos-directo

        porras = (
            supabase.table("porras")
            .select("usuario_id, puntos_obtenidos, exacto")
            .eq("partido_id", p["id"])
            .execute()
            .data
        )
        con_porra = {x["usuario_id"] for x in porras}
        sin_porra = [u for u in porra_ok if u not in con_porra]

        if p["id"] == abierta and minutos > 60:
            enviados += _aviso_porra_abierta(p, inicio, sin_porra)
        elif p["estado"] == "programado" and hora_confirmada and 0 < minutos <= 60 and p["id"] == abierta:
            enviados += _aviso_ultima_llamada(p, minutos, sin_porra)
        elif (
            p["estado"] == "finalizado"
            and minutos <= 0
            and p["goles_sevilla"] is not None
            and p["goles_rival"] is not None
        ):
            enviados += _aviso_puntos(p, porras, set(porra_ok))

    enviados += _avisos_fichajes(ahora, club_ok)
    enviados += _avisos_lesiones(ahora, club_ok)
    try:
        enviados += _avisos_vueltas(ahora, club_ok)
    except Exception as e:  # noqa: BLE001 - sin la tabla de seguimiento (SQL 022) se sigue igual
        print("Avisos de vuelta:", e)
    enviados += _avisos_ligas(ahora, porra_ok, nombres)
    enviados += _avisos_rondas(ahora, porra_ok)
    enviados += _avisos_cuadros(directo_ok)
    enviados += _avisos_fechas(ahora, directo_ok)

    return {"avisos_enviados": enviados}


if __name__ == "__main__":
    # Sin argumentos: ejecuta los avisos. Con un nombre de usuario: te manda una prueba.
    if len(sys.argv) < 2:
        print(sync_avisos())
    else:
        filas = (
            supabase.table("usuarios").select("id").eq("nombre", sys.argv[1]).execute().data
        )
        print(
            _enviar(
                "🔔 Prueba desde el backend",
                "Si ves esto, los avisos automáticos funcionan.",
                WEB,
                [f["id"] for f in filas],
            )
        )
