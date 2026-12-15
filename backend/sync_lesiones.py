"""Sigue a los lesionados con lo que cuentan las noticias.

Transfermarkt (una vez al día) dice quién está lesionado y una fecha de vuelta
que tarda en actualizarse. Aquí se leen las noticias de cada lesionado y se
apunta lo último que se sabe:

- "ya entrena con el grupo", "se reincorpora"...        -> estado "grupo"
- "recibe el alta", "entra en la convocatoria"...       -> estado "alta"
- "tres semanas de baja", "un mes fuera"...             -> nueva fecha de vuelta

Además, cada vez:
- se vuelve a mirar Transfermarkt solo para los lesionados (su copia completa es
  diaria y GitHub la lanza con horas de retraso): si ya no lo da por lesionado, alta;
- se lee la lista de convocados del partido: si un lesionado está en ella, alta.

Los avisos de vuelta los manda sync_avisos con lo que se apunta aquí.
"""

import html
import re
from datetime import date, datetime, timedelta, timezone

import httpx

from clasificador import norm
from main import supabase

# Apellidos tan comunes que no sirven para reconocer a un jugador (con ellos se
# usa su nombre de pila: "Alfon"). Las noticias ya son todas del Sevilla, así que
# aquí basta con quitar los muy repetidos.
APELLIDOS_COMUNES = {
    "gonzalez", "sanchez", "diaz", "fernandez", "garcia", "rodriguez", "martinez", "lopez",
    "perez", "gomez", "martin", "jimenez", "ruiz", "hernandez", "moreno", "munoz", "alvarez",
}
# Nombres de pila que no sirven para reconocer a nadie
NOMBRES_COMUNES = {"jose", "juan", "miguel", "manuel", "antonio", "carlos", "david", "javier", "luis", "pablo"}

NUMEROS = {
    "un": 1, "una": 1, "uno": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6,
    "siete": 7, "ocho": 8, "nueve": 9, "diez": 10, "once": 11, "doce": 12, "quince": 15,
}
NUM = r"(\d{1,2}|" + "|".join(NUMEROS) + r")"
UNIDAD = r"(dias?|semanas?|mes|meses)"

# Ya entrena con sus compañeros
GRUPO = re.compile(
    r"(entren\w*|ejercit\w*|trabaj\w*|prueba|probo|ha vuelto|vuelve|volvio|regres\w*)\s+(ya\s+)?(con|al)\s+(el\s+)?"
    r"(grupo|resto del grupo|sus companeros|resto de companeros)"
    r"|se reincorpor\w*|reincorporad\w*|reincorporacion"
    r"|vuelta al grupo|vuelve a entrenar|vuelve a los entrenamientos|parte del entrenamiento"
    r"|reaparicion|sigue avanzando en su recuperacion"
)
# Vuelve a estar disponible
ALTA = re.compile(
    r"alta medica|\bel alta\b|dado de alta"
    r"|novedad en (la )?(convocatoria|lista)|entre los convocados|esta convocado|convocado para"
    r"|(entra|vuelve|regresa|aparece|esta)\s+(a estar\s+)?en (la )?(convocatoria|lista de convocados)"
    r"|(vuelve|regresa) a (la )?(convocatoria|lista de convocados)"
    r"|ya esta disponible|vuelve a estar disponible|recuperado para|reaparece\b"
)
# Lo que suena a "podría", "espera"... (no cambia el estado)
DUDA = re.compile(
    r"\b(podria\w*|podra\w*|espera\w*|confia\w*|apunta\w*|objetivo|ojala|seria|"
    r"si todo va bien|si no hay contratiempos|duda|en el aire|pendiente)\b"
)
NEGACION = re.compile(r"\b(no|aun no|todavia no|sigue sin|sin|tampoco|ni)\s+(\w+\s+){0,2}$")
RECAIDA = re.compile(r"recaid\w*|vuelve a lesion\w*|nueva lesion|otra lesion|se ha vuelto a romper")

