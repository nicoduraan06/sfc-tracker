"""Clasifica una noticia del Sevilla por su titular (y su resumen si hace falta).

Categorías: fichaje, rumor, lesion, partido, club, cantera y general.

Criterios, en este orden:
  1. cantera  -> filial, juveniles o femenino (aunque hablen de fichajes o lesiones)
  2. fichaje  -> (en la web, "Traspasos") solo movimientos CONFIRMADOS: "oficial",
                 "firma hasta 2029", "llega cedido", "anuncia el fichaje"... sin
                 ninguna palabra de duda y en los que entra o sale alguien del
                 Sevilla (lo que hace un exsevillista en otro club no cuenta)
  3. lesion   -> lesiones o sanciones de un jugador del Sevilla (si el titular no
                 nombra al Sevilla ni a un jugador suyo, es de otro equipo)
  4. rumor    -> mercado sin confirmar: interés, negociaciones, ofertas, cláusulas...
  5. club     -> institucional: junta, accionistas, directiva, estadio, abonos...
  6. partido  -> previas, crónicas, convocatorias, alineaciones, horarios, árbitros...
  7. general  -> todo lo demás

Todo se compara sin tildes y en minúsculas.
"""

import re
import unicodedata

# Medios de los que nos fiamos para dar algo como OFICIAL (y avisar al móvil).
# Lo que digan los blogs sevillistas como "oficial" se queda en rumor.
MEDIOS_FIABLES = {"marca", "mundo deportivo", "estadio deportivo", "sevilla fc"}


def es_fiable(medio: str | None) -> bool:
    return norm(medio or "") in MEDIOS_FIABLES


CANTERA = (
    r"sevilla atletico|sevilla c\b|cantera|canteran|filial|juvenil|cadete|infantil|"
    r"alevin|benjamin|youth league|division de honor|femenino|jugadoras|sevilla fc femenino|"
    r"\bliga f\b|primera federacion|segunda federacion|tercera federacion"
)

# Movimientos ya cerrados
CONFIRMADO = (
    r"^oficial\b|\boficial ?[:,|]|\bes oficial\b|\bya es oficial\b|\bhace oficial\b|"
    r"nuevo jugador del sevilla|ficha por el sevilla|firma por el sevilla|firma con el sevilla|"
    r"firma hasta (el )?(junio de )?20\d\d|renueva hasta|renueva con el sevilla|renueva su contrato|"
    r"amplia su contrato|llega cedido|llega libre|cierra el fichaje|fichaje cerrado|cerrado el fichaje|"
    r"anuncia (el fichaje|la llegada|la incorporacion|la cesion|la salida|el traspaso|la renovacion|la venta)|"
    r"presentado como (nuevo )?jugador|presentacion (oficial )?(de|del) (nuevo )?(jugador|fichaje)|"
    r"primer fichaje del|nuevo fichaje del sevilla|"
    r"rescinde|rescision|desvinculacion|se desvincula|traspasado al|vendido al|"
    r"se marcha cedido|sale cedido|here we go"
)

# Palabras que convierten cualquier movimiento en rumor
DUDA = (
    r"\?|podria|podrian|estaria|estarian|\bseria\b|quiere|querria|interes|interesa|negocia|"
    r"sondea|suena|opcion|candidat|pretende|baraja|objetivo|en la agenda|piensa en|apunta a|"
    r"tantea|pregunta por|posible|en la orbita|en la lista|cerca de|a punto|ultima|acerca|"
    r"avanza|estudia|valora|propuesta|oferta|busca|alternativa|plan b|preguntan|"
    r"segun|apuesta por|se plantea|no descarta|descarta"
)

