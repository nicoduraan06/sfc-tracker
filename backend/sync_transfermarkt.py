"""Plantilla completa del Sevilla desde Transfermarkt (una vez al día).

Usa la librería abierta transfermarkt-api (https://github.com/felipeall/transfermarkt-api),
que lee Transfermarkt directamente. Su servidor público de pruebas
(transfermarkt-api.fly.dev), que se cae a menudo, queda de reserva por si
Transfermarkt bloquea la petición. Con ~26 jugadores y 6 consultas por jugador va
en su propio flujo y no en la sincronización de cada 30 minutos.

Por cada jugador guarda: foto, dorsal, posición, ficha personal, valor de
mercado (y su historial), trayectoria, estadísticas de la temporada por
competición y bajas actuales (lesiones y sanciones).
"""

import asyncio
import re
import time
import unicodedata
from datetime import date, timedelta

import httpx
from transfermarkt_api import NotFound, Transfermarkt, TransfermarktError

from main import get_temporada_id, supabase
from sync_lesiones import sigue_de_baja

TM_RESERVA = "https://transfermarkt-api.fly.dev"
TM_SEVILLA_ID = "368"
TEMPORADA_TM = "2026"  # año de inicio de la temporada, como lo usa Transfermarkt
PAUSA = 0.5  # segundos entre peticiones, para no molestar a Transfermarkt
PAUSA_RESERVA = 1.6  # el servidor de reserva admite 2 cada 3 segundos

# Posición detallada de Transfermarkt -> grupo que usa la web
GRUPOS = {
    "Goalkeeper": "Goalkeeper",
    "Centre-Back": "Defence",
    "Left-Back": "Defence",
    "Right-Back": "Defence",
    "Defensive Midfield": "Midfield",
    "Central Midfield": "Midfield",
    "Attacking Midfield": "Midfield",
    "Left Midfield": "Midfield",
    "Right Midfield": "Midfield",
    "Left Winger": "Offence",
    "Right Winger": "Offence",
    "Second Striker": "Offence",
    "Centre-Forward": "Offence",
}

LESIONES = {
    "muscle injury": "Lesión muscular",
    "hamstring injury": "Lesión en los isquiotibiales",
    "thigh muscle strain": "Distensión en el muslo",
    "thigh problems": "Molestias en el muslo",
    "calf injury": "Lesión en el gemelo",
    "calf problems": "Molestias en el gemelo",
    "knee injury": "Lesión de rodilla",
    "knee problems": "Molestias en la rodilla",
    "cruciate ligament tear": "Rotura del ligamento cruzado",
    "torn cruciate ligament": "Rotura del ligamento cruzado",
    "meniscus injury": "Lesión de menisco",
    "ankle injury": "Lesión de tobillo",
    "sprained ankle": "Esguince de tobillo",
    "ankle sprain": "Esguince de tobillo",
    "foot injury": "Lesión en el pie",
    "groin injury": "Lesión en el pubis",
    "adductor injury": "Lesión en el aductor",
    "back injury": "Lesión de espalda",
    "hip injury": "Lesión de cadera",
    "shoulder injury": "Lesión de hombro",
    "head injury": "Golpe en la cabeza",
    "concussion": "Conmoción",
    "illness": "Enfermedad",
    "ill": "Enfermo",
    "flu": "Gripe",
    "fitness": "Falta de forma",
    "knock": "Golpe",
    "bruise": "Contusión",
    "tibia and fibula fracture": "Fractura de tibia y peroné",
    "metatarsal fracture": "Fractura de metatarsiano",
    "broken leg": "Fractura en la pierna",
    "achilles tendon rupture": "Rotura del tendón de Aquiles",
    "unknown injury": "Lesión",
    "acromioclavicular joint dislocation": "Luxación acromioclavicular",
    "shoulder dislocation": "Luxación de hombro",
    "dislocated shoulder": "Luxación de hombro",
    "inflammation of the knee": "Inflamación de rodilla",
    "partial tear of the cruciate ligament": "Rotura parcial del ligamento cruzado",
    "torn muscle fibre": "Rotura de fibras",
    "muscle fibre tear": "Rotura de fibras",
    "torn muscle bundle": "Rotura de fibras",
    "strain": "Distensión",
    "muscle fatigue": "Fatiga muscular",
    "ankle problems": "Molestias en el tobillo",
    "back problems": "Molestias en la espalda",
    "rest": "Descanso",
    "cold": "Resfriado",
}