# "tres semanas de baja", "baja de un mes", "entre dos y tres semanas"...
DURACION = re.compile(
    rf"(entre\s+{NUM}\s+y\s+)?{NUM}\s+{UNIDAD}\s+(de baja|fuera|parado|sin jugar|de recuperacion|ausente|en el dique seco)"
    rf"|(baja|recuperacion|ausencia)\s+(de|durante|estimada de|aproximada de)\s+(unas\s+|unos\s+)?(entre\s+{NUM}\s+y\s+)?{NUM}\s+{UNIDAD}"
)


def _numero(texto: str) -> int:
    return int(texto) if texto.isdigit() else NUMEROS[texto]


def _dias(n: int, unidad: str) -> int:
    if unidad.startswith("dia"):
        return n
    if unidad.startswith("semana"):
        return n * 7
    return n * 30


def _frases(texto: str) -> list[str]:
    return [f.strip() for f in re.split(r"(?<=[.!?;])\s+|\n+", texto) if f.strip()]


def _posiciones(frase: str, claves: list[str]) -> list[int]:
    return [m.start() for c in claves for m in re.finditer(rf"\b{re.escape(c)}\b", frase)]


def _es_suyo(frase: str, inicio: int, suyos: list[int], ajenos: list[int]) -> bool:
    """Con varios jugadores en la frase, lo dicho es del último nombrado antes
    (el sujeto: "Sierra vuelve con el grupo y Guridi sigue al margen"); si no se
    nombra a nadie antes, del más cercano después."""
    if not ajenos:
        return True
    if not suyos:
        return False
    antes_suyo = max((p for p in suyos if p <= inicio), default=-1)
    antes_ajeno = max((p for p in ajenos if p <= inicio), default=-1)
    if antes_suyo >= 0 or antes_ajeno >= 0:
        return antes_suyo > antes_ajeno
    return min(p - inicio for p in suyos) < min(p - inicio for p in ajenos)


def _sin_negar(patron: re.Pattern, frase: str, suyos: list[int], ajenos: list[int]) -> bool:
    """El patrón aparece en la frase, no va negado ("aún no entrena con el grupo")
    y habla de este jugador."""
    for m in patron.finditer(frase):
        if not NEGACION.search(frase[: m.start()]) and _es_suyo(frase, m.start(), suyos, ajenos):
            return True
    return False


def _duracion(frase: str, suyos: list[int], ajenos: list[int]) -> int | None:
    """Días de baja que cuenta la frase (si da un margen, el más largo)."""
    m = DURACION.search(frase)
    if not m or not _es_suyo(frase, m.start(), suyos, ajenos):
        return None
    g = [x for x in m.groups() if x]
    numeros = [_numero(x) for x in g if x.isdigit() or x in NUMEROS]
    unidad = next((x for x in g if re.fullmatch(UNIDAD, x)), None)
    if not numeros or not unidad:
        return None
    dias = _dias(max(numeros), unidad)
    return dias if 1 <= dias <= 365 else None


def leer_noticia(texto: str, apellidos: list[str], otros: list[list[str]] | None = None) -> dict:
    """Lo que dice la noticia de un lesionado: {"estado": ..., "dias": ...}.

    `otros` son los demás lesionados que nombra la noticia: entonces solo cuenta
    lo que se dice de él (las frases que lo nombran, y lo que va más cerca de él).
    """
    t = norm(texto)
    frases = _frases(t)
    otros_claves = [c for o in (otros or []) for c in o]
    if otros_claves:
        frases = [f for f in frases if _posiciones(f, apellidos)]
    lo_que_dice: dict = {}
    for f in frases:
        suyos = _posiciones(f, apellidos)
        ajenos = _posiciones(f, otros_claves)
        if RECAIDA.search(f) and _es_suyo(f, RECAIDA.search(f).start(), suyos, ajenos):
            return {"recaida": True}
        dudosa = bool(DUDA.search(f))
        # "regresa Guridi", "vuelve Sierra": en una convocatoria es el alta
        vuelve = re.search(r"\b(regresa|vuelve|reaparece|recupera a)\s+(" + "|".join(map(re.escape, apellidos)) + r")\b", f)
        if not dudosa and (_sin_negar(ALTA, f, suyos, ajenos) or (vuelve and "convoca" in f)):
            lo_que_dice["estado"] = "alta"
        elif not dudosa and (_sin_negar(GRUPO, f, suyos, ajenos) or vuelve) and lo_que_dice.get("estado") != "alta":
            lo_que_dice["estado"] = "grupo"
        dias = _duracion(f, suyos, ajenos)
        if dias:
            lo_que_dice["dias"] = dias
    return lo_que_dice


