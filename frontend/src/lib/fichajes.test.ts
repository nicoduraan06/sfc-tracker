// Noticias reales del club (titular, entradilla y primera frase resumidas).
// Se ejecuta con: node src/lib/fichajes.test.ts
import assert from "node:assert/strict";
// @ts-expect-error -- node lee el .ts tal cual y necesita la extensión
import { avisoCierre, avisoMovimiento, importePrensa, leerMovimiento } from "./fichajes.ts";

const PLANTILLA = ["Oso", "Adrià Pedrosa", "Nico Guillén", "Fran González"].map((nombre) => ({ nombre }));
const lee = (slug: string, titulo: string, entradilla = "", parrafo = "") => {
  const m = leerMovimiento({ slug, titulo, entradilla, parrafos: [parrafo] }, PLANTILLA);
  return m && [m.tipo, m.nombre, m.club, m.posicion, m.masAdelante];
};

// Llegadas
assert.deepEqual(
  lee("fichaje-kochorashvili-2026", "KOCHORASHVILI, REFUERZO PARA LA MEDULAR SEVILLISTA", "Firma hasta 2030 procedente del Sporting CP",
    "El Sevilla FC y el Sporting CP han alcanzado un acuerdo para el traspaso de Giorgi Kochorashvili."),
  ["fichaje", "Giorgi Kochorashvili", "Sporting CP", "Midfield", false],
);
assert.deepEqual(
  lee("fichaje-felix-correia-2026", "ACUERDO CON EL LOSC LILLE PARA LA CESIÓN DE FÉLIX CORREIA", "El extremo portugués llega como cedido",
    "El Sevilla FC y el LOSC Lille han llegado a un acuerdo para la cesión de Félix Correia."),
  ["cesion", "Félix Correia", "LOSC Lille", "Offence", false],
);
assert.deepEqual(
  lee("principio-acuerdo-compra-patrick-mercado", "PRINCIPIO DE ACUERDO CON INDEPENDIENTE DEL VALLE PARA LA COMPRA DE PATRIK MERCADO", "El centrocampista llegará en verano")?.slice(0, 2),
  ["fichaje", "Patrik Mercado"],
);
// Salidas: solo de quien está en la plantilla
assert.deepEqual(
  lee("acuerdo-traspaso-oso-estrasburgo-agosto-2026", "ACUERDO CON EL RC DE ESTRASBURGO PARA EL TRASPASO DE OSO", "El futbolista se marcha tras 27 partidos",
    "El Sevilla FC y el RC de Estrasburgo han alcanzado un acuerdo para el traspaso de 'Oso' al conjunto francés.")?.slice(0, 3),
  ["venta", "Oso", "RC de Estrasburgo"],
);
assert.equal(lee("cesion-pedrosa-rayo-vallecano-agosto-2026", "ACUERDO CON EL RAYO VALLECANO PARA LA CESIÓN DE ADRIÀ PEDROSA", "Jugará cedido en Madrid")?.[0], "salida_cedido");
assert.equal(lee("traspaso-bakary-sow-estepona-2026", "ACUERDO CON EL CD ESTEPONA PARA EL TRASPASO DE BAKARY SOW", "Se guarda un porcentaje de una futura venta"), null);
assert.equal(lee("renovacion-nico-guillen-sevilla-fc-2029", "NICO GUILLÉN RENUEVA HASTA 2029")?.[0], "renovacion");
// Ni otra noticia de un fichaje ya añadido, ni filial, femenino, entrevistas o patrocinios
assert.equal(lee("fichaje-fran-gonzalez", "EL GUARDAMETA FRAN GONZÁLEZ, SEVILLISTA HASTA 2031"), null);
assert.equal(lee("marc-scuri-fichaje-sevilla-atletico-2026", "MARC SCURI, REFUERZO PARA EL ATAQUE DEL FILIAL"), null);
assert.equal(lee("acuerdo-fc-barcelona-traspaso-julia-torres", "ACUERDO CON EL FC BARCELONA PARA EL TRASPASO DE JULIA TORRES", "La centrocampista se marcha"), null);
assert.equal(lee("entrevista-fofana-fichaje-2026", 'FOFANA: "QUIERO SER PARTE DEL RENACIMIENTO"'), null);
assert.equal(lee("acuerdo-renovacion-cruzcampo", "EL SEVILLA FC Y CRUZCAMPO RENUEVAN SU PATROCINIO"), null);

assert.equal(lee("rescision-pedrosa-2026", "ACUERDO CON ADRIÀ PEDROSA PARA LA RESCISIÓN DE SU CONTRATO", "El lateral deja el club")?.[0], "salida");

// El precio: si no lo dice el club, solo el que repiten dos medios
const p = (titulo: string, fuente: string, resumen: string | null = null) => ({ titulo, fuente, resumen });
assert.equal(importePrensa([p("Oficial: el Sevilla vende a Vargas al Barcelona por 15 millones", "Marca"), p("Vargas, traspasado al Barça por 15 millones", "Sport")], "Rubén Vargas"), 15);
assert.equal(importePrensa([p("El Sevilla vende a Vargas por 15 millones", "Marca")], "Rubén Vargas"), null);
assert.equal(importePrensa([p("La cláusula de Vargas: 40 millones para su venta", "A"), p("El Barça ofrece 40 millones para la venta de Vargas", "B")], "Rubén Vargas"), null);
assert.equal(importePrensa([p("Venta de Vargas por 7,5 millones", "A"), p("Traspaso de Vargas: 7,5 millones", "B")], "Rubén Vargas"), 7.5);
const venta = { tipo: "venta" as const, nombre: "Vargas", club: "FC Barcelona" };
assert.equal(avisoMovimiento({ ...venta, importe: 15 }).titulo, "💰 Vendemos a Vargas al FC Barcelona por 15 millones");
assert.equal(avisoMovimiento(venta).titulo, "💰 Vendemos a Vargas al FC Barcelona");

assert.equal(avisoCierre("invierno", []).texto, "El Sevilla no ha hecho ningún fichaje.");
assert.equal(
  avisoCierre("invierno", [{ tipo: "cesion", nombre: "Neal Maupay", club: null }, { tipo: "fichaje", nombre: "Ana", club: null }, { tipo: "venta", nombre: "Oso", club: null, importe: 7.5 }]).texto,
  "El Sevilla ha hecho 2 fichajes: Ana y Neal Maupay (cedido). Se van: Oso (7,5 M€).",
);
console.log("fichajes: bien");
