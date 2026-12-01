"""Descarga noticias del Sevilla FC desde canales RSS y las guarda en Supabase.

Se guarda el titular, un resumen corto y la imagen que el propio medio publica
en su RSS, el medio y el enlace a la noticia original.
Se ejecuta dentro de sync_all.py, cada 30 minutos desde GitHub Actions.
"""

import html
import re
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

import httpx

from main import supabase

# Por orden de prioridad: si dos medios cuentan lo mismo, nos quedamos con el primero.
# filtrar=True: el canal mezcla temas y solo guardamos lo que habla del Sevilla.
FUENTES = [
    {"nombre": "JaviSFC", "url": "https://feeds.feedburner.com/Javisfc", "filtrar": False},
    {"nombre": "Marca", "url": "https://e00-marca.uecdn.es/rss/futbol/sevilla.xml", "filtrar": True},
    {"nombre": "Vamos Mi Sevilla", "url": "https://www.vamosmisevillafc.com/feed/", "filtrar": False},
    {
        "nombre": "Google Noticias",
        "url": "https://news.google.com/rss/search?q=%22Sevilla+FC%22&hl=es&gl=ES&ceid=ES:es",
        "filtrar": True,
    },
]

CABECERAS = {"User-Agent": "Mozilla/5.0 (compatible; PISALO/1.0; uso personal)"}

# Palabras que descartan una noticia (publicidad de casas de apuestas)
BLOQUEO = ("bet365", "apuestas", "pronostico", "cuotas", "predicciones")

# Expresiones que indican que la noticia es del Sevilla FC (y no de la ciudad,
# del Betis o de otro club con "Sevilla" en el nombre). Sobre el texto sin tildes.
DEL_SEVILLA = (
    r"sevilla fc|sevilla f\.c|sevillista|nervion|pizjuan|sevilla atletico|"
    r"sevilla ?[-–:]|[-–:] ?sevilla\b|\bsevilla (cf|y (el )?betis)\b|(betis|derbi) y (el )?sevilla|"
    r"derbi|del nido|garcia plaza|sevilla vs|(un|una|este|ese|su|nuevo|gran|aspirante) sevilla\b|\bsevilla (quiere|busca|gana|pierde|empata|se pone|suma|cae)|"
    r"\b(el|del|al|ante el|contra el|para el|con el|que el|y el) sevilla\b"
)

# Fuentes que solo hablan del Sevilla: no hace falta comprobarlo
FUENTES_SEVILLISTAS = {"javisfc", "javisfc.com", "vamos mi sevilla", "sevilla fc", "el sevillista"}

# Reglas para clasificar por el titular y el resumen (sin tildes y en minúsculas).
# Se aplican por orden: la primera que encaja decide.
REGLAS = [
    (
        "lesion",
        r"lesion|lesionad|fractur|\bbajas?\b|parte medico|esguince|rotura|operad|operacion|"
        r"recaida|molestias|enfermeria|alta medica|se recupera|recuperacion de|"
        r"sancion|sancionad|apercibid|expulsad|se pierde|lo pierde|adios a la temporada",
    ),
    (
        "fichaje",
        r"\boficial\b|\banuncia\b|\bficha por\b|\bfirma\b|\brenueva\b|\brenovado\b|"
        r"se incorpora|nuevo jugador|presentado|presentacion de|cedido al|es cedido|traspasado",
    ),
    (
        "rumor",
        r"fichaj|\bficha\b|salida|salir|venta|vend|traspaso|cesion|oferta|mercado|interes|"
        r"negoci|sondea|pretende|quiere|baraja|suena|clausula|refuerzo|incorpor|renovacion|"
        r"invierno|enero|candidat|objetivo|opcion|en la agenda|pregunta por|puja",
    ),
    (
        "cantera",
        r"sevilla atletico|cantera|canteran|filial|juvenil|cadete|infantil|alevin|"
        r"femenino|sevilla fc femenino|\bliga f\b|segunda federacion|primera federacion",
    ),
    (
        "club",
        r"junta|accionist|presiden|del nido|consejo|eleccion|director deportivo|"
        r"nuevo estadio|reforma del estadio|socios|abonad|abono|entradas|taquilla|"
        r"economi|ampliacion de capital|limite salarial|directiva|cuentas|deuda|"
        r"propiedad|inversor|fondo|patrocin|fundacion|aniversario|homenaje|aficion",
    ),
    (
        "partido",
        r"previa|cronica|convocatoria|convocad|alineacion|\bonce\b|horario|"
        r"donde ver|como ver|television|\btv\b|arbitr|rueda de prensa|"
        r"victoria|derrota|empate|\bgana\b|\bpierde\b|golea|goleada|remontada|"
        r"\d+ ?- ?\d+|jornada|partido|copa del rey|eliminatoria|derbi|"
        r"entrenamiento|entrena|rival|en directo|minuto a minuto|garcia plaza|tecnico",
    ),
]


