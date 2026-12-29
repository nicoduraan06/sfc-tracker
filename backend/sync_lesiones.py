"""Sigue a los lesionados con lo que cuentan las noticias.

Transfermarkt (una vez al día) dice quién está lesionado y una fecha de vuelta
que tarda en actualizarse. Aquí se leen las noticias de cada lesionado y se
apunta lo último que se sabe:

- "ya entrena con el grupo", "se reincorpora"...        -> estado "grupo"
- "recibe el alta", "entra en la convocatoria"...       -> estado "alta"
- "tres semanas de baja", "un mes fuera"...             -> nueva fecha de vuelta

Además, cada vez:
- se vuelve a mirar Transfermarkt solo para los lesionados (su copia completa es
  diaria y GitHub la lanza con horas de retraso) para poner al día fecha y motivo.
  Que deje de dar a alguien por lesionado NO es un alta: su fecha es una previsión;
- se lee la lista de convocados del partido: si un lesionado está en ella, alta.

Los avisos de vuelta los manda sync_avisos con lo que se apunta aquí.
"""

import html
import re
import unicodedata
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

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
# "recibe el alta tras ser operado" es salir del hospital, no volver a jugar
HOSPITAL = re.compile(r"hospital|clinica|quirofano|cirugia|operad|operacion|interven")
# Con una vuelta prevista a más de estos días, a un medio no se le cree la vuelta
# (sí al club: sus partes y la convocatoria)
DIAS_LARGA = 30
# Días que aguanta una baja que Transfermarkt ya da por acabada, a la espera de que
# algo confirme la vuelta; después se quita sin avisar
DIAS_SIN_CONFIRMAR = 21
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
        if not dudosa and not HOSPITAL.search(f) and (_sin_negar(ALTA, f, suyos, ajenos) or (vuelve and "convoca" in f)):
            lo_que_dice["estado"] = "alta"
        elif not dudosa and (_sin_negar(GRUPO, f, suyos, ajenos) or vuelve) and lo_que_dice.get("estado") != "alta":
            lo_que_dice["estado"] = "grupo"
        dias = _duracion(f, suyos, ajenos)
        if dias:
            lo_que_dice["dias"] = dias
    return lo_que_dice


def es_larga(vuelta: str | None, dia: date) -> bool:
    return bool(vuelta) and date.fromisoformat(vuelta[:10]) > dia + timedelta(days=DIAS_LARGA)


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


def sigue_de_baja(b: dict, altas: set[tuple], hoy: str) -> bool:
    """¿Se mantiene una baja que Transfermarkt ya no da por activa? Sí, hasta que
    se confirme el alta (`altas`: {(jugador_id, desde)}) o caduque sin noticias."""
    if (b["jugador_id"], b.get("desde")) in altas:
        return False
    fecha = b.get("fecha_estimada_vuelta") or b.get("desde")
    return not fecha or date.fromisoformat(fecha[:10]) >= date.fromisoformat(hoy) - timedelta(days=DIAS_SIN_CONFIRMAR)


def _refrescar_transfermarkt(bajas: list[dict], altas: set[tuple]) -> None:
    """Pone al día la fecha y el motivo de cada lesión con Transfermarkt."""
    from sync_transfermarkt import _activa, tm, traducir_lesion  # aquí dentro: se importan entre sí

    hoy = date.today().isoformat()
    for b in bajas:
        tm_id = (b.get("jugadores") or {}).get("tm_id")
        if not tm_id or b.get("fuente") == "oficial":
            continue
        try:
            lesiones = tm(f"/players/{tm_id}/injuries").get("injuries", [])
        except Exception as e:  # noqa: BLE001 - si la API falla, se queda como estaba
            print("Transfermarkt", tm_id, e)
            continue
        esta = next((l for l in lesiones if l.get("fromDate") == b.get("desde")), None)
        # Si esa acabó pero tiene otra (se curó y ahora está enfermo), pasa a la nueva
        if esta is None or not _activa(esta.get("fromDate"), esta.get("untilDate"), hoy):
            esta = next((l for l in lesiones if _activa(l.get("fromDate"), l.get("untilDate"), hoy)), None) or esta
        al_dia = {}
        if esta:
            al_dia = {
                "desde": esta.get("fromDate"),
                "fecha_estimada_vuelta": esta.get("untilDate"),
                "motivo": traducir_lesion(esta.get("injury") or ""),
            }
        if not (esta and _activa(esta.get("fromDate"), esta.get("untilDate"), hoy)):
            al_dia["activa"] = sigue_de_baja({**b, **al_dia}, altas, hoy)
        if any(b.get(k, True) != v for k, v in al_dia.items()):
            supabase.table("lesiones").update(al_dia).eq("jugador_id", b["jugador_id"]).eq("tipo", "lesion").eq(
                "fuente", "transfermarkt"
            ).execute()


