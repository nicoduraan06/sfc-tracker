// El Descanso: minijuegos en el descanso de cada partido. Rondas de varios
// minijuegos al azar; cuenta la mejor ronda y se paga en Bilardines (tope 7
// por partido con las rondas). El servidor (/api/descanso) comprueba en ESPN
// que de verdad es el descanso antes de dejar empezar una ronda.

import { yRevisarLogros } from "@/lib/avisoLogro";
import { supabase } from "@/lib/supabase";

export const JUEGOS = {
  penalti: {
    nombre: "Penalti",
    emoji: "⚽",
    instrucciones: "Desliza desde el balón hacia la portería. Cuanto más largo, más alto.",
  },
  portero: {
    nombre: "Ahora el portero eres tú",
    emoji: "🧤",
    instrucciones: "Cuando el rival chute, toca el lado al que va el balón. Si te tiras antes, te engaña.",
  },
  toques: {
    nombre: "Toques",
    emoji: "🦶",
    instrucciones: "30 segundos para dar todos los toques que puedas sin que el balón caiga al suelo.",
  },
  larguero: {
    nombre: "Al larguero",
    emoji: "🎯",
    instrucciones: "Toca cuando la aguja esté en la raya verde: el balón irá a esa altura. ¡Dale al larguero!",
  },
  alineacion: {
    nombre: "Recuerda el once",
    emoji: "🧠",
    instrucciones: "Memoriza el once del Sevilla de hoy. Después, vuelve a colocar a cada jugador en su sitio.",
  },
} as const;

export type Juego = keyof typeof JUEGOS;

// Los que ya están hechos (se van sumando)
export const JUEGOS_LISTOS: Juego[] = ["penalti", "portero", "toques", "larguero", "alineacion"];
export const POR_RONDA = 3;
export const MINUTOS_DESCANSO = 15;
export const PUNTOS_POR_JUEGO = 100;
export const TOPE_RONDAS = 7;

// La alineación solo entra si se sabe el once del Sevilla de ese partido
export function elegirJuegos(conOnce: boolean): Juego[] {
  // Barajado justo (Fisher-Yates)
  const monton = JUEGOS_LISTOS.filter((j) => conOnce || j !== "alineacion");
  for (let i = monton.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [monton[i], monton[j]] = [monton[j], monton[i]];
  }
  return monton.slice(0, Math.min(POR_RONDA, monton.length));
}

// Lo mismo que calcula la base de datos (premio_ronda_descanso)
export const premioRonda = (puntos: number, maximo: number) =>
  Math.min(TOPE_RONDAS, 1 + Math.floor((6 * Math.max(0, puntos)) / Math.max(1, maximo)));

export type PartidoDescanso = {
  id: string;
  local: string;
  visitante: string;
  golesLocal: number | null;
  golesVisitante: number | null;
  fecha: string;
};

// Once del Sevilla en filas, de la portería a la delantera (de izquierda a
// derecha), con el apellido y el dorsal de cada uno
export type Once = { formacion: string | null; filas: { nombre: string; dorsal: string | null }[][] };

export type EstadoDescanso = {
  // abierto = es el descanso ahora mismo
  abierto: boolean;
  // A qué hora empezó el descanso (si se sabe): dura unos 15 minutos
  desde: string | null;
  partido: PartidoDescanso | null;
  once: Once | null;
  yo: {
    rondas: number;
    mejor: number | null;
    maximo: number | null;
    ganado: number;
    tope: number;
    trivia: { hecha: boolean; aciertos: number | null } | null;
  } | null;
};

export type ResultadoRonda = { puntos: number; maximo: number; premio: number; pagado: number };

async function llamar<T>(metodo: "GET" | "POST", cuerpo?: object): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const r = await fetch("/api/descanso", {
    method: metodo,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cuerpo ? { "Content-Type": "application/json" } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error ?? "No se ha podido conectar");
  return j as T;
}

export const getDescanso = () => llamar<EstadoDescanso>("GET");

export const empezarRonda = () => llamar<{ ronda: string; juegos: Juego[] }>("POST", { accion: "empezar" });

export type PreguntaTrivia = { texto: string; opciones: string[] };
export type ResultadoTrivia = { aciertos: number; correctas: number[]; pagado: number };

export const empezarTrivia = () =>
  llamar<{ partido: string; preguntas: PreguntaTrivia[] }>("POST", { accion: "trivia" });

export const responderTrivia = (partido: string, respuestas: number[]) =>
  yRevisarLogros(llamar<ResultadoTrivia>("POST", { accion: "responder", partido, respuestas }));

export const terminarRonda = (ronda: string, puntos: number) =>
  yRevisarLogros(llamar<ResultadoRonda>("POST", { accion: "terminar", ronda, puntos }));
