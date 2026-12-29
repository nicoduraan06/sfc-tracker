"""Pruebas sin red: el mejor del partido de FotMob y el precio de los traspasos."""

from sync_mvp import id_del_partido, mejor_del_partido
from sync_transfermarkt import precio_de

FECHA = "2026-12-19T13:00:00+00:00"
lista = [
    {"id": 1, "status": {"finished": True, "utcTime": "2026-12-15T20:00:00.000Z"}},
    {"id": 2, "status": {"finished": True, "utcTime": "2026-12-19T13:00:00.000Z"}},
    {"id": 3, "status": {"finished": False, "utcTime": "2027-01-03T13:00:00.000Z"}},
]
equipo = {"fallback": {"team-8302": {"fixtures": {"allFixtures": {"fixtures": lista}}}}}
assert id_del_partido(equipo, FECHA) == 2
assert id_del_partido(equipo, "2027-01-03T13:00:00+00:00") is None  # sin acabar
assert id_del_partido({}, FECHA) is None

mejor = {"name": {"fullName": "Jon Guridi"}, "teamName": "Sevilla", "teamId": 8302, "rating": {"num": "8.5"}}
pagina = {"general": {"matchTimeUTCDate": "2026-12-19T13:00:00.000Z"}, "content": {"matchFacts": {"playerOfTheMatch": mejor}}}
assert mejor_del_partido(pagina, FECHA) == {"nombre": "Jon Guridi", "equipo": "Sevilla", "nota": "8.5", "del_sevilla": True}
assert mejor_del_partido(pagina, "2026-12-15T20:00:00+00:00") is None  # otro partido
assert mejor_del_partido({"content": None}, FECHA) is None

traspasos = [
    {"clubFrom": {"id": "368"}, "clubTo": {"id": "131"}, "date": "2027-01-20", "fee": 15000000},
    {"clubFrom": {"id": "418"}, "clubTo": {"id": "368"}, "date": "2024-08-02", "fee": 1000000},
]
assert precio_de(traspasos, False, "2027-01-18T10:00:00+00:00") == 15
assert precio_de(traspasos, True, "2027-01-18T10:00:00+00:00") is None

print("OK")