# ── La web oficial: partes médicos y crónicas de los entrenamientos ─────────

WEB_OFICIAL = "https://sevillafc.es"


def _texto_oficial(pagina: str) -> str:
    """El texto de una noticia de sevillafc.es (va dentro del código de la página)."""
    return " ".join(_parrafos_oficiales(pagina)[:6])


def _parrafos_oficiales(pagina: str) -> list[str]:
    t = re.sub(r'self\.__next_f\.push\(\[1,"', "", pagina)
    t = t.replace("\\u003c", "<").replace("\\u003e", ">").replace("\\u0026", "&").replace('\\"', '"')
    vistos: list[str] = []
    for m in re.findall(r"<p[^>]*>([\s\S]*?)</p>", t):
        p = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m))).replace("\xa0", " ").strip()
        if len(p) > 40 and p not in vistos and not re.search(r"datos|socio|tratamiento|abonad", p, re.I):
            vistos.append(p)
    return vistos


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
                "oficial": True,
            }
        )
    return noticias


# ── Bajas nuevas que cuenta el club ─────────────────────────────────────────

# Qué tiene (lo primero que aparece da el motivo)
DOLENCIA = re.compile(
    r"molestias?|sobrecarga|rotura|lesion|esguince|contusion|golpe|gastroenteritis|fiebre|gripe|"
    r"proceso (?:febril|viral|virico|gripal)|virus|fractura|distension|elongacion|edema|tendinitis|"
    r"tendinopatia|fascitis|pubalgia|enfermedad|microrrotura",
    re.I,
)
# Que está fuera por ello (y no que lo superó)
FUERA = re.compile(
    r"sufr\w*|padec\w*|aquejad\w*|se cae|caido|no (?:se )?(?:ha|han) (?:participado|entrenado|ejercitado|podido)|no viaj\w*|"
    r"al margen|baja|pendiente de evolucion|servicios medicos|se retir\w*|no (?:estara|entra|se ejercit)\w*",
    re.I,
)
ENFERMEDAD = [
    (r"gastroenteritis", "Gastroenteritis"),
    (r"fiebre|febril", "Fiebre"),
    (r"gripe|gripal", "Gripe"),
    (r"virus|viral|virico", "Proceso vírico"),
]


def _plano(s: str) -> str:
    """Sin tildes pero con mayúsculas y la misma longitud (las posiciones valen)."""
    return "".join(unicodedata.normalize("NFD", c)[0] for c in s)


def _motivo(frase: str, inicio: int) -> str:
    """«una molestia en el isquiotibial de la pierna izquierda» -> «Molestia en el isquiotibial»."""
    resto = frase[inicio:]
    for patron, nombre in ENFERMEDAD:
        if re.match(rf"[\w\s]{{0,25}}?(?:{patron})", _plano(resto), re.I):
            return nombre
    trozo = re.split(r"[,.;:(]|\s(?:y|e|que|tras|por lo que|segun|tal y como|lo que|el (?:canterano|brasileno|jugador|futbolista|delantero|central|lateral|centrocampista))\b", resto)[0]
    trozo = re.sub(r"\s+de (?:la|su) pi\w*(?:\s+\w+)?.*$", "", trozo, flags=re.I)  # «de la pierna izquierda»
    # «… en el entrenamiento de hoy», «… durante la sesión»
    trozo = re.split(r"\s(?:en|durante) (?:el|la|los|las) (?:entrenamiento|sesion|sesión|partido|encuentro)|\s(?:hoy|ayer|este|esta)\b", trozo, flags=re.I)[0]
    palabras = trozo.split()[:7]
    while palabras and _plano(palabras[-1]).lower() in {"de", "del", "la", "el", "en", "su", "los", "las"}:
        palabras.pop()
    texto = " ".join(palabras)
    if texto.isupper():  # de un titular
        texto = texto.lower()
    return texto[:1].upper() + texto[1:] if texto else "Molestias"