SANCIONES = {
    "yellow card suspension": "Sancionado por acumulación de amarillas",
    "red card suspension": "Sancionado por roja",
    "suspension": "Sancionado",
}

# Días seguidos sin datos a partir de los que una caída de la API sí es un fallo
DIAS_CAIDA = 7

cliente = httpx.Client(headers={"User-Agent": "PISALO/1.0 (uso personal)"}, timeout=60)


async def _directo(ruta: str) -> dict:
    """«/players/123/injuries» -> player_injuries("123")"""
    que, a, b = ruta.strip("/").split("/", 2)
    async with Transfermarkt(timeout=30) as api:
        metodo = api.search_clubs(b) if a == "search" else getattr(api, f"{que.removesuffix('s')}_{b}")(a)
        return (await metodo).model_dump(mode="json", by_alias=True)


def tm(ruta: str) -> dict:
    time.sleep(PAUSA)
    try:
        return asyncio.run(_directo(ruta))
    except NotFound:
        raise
    except TransfermarktError as error:
        print(f"Transfermarkt directo: {error!r}. Se prueba el servidor de reserva")
    for intento in range(4):
        time.sleep(PAUSA_RESERVA * (intento + 1))
        r = cliente.get(f"{TM_RESERVA}{ruta}")
        if r.status_code == 429:
            continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError(f"Transfermarkt sigue limitando las peticiones: {ruta}")


def normalizar(nombre: str) -> str:
    sin_tildes = unicodedata.normalize("NFKD", nombre).encode("ascii", "ignore").decode()
    return " ".join(sin_tildes.lower().replace("-", " ").split())


def _coincide(nombre_tm: str, nombre_bd: str) -> bool:
    """Empareja nombres de Transfermarkt con los que ya había (football-data)."""
    a, b = normalizar(nombre_tm), normalizar(nombre_bd)
    if a == b:
        return True
    pa, pb = set(a.split()), set(b.split())
    # "Peque Fernández" ~ "Peque", "Nico Guillén" ~ "Nicolás Guillén"...
    return bool(pa & pb) and (a.split()[-1] == b.split()[-1] or a.split()[0] == b.split()[0])