def _norm(texto: str) -> str:
    t = unicodedata.normalize("NFD", texto.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def _palabras(texto: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", _norm(texto)) if len(w) > 3}


def _parecidas(a: set[str], b: set[str]) -> bool:
    """Dos titulares que comparten casi todas sus palabras cuentan la misma noticia."""
    comunes = len(a & b)
    return bool(a and b) and comunes >= 3 and comunes / min(len(a), len(b)) >= 0.6


def _tipo(titulo: str, resumen: str = "") -> str:
    # El titular manda; el resumen solo se usa si el titular no aclara nada
    for texto in (titulo, f"{titulo} {resumen}"):
        t = _norm(texto)
        for tipo, patron in REGLAS:
            if re.search(patron, t):
                return tipo
    return "general"


def _es_del_sevilla(titulo: str, resumen: str, claves: set[str]) -> bool:
    texto = _norm(f"{titulo} {resumen}")
    return bool(re.search(DEL_SEVILLA, texto)) or bool(_palabras(titulo) & claves)


def _limpiar_html(texto: str) -> str:
    sin_etiquetas = re.sub(r"<[^>]+>", " ", html.unescape(texto or ""))
    return " ".join(html.unescape(sin_etiquetas).split())


def _resumen(texto: str, maximo: int = 220) -> str | None:
    """Primeras frases del resumen del RSS, cortadas sin partir palabras."""
    limpio = _limpiar_html(texto)
    limpio = re.sub(r"\s*(La entrada|The post|Leer m[aá]s|Seguir leyendo|Continuar leyendo).*$", "", limpio)
    limpio = re.sub(r"\s*(\[(…|\.\.\.)\]|…|\.\.\.)\s*$", "…", limpio)
    if len(limpio) < 40:
        return None
    if len(limpio) <= maximo:
        return limpio
    return limpio[:maximo].rsplit(" ", 1)[0].rstrip(",.;:") + "…"


MEDIA = "{http://search.yahoo.com/mrss/}"
CONTENIDO = "{http://purl.org/rss/1.0/modules/content/}encoded"


def _imagen(it: ET.Element) -> str | None:
    for etiqueta in (f"{MEDIA}content", f"{MEDIA}thumbnail", "enclosure"):
        for e in it.iter(etiqueta):
            url = e.get("url")
            if url and (e.get("medium") in (None, "image") and "video" not in (e.get("type") or "")):
                return url
    # WordPress y similares: primera imagen dentro del HTML del resumen o del contenido
    for texto in (it.findtext("description"), it.findtext(CONTENIDO)):
        m = re.search(r'<img[^>]+src="([^"]+)"', html.unescape(texto or ""))
        if m:
            return m.group(1)
    return None


def _a_fecha(texto):
    try:
        d = parsedate_to_datetime((texto or "").strip())
    except (TypeError, ValueError):
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _leer_items(contenido: bytes) -> list[dict]:
    raiz = ET.fromstring(contenido)
    salida = []
    for it in raiz.findall("./channel/item"):
        titulo = html.unescape((it.findtext("title") or "").strip())
        fuente = (it.findtext("source") or "").strip()  # Google Noticias indica el medio
        if fuente and titulo.endswith(f" - {fuente}"):
            titulo = titulo[: -len(fuente) - 3].strip()
        # En Google Noticias la descripción es una lista de enlaces, no un resumen
        descripcion = "" if fuente else it.findtext("description") or ""
        salida.append(
            {
                "titulo": titulo,
                "url": (it.findtext("link") or "").strip(),
                "fecha": _a_fecha(it.findtext("pubDate")),
                "fuente": fuente,
                "resumen": _resumen(descripcion),
                "imagen": _imagen(it),
            }
        )
    return salida


def _claves_plantilla() -> set[str]:
    """Apellidos de la plantilla, para reconocer noticias que hablan de nuestros jugadores."""
    filas = supabase.table("jugadores").select("nombre").eq("activo", True).execute().data
    claves = {_norm(f["nombre"]).split()[-1] for f in filas if f["nombre"].strip()}
    return {c for c in claves if len(c) >= 4}


def sync_noticias() -> dict:
    ahora = datetime.now(timezone.utc)
    limite = ahora - timedelta(days=30)
    formato = "%Y-%m-%dT%H:%M:%SZ"
    claves = _claves_plantilla()

    # Lo que ya guardamos en el último mes: sus enlaces, para no repetir ninguna noticia,
    # y los titulares de los últimos 3 días, para detectar la misma noticia en otro medio
    previas = (
        supabase.table("noticias")
        .select("titulo, url, fecha")
        .gte("fecha", limite.strftime(formato))
        .execute()
        .data
    )
    urls = {p["url"] for p in previas if p.get("url")}
    desde_3_dias = ahora - timedelta(days=3)
    vistos = [
        _palabras(p["titulo"])
        for p in previas
        if datetime.fromisoformat(p["fecha"].replace("Z", "+00:00")) >= desde_3_dias
    ]

    nuevas = []
    por_fuente = {}
    for fuente in FUENTES:
        nombre = fuente["nombre"]
        try:
            r = httpx.get(fuente["url"], headers=CABECERAS, timeout=20, follow_redirects=True)
            if r.status_code != 200:
                por_fuente[nombre] = f"HTTP {r.status_code}"
                continue
            items = _leer_items(r.content)
        except Exception as e:  # noqa: BLE001 - una fuente caída no debe tumbar la sincronización
            por_fuente[nombre] = f"error: {type(e).__name__}"
            continue

        guardadas = 0
        for it in items:
            titulo = it["titulo"]
            if not titulo or not it["url"] or it["url"] in urls:
                continue
            fecha = it["fecha"] or ahora
            if fecha < limite:
                continue
            if any(b in _norm(f"{titulo} {it['fuente']}") for b in BLOQUEO):
                continue
            palabras = _palabras(titulo)
            medio = it["fuente"] or nombre
            if (
                fuente["filtrar"]
                and _norm(medio) not in FUENTES_SEVILLISTAS
                and not _es_del_sevilla(titulo, it["resumen"] or "", claves)
            ):
                continue
            if any(_parecidas(palabras, v) for v in vistos):
                continue

            vistos.append(palabras)
            urls.add(it["url"])
            nuevas.append(
                {
                    "titulo": titulo,
                    "resumen": it["resumen"],
                    "imagen": it["imagen"],
                    "tipo": _tipo(titulo, it["resumen"] or ""),
                    "fecha": fecha.astimezone(timezone.utc).isoformat(),
                    "fuente": medio,
                    "url": it["url"],
                }
            )
            guardadas += 1
        por_fuente[nombre] = f"{guardadas} nuevas"

    if nuevas:
        supabase.table("noticias").upsert(nuevas, on_conflict="url", ignore_duplicates=True).execute()

    tipos = {}
    for n in nuevas:
        tipos[n["tipo"]] = tipos.get(n["tipo"], 0) + 1
    return {"nuevas": len(nuevas), "tipos": tipos, "fuentes": por_fuente}


if __name__ == "__main__":
    print(sync_noticias())