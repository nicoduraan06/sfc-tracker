"""Prueba sin red: el precio de los traspasos."""

from sync_transfermarkt import precio_de

traspasos = [
    {"clubFrom": {"id": "368"}, "clubTo": {"id": "131"}, "date": "2027-01-20", "fee": 15000000},
    {"clubFrom": {"id": "418"}, "clubTo": {"id": "368"}, "date": "2024-08-02", "fee": 1000000},
]
assert precio_de(traspasos, False, "2027-01-18T10:00:00+00:00") == 15
assert precio_de(traspasos, True, "2027-01-18T10:00:00+00:00") is None

print("OK")