# Para las lesiones que no están en LESIONES: se traduce por piezas (qué tiene y
# dónde). El orden importa: gana la primera que aparece.
QUE_TIENE = [
    (r"rupture|torn|tear", "Rotura"),
    (r"fractur|broken", "Fractura"),
    (r"dislocat", "Luxación"),
    (r"sprain", "Esguince"),
    (r"strain|stretch|pulled", "Distensión"),
    (r"inflammation|tendinitis|tendonitis|bursitis", "Inflamación"),
    (r"bruis|contusion|knock|dead leg", "Contusión"),
    (r"surgery|operation", "Operación"),
    (r"problem|pain|discomfort|fatigue|irritation|tight", "Molestias"),
]
DONDE = [
    (r"syndesmo", "de la sindesmosis"),
    (r"cruciate", "del ligamento cruzado"),
    (r"(collateral|medial|inner|lateral|outer).*ligament", "del ligamento lateral"),
    (r"ligament", "de ligamentos"),
    (r"achilles", "en el tendón de Aquiles"),
    (r"patella", "en la rótula"),
    (r"menisc", "de menisco"),
    (r"hip flexor", "en el flexor de la cadera"),
    (r"hamstring|biceps femoris", "en los isquiotibiales"),
    (r"quadriceps|rectus femoris", "en el cuádriceps"),
    (r"thigh", "en el muslo"),
    (r"calf|soleus", "en el gemelo"),
    (r"adductor", "en el aductor"),
    (r"groin|pubi", "en el pubis"),
    (r"abdom|oblique", "en el abdomen"),
    (r"knee", "en la rodilla"),
    (r"ankle", "en el tobillo"),
    (r"metatars", "en el metatarso"),
    (r"toe", "en el dedo del pie"),
    (r"foot|heel|plantar", "en el pie"),
    (r"tibia|shin", "en la tibia"),
    (r"fibula", "en el peroné"),
    (r"\bleg\b", "en la pierna"),
    (r"hip\b", "en la cadera"),
    (r"lumbar|back|spine|disc\b", "en la espalda"),
    (r"\brib", "en las costillas"),
    (r"shoulder", "en el hombro"),
    (r"collarbone|clavicle", "en la clavícula"),
    (r"elbow", "en el codo"),
    (r"wrist", "en la muñeca"),
    (r"finger|thumb", "en el dedo de la mano"),
    (r"hand\b", "en la mano"),
    (r"\barm\b", "en el brazo"),
    (r"nose|nasal", "en la nariz"),
    (r"jaw", "en la mandíbula"),
    (r"cheek|facial|face", "en la cara"),
    (r"\beye", "en el ojo"),
    (r"head|skull", "en la cabeza"),
    (r"neck|cervical", "en el cuello"),
    (r"muscle fib", "de fibras"),
    (r"muscular|muscle", "muscular"),
]
ENFERMEDADES = [
    (r"corona|covid", "Covid-19"),
    (r"flu\b|influenza", "Gripe"),
    (r"gastro", "Gastroenteritis"),
    (r"stomach", "Problemas de estómago"),
    (r"heart|cardiac", "Problemas cardíacos"),
    (r"appendi", "Apendicitis"),
    (r"virus|viral|infection|fever|ill|sick", "Enfermedad"),
]


def traducir_lesion(texto: str) -> str:
    """El motivo de la baja, siempre en español: nunca se deja el texto en inglés.
    Lo que no se reconoce se queda en "Lesión"."""
    t = " ".join((texto or "").strip().lower().split())
    if t in LESIONES:
        return LESIONES[t]
    donde = next((es for patron, es in DONDE if re.search(patron, t)), "")
    que = next((es for patron, es in QUE_TIENE if re.search(patron, t)), "")
    if not donde:
        # Sin parte del cuerpo puede ser una enfermedad ("stomach problems")
        enfermedad = next((es for patron, es in ENFERMEDADES if re.search(patron, t)), None)
        if enfermedad or not que:
            return enfermedad or "Lesión"
    que = que or "Lesión"
    if donde == "muscular" and que == "Molestias":
        return "Molestias musculares"
    # "torn thigh muscle": lo roto es el músculo, no el muslo
    if donde.startswith("en ") and que == "Rotura" and "achilles" not in t:
        return f"Rotura muscular {donde}"
    return f"{que} {donde}".strip()


def _activa(desde: str | None, hasta: str | None, hoy: str) -> bool:
    return (not desde or desde <= hoy) and (not hasta or hasta >= hoy)


def bajas_que_sobran(guardadas: list[dict], nuevas: list[dict], fallidos: set[str], altas: set[tuple], hoy: str) -> list[str]:
    """Ids de las bajas guardadas que hay que quitar al llegar las nuevas."""
    lesionados = {b["jugador_id"] for b in nuevas if b["tipo"] == "lesion"}
    return [
        b["id"]
        for b in guardadas
        if b["jugador_id"] not in fallidos
        and (
            not b["activa"]
            or b["tipo"] != "lesion"
            or b["jugador_id"] in lesionados
            or not sigue_de_baja(b, altas, hoy)
        )
    ]


def caida_pasajera(error: Exception, actualizados: list[str | None], hoy: str) -> bool:
    """La API está caída y los datos aún son recientes: no hace falta que la tarea
    falle (GitHub manda un correo por cada fallo). Un 4xx no es una caída."""
    if isinstance(error, httpx.HTTPStatusError) and error.response.status_code < 500:
        return False
    ultima = max((a[:10] for a in actualizados if a), default="")
    return ultima >= (date.fromisoformat(hoy) - timedelta(days=DIAS_CAIDA)).isoformat()