def _menciones(texto: str, jugadores: list[dict]) -> list[tuple[int, str]]:
    """[(posición, jugador_id)] de los jugadores que nombra el texto: por su nombre
    entero, su apellido o su nombre de pila (si no se confunden con otro: en
    «Rafa Romero» no está Isaac Romero)."""
    plano = _plano(texto)
    partes = {j["id"]: _plano(j["nombre"]).split() for j in jugadores}
    cuenta: dict[str, int] = {}
    for p in partes.values():
        for w in {p[0].lower(), p[-1].lower()}:
            cuenta[w] = cuenta.get(w, 0) + 1
    vistos: list[tuple[int, str]] = []
    for jid, p in partes.items():
        claves = [(" ".join(p), None)]
        if len(p) > 1:
            ape, nom = p[-1].lower(), p[0].lower()
            if len(ape) >= 4 and cuenta[ape] == 1 and ape not in APELLIDOS_COMUNES:
                claves.append((p[-1], "ape"))
            if len(nom) >= 4 and cuenta[nom] == 1 and nom not in NOMBRES_COMUNES:
                claves.append((p[0], "nom"))
        for clave, tipo in claves:
            for m in re.finditer(rf"\b{re.escape(clave)}\b", plano, re.I):
                antes = re.search(r"(\S+)\s+$", plano[: m.start()])
                despues = re.match(r"\s+(\S+)", plano[m.end():])
                # «Rafa Romero» no es Isaac Romero; «Isaac Newton» no es Isaac Romero
                if tipo == "ape" and antes and antes.group(1)[:1].isupper() and not antes.group(1).endswith(".") \
                        and antes.group(1).lower() != p[0].lower():
                    continue
                if tipo == "nom" and despues and despues.group(1)[:1].isupper() and despues.group(1).lower() != p[-1].lower():
                    continue
                vistos.append((m.start(), jid))
    # Un jugador, una vez por sitio
    return sorted({(pos, jid) for pos, jid in vistos})


def bajas_del_parte(texto: str, jugadores: list[dict]) -> dict[str, str]:
    """{jugador_id: motivo} de los que el club cuenta que están fuera por una
    lesión o enfermedad. Con varios jugadores y varias dolencias en la misma
    frase, van por orden («… Isaac y Marcao, aquejados de X el canterano y de Y
    el brasileño»)."""
    bajas: dict[str, str] = {}
    for frase in re.split(r"(?<=[.!?;])\s+", texto):
        plano = _plano(frase)
        n = norm(frase)
        if not FUERA.search(plano) or GRUPO.search(n) or ALTA.search(n):
            continue
        dolencias = [m.start() for m in DOLENCIA.finditer(plano)]
        if not dolencias:
            continue
        ids = list(dict.fromkeys(jid for _, jid in _menciones(frase, jugadores)))
        if not ids:
            continue
        if len(ids) == 1:
            motivos = [_motivo(frase, dolencias[0])]
        elif len(dolencias) == len(ids):
            motivos = [_motivo(frase, d) for d in dolencias]
        else:
            motivos = ["Molestias"] * len(ids)
        for jid, motivo in zip(ids, motivos):
            # Lo más concreto gana («Molestias» solo si no hay otra cosa)
            if jid not in bajas or bajas[jid] == "Molestias":
                bajas[jid] = motivo
    return bajas


def _bajas_oficiales(noticias: list[dict], bajas: list[dict], seguimiento: dict, ahora: datetime) -> list[dict]:
    """Apunta como baja a quien el club da por lesionado o enfermo en los últimos
    3 días y no tiene ya una baja. Devuelve las nuevas."""
    jugadores = supabase.table("jugadores").select("id, nombre").eq("activo", True).execute().data
    con_baja = {b["jugador_id"] for b in bajas}
    nuevas: dict[str, dict] = {}
    for n in noticias:
        fecha = _fecha(n["fecha"])
        if fecha < ahora - timedelta(days=3):
            continue
        dia = fecha.astimezone(MADRID).date().isoformat()
        for jid, motivo in bajas_del_parte(f"{n.get('resumen') or ''} {n['titulo']}.", jugadores).items():
            s = seguimiento.get(jid)
            # Ya la tiene, o esta ya se apuntó (y quizá ya volvió)
            if jid in con_baja or (s and (s.get("desde") or "") >= dia):
                continue
            if jid in nuevas and nuevas[jid]["motivo"] != "Molestias":
                continue
            nuevas[jid] = {
                "jugador_id": jid,
                "tipo": "lesion",
                "motivo": motivo,
                "desde": dia,
                "fecha_estimada_vuelta": None,
                "activa": True,
                "fuente": "oficial",
            }
    if nuevas:
        supabase.table("lesiones").insert(list(nuevas.values())).execute()
    return list(nuevas.values())