def _apellidos(nombre: str) -> list[str]:
    """Cómo lo llaman las noticias: el nombre entero y el apellido (si no es muy corto
    ni muy común; con un apellido como González, su nombre: "Alfon")."""
    n = norm(nombre).strip()
    partes = n.split()
    claves = [n]
    if len(partes) > 1:
        if len(partes[-1]) >= 4 and partes[-1] not in APELLIDOS_COMUNES:
            claves.append(partes[-1])
        elif len(partes[0]) >= 4 and partes[0] not in NOMBRES_COMUNES:
            claves.append(partes[0])
    return claves


def _fecha(texto: str) -> datetime:
    return datetime.fromisoformat(texto.replace("Z", "+00:00"))


# ── Transfermarkt, solo para los lesionados ─────────────────────────────────


def _refrescar_transfermarkt(bajas: list[dict]) -> list[tuple[str, str]]:
    """Mira otra vez su lesión en Transfermarkt. Devuelve [(jugador_id, "alta")]
    para los que ya no da por lesionados; a los demás les pone su fecha al día."""
    from sync_transfermarkt import _activa, tm, traducir_lesion  # aquí dentro: se importan entre sí

    hoy = date.today().isoformat()
    altas = []
    for b in bajas:
        tm_id = (b.get("jugadores") or {}).get("tm_id")
        if not tm_id:
            continue
        try:
            lesiones = tm(f"/players/{tm_id}/injuries").get("injuries", [])
        except Exception as e:  # noqa: BLE001 - si la API falla, se queda como estaba
            print("Transfermarkt", tm_id, e)
            continue
        esta = next((l for l in lesiones if l.get("fromDate") == b.get("desde")), None)
        if esta is None or not _activa(esta.get("fromDate"), esta.get("untilDate"), hoy):
            # Si ya tiene otra baja (acabó una lesión y ahora está enfermo), no es
            # un alta: pasa a la nueva sin avisar de su vuelta
            otra = next((l for l in lesiones if _activa(l.get("fromDate"), l.get("untilDate"), hoy)), None)
            if otra:
                supabase.table("lesiones").update(
                    {
                        "desde": otra.get("fromDate"),
                        "fecha_estimada_vuelta": otra.get("untilDate"),
                        "motivo": traducir_lesion(otra.get("injury") or ""),
                    }
                ).eq("jugador_id", b["jugador_id"]).eq("tipo", "lesion").execute()
                continue
            # Ya no está lesionado: fuera de las bajas
            supabase.table("lesiones").update({"activa": False}).eq("jugador_id", b["jugador_id"]).eq(
                "tipo", "lesion"
            ).execute()
            altas.append((b["jugador_id"], "alta"))
            continue
        al_dia = {
            "fecha_estimada_vuelta": esta.get("untilDate"),
            "motivo": traducir_lesion(esta.get("injury") or ""),
        }
        if any(b.get(k) != v for k, v in al_dia.items()):
            supabase.table("lesiones").update(al_dia).eq("jugador_id", b["jugador_id"]).eq("tipo", "lesion").execute()
    return altas


