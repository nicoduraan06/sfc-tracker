// Logros del perfil. La base de datos cuenta lo que ha hecho cada uno
// (mis_logros, sql/025_logros.sql) y aquí está qué logros hay y cuánto piden:
// para añadir uno con un dato que ya se cuenta, basta con ponerlo en la lista.

import { supabase } from "@/lib/supabase";

export type Cuentas = {
  porras: number;
  exactas: number;
  racha: number;
  ligas: number;
  reunidos: number;
  podios: number;
  victorias: number;
  cartas: number;
  totalCartas: number;
  legendarias: number;
  miticas: number;
  paginas: number;
  descansos: number;
  mejorRonda: number;
  trivia: number;
  mvps: number;
};

export type Nivel = "bronce" | "plata" | "oro" | "leyenda";

type Definicion = {
  id: string;
  emoji: string;
  titulo: string;
  texto: string;
  nivel: Nivel;
  dato: keyof Cuentas;
  meta: number | ((c: Cuentas) => number);
};

export type Logro = Omit<Definicion, "meta" | "dato"> & {
  categoria: string;
  llevo: number;
  meta: number;
  conseguido: boolean;
};

const CATEGORIAS: { nombre: string; logros: Definicion[] }[] = [
  {
    nombre: "La porra",
    logros: [
      { id: "debut", emoji: "⚽", titulo: "Debut", texto: "Haz tu primera porra.", nivel: "bronce", dato: "porras", meta: 1 },
      { id: "titular", emoji: "👕", titulo: "Titular fijo", texto: "Haz 10 porras.", nivel: "plata", dato: "porras", meta: 10 },
      { id: "abonado", emoji: "🎟️", titulo: "Abonado", texto: "Haz 30 porras.", nivel: "oro", dato: "porras", meta: 30 },
      { id: "clavada", emoji: "🎯", titulo: "Lo clavé", texto: "Acierta un resultado exacto.", nivel: "plata", dato: "exactas", meta: 1 },
      { id: "vidente", emoji: "🔮", titulo: "Vidente", texto: "Acierta 5 resultados exactos.", nivel: "oro", dato: "exactas", meta: 5 },
      { id: "racha", emoji: "🔥", titulo: "En racha", texto: "Puntúa en 3 porras seguidas.", nivel: "plata", dato: "racha", meta: 3 },
      { id: "imparable", emoji: "🚀", titulo: "Imparable", texto: "Puntúa en 7 porras seguidas.", nivel: "leyenda", dato: "racha", meta: 7 },
    ],
  },
  {
    nombre: "Las ligas",
    logros: [
      { id: "vestuario", emoji: "🤝", titulo: "Al vestuario", texto: "Entra en una liga.", nivel: "bronce", dato: "ligas", meta: 1 },
      { id: "presidente", emoji: "👔", titulo: "Presidente", texto: "Reúne a 5 personas en una liga creada por ti.", nivel: "plata", dato: "reunidos", meta: 5 },
      { id: "podio", emoji: "🏅", titulo: "Al podio", texto: "Acaba una ronda entre los 3 primeros de tu liga.", nivel: "plata", dato: "podios", meta: 1 },
      { id: "campeon", emoji: "🏆", titulo: "Campeón", texto: "Gana una ronda de tu liga.", nivel: "oro", dato: "victorias", meta: 1 },
      { id: "siete", emoji: "👑", titulo: "Rey de Europa", texto: "Gana 7 rondas, como las 7 UEFA del Sevilla.", nivel: "leyenda", dato: "victorias", meta: 7 },
    ],
  },
  {
    nombre: "Las cartas",
    logros: [
      { id: "cromo", emoji: "🃏", titulo: "Primera carta", texto: "Consigue una carta en el gachapón.", nivel: "bronce", dato: "cartas", meta: 1 },
      { id: "coleccionista", emoji: "📚", titulo: "Coleccionista", texto: "Consigue 50 cartas distintas.", nivel: "plata", dato: "cartas", meta: 50 },
      { id: "pagina", emoji: "📖", titulo: "Página completa", texto: "Completa una página del álbum.", nivel: "oro", dato: "paginas", meta: 1 },
      { id: "dorada", emoji: "⭐", titulo: "Toque dorado", texto: "Consigue una carta legendaria.", nivel: "oro", dato: "legendarias", meta: 1 },
      { id: "mitica", emoji: "🌈", titulo: "Mitología", texto: "Consigue una carta mítica.", nivel: "leyenda", dato: "miticas", meta: 1 },
      { id: "album", emoji: "💎", titulo: "Álbum completo", texto: "Consigue todas las cartas.", nivel: "leyenda", dato: "cartas", meta: (c) => c.totalCartas },
    ],
  },
  {
    nombre: "Día de partido",
    logros: [
      { id: "descanso", emoji: "☕", titulo: "Café y balón", texto: "Juega una ronda en El Descanso.", nivel: "bronce", dato: "descansos", meta: 1 },
      { id: "fijo", emoji: "🎮", titulo: "Fijo del descanso", texto: "Juega El Descanso en 10 partidos.", nivel: "plata", dato: "descansos", meta: 10 },
      { id: "crack", emoji: "⚡", titulo: "Crack", texto: "Haz el 80 % de los puntos en una ronda de minijuegos.", nivel: "oro", dato: "mejorRonda", meta: 80 },
      { id: "trivia", emoji: "🧠", titulo: "No se te escapa una", texto: "Acierta las 3 preguntas de la trivia.", nivel: "plata", dato: "trivia", meta: 3 },
      { id: "voto", emoji: "🗳️", titulo: "Ojeador", texto: "Vota al MVP de un partido.", nivel: "bronce", dato: "mvps", meta: 1 },
      { id: "director", emoji: "🕵️", titulo: "Secretario técnico", texto: "Vota al MVP en 15 partidos.", nivel: "oro", dato: "mvps", meta: 15 },
    ],
  },
];

