import type { Partido } from "@/components/ProximoPartido";
import type { ResultadoPartido } from "@/components/Racha";
import type { FilaClasificacion } from "@/components/TablaClasificacion";
import { supabase } from "@/lib/supabase";

export type JugadorPlantilla = {
  id: string;
  nombre: string;
  dorsal: number | null;
  posicion: string | null;
  goles: number;
  asistencias: number;
};

export type Noticia = {
  id: string;
  titulo: string;
  tipo: "lesion" | "fichaje" | "rumor" | "general";
  fecha: string;
  fuente: string | null;
  url: string | null;
};

export type Baja = {
  id: string;
  jugador: string;
  motivo: string;
  vuelta: string | null;
};

// La temporada actual es la que tiene la fecha de inicio más reciente
async function getTemporadaActualId() {
  const { data } = await supabase
    .from("temporadas")
    .select("id")
    .order("fecha_inicio", { ascending: false })
    .limit(1);
  return data?.[0]?.id as string | undefined;
}

export async function getProximoPartido() {
  // Programados o en juego, descartando los que empezaron hace más de 3 h
  const desde = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("partidos")
    .select("id, rival, rival_escudo, fecha, competicion, es_local, estado")
    .in("estado", ["programado", "en_directo"])
    .gte("fecha", desde)
    .order("fecha", { ascending: true })
    .limit(1);
  return (data?.[0] ?? null) as Partido | null;
}

export async function getUltimosResultados(limite = 5) {
  const { data } = await supabase
    .from("partidos")
    .select("id, rival, rival_escudo, fecha, competicion, es_local, goles_sevilla, goles_rival")
    .eq("estado", "finalizado")
    .not("goles_sevilla", "is", null)
    .not("goles_rival", "is", null)
    .order("fecha", { ascending: false })
    .limit(limite);
  return (data ?? []) as ResultadoPartido[];
}

export async function getClasificacion() {
  const temporadaId = await getTemporadaActualId();
  if (!temporadaId) return null;

  const { data: ultima } = await supabase
    .from("clasificacion_historico")
    .select("jornada")
    .eq("temporada_id", temporadaId)
    .order("jornada", { ascending: false })
    .limit(1);
  const jornada = ultima?.[0]?.jornada as number | undefined;
  if (jornada === undefined) return null;

  const { data } = await supabase
    .from("clasificacion_historico")
    .select(
      "equipo, posicion, puntos, partidos_jugados, ganados, empatados, perdidos, goles_favor, goles_contra",
    )
    .eq("temporada_id", temporadaId)
    .eq("jornada", jornada)
    .order("posicion", { ascending: true });

  return { jornada, filas: (data ?? []) as FilaClasificacion[] };
}

export async function getPlantilla(): Promise<JugadorPlantilla[]> {
  const temporadaId = await getTemporadaActualId();
  if (!temporadaId) return [];

  const [jugadores, estadisticas] = await Promise.all([
    supabase
      .from("jugadores")
      .select("id, nombre, dorsal, posicion")
      .eq("activo", true),
    supabase
      .from("estadisticas_jugador")
      .select("jugador_id, goles, asistencias")
      .eq("temporada_id", temporadaId),
  ]);

  // Suma de todas las competiciones de la temporada, por jugador
  const totales = new Map<string, { goles: number; asistencias: number }>();
  for (const e of estadisticas.data ?? []) {
    const t = totales.get(e.jugador_id) ?? { goles: 0, asistencias: 0 };
    t.goles += e.goles ?? 0;
    t.asistencias += e.asistencias ?? 0;
    totales.set(e.jugador_id, t);
  }

  return (jugadores.data ?? []).map((j) => ({
    id: j.id,
    nombre: j.nombre,
    dorsal: j.dorsal,
    posicion: j.posicion,
    goles: totales.get(j.id)?.goles ?? 0,
    asistencias: totales.get(j.id)?.asistencias ?? 0,
  }));
}

export async function getNoticias(limite = 60) {
  const { data } = await supabase
    .from("noticias")
    .select("id, titulo, tipo, fecha, fuente, url")
    .not("url", "is", null)
    .order("fecha", { ascending: false })
    .limit(limite);
  return (data ?? []) as Noticia[];
}

export async function getBajas(): Promise<Baja[]> {
  const { data } = await supabase
    .from("lesiones")
    .select("id, motivo, fecha_estimada_vuelta, jugadores(nombre)")
    .eq("activa", true)
    .order("fecha_estimada_vuelta", { ascending: true });

  return (data ?? []).map((l) => {
    const j = Array.isArray(l.jugadores) ? l.jugadores[0] : l.jugadores;
    return {
      id: l.id as string,
      jugador: (j?.nombre as string | undefined) ?? "Jugador",
      motivo: l.motivo as string,
      vuelta: l.fecha_estimada_vuelta as string | null,
    };
  });
}