# ── La web oficial: partes médicos y crónicas de los entrenamientos ─────────

WEB_OFICIAL = "https://sevillafc.es"


def _texto_oficial(pagina: str) -> str:
    """El texto de una noticia de sevillafc.es (va dentro del código de la página)."""
    t = re.sub(r'self\.__next_f\.push\(\[1,"', "", pagina)
    t = t.replace("\\u003c", "<").replace("\\u003e", ">").replace("\\u0026", "&").replace('\\"', '"')
    vistos: list[str] = []
    for m in re.findall(r"<p[^>]*>([\s\S]*?)</p>", t):
        p = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m))).replace("\xa0", " ").strip()
        if len(p) > 40 and p not in vistos and not re.search(r"datos|socio|tratamiento|abonad", p, re.I):
            vistos.append(p)
    return " ".join(vistos[:6])


def _noticias_oficiales(desde: datetime) -> list[dict]:
    """Los partes médicos y las crónicas de entrenamiento del primer equipo que
    ha publicado el club, como si fueran noticias."""
    try:
        portada = httpx.get(f"{WEB_OFICIAL}/actualidad/noticias", headers=CABECERAS, timeout=10).text
    except Exception:  # noqa: BLE001 - sin la web oficial se sigue con los medios
        return []
    slugs = dict.fromkeys(
        s
        for s in re.findall(r"actualidad/noticias/((?:parte-medico|entrenamiento)[a-z0-9-]*)", portada)
        if not re.search(r"femenin|juvenil|cantera|refugiados", s)
    )
    noticias = []
    for slug in list(slugs)[:8]:
        url = f"{WEB_OFICIAL}/actualidad/noticias/{slug}"
        try:
            pagina = httpx.get(url, headers=CABECERAS, timeout=10).text
        except Exception:  # noqa: BLE001
            continue
        m = re.search(r'datePublished\\?"\s*:\s*\\?"([^"\\]+)', pagina)
        titulo = re.search(r'<meta property="og:title" content="([^"]*)"', pagina)
        if not m:
            continue
        fecha = datetime.strptime(m.group(1)[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        if fecha < desde:
            continue
        noticias.append(
            {
                "titulo": html.unescape(titulo.group(1)) if titulo else "Parte del Sevilla FC",
                "resumen": _texto_oficial(pagina),
                "url": url,
                "fecha": fecha.isoformat(),
            }
        )
    return noticias


# ── La lista de convocados ──────────────────────────────────────────────────

CABECERAS = {"User-Agent": "Mozilla/5.0 (compatible; PISALO/1.0)"}


def _parrafos(pagina: str) -> list[str]:
    limpio = re.sub(r"<(script|style|noscript)[^>]*>[\s\S]*?</\1>", " ", pagina, flags=re.I)
    textos = [
        re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m.group(2)))).strip()
        for m in re.finditer(r"<(p|li)[^>]*>([\s\S]*?)</\1>", limpio, flags=re.I)
    ]
    return [t for t in textos if len(t) > 30]


def nombres_de_la_lista(textos: list[str]) -> list[str]:
    """De todas las frases, la que parece una lista de nombres (muchos trozos
    cortos separados por comas): «Los convocados son X, Y, Z... y W»."""
    mejor: list[str] = []
    for p in textos:
        for frase in re.split(r"(?<=[a-záéíóúñ)])\.\s+(?=[A-ZÁÉÍÓÚÑ\"«])", p):
            trozos = re.split(r",\s*|\s+y\s+(?=[A-ZÁÉÍÓÚÑ])", frase)
            cortos = [t for t in trozos if len(t.split()) <= 3]
            if len(cortos) < 10 or len(cortos) < len(trozos) * 0.7 or len(cortos) <= len(mejor):
                continue
            lista = []
            for i, t in enumerate(trozos):
                n = t.strip().rstrip(".;")
                if i == 0:
                    n = re.split(r":\s*|\b(?:son|por|a|lista)\s+(?=[A-ZÁÉÍÓÚÑ])", n)[-1].strip()
                lista.append(n)
            mejor = lista
    return [n for n in mejor if re.match(r"[A-ZÁÉÍÓÚÑ]", n) and len(n.split()) <= 3]


