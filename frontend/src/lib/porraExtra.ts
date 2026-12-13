// Lo que va en la porra además del marcador: goleador, preguntas rápidas y
// comodín. Los puntos los calcula backend/sync_puntos.py (mismos valores).

import { nombreCorto } from "@/lib/equipos";
import { supabase } from "@/lib/supabase";

export const PUNTOS = { exacto: 3, diferencia: 2, ganador: 1, goleador: 2, pregunta: 1 } as const;

export type Opcion = { valor: string; texto: string };
export type Pregunta = { clave: string; enunciado: string; opciones: Opcion[] };
export type JugadorPorra = {
  id: string;
  nombre: string;
  dorsal: number | null;
  posicion: string | null;
  baja: boolean;
};
export type Respuestas = Record<string, string>;
export type Detalle = { marcador?: number; goleador?: number; preguntas?: number; comodin?: boolean };

// "{rival}" en los textos de las preguntas
export const conRival = (texto: string, rival: string) => texto.replaceAll("{rival}", nombreCorto(rival));

// Delanteros primero: son los que más marcan
const ORDEN: Record<string, number> = { Offence: 0, Midfield: 1, Defence: 2 };

export async function cargarPreguntas(partidoId: string): Promise<Pregunta[]> {
  const { data } = await supabase.rpc("preguntas_partido", { p_partido: partidoId });
  return (data ?? []) as Pregunta[];
}

export async function cargarJugadores(): Promise<JugadorPorra[]> {
  const [{ data: js }, { data: bajas }] = await Promise.all([
    supabase.from("jugadores").select("id, nombre, dorsal, posicion").eq("activo", true),
    supabase.from("lesiones").select("jugador_id").eq("activa", true),
  ]);
  const deBaja = new Set((bajas ?? []).map((b) => b.jugador_id as string));
  return ((js ?? []) as Omit<JugadorPorra, "baja">[])
    .filter((j) => j.posicion !== "Goalkeeper")
    .map((j) => ({ ...j, baja: deBaja.has(j.id) }))
    .sort(
      (a, b) =>
        (ORDEN[a.posicion ?? ""] ?? 3) - (ORDEN[b.posicion ?? ""] ?? 3) ||
        (a.dorsal ?? 99) - (b.dorsal ?? 99),
    );
}

// Si ya ha gastado el comodín de la ronda en otro partido: contra quién
export async function comodinGastado(usuarioId: string, partidoId: string): Promise<string | null> {
  const { data: ronda } = await supabase.from("rondas").select("inicio").is("fin", null).maybeSingle();
  if (!ronda) return null;
  const { data } = await supabase
    .from("porras")
    .select("partido_id, partidos!inner(rival, fecha)")
    .eq("usuario_id", usuarioId)
    .eq("comodin", true)
    .neq("partido_id", partidoId)
    .gte("partidos.fecha", ronda.inicio);
  const p = (data ?? [])[0] as unknown as { partidos: { rival: string } } | undefined;
  return p ? p.partidos.rival : null;
}

// Lo máximo que se puede sacar en el partido
export function maximo(goleador: boolean, preguntas: number, comodin: boolean) {
  const base = PUNTOS.exacto + (goleador ? PUNTOS.goleador : 0) + preguntas * PUNTOS.pregunta;
  return comodin ? base * 2 : base;
}

export function textoDetalle(d: Detalle | null | undefined) {
  if (!d) return "";
  const partes = [`marcador +${d.marcador ?? 0}`];
  if (d.goleador !== undefined) partes.push(`goleador +${d.goleador}`);
  if (d.preguntas !== undefined) partes.push(`preguntas +${d.preguntas}`);
  return partes.join(" · ") + (d.comodin ? " · comodín ×2" : "");
}
