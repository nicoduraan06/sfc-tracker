"""Genera backend/sql/010_catalogo_cartas.sql con el catálogo de cartas.

Uso: python cartas/generar_catalogo.py
Lee simples.json y momentos.json, coloca cada carta en su página del álbum y le
da su número (#001...). El SQL se puede ejecutar tantas veces como haga falta:
actualiza las cartas que ya están y desactiva las que se hayan quitado.

Páginas (por la etapa del jugador en el Sevilla):
  leyendas  antes de 2000
  juande    2000-2011 (la época de las dos UEFA)
  emery     2012-2016 (las tres Europa League seguidas)
  colonia   2017-2020 (Old Trafford y Colonia)
  budapest  2021-2025 (Budapest 2023)
  actual    en la plantilla de la temporada 2026/27
  momentos  las cartas de momento
"""
import json
import re
from pathlib import Path

AQUI = Path(__file__).parent
SALIDA = AQUI.parent / "backend" / "sql" / "010_catalogo_cartas.sql"
PAGINAS = ["leyendas", "juande", "emery", "colonia", "budapest", "actual", "momentos"]

# Cartas cuya etapa no se deduce bien de la línea (varias etapas en el club)
FORZADAS = {"jose-antonio-reyes": "emery", "jose-antonio-reyes-joven": "juande"}


def etapa(linea: str) -> tuple[int, int]:
    """Primer tramo de años de la línea: 'Central · 2013–2020 y ...' -> (2013, 2020)."""
    m = re.search(r"((?:19|20)\d\d)(?:[–-]((?:19|20)\d\d))?", linea)
    inicio = int(m.group(1))
    return inicio, int(m.group(2)) if m.group(2) else inicio + 1


def pagina(c: dict) -> str:
    if c["clave"] in FORZADAS:
        return FORZADAS[c["clave"]]
    linea = c["linea"]
    if re.search(r"2026/27|[–-]2027", linea):
        return "actual"
    inicio, fin = etapa(linea)
    medio = (inicio + fin) / 2
    if medio < 2000:
        return "leyendas"
    if medio < 2012:
        return "juande"
    if medio < 2017:
        return "emery"
    if inicio <= 2020 and medio < 2021:
        return "colonia"
    return "budapest"


def sql(texto) -> str:
    return "null" if texto in (None, "") else "'" + str(texto).replace("'", "''") + "'"


def main():
    simples = json.loads((AQUI / "simples.json").read_text(encoding="utf-8"))["cartas"]
    momentos = json.loads((AQUI / "momentos.json").read_text(encoding="utf-8"))["cartas"]

    filas = []
    for c in simples:
        filas.append({
            "id": c["clave"], "tipo": "simple", "rareza": c["rareza"], "pagina": pagina(c),
            "nombre": c["jugador"], "subtitulo": c["linea"], "orden": (etapa(c["linea"])[0], c["jugador"]),
        })
    for c in momentos:
        filas.append({
            "id": c["clave"], "tipo": "momento", "rareza": c["rareza"], "pagina": "momentos",
            "nombre": c["titulo"], "subtitulo": c.get("sub"), "orden": (int(c.get("año") or 9999), c["titulo"]),
        })
    filas.sort(key=lambda f: (PAGINAS.index(f["pagina"]), f["orden"]))

    valores = ",\n".join(
        f"  ({sql(f['id'])}, {n}, {sql(f['tipo'])}, {sql(f['rareza'])}, {sql(f['pagina'])}, "
        f"{sql(f['nombre'])}, {sql(f['subtitulo'])})"
        for n, f in enumerate(filas, 1)
    )
    ids = ", ".join(sql(f["id"]) for f in filas)
    SALIDA.write_text(
        "-- Catálogo de cartas (generado por cartas/generar_catalogo.py, no editar a mano).\n"
        "-- Se puede ejecutar cada vez que cambien las cartas: SQL Editor -> pegar -> Run.\n\n"
        "begin;\n\n"
        "-- Los números se reasignan: primero se apartan para no chocar con el unique\n"
        "update cartas set numero = -numero;\n\n"
        "insert into cartas (id, numero, tipo, rareza, pagina, nombre, subtitulo) values\n"
        f"{valores}\n"
        "on conflict (id) do update set numero = excluded.numero, tipo = excluded.tipo,\n"
        "  rareza = excluded.rareza, pagina = excluded.pagina, nombre = excluded.nombre,\n"
        "  subtitulo = excluded.subtitulo, activa = true;\n\n"
        "-- Las que ya no están en el catálogo se desactivan (quien las tenga las conserva)\n"
        f"update cartas set activa = false, numero = 1000 + abs(numero) where id not in ({ids});\n\n"
        "commit;\n",
        encoding="utf-8",
    )
    cuenta = {p: sum(1 for f in filas if f["pagina"] == p) for p in PAGINAS}
    print(len(filas), "cartas ->", SALIDA.name, cuenta)


if __name__ == "__main__":
    main()