# Días que manda lo que ha anunciado el club (tabla fichajes) sobre lo que diga
# Transfermarkt, que tarda en apuntar los traspasos
DIAS_FICHAJE = 21
ESPN_PLANTILLA = "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/teams/243/roster"


def movimientos_recientes(filas: list[dict]) -> tuple[set[str], set[str]]:
    """(llegados, idos) según lo último que ha anunciado el club de cada jugador."""
    ultimo = {f["jugador_id"]: f["tipo"] for f in sorted(filas, key=lambda f: f["fecha"]) if f["tipo"] != "renovacion"}
    llegados = {j for j, t in ultimo.items() if t in ("fichaje", "cesion")}
    return llegados, set(ultimo) - llegados


def completar_fichados() -> int:
    """Dorsal y fecha de nacimiento, de ESPN, de los recién llegados que aún no
    están en Transfermarkt."""
    nuevos = (
        supabase.table("jugadores").select("id, nombre, dorsal").eq("activo", True).is_("tm_id", "null").is_("dorsal", "null").execute().data
    )
    if not nuevos:
        return 0
    lista = httpx.get(ESPN_PLANTILLA, timeout=20).json().get("athletes", [])
    puestos = 0
    for j in nuevos:
        suyos = [a for a in lista if _coincide(a["displayName"], j["nombre"])]
        if len(suyos) == 1 and suyos[0].get("jersey"):
            datos = {"dorsal": int(suyos[0]["jersey"]), "fecha_nacimiento": (suyos[0].get("dateOfBirth") or "")[:10] or None}
            supabase.table("jugadores").update(datos).eq("id", j["id"]).execute()
            puestos += 1
    return puestos


def precio_de(traspasos: list[dict], llega: bool, fecha: str) -> float | None:
    """Lo que costó, en millones, el traspaso de esos días desde o hacia el Sevilla."""
    lado = "clubTo" if llega else "clubFrom"
    for t in traspasos:
        if t[lado]["id"] == TM_SEVILLA_ID and t.get("fee") and t.get("date"):
            if abs((date.fromisoformat(t["date"][:10]) - date.fromisoformat(fecha[:10])).days) <= 45:
                return round(t["fee"] / 1_000_000, 2)
    return None


def completar_precios() -> int:
    """El precio de los fichajes y ventas que el club no dijo (o lo dio la prensa)."""
    filas = (
        supabase.table("fichajes")
        .select("slug, tipo, fecha, jugadores(tm_id)")
        .in_("tipo", ["fichaje", "venta"])
        .or_("importe.is.null,importe_prensa.is.true")
        .gte("fecha", (date.today() - timedelta(days=60)).isoformat())
        .execute()
        .data
    )
    puestos = 0
    for f in filas:
        tm_id = (f.get("jugadores") or {}).get("tm_id")
        precio = tm_id and precio_de(tm(f"/players/{tm_id}/transfers").get("transfers", []), f["tipo"] == "fichaje", f["fecha"])
        if precio:
            supabase.table("fichajes").update({"importe": precio, "importe_prensa": False}).eq("slug", f["slug"]).execute()
            puestos += 1
    return puestos