def _es_el(nombre_lista: str, nombre_jugador: str) -> bool:
    """«Guridi», «Jon Guridi» o «M. Sierra» son él; «Rafa Romero» no es Isaac Romero."""
    palabras = [p for p in re.split(r"[\s.]+", norm(nombre_lista)) if len(p) > 1]
    suyas = norm(nombre_jugador).split()
    return bool(palabras) and all(p in suyas for p in palabras)


def _convocados(ahora: datetime) -> tuple[list[str], datetime] | None:
    """Los convocados del partido de estos días (de la noticia que trae la lista)."""
    partido = (
        supabase.table("partidos")
        .select("fecha")
        .gte("fecha", (ahora - timedelta(hours=30)).isoformat())
        .lte("fecha", (ahora + timedelta(days=2)).isoformat())
        .order("fecha")
        .limit(1)
        .execute()
        .data
    )
    if not partido:
        return None
    inicio = _fecha(partido[0]["fecha"])
    noticias = (
        supabase.table("noticias")
        .select("titulo, url, fecha")
        .gte("fecha", (inicio - timedelta(days=3)).isoformat())
        .lte("fecha", inicio.isoformat())
        .order("fecha", desc=True)
        .limit(200)
        .execute()
        .data
    )
    noticias = [
        n
        for n in noticias
        if re.search(r"convocatoria|convocados|lista de \d+", norm(n["titulo"]))
        and not re.search(r"femenin|sevilla atletico|filial|juvenil", norm(n["titulo"]))
    ]
    for n in noticias[:4]:
        try:
            r = httpx.get(n["url"], headers=CABECERAS, timeout=10, follow_redirects=True)
            if r.status_code != 200:
                continue
            lista = nombres_de_la_lista(_parrafos(r.text))
        except Exception:  # noqa: BLE001 - un medio caído no para nada
            continue
        if len(lista) >= 10:
            return lista, _fecha(n["fecha"])
    return None