# Términos que por sí solos ya hablan de mercado
MERCADO = (
    r"fichaj|fichar|traspaso\b(?! de poderes)|traspasar|cesion|cedid|clausula|"
    r"mercado (de|invernal|estival)|(al|el|del) mercado\b|incorporac|refuerzo|renovac|"
    r"en la agenda|duplica su precio|precio de salida|cubrir la baja|seguimiento|"
    r"apostar por|vinculan|se posiciona|dispuesto a pagar|"
    r"renovar|salida del|salida de|sustituto|recambio|lateral para|delantero para|"
    r"central para|extremo para|mediocentro para|portero para"
)

# Términos de mercado que necesitan además una palabra de duda
MERCADO_DEBIL = r"contrato|firmar|millones|libre\b|invierno|enero|verano|llegada|venta\b|vender|marcharse"

LESION = (
    r"lesion|lesionad|rotura|\broto\b|fractur|esguince|parte medico|molestias|dolencia|"
    r"sobrecarga|elongacion|fibrilar|\boperado\b|operacion de (rodilla|tobillo|hombro|menisco)|"
    r"quirofano|recaida|alta medica|dolor\b|rodilla|tobillo|muscular|tendon|isquio|gemelo|"
    r"vuelve a entrenar|regresa al grupo|vuelven? al grupo|se reincorpora|se prueba|de vuelta|se recupera|recuperado|recuperacion|enfermeria|"
    r"tiempo de baja|semanas de baja|meses de baja|\bde baja\b|"
    r"\bbaja (por|para|ante|contra|en|hasta|de)\b|\bbajas\b|ausencias|"
    r"sancion|sancionad|apercibid|expulsad|expulsion|tarjeta roja|suspension|"
    r"a una amarilla|perderse|se pierde|lo pierde|adios a la temporada|duda para|en duda|"
    r"no viaja|fuera de la convocatoria|descartado (para|ante|contra)"
)

CLUB = (
    r"junta (general|de accionistas)|accionist|presidente|del nido|\bconsejo\b|dueno|"
    r"venta del (sevilla|club)|comprador|compra del|accionariado|goldman|beneficios|"
    r"eleccion|directiva|director deportivo|nuevo estadio|reforma del estadio|"
    r"ramon sanchez-pizjuan|socios|abonad|abono|entradas|taquilla|economi|"
    r"ampliacion de capital|limite salarial|cuentas|deuda|propiedad del club|inversor|"
    r"fondo de inversion|patrocin|fundacion|aniversario|homenaje|comunicado del club"
)

# Afición y ambiente: van después de "partido" para que "dónde ver ... guía para
# los aficionados" sea un partido
AFICION = r"aficion|aficionad|biris|gol norte|\bpena\b|tifo|sevillismo|redes sociales|viral"

PARTIDO = (
    r"previa|cronica|convocatoria|convocad|alineacion|alineaciones|\bonce\b|horario|"
    r"donde ver|como ver|television|en tv|\btv\b|arbitr|\bvar\b|rueda de prensa|"
    r"victoria|derrota|empate|\bgana\b|\bpierde\b|golea|goleada|remontada|"
    r"\d+ ?- ?\d+|jornada|partido|eliminatoria|derbi|en directo|minuto a minuto|"
    r"resumen|goles del|notas del|notas de los|uno a uno|puntuaciones|tras el partido|"
    r"sevilla - |- sevilla|"
    r"entrenamiento|entrena|sesion|garcia plaza|tecnico|rival|\bvs\b|ante el|contra el|"
    r"\bcta\b|arbitral|penalti|gol anulado|anoeta|sanchez-pizjuan|copa del rey"
)


# Otros deportes y clubes de Sevilla que no son el Sevilla FC
OTROS_DEPORTES = (
    r"baloncesto|basket|\bacb\b|balonmano|\bbm\b|waterpolo|\bcw sevilla|futbol sala|voleibol|"
    r"\brugby\b|\bhockey\b|\btenis\b|\bpadel\b|\bgolf\b|\bremo\b|\byolas\b|atletismo|ciclismo|"
    r"\bnba\b|\bwnba\b|euroliga|eurobasket|celtics|\blakers\b|\bwarriors\b|\bknicks\b|"
    r"\bnfl\b|formula 1|\bf1\b|motogp|motocross|motociclismo|basquet|\basobal\b|\btenistas?\b|"
    r"cajasol|gardenstore|"
    r"real betis balompie - web oficial|lista de convocados del real betis"
)


