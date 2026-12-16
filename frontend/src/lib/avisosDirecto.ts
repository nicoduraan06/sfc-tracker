// Qué avisos tocan con el estado actual de un partido en directo (lo usa
// /api/avisos-directo, que es quien los envía y evita repetirlos).

import { filasAlineacion, textoVar, type Directo, type EventoDirecto } from "@/lib/directo";
import { nombreCorto } from "@/lib/equipos";
import { toca } from "@/lib/mvp";

const SEVILLA = "243";

export type Aviso = { clave: string; titulo: string; texto: string };

export const marcador = (d: Directo) =>
  `${nombreCorto(d.local.nombre)} ${d.local.goles ?? 0}-${d.visitante.goles ?? 0} ${nombreCorto(d.visitante.nombre)}`;

const apellido = (n: string) => n.split(" ").slice(-1)[0];

// Balón rodando o parado entre partes (descanso, prórroga, penaltis)
export const enMarcha = (d: Directo) => d.estado !== "previa" && d.estado !== "final";

const marcados = (tiros: boolean[]) => tiros.filter(Boolean).length;

// "Cartagena 1-1 Sevilla (prórroga) · penaltis 0-2 · global 3-2"
export function resultadoCompleto(d: Directo) {
  let texto = marcador(d);
  if (d.prorroga) texto += " (prórroga)";
  if (d.tanda) texto += ` · penaltis ${marcados(d.tanda.local)}-${marcados(d.tanda.visitante)}`;
  const g = d.eliminatoria?.global;
  if (g) texto += ` · global ${g.local}-${g.visitante}`;
  return texto;
}

const COMPETICION: Record<string, string> = {
  "esp.copa_del_rey": "la Copa del Rey",
  "esp.super_cup": "la Supercopa de España",
  "uefa.champions": "la Champions",
  "uefa.europa": "la Europa League",
  "uefa.europa.conf": "la Conference League",
  "uefa.super_cup": "la Supercopa de Europa",
};

// A qué ronda se llega al pasar esta
const SIGUIENTE: Record<string, string> = {
  previa: "la siguiente ronda",
  playoff: "octavos",
  dieciseisavos: "octavos",
  octavos: "cuartos",
};

// Aviso del final de una eliminatoria: cuanto más lejos llega el Sevilla, más
// se celebra (semis, final y, sobre todo, un título)
export function avisoEliminatoria(d: Directo, pasa: boolean): { titulo: string; texto: string } {
  const resultado = resultadoCompleto(d);
  const ronda = d.eliminatoria?.final ? "final" : d.eliminatoria?.ronda;
  const comp = COMPETICION[d.liga] ?? "la competición";
  if (!pasa) {
    if (ronda === "final") return { titulo: "🥈 Final perdida", texto: `${resultado}. Se escapa ${comp}. Orgullosos igualmente.` };
    return { titulo: "❌ El Sevilla, eliminado", texto: `${resultado}. Adiós a ${comp}.` };
  }
  if (ronda === "final")
    return {
      titulo: "🏆🏆🏆 ¡¡¡CAMPEONES!!! ¡¡EL SEVILLA GANA " + comp.replace(/^la /, "LA ").toUpperCase() + "!! 🏆🏆🏆",
      texto: `${resultado}. ¡Hay que celebrarlo! ¡VAMOS MI SEVILLA! 🔴⚪`,
    };
  if (ronda === "semis")
    return {
      titulo: "🔥🔥 ¡¡A LA FINAAAAAAL!! 🔥🔥",
      texto: `${resultado}. ¡El Sevilla jugará la final de ${comp}!`,
    };
  if (ronda === "cuartos")
    return { titulo: "🤩 ¡¡A SEMIIIIIIS!! 🤩", texto: `${resultado}. ¡El Sevilla, en semifinales de ${comp}!` };
  const siguiente = ronda ? SIGUIENTE[ronda] : null;
  return {
    titulo: "✅ ¡El Sevilla pasa de ronda!",
    texto: `${resultado}.${siguiente ? ` Nos vemos en ${siguiente}.` : ""}`,
  };
}

// Goles en los últimos minutos: del 88 en adelante y en los últimos de la
// prórroga (del 118). Con el minuto del detalle ("90'+2'") o, si aún no hay
// detalle, con el reloj del partido
export function esAgonico(d: Directo, minuto: string | null): boolean {
  const m = minuto?.match(/(\d+)/);
  if (m) {
    const base = Number(m[1]);
    return (base >= 88 && base <= 90) || base >= 118;
  }
  const r = d.reloj;
  if (!r) return false;
  return (r.periodo === 2 && r.segundos >= 88 * 60) || (r.periodo === 4 && r.segundos >= 118 * 60);
}

// ¿Pasa el Sevilla? null si no hay eliminatoria o aún no se sabe
export const pasaSevilla = (d: Directo) =>
  d.eliminatoria?.pasa ? d.eliminatoria.pasa === SEVILLA : null;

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

  if (enMarcha(d)) {
    avisos.push({ clave: `inicio:${partidoId}`, titulo: "▶️ ¡Arranca el partido!", texto: marcador(d) });
  }

  // Goles a partir del marcador, que ESPN actualiza antes que el detalle: si aún
  // no sabemos quién lo ha marcado, se avisa igual y sin nombre
  for (const deSevilla of [true, false]) {
    const detalle = d.eventos.filter((e) => e.tipo === "gol" && (e.equipoId === SEVILLA) === deSevilla);
    for (let n = 1; n <= golesDe(d, deSevilla); n++) {
      const e: EventoDirecto | undefined = detalle[n - 1];
      const agonico = esAgonico(d, e?.minuto ?? null);
      avisos.push({
        clave: claveGol(partidoId, deSevilla, n),
        titulo: deSevilla
          ? agonico
            ? "🚨🔥 ¡¡GOOOOOOOOL AGÓNICO DEL SEVILLA!! 🔥🚨"
            : "⚽ ¡GOOOL DEL SEVILLA!"
          : agonico
            ? "😱 Gol del rival en el último suspiro"
            : "⚽ Gol del rival",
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

  // Queda poco: se abre la votación del mejor del Sevilla
  if (toca(d)) {
    avisos.push({
      clave: `mvp:${partidoId}`,
      titulo: "🏅 ¡Vota al MVP del partido!",
      texto: "Ya puedes elegir al mejor del Sevilla entre los más destacados.",
    });
  }

  // Eliminatorias: prórroga y penaltis
  if (d.estado === "pausa" && d.pausa === "prorroga") {
    avisos.push({
      clave: `prorroga:${partidoId}`,
      titulo: "⏱️ ¡Hay prórroga!",
      texto: `${marcador(d)}. Se acaban los 90 y la eliminatoria sigue empatada: 30 minutos más.`,
    });
  }
  if ((d.estado === "pausa" && d.pausa === "penaltis") || d.estado === "penaltis") {
    avisos.push({
      clave: `penaltis:${partidoId}`,
      titulo: "🎯 ¡A los penaltis!",
      texto: `${marcador(d)}${d.prorroga ? " tras la prórroga" : ""}. Todo se decide en la tanda.`,
    });
  }

  if (d.estado === "final") {
    const pasa = pasaSevilla(d);
    avisos.push({
      clave: `final:${partidoId}`,
      ...(pasa === null ? { titulo: "🏁 Final del partido", texto: resultadoCompleto(d) } : avisoEliminatoria(d, pasa)),
    });
  }
  return avisos;
}
