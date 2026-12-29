// Se ejecuta con: node src/lib/jugadores.test.ts
import assert from "node:assert/strict";
// @ts-expect-error -- node lee el .ts tal cual y necesita la extensión
import { sancionCumplida, sancionDe } from "./jugadores.ts";

const P = [
  ["Racing", "2026-12-19T13:00:00Z", "Primera Division", "finalizado"],
  ["Villarreal", "2027-01-03T13:00:00Z", "Primera Division", "programado"],
  ["Tenerife", "2027-01-07T19:00:00Z", "Copa del Rey", "programado"],
  ["Celta", "2027-01-11T20:00:00Z", "Primera Division", "programado"],
].map(([rival, fecha, competicion, estado]) => ({ rival, fecha, competicion, estado }));
const rivales = (motivo: string, desde: string | null, vuelta: string | null) =>
  sancionDe({ motivo, desde, vuelta }, P).partidos.map((p: { rival: string }) => p.rival);

// Agoumé, 29/12/2026: solo cuenta la liga, no la Copa
assert.deepEqual(rivales("Sancionado por acumulación de amarillas (LaLiga)", "2026-12-22", "2027-01-04"), ["Villarreal"]);
assert.deepEqual(rivales("Sancionado por roja (LaLiga)", "2026-12-22", "2027-01-12"), ["Villarreal", "Celta"]);
assert.deepEqual(rivales("Sancionado por roja (LaLiga)", "2026-12-22", null), []);
assert.deepEqual(rivales("Sancionado por acumulación de amarillas (Copa del Rey)", "2026-12-22", null), ["Tenerife"]);
assert.equal(sancionCumplida(sancionDe({ motivo: "Sancionado (LaLiga)", desde: "2026-12-10", vuelta: "2026-12-20" }, P)), true);
assert.equal(sancionCumplida(sancionDe({ motivo: "Sancionado", desde: "2026-12-10", vuelta: "2027-01-04" }, P)), false);
console.log("jugadores: bien");