def es_otro_deporte(titulo: str) -> bool:
    return re.search(OTROS_DEPORTES, norm(titulo)) is not None


def norm(texto: str) -> str:
    t = unicodedata.normalize("NFD", (texto or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


# Menciones a antiguos jugadores o técnicos: "el exsevillista", "el extécnico
# sevillista", "exjugador del Sevilla"... No hacen que la noticia sea del Sevilla
EX_SEVILLA = (
    r"\bex[ -]?sevillistas?\b|"
    r"\bex[ -]?(jugador|tecnico|entrenador|futbolista|capitan|portero|defensa|lateral|central|"
    r"centrocampista|mediocentro|extremo|delantero|director deportivo|presidente)(es)? "
    r"(sevillistas?|del sevilla|de nervion|nervionense)\b|"
    r"\bantiguo (jugador|tecnico|entrenador) del sevilla\b|\bpaso por (el sevilla|nervion)\b"
)


def _mueve_al_sevilla(titulo: str, claves: set[str]) -> bool:
    """Si el traspaso es del Sevilla: el titular nombra al club (sin contar las
    menciones a exsevillistas) o a un jugador de la plantilla."""
    return _menciona_sevilla(re.sub(EX_SEVILLA, " ", titulo), claves)


def _hay(patron: str, texto: str) -> bool:
    return re.search(patron, texto) is not None


def _menciona_sevilla(texto: str, claves: set[str]) -> bool:
    palabras = set(re.findall(r"[a-z0-9]+", texto))
    return "sevilla" in texto or "sevillista" in texto or "nervion" in texto or bool(palabras & claves)


def clasificar(titulo: str, resumen: str = "", claves: set[str] | None = None) -> str:
    """claves: apellidos de la plantilla, sin tildes."""
    claves = claves or set()
    t = norm(titulo)
    contexto = norm(f"{titulo} {resumen}")

    if _hay(CANTERA, t):
        return "cantera"

    # Movimientos de otros (un exsevillista o un extécnico que cambia de club):
    # salen en las noticias, pero como "general", nunca como traspaso ni rumor
    del_sevilla = _mueve_al_sevilla(t, claves)
    if not del_sevilla and (_hay(CONFIRMADO, t) or (_hay(EX_SEVILLA, t) and _hay(MERCADO, t))):
        return "general"

    # Movimiento confirmado: traspaso solo si entra o sale alguien del Sevilla
    if _hay(CONFIRMADO, t):
        return "rumor" if _hay(DUDA, t) else "fichaje"

    # "Fulano podría venir a cubrir la baja de Carmona" es un rumor, no una lesión
    if _hay(MERCADO, t) and _hay(DUDA, t):
        return "rumor"

    if _hay(LESION, t) and _menciona_sevilla(contexto, claves):
        return "lesion"

    if _hay(MERCADO, t) or (_hay(MERCADO_DEBIL, t) and _hay(DUDA, t)):
        return "rumor"

    if _hay(CLUB, t):
        return "club"

    if _hay(PARTIDO, t):
        return "partido"

    if _hay(AFICION, t):
        return "club"

    # Si el titular no aclara nada, se mira también el resumen
    if resumen:
        # Un "oficial" solo en el resumen no basta: suele ser contexto antiguo
        # ("fue vendido al Benfica en 2025..."), así que no cuenta como traspaso
        if _hay(CONFIRMADO, contexto):
            return "general"
        if _hay(MERCADO, contexto):
            return "rumor"
        if _hay(PARTIDO, contexto):
            return "partido"

    return "general"
