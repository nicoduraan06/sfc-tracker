// Porra de temporada: puesto final del Sevilla en LaLiga, máximo goleador y
// máximo asistidor (todas las competiciones). Solo quien acierta las tres se
// lleva el premio. Reglas y cierre en backend/sql/035_porra_temporada.sql.

import { supabase } from "@/lib/supabase";

export type ResultadoTemporada = {
  puesto: number;
  goleadores: string[];
  asistidores: string[];
  ganadores: number;
};

export type EstadoTemporada = {
  temporadaId: string;
  nombre: string;
  cierre: string | null;
  abierta: boolean;
  resultado: ResultadoTemporada | null;
  premio: number;
};

export type MiPorraTemporada = {
  puesto: number;
  goleador_id: string;
  asistidor_id: string;
  acierto: boolean | null;
};

export async function getPorraTemporada(usuarioId: string | undefined) {
  const { data } = await supabase.rpc("porra_temporada_actual");
  const fila = (data ?? [])[0];
  if (!fila) return null;
  const estado: EstadoTemporada = {
    temporadaId: fila.temporada_id,
    nombre: fila.nombre,
    cierre: fila.cierre,
    abierta: fila.abierta,
    resultado: fila.resultado,
    premio: fila.premio,
  };
  let mia: MiPorraTemporada | null = null;
  if (usuarioId) {
    const { data: m } = await supabase
      .from("porras_temporada")
      .select("puesto, goleador_id, asistidor_id, acierto")
      .eq("usuario_id", usuarioId)
      .eq("temporada_id", estado.temporadaId)
      .maybeSingle();
    mia = (m as MiPorraTemporada | null) ?? null;
  }
  return { estado, mia };
}

const ERRORES: Record<string, string> = {
  porra_cerrada: "La porra de temporada ya está cerrada.",
  puesto_no_valido: "Elige un puesto del 1 al 20.",
  jugador_no_valido: "Elige jugadores de la plantilla.",
  sin_sesion: "Tienes que iniciar sesión.",
};

export async function guardarPorraTemporada(puesto: number, goleador: string, asistidor: string) {
  const { error } = await supabase.rpc("guardar_porra_temporada", {
    p_puesto: puesto,
    p_goleador: goleador,
    p_asistidor: asistidor,
  });
  if (!error) return null;
  return Object.entries(ERRORES).find(([k]) => error.message.includes(k))?.[1] ?? "No se pudo guardar.";
}

// "Cierra en 5 días" / "Cierra en 3 h"
export function cuandoCierra(cierre: string | null, ahora = Date.now()) {
  if (!cierre) return null;
  const ms = Date.parse(cierre) - ahora;
  if (ms <= 0) return null;
  const dias = Math.floor(ms / 86_400_000);
  if (dias >= 1) return `Cierra en ${dias} ${dias === 1 ? "día" : "días"}`;
  const horas = Math.max(1, Math.floor(ms / 3_600_000));
  return `Cierra en ${horas} h`;
}