def sync_transfermarkt() -> dict:
    temporada_id = get_temporada_id()
    hoy = date.today().isoformat()
    try:
        completar_fichados()
    except Exception as error:  # noqa: BLE001 - es un extra: sin ESPN se sigue
        print("Fichados sin completar:", error)
    llegados, idos = movimientos_recientes(
        supabase.table("fichajes")
        .select("jugador_id, tipo, fecha")
        .not_.is_("jugador_id", "null")
        .eq("mas_adelante", False)
        .gte("fecha", (date.today() - timedelta(days=DIAS_FICHAJE)).isoformat())
        .execute()
        .data
    )

    existentes = supabase.table("jugadores").select("id, nombre, tm_id, actualizado").execute().data
    try:
        plantilla = tm(f"/clubs/{TM_SEVILLA_ID}/players")["players"]
    except (httpx.HTTPError, RuntimeError) as error:
        if not caida_pasajera(error, [e["actualizado"] for e in existentes], hoy):
            raise
        return {"aviso": f"Transfermarkt no responde, se deja todo como estaba: {error}"}

    jugadores_ok, bajas, errores = 0, [], []
    vistos: set[str] = set()
    fallidos: set[str] = set()

    for p in plantilla:
        try:
            perfil = tm(f"/players/{p['id']}/profile")
            valor = tm(f"/players/{p['id']}/market_value")
            traspasos = tm(f"/players/{p['id']}/transfers")
            stats = tm(f"/players/{p['id']}/stats")
            lesiones = tm(f"/players/{p['id']}/injuries")
            ausencias = tm(f"/players/{p['id']}/absences")
        except Exception as error:  # noqa: BLE001
            errores.append(f"{p['name']}: {error}")
            # Que la API falle no dice nada de él: sigue en la plantilla y con sus bajas
            fallidos |= {e["id"] for e in existentes if e["tm_id"] == p["id"]}
            continue

        posicion = (perfil.get("position") or {}).get("main") or p.get("position")
        club = perfil.get("club") or {}
        fila = {
            "tm_id": p["id"],
            "nombre": p["name"],
            "nombre_completo": perfil.get("fullName"),
            "dorsal": p.get("shirtNumber"),
            "posicion": GRUPOS.get(posicion),
            "posicion_detalle": posicion,
            "posiciones_secundarias": (perfil.get("position") or {}).get("other") or [],
            "foto_url": p.get("imageUrl"),
            "nacionalidades": perfil.get("citizenship") or p.get("nationality") or [],
            "fecha_nacimiento": p.get("dateOfBirth"),
            "lugar_nacimiento": ", ".join(
                x for x in (perfil.get("placeOfBirth") or {}).values() if x
            )
            or None,
            "altura": p.get("height") or perfil.get("height"),
            "pie": p.get("foot") or perfil.get("foot"),
            "capitan": bool(p.get("isCaptain")),
            "llegada": club.get("joined") or p.get("joinedOn"),
            "procedencia": p.get("signedFrom"),
            "contrato_hasta": club.get("contractExpires"),
            "valor_mercado": valor.get("marketValue") or perfil.get("marketValue"),
            "valor_historial": [
                {"fecha": v["date"], "valor": v["marketValue"], "club": v.get("clubName")}
                for v in valor.get("marketValueHistory", [])
                if v.get("marketValue")
            ],
            "trayectoria": [
                {
                    "fecha": t.get("date"),
                    "temporada": t.get("season"),
                    "desde": {"id": t["clubFrom"]["id"], "nombre": t["clubFrom"]["name"]},
                    "hacia": {"id": t["clubTo"]["id"], "nombre": t["clubTo"]["name"]},
                    "coste": t.get("fee"),
                    "tipo": t.get("transferType"),
                }
                for t in traspasos.get("transfers", [])
                if not t.get("upcoming")
            ],
            "activo": True,
            "actualizado": date.today().isoformat(),
        }

        # Mantener el mismo id si el jugador ya existía (las bajas lo referencian)
        libres = [e for e in existentes if not e["tm_id"]]
        previo = (
            next((e for e in existentes if e["tm_id"] == p["id"]), None)
            or next((e for e in libres if normalizar(e["nombre"]) == normalizar(p["name"])), None)
            or next((e for e in libres if _coincide(p["name"], e["nombre"])), None)
        )
        if previo:
            previo["tm_id"] = p["id"]  # que no lo vuelva a emparejar otro jugador
        if previo and previo["id"] in idos:
            fila["activo"] = False  # el club ya ha anunciado que se va
        if previo:
            supabase.table("jugadores").update(fila).eq("id", previo["id"]).execute()
            jugador_id = previo["id"]
        else:
            jugador_id = supabase.table("jugadores").insert(fila).execute().data[0]["id"]
        vistos.add(jugador_id)
        jugadores_ok += 1

        # Estadísticas de esta temporada con el Sevilla, por competición
        filas_stats = [
            {
                "jugador_id": jugador_id,
                "temporada_id": temporada_id,
                "competicion": s["competitionName"],
                "partidos": s.get("appearances") or 0,
                "minutos": s.get("minutesPlayed") or 0,
                "goles": s.get("goals") or 0,
                "asistencias": s.get("assists") or 0,
                "amarillas": (s.get("yellowCards") or 0) + (s.get("secondYellowCards") or 0),
                "rojas": s.get("redCards") or 0,
            }
            for s in stats.get("stats", [])
            if s.get("seasonId") == TEMPORADA_TM and s.get("clubId") == TM_SEVILLA_ID
        ]
        if filas_stats:
            supabase.table("estadisticas_jugador").upsert(
                filas_stats, on_conflict="jugador_id,temporada_id,competicion"
            ).execute()

        # Bajas activas hoy
        for l in lesiones.get("injuries", []):
            if _activa(l.get("fromDate"), l.get("untilDate"), hoy):
                bajas.append(
                    {
                        "jugador_id": jugador_id,
                        "tipo": "lesion",
                        "motivo": traducir_lesion(l["injury"]),
                        "desde": l.get("fromDate"),
                        "fecha_estimada_vuelta": l.get("untilDate"),
                        "activa": True,
                    }
                )
        for a in ausencias.get("absences", []):
            if _activa(a.get("fromDate"), a.get("untilDate"), hoy):
                bajas.append(
                    {
                        "jugador_id": jugador_id,
                        "tipo": "sancion",
                        "motivo": SANCIONES.get(a["reason"].strip().lower(), "Sancionado")
                        + (f" ({a['competitionName']})" if a.get("competitionName") else ""),
                        "desde": a.get("fromDate"),
                        "fecha_estimada_vuelta": a.get("untilDate"),
                        "activa": True,
                    }
                )

    if jugadores_ok < len(plantilla) * 0.8:
        # Si la API ha fallado con muchos jugadores, no tocar ni bajas ni salidas
        return {"jugadores": jugadores_ok, "errores": errores, "aviso": "demasiados errores"}

    # Las estadísticas antiguas de football-data (solo LaLiga) se sustituyen por
    # las de Transfermarkt, que traen todas las competiciones
    supabase.table("estadisticas_jugador").delete().eq("temporada_id", temporada_id).eq(
        "competicion", "Primera Division"
    ).execute()

    # Los que ya no están en la plantilla dejan de mostrarse
    for e in existentes:
        if e["id"] not in vistos | fallidos | llegados:
            supabase.table("jugadores").update({"activo": False}).eq("id", e["id"]).execute()

    # Las bajas de Transfermarkt se sustituyen por las actuales (las que ha contado
    # el club se quedan, salvo si Transfermarkt ya tiene la suya). Las que ya no
    # trae solo se quitan si hay un alta confirmada o han caducado.
    altas = {
        (s["jugador_id"], s["desde"])
        for s in supabase.table("seguimiento_lesiones").select("jugador_id, desde").eq("estado", "alta").execute().data
    }
    guardadas = supabase.table("lesiones").select("*").eq("fuente", "transfermarkt").execute().data
    sobran = bajas_que_sobran(guardadas, bajas, fallidos, altas, hoy)
    if sobran:
        supabase.table("lesiones").delete().in_("id", sobran).execute()
    if bajas:
        supabase.table("lesiones").insert(bajas).execute()
    lesionados_tm = list({b["jugador_id"] for b in bajas if b["tipo"] == "lesion"})
    if lesionados_tm:
        supabase.table("lesiones").delete().eq("fuente", "oficial").in_("jugador_id", lesionados_tm).execute()

    try:
        completar_precios()
    except Exception as error:  # noqa: BLE001 - es un extra
        print("Precios sin completar:", error)

    return {"jugadores": jugadores_ok, "bajas": len(bajas), "errores": errores}


if __name__ == "__main__":
    print(sync_transfermarkt())
