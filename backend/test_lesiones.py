"""Altas falsas y altas de verdad. Se ejecuta con: python test_lesiones.py"""

from datetime import date
from unittest.mock import MagicMock, patch

import httpx

import sync_lesiones as sl
from cuotas import plantilla_cambiada
from sync_transfermarkt import bajas_que_sobran, caida_pasajera, movimientos_recientes

HOY = "2026-12-22"
PEQUE = {"id": "1", "jugador_id": "peque", "tipo": "lesion", "desde": "2026-12-15", "fecha_estimada_vuelta": "2027-06-30", "activa": True}
MARCAO = {"id": "2", "jugador_id": "marcao", "tipo": "lesion", "desde": "2026-12-14", "fecha_estimada_vuelta": "2026-12-17", "activa": True}
SANCION = {"id": "3", "jugador_id": "isaac", "tipo": "sancion", "desde": "2026-12-01", "fecha_estimada_vuelta": None, "activa": True}


def sobran(guardadas, nuevas=(), fallidos=(), altas=()):
    return bajas_que_sobran(guardadas, list(nuevas), set(fallidos), set(altas), HOY)


# La API falló con Peque (22/12/2026: la app le dio el alta con el cruzado roto)
assert sobran([PEQUE, SANCION], fallidos={"peque", "isaac"}) == []
# Contesta, pero sin su lesión: tampoco es un alta
assert sobran([PEQUE]) == []
# Pasó la fecha prevista: se espera a que algo lo confirme, y al final caduca
assert sobran([MARCAO]) == []
assert sobran([{**MARCAO, "fecha_estimada_vuelta": "2026-11-20"}]) == ["2"]
# Alta confirmada de esa lesión (no de otra), lesión renovada y sanción cumplida
assert sobran([PEQUE], altas={("peque", "2026-12-15")}) == ["1"]
assert sobran([PEQUE], altas={("peque", "2026-01-01")}) == []
assert sobran([PEQUE], nuevas=[PEQUE]) == ["1"]
assert sobran([SANCION]) == ["3"]

# Noticias
lee = lambda t: sl.leer_noticia(t, ["peque fernandez", "peque"]).get("estado")  # noqa: E731
assert lee("Peque recibe el alta hospitalaria.") is None
assert lee("Peque recibe el alta tras ser operado de la rodilla.") is None
assert lee("Peque recibe el alta y vuelve a la convocatoria.") == "alta"
assert sl.es_larga("2027-06-30", date(2026, 12, 22)) and not sl.es_larga("2027-01-01", date(2026, 12, 11))
assert not sl.es_larga(None, date(2026, 12, 22))


def refresca(baja, lesiones, altas=()):
    """Lo que se escribe en `lesiones` según lo que conteste Transfermarkt."""
    bd = MagicMock()
    respuesta = {"side_effect": lesiones} if isinstance(lesiones, Exception) else {"return_value": {"injuries": lesiones}}
    fijo = MagicMock(wraps=date)
    fijo.today.return_value = date.fromisoformat(HOY)
    b = {**baja, "motivo": "Lesión", "fuente": "transfermarkt", "jugadores": {"tm_id": "9"}}
    b.pop("activa")
    with patch.object(sl, "supabase", bd), patch.object(sl, "date", fijo), \
            patch("sync_transfermarkt.tm", **respuesta), patch("sync_transfermarkt.traducir_lesion", return_value="Lesión"):
        sl._refrescar_transfermarkt([b], set(altas))
    cambios = bd.table.return_value.update.call_args
    return cambios.args[0] if cambios else None


def tm(desde, hasta):
    return {"fromDate": desde, "untilDate": hasta, "injury": "x"}


assert refresca(PEQUE, TimeoutError()) is None
assert refresca(PEQUE, []) is None
assert refresca(PEQUE, [tm("2026-12-15", "2027-06-30")]) is None
assert refresca(PEQUE, [tm("2026-12-15", "2026-12-20")])["activa"] is True
assert refresca(PEQUE, [tm("2026-12-15", "2026-11-20")])["activa"] is False
assert refresca(PEQUE, [], {("peque", "2026-12-15")})["activa"] is False
assert refresca(PEQUE, [tm("2026-12-15", "2026-12-18"), tm("2026-12-19", "2026-12-30")])["desde"] == "2026-12-19"

# La API caída: solo es un fallo de verdad si dura más de una semana (o si es un 4xx)
def http(codigo):
    return httpx.HTTPStatusError("x", request=None, response=httpx.Response(codigo))


assert caida_pasajera(http(504), [None, "2026-12-15T00:00:00"], HOY)
assert caida_pasajera(httpx.ReadTimeout("x"), ["2026-12-21"], HOY)
assert not caida_pasajera(http(504), ["2026-12-14"], HOY)
assert not caida_pasajera(http(404), ["2026-12-21"], HOY)
assert not caida_pasajera(http(504), [None], HOY)

print("OK")

# Fichajes: manda lo último que anunció el club (se fue cedido y ha vuelto)
mov = [
    {"jugador_id": "a", "tipo": "cesion", "fecha": "2027-01-20"},
    {"jugador_id": "a", "tipo": "salida_cedido", "fecha": "2027-01-03"},
    {"jugador_id": "b", "tipo": "salida", "fecha": "2027-01-10"},
    {"jugador_id": "c", "tipo": "renovacion", "fecha": "2027-01-10"},
]
assert movimientos_recientes(mov) == ({"a"}, {"b"})
# ... y las apuestas se rehacen solo si falta el que llega o sobra el que se va
ficha = lambda i, activo=True, pos="Offence", baja=False: [{"jugadores": {"id": i, "activo": activo, "posicion": pos, "lesiones": [{"activa": True}] if baja else []}}]  # noqa: E731
modelo = {"jugadores": {"x": {}}}
assert plantilla_cambiada(modelo, ficha("nuevo")) and plantilla_cambiada(modelo, ficha("x", activo=False))
assert not plantilla_cambiada(modelo, ficha("x")) and not plantilla_cambiada(modelo, ficha("y", activo=False))
assert not plantilla_cambiada(modelo, ficha("p", pos="Goalkeeper")) and not plantilla_cambiada(modelo, ficha("l", baja=True))
assert not plantilla_cambiada(modelo, ficha("x", baja=True))