def _limpiar_oficiales(seguimiento: dict, hoy: date) -> None:
    """Las bajas del club acaban con el alta, o a las 3 semanas sin noticias (si
    fuera larga, ya la tendría Transfermarkt)."""
    for b in (
        supabase.table("lesiones").select("jugador_id, desde").eq("fuente", "oficial").execute().data
    ):
        s = seguimiento.get(b["jugador_id"])
        alta = s and s.get("desde") == b["desde"] and s.get("estado") == "alta"
        vieja = b["desde"] and date.fromisoformat(b["desde"]) < hoy - timedelta(days=21)
        if alta or vieja:
            supabase.table("lesiones").delete().eq("jugador_id", b["jugador_id"]).eq("fuente", "oficial").execute()


# ── La lista de convocados ──────────────────────────────────────────────────

MADRID = ZoneInfo("Europe/Madrid")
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
            trozos = re.split(r",\s*|\s+[ye]\s+(?=[A-ZÁÉÍÓÚÑ])|(?<=[a-záéíóúñ]\s[A-Z]\.)\s+(?=[A-ZÁÉÍÓÚÑ])", frase)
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
    """Los convocados del partido de estos días, de la noticia oficial del club."""
    partido = (
        supabase.table("partidos")
        .select("fecha, rival")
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
    rival = [
        p for p in re.split(r"[^a-z0-9]+", norm(partido[0]["rival"]))
        if len(p) >= 4 and p not in {"club", "futbol", "real", "balompie", "union"}
    ]
    try:
        portada = httpx.get(f"{WEB_OFICIAL}/actualidad/noticias", headers=CABECERAS, timeout=10).text
    except Exception:  # noqa: BLE001 - sin la web oficial no hay lista
        return None
    slugs = [
        s
        for s in dict.fromkeys(
            re.findall(r"actualidad/noticias/((?:convocatoria|lista|convocados|citados)[a-z0-9-]*)", portada)
        )
        if not re.search(r"femenin|sevilla-atletico|juvenil|cantera|sub-?\d|seleccion|espana", s)
        and (not rival or any(p in s for p in rival))
    ]
    for slug in slugs[:3]:
        try:
            pagina = httpx.get(f"{WEB_OFICIAL}/actualidad/noticias/{slug}", headers=CABECERAS, timeout=10).text
        except Exception:  # noqa: BLE001
            continue
        m = re.search(r'datePublished\\?"\s*:\s*\\?"([^"\\]+)', pagina)
        if not m:
            continue
        fecha = datetime.strptime(m.group(1)[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        if not inicio - timedelta(days=4) <= fecha <= inicio:
            continue
        lista = nombres_de_la_lista(_parrafos_oficiales(pagina))
        if len(lista) >= 10:
            return lista, fecha
    return None


def _bajas_activas() -> list[dict]:
    return (
        supabase.table("lesiones")
        .select("jugador_id, desde, motivo, fecha_estimada_vuelta, fuente, jugadores(nombre, tm_id)")
        .eq("activa", True)
        .eq("tipo", "lesion")
        .execute()
        .data
    )


def sync_lesiones() -> dict:
    ahora = datetime.now(timezone.utc)
    # Una sanción sí acaba en su fecha, aunque Transfermarkt esté caído y no la quite
    supabase.table("lesiones").delete().eq("tipo", "sancion").lt(
        "fecha_estimada_vuelta", ahora.astimezone(MADRID).date().isoformat()
    ).execute()
    seguimiento = {
        s["jugador_id"]: s for s in supabase.table("seguimiento_lesiones").select("*").execute().data
    }
    # Lo que cuenta el club: los partes nuevos dan bajas que Transfermarkt aún no tiene
    oficiales = _noticias_oficiales(ahora - timedelta(days=10))
    _limpiar_oficiales(seguimiento, ahora.astimezone(MADRID).date())
    nuevas_oficiales = _bajas_oficiales(oficiales, _bajas_activas(), seguimiento, ahora)
    bajas = _bajas_activas()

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
    noticias = sorted(noticias + oficiales, key=lambda n: _fecha(n["fecha"]))
    nombres = {b["jugador_id"]: _apellidos((b.get("jugadores") or {}).get("nombre") or "") for b in bajas}

    vuelta_prevista = {b["jugador_id"]: b.get("fecha_estimada_vuelta") for b in bajas}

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
            if not n.get("oficial") and es_larga(vuelta_prevista[jugador_id], fecha.date()):
                dice.pop("estado", None)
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

    _refrescar_transfermarkt(bajas, {(j, s.get("desde")) for j, s in seguimiento.items() if s["estado"] == "alta"})

    return {
        "lesionados": len(bajas),
        "cambios": cambios,
        "convocados": len(conv[0]) if conv else 0,
        "bajas_del_club": len(nuevas_oficiales),
    }


if __name__ == "__main__":
    print(sync_lesiones())
