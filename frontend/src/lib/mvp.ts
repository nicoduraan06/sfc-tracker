// MVP del partido: se abre en el minuto 80 y se vota entre los jugadores del
// Sevilla que más han destacado, según las estadísticas de ESPN.

import { yRevisarLogros } from "@/lib/avisoLogro";
import type { Directo, JugadorAlineacion } from "@/lib/directo";
import { supabase } from "@/lib/supabase";

const SEVILLA = "243";
const MINUTO = 80;
const CANDIDATOS = 5;

// ¿Se puede votar ya? Al final del partido o cuando queda poco
export function toca(d: Directo) {
  const sevilla = d.alineaciones.find((a) => a.equipoId === SEVILLA);
  if (!sevilla || sevilla.titulares.length < 11) return false;
  // Al final, o en los parones de la prórroga y los penaltis (ya pasó el 90)
  if (d.estado === "final" || d.estado === "pausa" || d.estado === "penaltis") return true;
  return d.estado === "en_juego" && (d.reloj?.periodo ?? 0) >= 2 && (d.reloj?.segundos ?? 0) >= MINUTO * 60;
}

const esPortero = (j: JugadorAlineacion) => j.posicion === "G" || j.puesto === 1;
const esDefensa = (j: JugadorAlineacion) => /^(LB|RB|CD|SW|LWB|RWB|WB|D)/.test(j.posicion);

// Cuánto ha destacado cada uno. Pesan sobre todo los goles y las asistencias;
// atrás, la portería a cero y las paradas
function nota(j: JugadorAlineacion, aCero: boolean) {
  const s = j.stats;
  return (
    s.goles * 5 +
    s.asistencias * 3.5 +
    s.tirosPuerta * 0.7 +
    s.tiros * 0.2 +
    s.faltasRecibidas * 0.3 +
    s.paradas * 0.9 +
    (aCero && j.titular ? (esPortero(j) ? 2 : esDefensa(j) ? 1.5 : 0) : 0) +
    (j.titular ? 0.6 : 0) -
    s.amarillas * 0.6 -
    s.rojas * 6 -
    s.propias * 4
  );
}

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Por qué está en la lista: lo más importante que ha hecho (dos cosas como mucho)
function motivo(j: JugadorAlineacion, aCero: boolean) {
  const s = j.stats;
  const m: string[] = [];
  if (s.goles) m.push(cuantos(s.goles, "gol", "goles"));
  if (s.asistencias) m.push(cuantos(s.asistencias, "asistencia", "asistencias"));
  if (s.paradas) m.push(cuantos(s.paradas, "parada", "paradas"));
  if (aCero && j.titular && (esPortero(j) || esDefensa(j))) m.push("Portería a cero");
  if (!s.goles && s.tirosPuerta) m.push(cuantos(s.tirosPuerta, "tiro a puerta", "tiros a puerta"));
  else if (!s.goles && s.tiros > 1) m.push(`${s.tiros} tiros`);
  if (s.faltasRecibidas > 1) m.push(`${s.faltasRecibidas} faltas recibidas`);
  return m.slice(0, 2).join(" · ") || (j.titular ? "Titular" : "Salió del banquillo");
}

export type Candidato = { jugador: JugadorAlineacion; motivo: string };

// Los más destacados y, además, todo el que haya marcado. Si la votación ya
// estaba abierta, los que había se quedan (puede que tengan votos) y solo se
// suma quien marque después
export function elegirCandidatos(d: Directo, yaEstan: string[] = []): Candidato[] {
  const sevilla = d.alineaciones.find((a) => a.equipoId === SEVILLA);
  if (!sevilla) return [];
  const rival = d.local.esSevilla ? d.visitante : d.local;
  const aCero = rival.goles === 0;
  const orden = [...sevilla.titulares, ...sevilla.suplentes]
    .filter((j) => j.jugo && j.id)
    .sort((a, b) => nota(b, aCero) - nota(a, aCero));
  return orden
    .filter((j, i) => (yaEstan.length ? yaEstan.includes(j.id) : i < CANDIDATOS) || j.stats.goles > 0)
    .map((jugador) => ({ jugador, motivo: motivo(jugador, aCero) }));
}

// --- Lo que usa la web ---

export type Oficial = { nombre: string; equipo: string | null; nota: string | null; del_sevilla: boolean };

export type EstadoMvp = {
  abierta: boolean;
  cierra: string;
  miVoto: string | null;
  total: number;
  // El mejor del partido (de los dos equipos) según FotMob; null hasta que votas
  oficial: Oficial | null;
  candidatos: {
    id: string;
    nombre: string;
    dorsal: string | null;
    foto: string | null;
    motivo: string;
    /** null hasta que votas (o se cierra) */
    votos: number | null;
  }[];
};

// El más votado (o los que empatan)
export const ganadores = (mvp: EstadoMvp) => {
  const max = Math.max(0, ...mvp.candidatos.map((c) => c.votos ?? 0));
  return max === 0 ? [] : mvp.candidatos.filter((c) => c.votos === max);
};

const conComa = (nota: string | null) => nota?.replace(".", ",") ?? null;

// «Jon Guridi · 8,5»; de un rival, también su equipo
export const textoOficial = (o: Oficial) =>
  `${o.nombre}${o.del_sevilla || !o.equipo ? "" : ` (${o.equipo})`}${o.nota ? `\u00a0·\u00a0${conComa(o.nota)}` : ""}`;

// El aviso al cerrarse la votación: los dos MVP juntos, para no mandar dos
export function avisoMvp(mvp: EstadoMvp): { titulo: string; texto: string } | null {
  const primeros = ganadores(mvp);
  if (primeros.length === 0) return null;
  const nombres = primeros.map((c) => c.nombre).join(" y ");
  const n = primeros[0].votos ?? 0;
  const votos = primeros.length > 1 ? `Empate a ${n} ${n === 1 ? "voto" : "votos"}.` : `Con ${n} de ${mvp.total} ${mvp.total === 1 ? "voto" : "votos"}.`;
  return {
    titulo: `🏅 MVP de la afición: ${nombres}`,
    texto: votos + (mvp.oficial ? ` Mejor del partido en FotMob: ${textoOficial(mvp.oficial)}.` : ""),
  };
}

// Desde cuándo puede haber votación (minuto 80, unos 95 reales). Cierra la base
// de datos, 5 h después de empezar; en Inicio el ganador se ve hasta las 24 h
export function horaDeMvp(fecha: string, ahora = Date.now()) {
  const desde = ahora - new Date(fecha).getTime();
  return desde > 80 * 60_000 && desde < 24 * 3600_000;
}

async function llamar(partido: string, jugador?: string): Promise<EstadoMvp | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const r = await fetch(`/api/mvp?partido=${partido}`, {
    method: jugador ? "POST" : "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(jugador ? { "Content-Type": "application/json" } : {}),
    },
    body: jugador ? JSON.stringify({ jugador }) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error ?? "No se ha podido conectar");
  return j;
}

export const getMvp = (partido: string) => llamar(partido);
export const votarMvp = (partido: string, jugador: string) =>
  yRevisarLogros(llamar(partido, jugador));
