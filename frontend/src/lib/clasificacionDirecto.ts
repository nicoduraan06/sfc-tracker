// Clasificación en directo: a la tabla guardada (football-data, cada 30 min) se
// le suman los partidos de LaLiga que se están jugando, con el marcador de ESPN
// en ese momento (como en Google). También los ya acabados que la tabla aún no
// incluye (lo sabe por el balance G-E-P que da ESPN tras el partido).

import type { FilaClasificacion } from "@/components/TablaClasificacion";
import { nombreCorto } from "@/lib/equipos";

export const MARCADOR_LALIGA = "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard";

type Competidor = {
  team: { displayName: string; shortDisplayName?: string };
  score?: string;
  records?: { summary?: string }[];
};
export type EventoEspn = {
  status: { displayClock?: string; type: { state: string } };
  competitions: { competitors: Competidor[] }[];
};

export type EnJuego = { marcador: string; minuto: string | null; acabado: boolean };
export type FilaDirecto = FilaClasificacion & { directo?: EnJuego };

const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// El equipo de la tabla que es este de ESPN ("Celta Vigo" -> "RC Celta de Vigo")
function filaDe<F extends FilaClasificacion>(c: Competidor, filas: F[]) {
  const nombres = [c.team.displayName, c.team.shortDisplayName ?? ""].map(plano);
  return (
    filas.find((f) => nombres.includes(plano(nombreCorto(f.equipo)))) ??
    filas.find((f) => plano(c.team.displayName).startsWith(`${plano(nombreCorto(f.equipo))} `))
  );
}

const jugados = (c: Competidor) =>
  (c.records?.[0]?.summary ?? "").split("-").reduce((s, n) => s + (Number(n) || 0), 0);

export function aplicarDirecto(filas: FilaClasificacion[], eventos: EventoEspn[]): FilaDirecto[] {
  const nuevas: FilaDirecto[] = filas.map((f) => ({ ...f }));
  let cambia = false;
  for (const e of eventos) {
    const estado = e.status.type.state;
    if (estado !== "in" && estado !== "post") continue;
    const [a, b] = e.competitions[0].competitors;
    const fa = filaDe(a, nuevas);
    const fb = filaDe(b, nuevas);
    if (!fa || !fb) continue;
    // Acabado: solo si la tabla guardada aún no lo cuenta
    if (estado === "post" && fa.partidos_jugados >= jugados(a)) continue;
    const ga = Number(a.score) || 0;
    const gb = Number(b.score) || 0;
    for (const [f, mios, suyos] of [
      [fa, ga, gb],
      [fb, gb, ga],
    ] as const) {
      f.partidos_jugados += 1;
      f.goles_favor += mios;
      f.goles_contra += suyos;
      f.puntos += mios > suyos ? 3 : mios === suyos ? 1 : 0;
      if (mios > suyos) f.ganados += 1;
      else if (mios === suyos) f.empatados += 1;
      else f.perdidos += 1;
      f.directo = {
        marcador: `${mios}-${suyos}`,
        minuto: estado === "in" ? (e.status.displayClock ?? null) : null,
        acabado: estado === "post",
      };
    }
    cambia = true;
  }
  if (!cambia) return nuevas;
  // shortcut: a igualdad de puntos se mantiene el orden de antes (LaLiga desempata por el golaverage particular)
  return nuevas
    .sort((x, y) => y.puntos - x.puntos || x.posicion - y.posicion)
    .map((f, i) => ({ ...f, posicion: i + 1 }));
}
