// Qué avisos tocan con el estado actual de un partido en directo (lo usa
// /api/avisos-directo, que es quien los envía y evita repetirlos).

import { filasAlineacion, textoVar, type Directo, type EventoDirecto } from "@/lib/directo";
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

export const claveAnulado = (partidoId: string, sevilla: boolean, n: number) =>
  `anulado:${partidoId}:${sevilla ? "sev" : "riv"}:${n}`;

// Goles anulados por el VAR que ya cuenta el comentario de ESPN, por equipo
export const anuladosVar = (d: Directo, sevilla: boolean) =>
  d.var.filter((v) => v.decision === "anulado" && (v.equipoId === SEVILLA) === sevilla).length;

// Últimos minutos del descanso: lo decide /api/avisos-directo, que sabe a qué
// hora se avisó de que empezaba
export const avisoFinDescanso = (partidoId: string, d: Directo): Aviso => ({
  clave: `fin-descanso:${partidoId}`,
  titulo: "⏳ El descanso se acaba",
  texto: `${marcador(d)}. Quedan unos minutos para jugar a los minijuegos: la segunda parte está al caer.`,
});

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

  // VAR. Los goles anulados llevan la misma clave que el aviso de "gol anulado"
  // que sale cuando baja el marcador, para no avisar dos veces del mismo
  const nombreDe = (id: string | null) =>
    id === d.local.id ? nombreCorto(d.local.nombre) : id === d.visitante.id ? nombreCorto(d.visitante.nombre) : "";
  const anulados = { sev: 0, riv: 0 };
  for (const v of d.var) {
    const lado = v.equipoId === SEVILLA ? "sev" : "riv";
    const texto = `${textoVar(v, nombreDe(v.equipoId))} (${v.minuto}). ${marcador(d)}`;
    if (v.decision === "anulado") {
      anulados[lado]++;
      avisos.push({
        clave: claveAnulado(partidoId, lado === "sev", anulados[lado]),
        titulo: lado === "sev" ? "📺 VAR: gol anulado al Sevilla" : "📺 VAR: gol anulado al rival",
        texto,
      });
      continue;
    }
    avisos.push({
      clave: `var:${partidoId}:${v.secuencia}`,
      titulo: v.decision === "revision" ? "📺 Revisión del VAR" : "📺 Decisión del VAR",
      texto,
    });
  }

  // Se abre El Descanso: minijuegos con Bilardines hasta la segunda parte
  if (d.estado === "descanso") {
    avisos.push({
      clave: `descanso:${partidoId}`,
      titulo: "☕ ¡Descanso! Juega y gana Bilardines",
      texto: `${marcador(d)}. Rondas de minijuegos hasta que empiece la segunda parte.`,
    });
  }

  if (d.estado === "en_juego" && d.reloj?.periodo === 2) {
    avisos.push({
      clave: `segunda:${partidoId}`,
      titulo: "▶️ ¡Empieza la segunda parte!",
      texto: `${marcador(d)}. El Descanso ya ha cerrado.`,
    });
  }

  if (d.estado === "final") {
    avisos.push({ clave: `final:${partidoId}`, titulo: "🏁 Final del partido", texto: marcador(d) });
  }
  return avisos;
}
