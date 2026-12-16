// Cuadros de las competiciones de eliminatorias (los monta backend/sync_cuadros.py
// en la tabla `cuadros`): rondas, cruces, resultados y cómo va el Sevilla.

export const SEVILLA_ESPN = "243";

export type EquipoCuadro = { id: string; nombre: string; corto: string; escudo: string | null };

export type PartidoCuadro = {
  id: string;
  fecha: string | null;
  estado: "programado" | "en_directo" | "finalizado";
  local: string;
  goles: Record<string, number | null>;
  penaltis: Record<string, number | null> | null;
};

export type Cruce = {
  a: EquipoCuadro;
  b: EquipoCuadro;
  partidos: PartidoCuadro[];
  global: Record<string, number> | null;
  ganador: string | null;
};

export type RondaCuadro = { nombre: string; orden: number; cruces: Cruce[] };

export type FilaLiga = EquipoCuadro & { posicion: number; pj: number; puntos: number; dg: number };

export type EstadoSevilla = {
  estado: "vivo" | "sorteo" | "eliminado" | "campeon" | "liga" | "sin_empezar";
  ronda: string | null;
  rival: EquipoCuadro | null;
  proximo: PartidoCuadro | null;
  posicion?: number;
};

export type Cuadro = {
  slug: string;
  competicion: string;
  datos: { rondas: RondaCuadro[]; liga: FilaLiga[] | null; sevilla: EstadoSevilla };
};

// Rondas que se enseñan en cada competición (las que faltan, por sortear)
export const RONDAS_DE: Record<string, string[]> = {
  "esp.copa_del_rey": ["Dieciseisavos", "Octavos", "Cuartos", "Semifinales", "Final"],
  "esp.super_cup": ["Semifinales", "Final"],
  "uefa.super_cup": ["Final"],
};
export const RONDAS_EUROPA = ["Play-off", "Octavos", "Cuartos", "Semifinales", "Final"];
export const rondasDe = (slug: string) => RONDAS_DE[slug] ?? RONDAS_EUROPA;

// Nombre corto para los avisos: "Copa", "Champions"...
export const COMPETICION_CORTA: Record<string, string> = {
  "esp.copa_del_rey": "Copa",
  "esp.super_cup": "Supercopa",
  "uefa.champions": "Champions",
  "uefa.europa": "Europa League",
  "uefa.europa.conf": "Conference",
  "uefa.super_cup": "Supercopa de Europa",
};

// Jornadas de la fase de liga europea
export const JORNADAS_LIGA: Record<string, number> = { "uefa.champions": 8, "uefa.europa": 8, "uefa.europa.conf": 6 };

// Equipos que aún pueden tocarle al Sevilla en el próximo sorteo
export function posiblesRivales(c: Cuadro): EquipoCuadro[] {
  const { rondas, liga, sevilla } = c.datos;
  if (sevilla.estado === "liga" && liga) return liga.filter((f) => f.id !== SEVILLA_ESPN);
  const ultima = rondas.at(-1);
  if (!ultima) return [];
  return ultima.cruces
    .flatMap((x) => (x.ganador ? [x.ganador === x.a.id ? x.a : x.b] : [x.a, x.b]))
    .filter((e) => e.id !== SEVILLA_ESPN);
}

// ¿Está el Sevilla esperando un sorteo? Devuelve la ronda que se sortea
export function rondaPorSortear(c: Cuadro): string | null {
  const s = c.datos.sevilla;
  if (s.estado === "sorteo") return s.ronda;
  if (s.estado === "liga" && c.datos.liga) {
    const fila = c.datos.liga.find((f) => f.id === SEVILLA_ESPN);
    const total = JORNADAS_LIGA[c.slug];
    if (fila && total && fila.pj >= total && fila.posicion <= 24) return fila.posicion <= 8 ? "Octavos" : "Play-off";
  }
  return null;
}

// Cuándo jugó el Sevilla su último partido de la competición (el sorteo es después)
export function ultimoPartidoSevilla(c: Cuadro): number {
  const fechas = c.datos.rondas
    .flatMap((r) => r.cruces)
    .filter((x) => x.a.id === SEVILLA_ESPN || x.b.id === SEVILLA_ESPN)
    .flatMap((x) => x.partidos.map((p) => Date.parse(p.fecha ?? "")))
    .filter((n) => !Number.isNaN(n));
  return fechas.length ? Math.max(...fechas) : Date.now() - 7 * 86_400_000;
}
