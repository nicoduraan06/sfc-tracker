"""Descarga noticias del Sevilla FC desde canales RSS y las guarda en Supabase.

Se guarda el titular, un resumen corto, la foto (la del RSS o la de portada de
la propia página; sin foto la noticia no se guarda), la categoría (ver
clasificador.py), el medio y el enlace a la noticia original.
Se ejecuta dentro de sync_all.py, cada 30 minutos desde GitHub Actions.
"""

import html
import re
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

import httpx

from clasificador import clasificar, es_fiable, es_otro_deporte
from main import supabase

# Por orden de prioridad: si dos medios cuentan lo mismo, nos quedamos con el primero.
# filtrar=True: el canal mezcla temas y solo guardamos lo que habla del Sevilla.
# Solo medios con RSS propio: dan el enlace real a la noticia y su foto. (Google
# Noticias se quitó porque sus enlaces no llevan al artículo y no hay foto.)
FUENTES = [
    {"nombre": "JaviSFC", "url": "https://feeds.feedburner.com/Javisfc", "filtrar": False},
    {"nombre": "Marca", "url": "https://e00-marca.uecdn.es/rss/futbol/sevilla.xml", "filtrar": True},
    {"nombre": "Vamos Mi Sevilla", "url": "https://www.vamosmisevillafc.com/feed/", "filtrar": False},
    {"nombre": "Muchodeporte", "url": "https://www.muchodeporte.com/rss/sevilla_fc/", "filtrar": True},
    {
        "nombre": "Mundo Deportivo",
        "url": "https://www.mundodeportivo.com/feed/rss/futbol/sevilla",
        "filtrar": True,
    },
    {
        "nombre": "El Sevillista",
        "url": "https://www.elsevillista.es/feeds/posts/default?alt=rss",
        "filtrar": False,
    },
    {
        "nombre": "Estadio Deportivo",
        "url": "https://www.estadiodeportivo.com/sitemaps/rss.xml",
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

APELLIDOS_COMUNES = {
    "gonzalez", "sanchez", "diaz", "romero", "fernandez", "garcia", "rodriguez", "martinez",
    "lopez", "perez", "gomez", "martin", "jimenez", "ruiz", "hernandez", "moreno", "munoz",
    "alvarez", "iglesias", "castro", "ortiz", "torres", "ramos", "navarro", "vargas", "flores",
    "silva", "santos", "suarez", "dominguez", "vazquez", "ramirez", "serrano", "blanco", "molina",
    "morales", "ortega", "delgado", "castillo", "rubio", "medina", "sanz", "garrido", "cruz",
    "mendy", "adams", "bueno", "sierra",
}

# Fuentes que solo hablan del Sevilla: no hace falta comprobarlo
FUENTES_SEVILLISTAS = {"javisfc", "javisfc.com", "vamos mi sevilla", "sevilla fc", "el sevillista"}

def _norm(texto: str) -> str:
    t = unicodedata.normalize("NFD", texto.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def _palabras(texto: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", _norm(texto)) if len(w) > 3}


def _parecidas(a: set[str], b: set[str]) -> bool:
    """Dos titulares que comparten casi todas sus palabras cuentan la misma noticia."""
    comunes = len(a & b)
    return bool(a and b) and comunes >= 3 and comunes / min(len(a), len(b)) >= 0.6


def _es_del_sevilla(titulo: str, resumen: str, claves: set[str]) -> bool:
    texto = _norm(f"{titulo} {resumen}")
    return bool(re.search(DEL_SEVILLA, texto)) or bool(_palabras(titulo) & claves)


def _limpiar_html(texto: str) -> str:
    # Fuera scripts y estilos con su contenido (El Sevillista mete el de Google
    # Tag Manager al principio de cada entrada) y luego el resto de etiquetas
    crudo = html.unescape(texto or "")
    crudo = re.sub(r"<(script|style|noscript)\b.*?</\1\s*>", " ", crudo, flags=re.S | re.I)
    sin_etiquetas = re.sub(r"<[^>]+>", " ", crudo)
    return " ".join(html.unescape(sin_etiquetas).split())


def _resumen(texto: str, maximo: int = 220) -> str | None:
    """Primeras frases del resumen del RSS, cortadas sin partir palabras."""
    limpio = _limpiar_html(texto)
    limpio = re.sub(r"\s*(La entrada|The post|Leer m[aá]s|Seguir leyendo|Continuar leyendo).*$", "", limpio)
    limpio = re.sub(r"\s*(\[(…|\.\.\.)\]|…|\.\.\.)\s*$", "…", limpio)
    # Restos de código que se cuelan sin etiqueta <script>
    if re.search(r"function\s*\(|gtm\.start|dataLayer|window\.|\{\s*w\[", limpio[:200]):
        return None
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


NAVEGADOR = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124 Safari/537.36",
    "Accept-Language": "es-ES,es;q=0.9",
}


def _imagen_de_pagina(url: str) -> str | None:
    """Foto de portada que la propia web declara para compartir (og:image).

    Los enlaces de Google Noticias no llevan a la noticia real, así que con esos
    no se intenta.
    """
    if "news.google.com" in url:
        return None
    try:
        r = httpx.get(url, headers=NAVEGADOR, timeout=10, follow_redirects=True)
    except Exception:  # noqa: BLE001
        return None
    if r.status_code != 200:
        return None
    cabeza = r.text[:200_000]
    for patron in (
        r'<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\']([^"\']+)',
        r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\']',
    ):
        m = re.search(patron, cabeza)
        if m and m.group(1).startswith("http"):
            return html.unescape(m.group(1))
    return None


def completar_imagen(noticia: dict) -> str | None:
    """Foto del RSS o, si no trae, la de portada del propio artículo."""
    return noticia.get("imagen") or _imagen_de_pagina(noticia["url"])


def _tipo(tipo: str, medio: str) -> str:
    """Un traspaso solo es oficial si lo cuenta un medio fiable; si no, rumor."""
    return "rumor" if tipo == "fichaje" and not es_fiable(medio) else tipo


def _claves_plantilla() -> set[str]:
    """Apellidos de la plantilla, para reconocer noticias que hablan de nuestros jugadores."""
    filas = supabase.table("jugadores").select("nombre").eq("activo", True).execute().data
    claves = {_norm(f["nombre"]).split()[-1] for f in filas if f["nombre"].strip()}
    # Apellidos muy comunes (González, Sánchez...) meterían noticias de cualquiera
    return {c for c in claves if len(c) >= 4 and c not in APELLIDOS_COMUNES}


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
            if es_otro_deporte(titulo):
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
                    "tipo": _tipo(clasificar(titulo, it["resumen"] or "", claves), medio),
                    "fecha": fecha.astimezone(timezone.utc).isoformat(),
                    "fuente": medio,
                    "url": it["url"],
                }
            )
            guardadas += 1
        por_fuente[nombre] = f"{guardadas} nuevas"

    # Las que no traen foto en el RSS: la de su página. Sin foto no se guardan,
    # para que todas las noticias de la web se vean con su imagen.
    for n in nuevas:
        n["imagen"] = completar_imagen(n)
    descartadas = sum(1 for n in nuevas if not n["imagen"])
    nuevas = [n for n in nuevas if n["imagen"]]

    if nuevas:
        supabase.table("noticias").upsert(nuevas, on_conflict="url", ignore_duplicates=True).execute()

    tipos = {}
    for n in nuevas:
        tipos[n["tipo"]] = tipos.get(n["tipo"], 0) + 1
    return {"nuevas": len(nuevas), "sin_foto": descartadas, "tipos": tipos, "fuentes": por_fuente}


if __name__ == "__main__":
    print(sync_noticias())