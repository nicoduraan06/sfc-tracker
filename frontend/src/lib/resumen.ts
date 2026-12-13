// Resumen de temporada (tipo Wrapped). Los datos los calcula mi_resumen()
// en backend/sql/036_resumen_temporada.sql; aquí solo los tipos y el título.

import type { Rareza } from "@/lib/cartas";
import type { Seleccion } from "@/lib/cuotas";
import { supabase } from "@/lib/supabase";

type BoletoResumen = {
  cuota: number;
  apuesta: number;
  ganado?: number;
  rival: string;
  selecciones: Seleccion[];
  aciertos: (boolean | null)[] | null;
};

export type Resumen = {
  temporada: string;
  nombre: string;
  porra: {
    posibles: number;
    jugadas: number;
    puntos: number;
    exactos: number;
    racha: number;
    mejor: {
      rival: string;
      puntos: number;
      goles_sevilla: number;
      goles_rival: number;
      es_local: boolean;
    } | null;
  };
  liga: {
    nombre: string;
    miembros: number;
    puesto: number;
    puntos: number;
    rival: { nombre: string; diferencia: number } | null;
    rondas_ganadas: number;
  } | null;
  boleto: BoletoResumen | null;
  casi: BoletoResumen | null;
  fetiche: {
    id: string;
    nombre: string;
    foto: string | null;
    veces: number;
    marco: number;
  } | null;
  mvp: {
    votos: number;
    coincidencias: number;
    favorito: { nombre: string; veces: number } | null;
  } | null;
  bilardines: {
    ganados: number;
    tiradas: number;
    mejor_carta: {
      id: string;
      nombre: string;
      subtitulo: string | null;
      rareza: Rareza;
    } | null;
    album: number;
    album_total: number;
  };
  sevilla: {
    puesto: number | null;
    ganados: number;
    empatados: number;
    perdidos: number;
    goleador: { nombre: string; foto: string | null; goles: number } | null;
    mejor_partido: {
      rival: string;
      goles_sevilla: number;
      goles_rival: number;
      es_local: boolean;
      competicion: string;
    } | null;
  };
  porra_temporada: { acierto: boolean | null } | null;
};

export async function getResumen(temporada?: string): Promise<Resumen | null> {
  const { data, error } = await supabase.rpc(
    "mi_resumen",
    temporada ? { p_temporada: temporada } : {},
  );
  if (error) throw error;
  return (data as Resumen | null) ?? null;
}

// ¿Hay resumen que enseñar? Solo hasta ~2 meses y medio después del último partido
export async function resumenDisponible(): Promise<string | null> {
  const { data } = await supabase.rpc("resumen_temporada_lista");
  const fila = (data ?? [])[0] as { nombre: string; fin: string } | undefined;
  if (!fila || Date.now() - Date.parse(fila.fin) > 75 * 86_400_000) return null;
  return fila.nombre;
}

export type Titulo = { nombre: string; emoji: string; texto: string };

// El perfil de la última pantalla, por orden de prioridad
export function tituloDe(r: Resumen): Titulo {
  const p = r.porra;
  if (r.porra_temporada?.acierto)
    return {
      nombre: "El Profeta",
      emoji: "🔮",
      texto: "Clavaste la porra de temporada. Nadie ve el futuro como tú.",
    };
  if (r.liga && r.liga.miembros >= 2 && r.liga.puesto === 1)
    return {
      nombre: "El Campeón",
      emoji: "👑",
      texto: `Nadie en ${r.liga.nombre} pudo contigo.`,
    };
  if (p.exactos >= 3)
    return {
      nombre: "El Visionario",
      emoji: "🎯",
      texto: `${p.exactos} resultados exactos. Lo ves antes que nadie.`,
    };
  if (r.boleto && r.boleto.cuota >= 10)
    return {
      nombre: "El Kamikaze",
      emoji: "💣",
      texto: "Te gustan las cuotas gordas… y alguna te salió.",
    };
  if (p.posibles >= 10 && p.jugadas === p.posibles)
    return {
      nombre: "El Fiel",
      emoji: "🫡",
      texto: "No te saltaste ni una porra en toda la temporada.",
    };
  if (r.mvp && r.mvp.votos >= 5 && r.mvp.coincidencias / r.mvp.votos >= 0.7)
    return {
      nombre: "El Ojeador",
      emoji: "🔎",
      texto: "Tu MVP casi siempre fue el de todos.",
    };
  if (
    r.bilardines.album_total > 0 &&
    r.bilardines.album / r.bilardines.album_total >= 0.5
  )
    return {
      nombre: "El Coleccionista",
      emoji: "🃏",
      texto: "Medio álbum o más. Lo tuyo es tenerlas todas.",
    };
  return {
    nombre: "El Sevillista de Grada",
    emoji: "🏟️",
    texto: "Siempre ahí, partido a partido. Así se hace.",
  };
}
