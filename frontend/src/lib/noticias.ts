export type TipoNoticia =
  | "fichaje"
  | "rumor"
  | "lesion"
  | "partido"
  | "club"
  | "cantera"
  | "general";

// Cada categoría con su nombre, icono y colores (etiqueta y portada sin foto)
export const TIPOS: Record<
  TipoNoticia,
  { texto: string; plural: string; icono: string; etiqueta: string; fondo: string }
> = {
  fichaje: {
    texto: "Fichaje",
    plural: "Fichajes",
    icono: "✍️",
    etiqueta: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    fondo: "from-emerald-500 to-emerald-700",
  },
  rumor: {
    texto: "Rumor",
    plural: "Rumores",
    icono: "👀",
    etiqueta: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    fondo: "from-amber-400 to-orange-600",
  },
  lesion: {
    texto: "Bajas",
    plural: "Bajas",
    icono: "🩹",
    etiqueta: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    fondo: "from-rose-500 to-red-700",
  },
  partido: {
    texto: "Partido",
    plural: "Partidos",
    icono: "⚽",
    etiqueta: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    fondo: "from-sky-500 to-blue-700",
  },
  club: {
    texto: "Club",
    plural: "Club",
    icono: "🏛️",
    etiqueta: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    fondo: "from-violet-500 to-purple-700",
  },
  cantera: {
    texto: "Cantera",
    plural: "Cantera y femenino",
    icono: "🌱",
    etiqueta: "bg-lime-500/15 text-lime-700 dark:text-lime-300",
    fondo: "from-lime-500 to-green-700",
  },
  general: {
    texto: "Actualidad",
    plural: "Actualidad",
    icono: "📰",
    etiqueta: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300",
    fondo: "from-zinc-600 to-zinc-800",
  },
};

export const ORDEN_TIPOS: TipoNoticia[] = [
  "fichaje",
  "rumor",
  "lesion",
  "partido",
  "club",
  "cantera",
  "general",
];

// Las noticias sin foto propia usan la cara del jugador del que hablan (retrato
// de Transfermarkt): se muestra entera sobre el color de la categoría
export const esCaraJugador = (url: string) => url.includes("transfermarkt.technology");

export const estiloTipo =(t: string) => TIPOS[t as TipoNoticia] ?? TIPOS.general;

const formatoDia = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Madrid",
});
const formatoHora = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});
const formatoCorto = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
});

// "hace 5 min", "hace 3 h", "ayer", "12 nov". Sin "ahora" (antes de cargar en el
// navegador) se muestra la hora, para que servidor y navegador pinten lo mismo.
export function haceCuanto(fecha: string, ahora: number | null) {
  const d = new Date(fecha);
  if (ahora === null) return formatoHora.format(d);
  const min = Math.max(0, Math.round((ahora - d.getTime()) / 60000));
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  if (h < 48) return "ayer";
  return formatoCorto.format(d);
}

const diaMadrid = (d: Date) => d.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" });

// Encabezado de cada día en la lista: "Hoy", "Ayer" o "lunes, 29 de noviembre"
export function encabezadoDia(fecha: string, ahora: number) {
  const d = new Date(fecha);
  if (diaMadrid(d) === diaMadrid(new Date(ahora))) return "Hoy";
  if (diaMadrid(d) === diaMadrid(new Date(ahora - 86_400_000))) return "Ayer";
  return formatoDia.format(d);
}

export const quitarTildes = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
