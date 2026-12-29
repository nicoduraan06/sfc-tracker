// Logros del perfil. La base de datos cuenta lo que ha hecho cada uno
// (mis_logros, sql/025_logros.sql, 044 y 045) y aquí está qué logros hay y cuánto piden:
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
  boletos: number;
  combinada: number;
  cuota: number;
  mejorPorra: number;
  comodines: number;
  temporadas: number;
  temporadasAcertadas: number;
  tutorial: number;
  misiones: number;
  foto: number;
  mejoradas: number;
  rachaActual: number;
  album: number;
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
  // Se gana de una vez (en un solo boleto, partido o ronda): no hay progreso que enseñar
  deGolpe?: true;
  // De dónde sale el progreso si no es la mejor marca (una racha rota vuelve a 0)
  progreso?: keyof Cuentas;
};

export type Logro = Omit<Definicion, "meta" | "dato" | "deGolpe" | "progreso"> & {
  categoria: string;
  llevo: number;
  meta: number;
  conseguido: boolean;
};

const CATEGORIAS: { nombre: string; logros: Definicion[] }[] = [
  {
    nombre: "Primeros pasos",
    logros: [
      { id: "tutorial", emoji: "🎓", titulo: "Bien empezado", texto: "Completa el tutorial.", nivel: "bronce", dato: "tutorial", meta: 1 },
      { id: "carnet", emoji: "📸", titulo: "Foto de carné", texto: "Ponte una foto de perfil.", nivel: "bronce", dato: "foto", meta: 1 },
      { id: "pretemporada", emoji: "🏖️", titulo: "Pretemporada hecha", texto: "Cobra las 4 misiones de Pretemporada.", nivel: "plata", dato: "misiones", meta: 4 },
    ],
  },
  {
    nombre: "La porra",
    logros: [
      { id: "debut", emoji: "⚽", titulo: "Debut", texto: "Haz tu primera porra.", nivel: "bronce", dato: "porras", meta: 1 },
      { id: "titular", emoji: "👕", titulo: "Titular fijo", texto: "Haz la porra de 10 partidos.", nivel: "plata", dato: "porras", meta: 10 },
      { id: "abonado", emoji: "🎟️", titulo: "Abonado", texto: "Haz la porra de 30 partidos.", nivel: "oro", dato: "porras", meta: 30 },
      { id: "racha", emoji: "🔥", titulo: "En racha", texto: "Suma puntos en 3 porras seguidas.", nivel: "plata", dato: "racha", meta: 3, progreso: "rachaActual" },
      { id: "imparable", emoji: "🚀", titulo: "Imparable", texto: "Suma puntos en 7 porras seguidas.", nivel: "leyenda", dato: "racha", meta: 7, progreso: "rachaActual" },
      { id: "futuro", emoji: "🗓️", titulo: "A largo plazo", texto: "Haz la porra de la temporada cuando se abra.", nivel: "bronce", dato: "temporadas", meta: 1 },
      { id: "profeta", emoji: "🌟", titulo: "Profeta", texto: "Acierta la porra de la temporada.", nivel: "leyenda", dato: "temporadasAcertadas", meta: 1 },
    ],
  },
  {
    nombre: "Las apuestas",
    logros: [
      { id: "boleto", emoji: "🎫", titulo: "¡Cobrado!", texto: "Gana tu primer boleto.", nivel: "bronce", dato: "boletos", meta: 1 },
      { id: "boletos", emoji: "💼", titulo: "Ojo clínico", texto: "Gana 15 boletos.", nivel: "oro", dato: "boletos", meta: 15 },
      { id: "combinada", emoji: "🔗", titulo: "Bien combinado", texto: "Gana un boleto con 3 aciertos o más.", nivel: "plata", dato: "combinada", meta: 3, deGolpe: true },
      { id: "encaje", emoji: "🧩", titulo: "Todo encaja", texto: "Gana un boleto con 6 aciertos o más.", nivel: "leyenda", dato: "combinada", meta: 6, deGolpe: true },
      { id: "sorpresa", emoji: "🎲", titulo: "Contra pronóstico", texto: "Gana un boleto a cuota 5 o más.", nivel: "plata", dato: "cuota", meta: 5, deGolpe: true },
      { id: "locura", emoji: "🤯", titulo: "Bendita locura", texto: "Gana un boleto a cuota 20 o más.", nivel: "leyenda", dato: "cuota", meta: 20, deGolpe: true },
      { id: "goleada", emoji: "💰", titulo: "Goleada", texto: "Suma 50 puntos en un solo partido.", nivel: "oro", dato: "mejorPorra", meta: 50, deGolpe: true },
      { id: "comodin", emoji: "🎩", titulo: "As en la manga", texto: "Suma puntos con el comodín puesto.", nivel: "plata", dato: "comodines", meta: 1 },
      { id: "clavada", emoji: "🎯", titulo: "Lo clavé", texto: "Acierta el resultado exacto apostando a un solo marcador.", nivel: "oro", dato: "exactas", meta: 1 },
      { id: "vidente", emoji: "🔮", titulo: "Vidente", texto: "Acierta 3 resultados exactos.", nivel: "leyenda", dato: "exactas", meta: 3 },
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
      { id: "mejorada", emoji: "✨", titulo: "Bola especial", texto: "Usa una tirada mejorada.", nivel: "plata", dato: "mejoradas", meta: 1 },
      { id: "pagina", emoji: "📖", titulo: "Página completa", texto: "Completa una página del álbum.", nivel: "oro", dato: "paginas", meta: 1 },
      { id: "dorada", emoji: "⭐", titulo: "Toque dorado", texto: "Consigue una carta legendaria.", nivel: "oro", dato: "legendarias", meta: 1 },
      { id: "mitica", emoji: "🌈", titulo: "Mitología", texto: "Consigue una carta mítica.", nivel: "leyenda", dato: "miticas", meta: 1 },
      { id: "album", emoji: "💎", titulo: "Álbum completo", texto: "Consigue todas las cartas.", nivel: "leyenda", dato: "album", meta: (c) => c.totalCartas },
    ],
  },
  {
    nombre: "Día de partido",
    logros: [
      { id: "descanso", emoji: "☕", titulo: "Café y balón", texto: "Juega una ronda en El Descanso.", nivel: "bronce", dato: "descansos", meta: 1 },
      { id: "fijo", emoji: "🎮", titulo: "Fijo del descanso", texto: "Juega El Descanso en 10 partidos.", nivel: "plata", dato: "descansos", meta: 10 },
      { id: "crack", emoji: "⚡", titulo: "Crack", texto: "Haz el 80 % de los puntos en una ronda de minijuegos.", nivel: "oro", dato: "mejorRonda", meta: 80, deGolpe: true },
      { id: "trivia", emoji: "🧠", titulo: "No se te escapa una", texto: "Acierta las 3 preguntas de la trivia.", nivel: "plata", dato: "trivia", meta: 3, deGolpe: true },
      { id: "voto", emoji: "🗳️", titulo: "Ojeador", texto: "Vota al MVP de un partido.", nivel: "bronce", dato: "mvps", meta: 1 },
      { id: "director", emoji: "🕵️", titulo: "Secretario técnico", texto: "Vota al MVP en 15 partidos.", nivel: "oro", dato: "mvps", meta: 15 },
    ],
  },
];

export function logrosDe(c: Cuentas): Logro[] {
  return CATEGORIAS.flatMap(({ nombre, logros }) =>
    logros.map(({ dato, meta, deGolpe, progreso, ...l }) => {
      const pide = Math.max(1, typeof meta === "function" ? meta(c) : meta);
      const conseguido = (c[dato] ?? 0) >= pide;
      const veces = deGolpe ? 1 : pide;
      const llevo = conseguido ? veces : deGolpe ? 0 : Math.min(c[progreso ?? dato] ?? 0, pide);
      return { ...l, categoria: nombre, llevo, meta: veces, conseguido };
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
