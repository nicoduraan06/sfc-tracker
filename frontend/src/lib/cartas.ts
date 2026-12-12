import type React from "react";
import { getFotos } from "@/lib/fotos";
import { supabase } from "@/lib/supabase";

export type Rareza = "común" | "rara" | "muy rara" | "épica" | "legendaria" | "mítica";

// Una casilla del álbum. De las que no tienes solo llegan número, página y rareza
export type CartaAlbum = {
  id: string | null;
  numero: number;
  tipo: "simple" | "momento";
  rareza: Rareza;
  pagina: string;
  nombre: string | null;
  subtitulo: string | null;
  veces: number;
  serie: number | null;
  conseguida_en: string | null;
  poseedores: number;
};

export const PAGINAS = [
  { id: "leyendas", titulo: "Leyendas", epoca: "Antes de 2000", color: "#b8860b", premio: 300 },
  { id: "juande", titulo: "Era Juande", epoca: "2000 – 2011", color: "#d70f1d", premio: 250 },
  { id: "emery", titulo: "Era Emery", epoca: "2012 – 2016", color: "#2563eb", premio: 250 },
  { id: "colonia", titulo: "Colonia", epoca: "2017 – 2020", color: "#7c3aed", premio: 250 },
  { id: "budapest", titulo: "Budapest", epoca: "2021 – 2025", color: "#0d9488", premio: 350 },
  { id: "actual", titulo: "Actual", epoca: "Temporada 2026/27", color: "#ea580c", premio: 200 },
  { id: "momentos", titulo: "Momentos", epoca: "Noches que son historia", color: "#ca8a04", premio: 1000 },
] as const;

// Bilardines por completar el álbum entero (además de los de cada página).
// Tienen que coincidir con premio_pagina() de backend/sql/012_premio_paginas.sql
export const PREMIO_ALBUM = 2500;

export const tituloPagina = (id: string) =>
  id === "album" ? "Álbum completo" : (PAGINAS.find((p) => p.id === id)?.titulo ?? id);

// Colores y efectos de cada rareza: borde, brillo y si lleva holograma
export const RAREZAS: Record<
  Rareza,
  { nombre: string; color: string; brillo: string; holo: "no" | "suave" | "morado" | "oro" | "arcoiris" }
> = {
  común: { nombre: "Común", color: "#a3a3a3", brillo: "rgb(163 163 163 / 0.35)", holo: "no" },
  rara: { nombre: "Rara", color: "#3b82f6", brillo: "rgb(59 130 246 / 0.55)", holo: "no" },
  "muy rara": { nombre: "Muy rara", color: "#14b8a6", brillo: "rgb(20 184 166 / 0.6)", holo: "suave" },
  épica: { nombre: "Épica", color: "#a855f7", brillo: "rgb(168 85 247 / 0.7)", holo: "morado" },
  legendaria: { nombre: "Legendaria", color: "#f5b301", brillo: "rgb(245 179 1 / 0.75)", holo: "oro" },
  mítica: { nombre: "Mítica", color: "#ff3d7f", brillo: "rgb(255 61 127 / 0.8)", holo: "arcoiris" },
};

// El color de una rareza o de una página para usarlo en textos: en modo claro se
// oscurece, que el dorado o el turquesa sobre blanco no se leen
export const tinta = (color: string) => `color-mix(in srgb, ${color} var(--tinte), #000)`;

// Holograma de cada rareza: bandas finas de brillo que cruzan la carta (con
// fusión "overlay", así realzan la foto y el texto sin taparlos)
export const HOLO = {
  suave:
    "linear-gradient(115deg, transparent 38%, rgba(153,246,228,.9) 46%, rgba(255,255,255,.95) 50%, rgba(153,246,228,.9) 54%, transparent 62%)",
  morado:
    "linear-gradient(115deg, transparent 30%, rgba(216,180,254,.9) 42%, rgba(255,255,255,.95) 48%, rgba(244,114,182,.85) 53%, rgba(165,180,252,.85) 58%, transparent 68%)",
  oro: "linear-gradient(115deg, transparent 30%, rgba(253,230,138,.95) 42%, rgba(255,255,255,1) 49%, rgba(250,204,21,.9) 56%, transparent 68%)",
  arcoiris:
    "repeating-linear-gradient(115deg, rgba(255,0,0,.8) 0%, rgba(255,154,0,.8) 4%, rgba(208,222,33,.8) 8%, rgba(79,220,74,.8) 12%, rgba(63,218,216,.8) 16%, rgba(28,127,238,.8) 20%, rgba(95,21,242,.8) 24%, rgba(255,0,0,.8) 28%)",
} as const;

export const HOLO_OPACIDAD = { no: 0, suave: 0.55, morado: 0.65, oro: 0.7, arcoiris: 0.35 } as const;

// Aura alrededor del borde de la carta (sigue su forma). La mítica cambia de color sola
// ligera: para listas y cuadrículas (un solo resplandor y sin animar, que con
// muchas cartas a la vez el móvil no da abasto repintando)
export function aura(rareza: Rareza, escala = 1, ligera = false): React.CSSProperties {
  const r = RAREZAS[rareza];
  const px = { común: 0, rara: 5, "muy rara": 7, épica: 9, legendaria: 11, mítica: 12 }[rareza] * escala;
  if (ligera) {
    if (!px) return { filter: `drop-shadow(0 ${3 * escala}px ${6 * escala}px rgb(0 0 0 / .35))` };
    return { filter: `drop-shadow(0 0 ${px}px ${rareza === "mítica" ? "#ff3d7f" : r.color})` };
  }
  if (rareza === "mítica") return { animation: `aura-mitica 3s linear infinite`, ["--aura" as string]: `${px}px` };
  if (!px) return { filter: `drop-shadow(0 ${4 * escala}px ${8 * escala}px rgb(0 0 0 / .35))` };
  return { filter: `drop-shadow(0 0 ${px}px ${r.color}) drop-shadow(0 0 ${px / 3}px ${r.color})` };
}

