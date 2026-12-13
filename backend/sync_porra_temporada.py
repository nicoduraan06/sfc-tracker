"""Porra de temporada (backend/sql/035_porra_temporada.sql).

- Avisa cuando se abre y 2 días antes de que cierre (a quien aún no la ha hecho).
- Al acabar la temporada la resuelve: puesto final del Sevilla en LaLiga
  (clasificación de football-data) y máximo goleador y asistidor del Sevilla
  sumando todas las competiciones (estadísticas de Transfermarkt). Con empate
  arriba vale cualquiera de los empatados. Quien acierta las tres se lleva el
  premio en Bilardines.
"""

from collections import defaultdict
from datetime import datetime, timedelta, timezone

from main import supabase
from sync_avisos import _avisar

WEB = "https://sfc-tracker.vercel.app"
PARTIDOS_LIGA = 38
# Transfermarkt se sincroniza una vez al día: se espera un poco tras el último partido
ESPERA_STATS = timedelta(days=2)


def _fecha(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def _con_avisos() -> list[str]:
    return [u["id"] for u in supabase.table("usuarios").select("id").eq("avisos_porra", True).execute().data]


def _avisos(t: dict, ahora: datetime) -> int:
    if not t["abierta"]:
        return 0
    enviados = 0
    hechas = {
        p["usuario_id"]
        for p in supabase.table("porras_temporada").select("usuario_id").eq("temporada_id", t["temporada_id"]).execute().data
    }
    premio = f"{t['premio']:,}".replace(",", ".")
    sin_hacer = [u for u in _con_avisos() if u not in hechas]
    enviados += _avisar(
        f"porra_temporada_abierta:{t['temporada_id']}",
        [(
            "🏆 Porra de temporada",
            f"Ya puedes hacerla: puesto del Sevilla, máximo goleador y máximo asistidor. Acierta las tres y ganas {premio} Bilardines.",
            f"{WEB}/porra/temporada",
            sin_hacer,
        )],
    )
    if t["cierre"] and _fecha(t["cierre"]) - ahora < timedelta(days=2):
        enviados += _avisar(
            f"porra_temporada_ultima:{t['temporada_id']}",
            [(
                "⏰ La porra de temporada cierra pronto",
                f"Te quedan menos de 2 días para hacerla. Premio: {premio} Bilardines.",
                f"{WEB}/porra/temporada",
                sin_hacer,
            )],
        )
    return enviados


def _temporada_acabada(tid: str, ahora: datetime) -> int | None:
    """Puesto final del Sevilla si la temporada ya ha terminado del todo."""
    filas = (
        supabase.table("clasificacion_historico")
        .select("posicion, partidos_jugados")
        .eq("temporada_id", tid)
        .ilike("equipo", "%sevilla%")
        .order("partidos_jugados", desc=True)
        .limit(1)
        .execute()
        .data
    )
    if not filas or filas[0]["partidos_jugados"] < PARTIDOS_LIGA:
        return None
    partidos = (
        supabase.table("partidos")
        .select("fecha, estado")
        .eq("temporada_id", tid)
        .neq("competicion", "Amistoso")
        .execute()
        .data
    )
    # Que no quede nada por jugar (Copa, Europa...) y que las estadísticas estén al día
    if not partidos or any(p["estado"] != "finalizado" for p in partidos):
        return None
    if ahora - max(_fecha(p["fecha"]) for p in partidos) < ESPERA_STATS:
        return None
    return filas[0]["posicion"]


def _maximos(tid: str) -> tuple[list[str], list[str]]:
    goles: dict[str, int] = defaultdict(int)
    asist: dict[str, int] = defaultdict(int)
    for s in (
        supabase.table("estadisticas_jugador")
        .select("jugador_id, goles, asistencias")
        .eq("temporada_id", tid)
        .execute()
        .data
    ):
        goles[s["jugador_id"]] += s["goles"] or 0
        asist[s["jugador_id"]] += s["asistencias"] or 0

    def arriba(d: dict[str, int]) -> list[str]:
        m = max(d.values(), default=0)
        return [k for k, v in d.items() if v == m] if m > 0 else []

    return arriba(goles), arriba(asist)


def resolver(puesto: int, goleadores: list[str], asistidores: list[str], porra: dict) -> bool:
    return (
        porra["puesto"] == puesto
        and porra["goleador_id"] in goleadores
        and porra["asistidor_id"] in asistidores
    )


def _resolver(t: dict, ahora: datetime) -> dict | None:
    if t["resultado"] or t["abierta"]:
        return None
    tid = t["temporada_id"]
    puesto = _temporada_acabada(tid, ahora)
    if puesto is None:
        return None
    goleadores, asistidores = _maximos(tid)
    if not goleadores or not asistidores:
        return None
    porras = supabase.table("porras_temporada").select("*").eq("temporada_id", tid).execute().data
    ganadores, perdedores = [], []
    for p in porras:
        ok = resolver(puesto, goleadores, asistidores, p)
        supabase.table("porras_temporada").update({"acierto": ok}).eq("usuario_id", p["usuario_id"]).eq(
            "temporada_id", tid
        ).execute()
        if ok:
            supabase.rpc(
                "mover_bilardines",
                {
                    "p_usuario": p["usuario_id"],
                    "p_cantidad": t["premio"],
                    "p_tipo": "porra_temporada",
                    "p_descripcion": f"Porra de temporada {t['nombre']}",
                    "p_clave": f"temporada:{tid}",
                },
            ).execute()
            ganadores.append(p["usuario_id"])
        else:
            perdedores.append(p["usuario_id"])
    resultado = {
        "puesto": puesto,
        "goleadores": goleadores,
        "asistidores": asistidores,
        "ganadores": len(ganadores),
        "resuelto": ahora.isoformat(),
    }
    supabase.table("temporadas").update({"porra_resultado": resultado}).eq("id", tid).execute()

    premio = f"{t['premio']:,}".replace(",", ".")
    quieren = set(_con_avisos())
    _avisar(
        f"porra_temporada_resultado:{tid}",
        [
            ("🏆 ¡Has acertado la porra de temporada!", f"Las tres. +{premio} Bilardines para ti.", f"{WEB}/monedero",
             [u for u in ganadores if u in quieren]),
            ("🏆 Porra de temporada resuelta",
             f"El Sevilla acabó {puesto}º. {len(ganadores)} {'sevillista la acertó' if len(ganadores) == 1 else 'sevillistas la acertaron'}.",
             f"{WEB}/porra", [u for u in perdedores if u in quieren]),
        ],
    )
    return resultado


def sync_porra_temporada() -> dict:
    filas = supabase.rpc("porra_temporada_actual").execute().data
    if not filas:
        return {"porra_temporada": "aún no hay"}
    t = filas[0]
    ahora = datetime.now(timezone.utc)
    avisos = _avisos(t, ahora)
    resultado = _resolver(t, ahora)
    return {"porra_temporada": t["nombre"], "abierta": t["abierta"], "avisos": avisos, "resuelta": resultado}
