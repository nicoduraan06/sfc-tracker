"""Casos reales para el filtro de noticias. Se ejecuta con: python test_relevancia.py

Cuando se cuele una noticia que no toca (o falte una que sí), se añade aquí.
"""

from clasificador import es_otro_deporte
from relevancia import es_de_otra_seccion, es_del_sevilla, es_publicidad

CLAVES = {"agoume", "carmona", "castrin", "ejuke", "fofana", "cardoso", "salas", "guridi"}
NOMBRES = {"juan iglesias", "isaac romero", "ruben vargas", "miguel sierra", "kike salas"}

# (medio, titular, resumen, secciones, texto completo o None)
SI = [
    ("El Sevillista", "David Losada viaja a Barcelona con 18 jugadoras", "", ["Sevilla FC Femenino"], "sevilla"),
    ("El Sevillista", "Los números del Elche 0-0 Sevilla", "", [], "sevilla"),
    ("Marca", "Isaac Romero se supera", "El delantero lebrijano ha marcado cinco goles", ["Sevilla FC"], ""),
    ("Mundo Deportivo", "Vargas no va con Suiza por una gastroenteritis", "Ruben Vargas, extremo del Sevilla, no se incorporará", ["Sevilla"], "extremo del sevilla"),
    ("Mundo Deportivo", "El Olympiacos va a por Vargas", "Quiere los servicios de Rubén Vargas", ["Sevilla"], ""),
    ("Muchodeporte", "Adrián Pérez renueva hasta 2030", "El lateral amplía con el Sevilla FC", ["Sevilla FC"], ""),
    ("Muchodeporte", "Agoumé jugó infiltrado ante el Málaga", "", [], None),
    ("Vamos Mi Sevilla", "Baja de última hora en el Betis de cara al derbi", "", ["Actualidad"], "sevilla"),
    ("Estadio Deportivo", "Una sequía contagiosa", "Los nervionenses no vieron puerta", ["Sevilla FC"], "nervion sevilla sevilla sevilla"),
    # Exsevillistas en otros equipos
    ("Vamos Mi Sevilla", "Dura sanción a Monchi tras su rajada sobre el VAR", "El Comité ha impuesto a Monchi dos…", ["Actualidad"], "publicado en vamos mi sevilla fc"),
    ("Muchodeporte", "Julen Lopetegui deja la selección de Qatar", "El exentrenador del Sevilla alcanza un acuerdo", ["Hoy es noticia..."], "el exentrenador del sevilla"),
    ("Estadio Deportivo", "Oficial: Míchel encuentra nuevo equipo", "El extécnico sevillista dirigirá al Shabab Al Ahli", [], None),
    ("Estadio Deportivo", "Sergio Ramos y su colección de coches de lujo", "El ex del Sevilla y Real Madrid no oculta su gusto", ["Sergio Ramos"], "el ex del sevilla"),
    ("Estadio Deportivo", "La vuelta de Munir: tenía muchas ganas de regresar", "El delantero del Albacete", ["Albacete"], "jugó en el sevilla"),
]
NO = [
    ("Estadio Deportivo", "Isco retira las astillas del empate del Betis", "El malagueño", ["Real Betis"], "ante el sevilla"),
    ("Estadio Deportivo", "Koundé apunta al once del Barcelona", "El lateral francés", ["Barcelona"], "barcelona"),
    ("Muchodeporte", "El Zamora, próximo rival del Betis en la Copa", "El conjunto castellanoleonés, que cuenta en sus filas con el exsevillista Campaña", ["Real Betis Balompié"], None),
    ("El Sevillista", "España arranca la defensa de su trono en el Grupo C frente a Australia, Malaui y Argentina", "La selección española ya tiene hoja de ruta", ["Selecciones"], "la jugadora del sevilla"),
    ("El Sevillista", "Se rompe la inversión de Pau Gasol en la Liga F", "", [], "liga f"),
    ("Muchodeporte", "Camas prepara su Carrera Nocturna Memorial J. M. Salas", "", ["Polideportivo"], "camas"),
    ("Estadio Deportivo", "Mini crisis del Como: dos derrotas seguidas", "Caen en el derbi de la Lombardía", ["Real Betis"], "derbi"),
    ("Estadio Deportivo", "El primer derbi chico de la temporada ya tiene fecha", "Los verdiblancos ante el rival franjirrojo", ["Real Betis"], "derbi"),
    ("Estadio Deportivo", "Wesley Fofana vuelve con el Chelsea", "El central francés", ["Chelsea"], "chelsea"),
]

# (titular, enlace, ¿se descarta por la sección o por ser de otro deporte?)
SECCIONES = [
    ("Motocross Freestyle (La Puebla de Cazalla - Sevilla)", "https://www.muchodeporte.com/agenda/motocross/", True),
    ("El MT400 Sevilla consolida su proyección con cerca de 150 tenistas", "https://www.muchodeporte.com/deporte-andaluz/mt400/", True),
    ('Andrés Jiménez presenta en Carmona su "loca historia del básquet"', "https://www.muchodeporte.com/polideportivo/andres/", True),
    ("Lucas Bermúdez da el primer triunfo al Betis antes del derbi", "https://www.muchodeporte.com/real-betis/lucas/", True),
    ("El alcalde ve compatible que Sevilla y Betis compartan La Cartuja", "https://www.muchodeporte.com/real-betis/alcalde/", False),
    ("Peque, intervenido de su rodilla en Madrid", "https://www.muchodeporte.com/sevilla-fc/peque/", False),
]


def probar() -> int:
    fallos = 0
    for titular, enlace, fuera in SECCIONES:
        if (es_otro_deporte(titular) or es_de_otra_seccion(titular, enlace, NOMBRES)) != fuera:
            fallos += 1
            print("FALLA sección:", titular)
    for casos, esperado in ((SI, True), (NO, False)):
        for medio, titular, resumen, secciones, texto in casos:
            if es_del_sevilla(titular, resumen, medio, CLAVES, NOMBRES, secciones, texto) != esperado:
                fallos += 1
                print("FALLA:", "debería entrar" if esperado else "se cuela", "|", titular)
    if not es_publicidad("Cómo los creadores pueden monetizar su pasión con el Programa de Influencers de Temu"):
        fallos += 1
        print("FALLA: se cuela publicidad")
    print(f"{len(SI) + len(NO) + len(SECCIONES) + 1 - fallos} bien, {fallos} mal")
    return fallos


if __name__ == "__main__":
    raise SystemExit(1 if probar() else 0)