export function logrosDe(c: Cuentas): Logro[] {
  return CATEGORIAS.flatMap(({ nombre, logros }) =>
    logros.map(({ dato, meta, ...l }) => {
      const pide = Math.max(1, typeof meta === "function" ? meta(c) : meta);
      const llevo = Math.min(c[dato], pide);
      return { ...l, categoria: nombre, llevo, meta: pide, conseguido: llevo >= pide };
    }),
  );
}

export async function getLogros(): Promise<Logro[]> {
  const { data, error } = await supabase.rpc("mis_logros");
  if (error || !data) throw error ?? new Error("sin datos");
  return logrosDe(data as Cuentas);
}

// Los que ya han salido en el cartel emergente (aparte de los vistos en su página)
const claveAvisados = (usuarioId: string) => `logros-avisados:${usuarioId}`;

export function logrosSinAvisar(usuarioId: string, logros: Logro[]): Logro[] {
  try {
    const guardados = localStorage.getItem(claveAvisados(usuarioId));
    // Primera vez en este móvil o navegador: los que ya tenía se dan por
    // avisados y vistos, que no son nuevos; solo se avisa de los siguientes
    if (guardados === null) {
      marcarAvisados(usuarioId, logros);
      if (localStorage.getItem(clave(usuarioId)) === null) marcarVistos(usuarioId, logros);
      return [];
    }
    const avisados: string[] = JSON.parse(guardados);
    return logros.filter((l) => l.conseguido && !avisados.includes(l.id));
  } catch {
    return []; // sin memoria donde apuntarlos, mejor no avisar que repetirlo siempre
  }
}

export function marcarAvisados(usuarioId: string, logros: Logro[]) {
  try {
    const ids = logros.filter((l) => l.conseguido).map((l) => l.id);
    localStorage.setItem(claveAvisados(usuarioId), JSON.stringify(ids));
  } catch {
    // modo privado: no pasa nada
  }
}

// Los que ya ha visto conseguidos, para destacar los nuevos (se guarda en el móvil)
const clave = (usuarioId: string) => `logros-vistos:${usuarioId}`;

export function logrosNuevos(usuarioId: string, logros: Logro[]): string[] {
  try {
    const vistos: string[] = JSON.parse(localStorage.getItem(clave(usuarioId)) ?? "[]");
    return logros.filter((l) => l.conseguido && !vistos.includes(l.id)).map((l) => l.id);
  } catch {
    return [];
  }
}

export function marcarVistos(usuarioId: string, logros: Logro[]) {
  try {
    const ids = logros.filter((l) => l.conseguido).map((l) => l.id);
    localStorage.setItem(clave(usuarioId), JSON.stringify(ids));
  } catch {
    // sin espacio o en modo privado: volverán a salir como nuevos
  }
}
