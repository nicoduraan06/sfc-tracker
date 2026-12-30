"""Cuándo se cierra la ronda de una liga. Se ejecuta con: python test_rondas.py"""

from sync_rondas import _por_cerrar


def partido(dia: int, goles: int | None = 1) -> dict:
    return {"fecha": f"2027-01-{dia:02d}T20:00:00+00:00", "goles_sevilla": goles, "goles_rival": goles}


ronda = {"inicio": "2027-01-05T10:00:00.123456+00:00", "partidos_objetivo": 5}
antes = [partido(d) for d in (1, 3)]  # jugados antes de crear la liga: no cuentan
assert not _por_cerrar(ronda, antes + [partido(d) for d in (6, 8, 10, 12)])
assert _por_cerrar(ronda, antes + [partido(d) for d in (6, 8, 10, 12, 14)])
assert not _por_cerrar(ronda, antes + [partido(d) for d in (6, 8, 10, 12)] + [partido(14, None)])
print("ok")
