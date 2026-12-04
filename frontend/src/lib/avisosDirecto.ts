// Qué avisos tocan con el estado actual de un partido en directo (lo usa
// /api/avisos-directo, que es quien los envía y evita repetirlos).

import { filasAlineacion, type Directo, type EventoDirecto } from "@/lib/directo";
import { nombreCorto } from "@/lib/equipos";

const SEVILLA = "243";

export type Aviso = { clave: string; titulo: string; texto: string };

export const marcador = (d: Directo) =>
  `${nombreCorto(d.local.nombre)} ${d.local.goles ?? 0}-${d.visitante.goles ?? 0} ${nombreCorto(d.visitante.nombre)}`;

const apellido = (n: string) => n.split(" ").slice(-1)[0];

export const golesDe = (d: Directo, sevilla: boolean) =>
  (d.local.esSevilla === sevilla ? d.local.goles : d.visitante.goles) ?? 0;

// Clave de cada gol: el número de gol de ese equipo (1º, 2º...). No depende del
// nombre ni del minuto, que ESPN a veces corrige, así nunca se avisa dos veces.
export const claveGol = (partidoId: string, sevilla: boolean, n: number) =>
  `gol:${partidoId}:${sevilla ? "sev" : "riv"}:${n}`;

// Todo lo que habría que avisar con el estado actual del partido
export function avisosDe(partidoId: string, d: Directo): Aviso[] {
  const avisos: Aviso[] = [];
  const sevilla = d.alineaciones.find((a) => a.equipoId === SEVILLA);

  if (sevilla && sevilla.titulares.length >= 11) {
    avisos.push({
      clave: `alineacion:${partidoId}`,
      titulo: "📝 Alineación del Sevilla",
      texto: `${sevilla.formacion ? `(${sevilla.formacion}) ` : ""}${filasAlineacion(
        sevilla.titulares,
        sevilla.formacion,
      )
        .map((fila) => fila.map((j) => apellido(j.nombre)).join(", "))
        .join("; ")}`,
    });
  }

  if (d.estado === "en_juego" || d.estado === "descanso") {
    avisos.push({ clave: `inicio:${partidoId}`, titulo: "▶️ ¡Arranca el partido!", texto: marcador(d) });
  }

  // Goles a partir del marcador, que ESPN actualiza antes que el detalle: si aún
  // no sabemos quién lo ha marcado, se avisa igual y sin nombre
  for (const deSevilla of [true, false]) {
    const detalle = d.eventos.filter((e) => e.tipo === "gol" && (e.equipoId === SEVILLA) === deSevilla);
    for (let n = 1; n <= golesDe(d, deSevilla); n++) {
      const e: EventoDirecto | undefined = detalle[n - 1];
      avisos.push({
        clave: claveGol(partidoId, deSevilla, n),
        titulo: deSevilla ? "⚽ ¡GOOOL DEL SEVILLA!" : "⚽ Gol del rival",
        texto: e ? `${e.jugador ?? "Gol"} (${e.minuto}). ${marcador(d)}` : marcador(d),
      });
    }
  }

  // Rojas de los dos equipos. La clave es el número de roja de cada equipo
  // (como en los goles), para no repetirla si ESPN corrige el nombre o el minuto
  for (const deSevilla of [true, false]) {
    const rojas = d.eventos.filter((e) => e.tipo === "roja" && (e.equipoId === SEVILLA) === deSevilla);
    rojas.forEach((e, i) => {
      avisos.push({
        clave: `roja:${partidoId}:${deSevilla ? "sev" : "riv"}:${i + 1}`,
        titulo: deSevilla ? "🟥 Expulsión en el Sevilla" : "🟥 ¡Expulsión en el rival!",
        texto: `${e.jugador ?? "Un jugador"} (${e.minuto}). ${marcador(d)}`,
      });
    });
  }

  if (d.estado === "final") {
    avisos.push({ clave: `final:${partidoId}`, titulo: "🏁 Final del partido", texto: marcador(d) });
  }
  return avisos;
}