def sync_lesiones() -> dict:
    ahora = datetime.now(timezone.utc)
    bajas = (
        supabase.table("lesiones")
        .select("jugador_id, desde, motivo, fecha_estimada_vuelta, jugadores(nombre, tm_id)")
        .eq("activa", True)
        .eq("tipo", "lesion")
        .execute()
        .data
    )
    seguimiento = {
        s["jugador_id"]: s for s in supabase.table("seguimiento_lesiones").select("*").execute().data
    }

    # Una lesión nueva (o distinta de la que se seguía) empieza de cero
    for b in bajas:
        s = seguimiento.get(b["jugador_id"])
        if s and s.get("desde") == b.get("desde"):
            continue
        fila = {
            "jugador_id": b["jugador_id"],
            "desde": b.get("desde"),
            "estado": "baja",
            "vuelta_estimada": None,
            "noticia_titulo": None,
            "noticia_url": None,
            "noticia_fecha": None,
            "actualizado": ahora.isoformat(),
        }
        supabase.table("seguimiento_lesiones").upsert(fila).execute()
        seguimiento[b["jugador_id"]] = fila

    if not bajas:
        return {"lesionados": 0, "cambios": 0}

    # Noticias de los últimos 10 días
    noticias = (
        supabase.table("noticias")
        .select("titulo, resumen, url, fecha")
        .gte("fecha", (ahora - timedelta(days=10)).isoformat())
        .order("fecha")
        .execute()
        .data
    )
    noticias = sorted(
        noticias + _noticias_oficiales(ahora - timedelta(days=10)), key=lambda n: _fecha(n["fecha"])
    )
    nombres = {b["jugador_id"]: _apellidos((b.get("jugadores") or {}).get("nombre") or "") for b in bajas}

    cambios = 0
    for n in noticias:
        texto = f"{n['titulo']}. {n.get('resumen') or ''}"
        t = norm(texto)
        nombrados = [j for j, claves in nombres.items() if any(re.search(rf"\b{re.escape(c)}\b", t) for c in claves)]
        fecha = _fecha(n["fecha"])
        for jugador_id in nombrados:
            s = seguimiento[jugador_id]
            desde = s.get("desde")
            # Solo noticias posteriores a la lesión y más nuevas que la última leída
            if desde and fecha.date() < date.fromisoformat(desde):
                continue
            if s.get("noticia_fecha") and fecha <= _fecha(s["noticia_fecha"]):
                continue
            dice = leer_noticia(texto, nombres[jugador_id], [nombres[o] for o in nombrados if o != jugador_id])
            if not dice:
                continue
            nuevo = dict(s)
            if dice.get("recaida"):
                nuevo["estado"] = "baja"
            if dice.get("estado"):
                # Nunca hacia atrás (de "alta" a "grupo") salvo recaída
                orden = ["baja", "grupo", "alta"]
                if orden.index(dice["estado"]) > orden.index(nuevo["estado"]):
                    nuevo["estado"] = dice["estado"]
            if dice.get("dias") and nuevo["estado"] == "baja":
                nuevo["vuelta_estimada"] = (fecha.date() + timedelta(days=dice["dias"])).isoformat()
            if all(nuevo.get(k) == s.get(k) for k in ("estado", "vuelta_estimada")):
                continue
            nuevo.update(
                noticia_titulo=n["titulo"],
                noticia_url=n["url"],
                noticia_fecha=n["fecha"],
                actualizado=ahora.isoformat(),
            )
            supabase.table("seguimiento_lesiones").upsert(nuevo).execute()
            seguimiento[jugador_id] = nuevo
            cambios += 1

    def dar_alta(jugador_id: str, titulo: str, url: str | None) -> None:
        nonlocal cambios
        s = seguimiento[jugador_id]
        if s["estado"] == "alta":
            return
        nuevo = dict(s, estado="alta", noticia_titulo=titulo, noticia_url=url, actualizado=ahora.isoformat())
        supabase.table("seguimiento_lesiones").upsert(nuevo).execute()
        seguimiento[jugador_id] = nuevo
        cambios += 1

    # Está en la lista de convocados: alta segura
    conv = _convocados(ahora)
    if conv:
        lista, fecha_lista = conv
        for b in bajas:
            nombre = (b.get("jugadores") or {}).get("nombre") or ""
            desde = b.get("desde")
            if desde and fecha_lista.date() < date.fromisoformat(desde):
                continue
            if any(_es_el(n, nombre) for n in lista):
                dar_alta(b["jugador_id"], "Entra en la convocatoria", None)

    # Transfermarkt ya no lo da por lesionado
    for jugador_id, _ in _refrescar_transfermarkt(bajas):
        dar_alta(jugador_id, "Transfermarkt le da el alta", None)

    return {"lesionados": len(bajas), "cambios": cambios, "convocados": len(conv[0]) if conv else 0}


def apuntar_altas(antes: set[str], ahora_lesionados: set[str]) -> None:
    """Los que Transfermarkt ya no da como lesionados: alta (lo llama sync_transfermarkt)."""
    for jugador_id in antes - ahora_lesionados:
        supabase.table("seguimiento_lesiones").update(
            {"estado": "alta", "actualizado": datetime.now(timezone.utc).isoformat()}
        ).eq("jugador_id", jugador_id).neq("estado", "alta").execute()
    # Las altas de hace más de un mes ya no hacen falta
    supabase.table("seguimiento_lesiones").delete().eq("estado", "alta").lt(
        "actualizado", (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    ).execute()


if __name__ == "__main__":
    print(sync_lesiones())