const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/cartas`;
// Sube VERSION cada vez que se vuelvan a subir las imágenes, para que nadie vea las de la caché
const VERSION = 2;
export const imagenCarta = (id: string) => `${BASE}/${id}.webp?v=${VERSION}`;
// Cartas de homenaje: enteras en blanco y negro, también por detrás
export const HOMENAJES = new Set(["homenaje-puerta", "homenaje-reyes"]);
export const dorsoCarta = (carta: Pick<CartaAlbum, "id" | "tipo">) =>
  `${BASE}/dorso-${carta.id && HOMENAJES.has(carta.id) ? "homenaje" : carta.tipo}.webp?v=${VERSION}`;

export const numeroCarta = (n: number) => `#${String(n).padStart(3, "0")}`;

export async function getAlbum(): Promise<CartaAlbum[]> {
  const { data, error } = await supabase.rpc("mi_album");
  if (error) throw error;
  return (data ?? []) as CartaAlbum[];
}

// mejoradas: tiradas mejoradas guardadas · seguro: tiradas de pago que faltan para ganar otra
export type EstadoGachapon = { saldo: number; precio: number; gratis: boolean; seguro: number; mejoradas?: number };

// Lo que devuelve una tirada: la carta (ya con sus datos) y si es nueva o repetida
export type Tirada = CartaAlbum & {
  id: string;
  nueva: boolean;
  devuelto: number;
  saldo: number;
  premios?: { pagina: string; premio: number }[]; // páginas completadas con esta carta
};

export const PROBABILIDADES: [Rareza, number][] = [
  ["común", 50],
  ["rara", 27],
  ["muy rara", 13],
  ["épica", 7],
  ["legendaria", 2.5],
  ["mítica", 0.5],
];

export async function getEstadoGachapon(): Promise<EstadoGachapon> {
  const { data, error } = await supabase.rpc("estado_gachapon");
  if (error) throw error;
  return data as EstadoGachapon;
}

export type ModoTirada = "gratis" | "pago" | "mejorada";

export async function tirar(modo: ModoTirada): Promise<Tirada> {
  const { data, error } = await supabase.rpc(
    "tirar",
    modo === "mejorada" ? { p_gratis: false, p_mejorada: true } : { p_gratis: modo === "gratis" },
  );
  if (error) throw new Error(error.message);
  const t = data as Omit<Tirada, "veces" | "conseguida_en" | "poseedores">;
  return { ...t, veces: 1, conseguida_en: new Date().toISOString(), poseedores: t.serie ?? 1 };
}

export type Coleccionista = {
  id: string;
  nombre: string;
  foto: string | null;
  cartas: number;
  total: number;
  paginas: number;
  mejor: { id: string; nombre: string; rareza: Rareza; tipo: CartaAlbum["tipo"] } | null;
  posicion: number;
};

// Ranking de coleccionistas de una liga (cartas distintas, páginas completas y su mejor carta)
export async function getColeccionLiga(ligaId: string): Promise<Coleccionista[]> {
  const { data, error } = await supabase.rpc("coleccion_liga", { p_liga: ligaId });
  if (error) throw error;
  const crudas = (data ?? []) as {
    usuario_id: string;
    nombre: string;
    cartas: number;
    total: number;
    paginas: number;
    mejor_id: string | null;
    mejor_nombre: string | null;
    mejor_rareza: Rareza | null;
    mejor_tipo: CartaAlbum["tipo"] | null;
  }[];
  const fotos = await getFotos(crudas.map((f) => f.usuario_id));
  const filas = crudas.map((f) => ({
    id: f.usuario_id,
    nombre: f.nombre,
    foto: fotos.get(f.usuario_id) ?? null,
    cartas: Number(f.cartas),
    total: Number(f.total),
    paginas: Number(f.paginas),
    mejor: f.mejor_id
      ? { id: f.mejor_id, nombre: f.mejor_nombre ?? "", rareza: f.mejor_rareza!, tipo: f.mejor_tipo! }
      : null,
  }));
  return filas.map((f) => ({ ...f, posicion: 1 + filas.filter((o) => o.cartas > f.cartas).length }));
}

// Tras sacar una legendaria o mítica: avisa a los compañeros de liga (el
// servidor comprueba la tirada). No se espera ni importa si falla.
export async function avisarLigaDeCarta(rareza: Rareza) {
  if (rareza !== "legendaria" && rareza !== "mítica") return;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;
  fetch("/api/aviso-carta", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
}

export type Joya = {
  usuario: string;
  nombre: string;
  carta: { id: string; nombre: string; rareza: Rareza; tipo: CartaAlbum["tipo"] };
  nueva: boolean;
  fecha: string;
};

// Últimas legendarias y míticas que han sacado los de una liga
export async function getJoyasLiga(ligaId: string): Promise<Joya[]> {
  const { data, error } = await supabase.rpc("joyas_liga", { p_liga: ligaId });
  if (error) throw error;
  return (
    (data ?? []) as {
      usuario_id: string;
      nombre: string;
      carta_id: string;
      carta_nombre: string;
      rareza: Rareza;
      tipo: CartaAlbum["tipo"];
      nueva: boolean;
      creado_en: string;
    }[]
  ).map((f) => ({
    usuario: f.usuario_id,
    nombre: f.nombre,
    carta: { id: f.carta_id, nombre: f.carta_nombre, rareza: f.rareza, tipo: f.tipo },
    nueva: f.nueva,
    fecha: f.creado_en,
  }));
}
