"""Exjugadores, extécnicos y exdirectivos del Sevilla, para reconocer sus noticias.

Sin tildes y en minúsculas. Si el apellido solo ya es inconfundible ("rakitic") va
solo; si hay más gente que se llama igual ("navas", "sarabia"), va con el nombre.
Para añadir a alguien basta con ponerlo en su grupo, separado por comas.
Isco y Simeone no están a propósito: traerían a diario noticias del Betis y el Atlético.
"""

import re

TECNICOS_Y_DIRECTIVOS = """
monchi, victor orta, oscar arias, antonio cordon, pepe castro, lopetegui, almeyda, mendilibar,
sampaoli, garcia pimienta, unai emery, emery, quique sanchez flores, diego alonso,
eduardo berizzo, vincenzo montella, pablo machin, joaquin caparros, caparros, juande ramos,
manolo jimenez, antonio alvarez, gregorio manzano, marcelino garcia toral, marcelino,
michel gonzalez, carlos bilardo
"""

ULTIMOS_ANOS = """
jesus navas, sergio ramos, rafa mir, joan jordan, nianzou, lukebakio, juanlu, loic bade, bade,
kounde, rakitic, en-nesyri, ocampos, papu gomez, marcos acuna, huevo acuna, erik lamela,
lamela, diego carlos, djibril sow, gudelj, nyland, januzaj, azpilicueta, alexis sanchez,
akor adams, batista mendy, bryan gil, oliver torres, carlos fernandez, mariano diaz, suso,
yassine bounou, bounou, dmitrovic, fernando reges, thomas delaney, kasper dolberg,
dolberg, alex telles, karim rekik, rekik, gonzalo montiel, ludwig augustinsson, augustinsson,
anthony martial, tecatito, jesus corona, munir el haddadi, munir, luuk de jong, aleix vidal,
sergio escudero, sergi gomez, tomas vaclik, vaclik, pape gueye, loic remy, boubakary soumare,
soumare, hannibal mejbri, mejbri, kelechi iheanacho, iheanacho, valentin barco, saul niguez,
albert sambi lokonga, lokonga, stanis idumbo, idumbo, alejo veliz, pau lopez, oscar rodriguez,
adria pedrosa, pedro ortiz, alberto flores, federico gattoni, gattoni, luismi cruz,
alvaro pascual, ivan romero
"""

DE_2013_A_2020 = """
banega, carlos bacca, bacca, kevin gameiro, gameiro, vitolo, krychowiak, mbia, nzonzi, n'zonzi,
lenglet, ben yedder, pablo sarabia, franco vazquez, mudo vazquez, joaquin correa, tucu correa,
luis muriel, andre silva, simon kjaer, kjaer, gabriel mercado, quincy promes, promes,
roque mesa, ibrahim amadou, maxime gonalons, gonalons, javier hernandez chicharito, chicharito,
rony lopes, vicente iborra, iborra, daniel carrico, carrico, nico pareja, coke andujar,
tremoulinas, benoit tremoulinas, timothee kolodziejczak, kolodziejczak, adil rami, sergio rico,
beto pimparel, david soria, samir nasri, nasri, stevan jovetic, jovetic, ganso, luciano vietto,
vietto, hiroshi kiyotake, kiyotake, matias kranevitter, kranevitter, mariano ferreira,
yevhen konoplyanka, konoplyanka, fernando llorente, ciro immobile, immobile,
michael krohn-dehli, krohn-dehli, gerard deulofeu, deulofeu, denis suarez, iago aspas, aspas,
jose antonio reyes, marko marin, piotr trochowski, trochowski, alberto moreno, federico fazio,
fazio, jairo samperio, diogo figueiras, sebastian cristoforo, cristoforo, sebastien corchia,
corchia, johannes geis, guido pizarro, layun, sandro ramirez, wober, maximilian wober,
alejandro pozo, jose campana, raul rusescu, rusescu, juan soriano, borja lasso, curro sanchez,
jose amo, juan cala, bernardo espinosa, rodri rios, antonio luna
"""

LA_EPOCA_DE_LOS_TITULOS = """
luis fabiano, kanoute, dani alves, antonio puerta, andres palop, palop, javi navarro,
ivica dragutinovic, dragutinovic, julien escude, escude, david castedo, enzo maresca, maresca,
christian poulsen, poulsen, seydou keita, adriano correia, diego capel, capel, diego perotti,
perotti, alvaro negredo, negredo, javier saviola, saviola, aleksandr kerzhakov, kerzhakov,
ernesto chevanton, chevanton, julio baptista, jose luis marti, pep marti, aquivaldo mosquera,
sebastien squillaci, squillaci, abdoulay konko, konko, didier zokora, zokora, romaric,
lautaro acosta, arouna kone, aldo duscher, duscher, fernando navarro, morgan de sanctis,
de sanctis, javi varas, gary medel, geoffrey kondogbia, kondogbia, alexis ruano, emir spahic,
spahic, martin caceres, manu del moral, tiberio guarente, guarente, luca cigarini, cigarini,
mouhamadou dabo, hedwiges maduro, stankevicius, marius stankevicius, alejandro alfaro,
kepa blanco, andreas hinkel, hinkel, ariza makukula, makukula, jordi lopez felpeto,
pablo alfaro, fredi lobo, francisco casquero, antonito ramiro, aitor ocio, jesuli, dario silva,
luis alberto, carlos marchena, antonio notario, paco gallardo
"""

HISTORICOS = """
diego armando maradona, maradona, davor suker, suker, bebeto,
ivan zamorano, toni polster, polster, rinat dasaev, dasaev, juan carlos unzue, unzue,
robert prosinecki, prosinecki, rafa paz, enrique montero, hector scotta, scotta,
daniel bertoni, francisco lopez alfaro, marcelo otero, vassilis tsiartas, tsiartas,
juan carlos carvallo, nicolas olivera, inti podesta, monchu, manolo cardo, pablo blanco,
biri biri, enrique lora
"""


def _limpia(texto: str) -> set[str]:
    return {n.strip() for n in re.split(r"[,\n]", texto) if n.strip()}


NOMBRES = set().union(
    *map(
        _limpia,
        (TECNICOS_Y_DIRECTIVOS, ULTIMOS_ANOS, DE_2013_A_2020, LA_EPOCA_DE_LOS_TITULOS, HISTORICOS),
    )
)
PATRON = r"(?<![\w-])(" + "|".join(sorted(map(re.escape, NOMBRES), key=len, reverse=True)) + r")(?![\w-])"
