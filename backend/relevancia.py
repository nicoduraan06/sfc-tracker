"""Decide si una noticia va de verdad del Sevilla FC.

Ningún medio se da por bueno sin mirar: hasta los blogs sevillistas publican de
la selección, de exjugadores o publicidad. Se mira, por este orden:
  1. el titular: si nombra al Sevilla o a alguien de la plantilla, vale
  2. si va de un exsevillista en su nuevo equipo, también vale (pero no su vida
     privada, ni si solo se le nombra de pasada)
  3. la sección en la que la ha puesto el medio ("Sevilla FC", "Selecciones"...)
  4. cuánto habla del Sevilla el texto: una mención suelta no cuenta

Todo se compara sin tildes y en minúsculas.
"""

import re

from clasificador import EX_SEVILLA, norm

# Publicidad: apuestas y artículos patrocinados
PUBLICIDAD = (
    r"bet365|apuestas|pronostico|cuotas|predicciones|\bcasinos?\b|codigo promocional|"
    r"\btemu\b|\bshein\b|aliexpress|influencers?\b|monetizar|patrocinado por"
)

# Expresiones que hablan del Sevilla FC, y no de la ciudad o de otro club con
# "Sevilla" en el nombre
DEL_SEVILLA = (
    r"sevilla ?fc|sevilla f\.c|sevillistas?\b|sevillismo|nervion|pizjuan|sevilla (atletico|femenino)|\bbiris\b|"
    r"sevilla ?[-–:]|[-–:] ?sevilla\b|\bsevilla (cf|y (el )?betis)\b|(betis|derbi) y (el )?sevilla|"
    r"del nido|garcia plaza|sevilla vs|\d ?sevilla\b|"
    r"(un|una|este|ese|su|nuevo|gran|aspirante) sevilla\b|"
    r"\bsevilla (quiere|busca|gana|pierde|empata|se pone|suma|cae)|"
    r"\b(el|del|al) sevilla\b"
)

# Otras formas de decir "ex del Sevilla", además de las de clasificador.py
EX = EX_SEVILLA + r"|\bex del sevilla\b"

# Exsevillistas que se reconocen solo por el nombre en el titular. A los demás se
# les reconoce porque el resumen empieza con "El exjugador del Sevilla..."
EXSEVILLISTAS = (
    r"\b(monchi|lopetegui|almeyda|mendilibar|sampaoli|garcia pimienta|unai emery|jesus navas|"
    r"sergio ramos|rafa mir|joan jordan|nianzou|lukebakio|juanlu|loic bade|kounde|rakitic|banega|"
    r"en-nesyri|ocampos|papu gomez|marcos acuna|erik lamela|diego carlos|djibril sow|gudelj|"
    r"nyland|januzaj|azpilicueta|alexis sanchez|akor adams|batista mendy|bryan gil|oliver torres|"
    r"carlos fernandez|mariano diaz|luis fabiano|kanoute|dani alves)\b"
)
# De un exsevillista interesa el fútbol, no los cotilleos
VIDA_PRIVADA = (
    r"coches?\b|\blujos?\b|deportivo rojo|churros|mansion|vivienda|\bboda\b|\bnovia\b|"
    r"\besposa\b|pilar rubio|vacaciones|tatuaje"
)

# Apellidos de la plantilla que también llevan otros futbolistas (o una carrera
# popular): solos no bastan, el resto de la noticia tiene que confirmarlo
COMPARTIDOS = {"fofana", "cardoso", "salas", "correia", "suazo", "guillen"}

# Secciones con las que cada medio etiqueta lo del Sevilla y lo que no lo es
SECCION_SEVILLA = r"\bsevilla (fc|atletico|femenino|c|d)\b|^sevilla$|sevilla fc"
SECCION_AJENA = r"seleccion|polideportivo|betis|baloncesto|internacional"

# Medios de los que leemos el canal general: ahí la etiqueta "Sevilla FC" la lleva
# casi cualquier cosa y hace falta que también lo diga el resumen
GENERALISTAS = {"estadio deportivo"}
# Blogs que casi solo escriben del Sevilla
SEVILLISTAS = {"javisfc", "vamos mi sevilla", "el sevillista"}


def es_publicidad(titulo: str) -> bool:
    return re.search(PUBLICIDAD, norm(titulo)) is not None


def _sin_ex(texto: str) -> str:
    return re.sub(EX, " ", texto)


def _habla(texto: str) -> bool:
    return re.search(DEL_SEVILLA, texto) is not None


def _va_de_un_ex(titulo: str, resumen: str, confirmado: bool) -> bool:
    """confirmado: si el medio o el texto relacionan la noticia con el Sevilla (hay
    demasiadas noticias de Koundé o Emery que no lo nombran)."""
    if re.search(VIDA_PRIVADA, titulo):
        return False
    if re.search(EX, titulo) or (re.search(EXSEVILLISTAS, titulo) and confirmado):
        return True
    # Al principio del resumen es el protagonista; más adelante, una mención de pasada
    m = re.search(EX, resumen)
    return m is not None and m.start() < 15


def es_de_exsevillista(titulo: str, resumen: str | None, claves: set[str], nombres: set[str]) -> bool:
    """Si la noticia va de un ex y no del Sevilla: se guarda como "general", para que
    un fichaje o un partido suyo no parezca nuestro."""
    t = norm(titulo)
    if _habla(_sin_ex(t)) or any(n in t for n in nombres) or set(re.findall(r"[a-z0-9]+", t)) & claves:
        return False
    return _va_de_un_ex(t, norm(resumen or ""), True)


def es_del_sevilla(
    titulo: str,
    resumen: str | None,
    medio: str,
    claves: set[str],
    nombres: set[str],
    secciones: list[str] | None = None,
    cuerpo: str | None = None,
) -> bool:
    """claves: apellidos poco comunes de la plantilla. nombres: nombre y apellido.
    cuerpo: todo el texto que da el canal (None si no se tiene)."""
    t = norm(titulo)
    r = norm(resumen or "")
    texto = norm(cuerpo) if cuerpo is not None else r
    secc = [norm(s) for s in secciones or []]
    en_seccion = any(re.search(SECCION_SEVILLA, s) for s in secc)
    ajena = any(re.search(SECCION_AJENA, s) for s in secc) and not en_seccion
    blog = norm(medio) in SEVILLISTAS
    menciones = len(re.findall(r"sevilla|nervion|pizjuan", _sin_ex(texto)))

    # 1. El titular. Con "exsevillista" en el titular también entra (sale como "general")
    if _habla(t):
        return True
    if any(n in t for n in nombres):
        return True
    apellidos = set(re.findall(r"[a-z0-9]+", t)) & claves
    if apellidos:
        return bool(apellidos - COMPARTIDOS) or blog or en_seccion or menciones > 0

    # 2. Exsevillistas en su nuevo equipo
    if _va_de_un_ex(t, r, blog or en_seccion or re.search(EX + r"|sevilla\b", texto) is not None):
        return True

    # 3. La sección
    if ajena:
        return _habla(_sin_ex(r))
    solo_ex = re.search(EX, r) is not None and not _habla(_sin_ex(r))
    if solo_ex:
        return False
    if norm(medio) in GENERALISTAS:
        # Que lo diga el resumen y que el texto le dedique algo más que una línea
        if not (_habla(_sin_ex(r)) or any(n in r for n in nombres)):
            return False
        return en_seccion and menciones >= 3 if cuerpo is not None else True
    if en_seccion:
        return True

    # 4. El texto
    if _habla(_sin_ex(r)) or any(n in r for n in nombres):
        return True
    return blog and ("derbi" in t or menciones >= 2)
