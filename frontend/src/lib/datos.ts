import type { Cuadro } from "@/lib/cuadros";
import { CAMPOS_ELIMINATORIA, type DatosEliminatoria } from "@/lib/eliminatoria";
import type { Partido } from "@/components/ProximoPartido";
import type { ResultadoPartido } from "@/components/Racha";
import type { FilaClasificacion } from "@/components/TablaClasificacion";
import { sancionCumplida, sancionDe, type Sancion } from "@/lib/jugadores";
import type { TipoNoticia } from "@/lib/noticias";
import { supabase } from "@/lib/supabase";

export type Totales = {
  partidos: number;
  minutos: number;
  goles: number;
  asistencias: number;
  amarillas: number;
  rojas: number;
};

// Lo último que se sabe de un lesionado por las noticias
export type EstadoLesion = "baja" | "grupo" | "alta";

export type BajaJugador = {
  tipo: "lesion" | "sancion";
  motivo: string;
  vuelta: string | null;
  estado: EstadoLesion;
};

export type JugadorPlantilla = Totales & {
  id: string;
  nombre: string;
  dorsal: number | null;
  posicion: string | null;
  posicion_detalle: string | null;
  foto_url: string | null;
  capitan: boolean;
  valor_mercado: number | null;
  /** Amarillas en LaLiga: con 5 hay un partido de sanción */
  amarillas_liga: number;
  baja: BajaJugador | null;
};

export type Traspaso = {
  fecha: string | null;
  temporada: string | null;
  desde: { id: string; nombre: string };
  hacia: { id: string; nombre: string };
  coste: number | null;
  tipo: string | null;
};

export type JugadorFicha = JugadorPlantilla & {
  nombre_completo: string | null;
  posiciones_secundarias: string[] | null;
  nacionalidades: string[] | null;
  fecha_nacimiento: string | null;
  lugar_nacimiento: string | null;
  altura: number | null;
  pie: string | null;
  llegada: string | null;
  procedencia: string | null;
  contrato_hasta: string | null;
  valor_historial: { fecha: string; valor: number; club: string | null }[] | null;
  trayectoria: Traspaso[] | null;
  porCompeticion: (Totales & { competicion: string })[];
};

export type Noticia = {
  id: string;
  titulo: string;
  resumen: string | null;
  imagen: string | null;
  tipo: TipoNoticia;
  fecha: string;
  fuente: string | null;
  url: string | null;
};

export type Baja = {
  id: string;
  jugadorId: string | null;
  jugador: string;
  foto: string | null;
  tipo: "lesion" | "sancion";
  motivo: string;
  desde: string | null;
  vuelta: string | null;
  estado: EstadoLesion;
  sancion: Sancion | null;
  delClub: boolean; // la ha contado el club en un parte (Transfermarkt aún no la tiene)
};

type Seguimiento = { estado: EstadoLesion; vuelta: string | null };

// Seguimiento de los lesionados (si la tabla aún no existe, vacío)
async function getSeguimiento(jugadorId?: string): Promise<Map<string, Seguimiento>> {
  let q = supabase.from("seguimiento_lesiones").select("jugador_id, desde, estado, vuelta_estimada");
  if (jugadorId) q = q.eq("jugador_id", jugadorId);
  const { data } = await q;
  return new Map(
    (data ?? []).map((s) => [
      `${s.jugador_id}:${s.desde ?? ""}`,
      { estado: s.estado as EstadoLesion, vuelta: s.vuelta_estimada as string | null },
    ]),
  );
}

// La baja con lo último que se sabe: la fecha de las noticias manda sobre la de Transfermarkt
function conSeguimiento(
  seg: Map<string, Seguimiento>,
  jugadorId: string,
  desde: string | null,
  tipo: string,
  vuelta: string | null,
): { estado: EstadoLesion; vuelta: string | null } {
  const s = tipo === "lesion" ? seg.get(`${jugadorId}:${desde ?? ""}`) : undefined;
  return { estado: s?.estado ?? "baja", vuelta: s?.vuelta ?? vuelta };
}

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
  // Programados o en juego, descartando los que empezaron hace más de 4 h (con
  // prórroga y penaltis se alarga)
  const desde = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("partidos")
    .select("id, rival, rival_escudo, fecha, competicion, es_local, estado, ronda")
    .in("estado", ["programado", "en_directo"])
    .gte("fecha", desde)
    .order("fecha", { ascending: true })
    .limit(1);
  return (data?.[0] ?? null) as Partido | null;
}

export type PartidoCalendario = {
  id: string;
  rival: string;
  rival_escudo: string | null;
  fecha: string;
  competicion: string;
  es_local: boolean;
  estado: "programado" | "en_directo" | "finalizado";
  goles_sevilla: number | null;
  goles_rival: number | null;
  ronda?: string | null;
} & Omit<DatosEliminatoria, "es_local">;

// Todos los partidos de la temporada: los próximos (de antes a después) y los
// jugados (del último al primero)
export async function getCalendario() {
  const temporadaId = await getTemporadaActualId();
  if (!temporadaId) return { proximos: [], jugados: [] };
  const { data } = await supabase
    .from("partidos")
    .select(`id, rival, rival_escudo, fecha, competicion, es_local, estado, goles_sevilla, goles_rival, ronda, ${CAMPOS_ELIMINATORIA}`)
    .eq("temporada_id", temporadaId)
    .order("fecha", { ascending: true });
  const todos = (data ?? []) as PartidoCalendario[];
  return {
    proximos: todos.filter((p) => p.estado !== "finalizado"),
    jugados: todos.filter((p) => p.estado === "finalizado").reverse(),
  };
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

const CAMPOS_JUGADOR =
  "id, nombre, dorsal, posicion, posicion_detalle, foto_url, capitan, valor_mercado";

const CERO: Totales = { partidos: 0, minutos: 0, goles: 0, asistencias: 0, amarillas: 0, rojas: 0 };

type FilaStats = Totales & { jugador_id: string; competicion: string };

function sumar(filas: FilaStats[]): Totales {
  return filas.reduce(
    (t, f) => ({
      partidos: t.partidos + (f.partidos ?? 0),
      minutos: t.minutos + (f.minutos ?? 0),
      goles: t.goles + (f.goles ?? 0),
      asistencias: t.asistencias + (f.asistencias ?? 0),
      amarillas: t.amarillas + (f.amarillas ?? 0),
      rojas: t.rojas + (f.rojas ?? 0),
    }),
    { ...CERO },
  );
}

async function getStatsYBajas(temporadaId: string, jugadorId?: string) {
  let stats = supabase
    .from("estadisticas_jugador")
    .select("jugador_id, competicion, partidos, minutos, goles, asistencias, amarillas, rojas")
    .eq("temporada_id", temporadaId);
  let bajas = supabase
    .from("lesiones")
    .select("jugador_id, tipo, motivo, desde, fecha_estimada_vuelta")
    .eq("activa", true);
  if (jugadorId) {
    stats = stats.eq("jugador_id", jugadorId);
    bajas = bajas.eq("jugador_id", jugadorId);
  }
  const [s, b, seg] = await Promise.all([stats, bajas, getSeguimiento(jugadorId)]);
  const porJugador = new Map<string, FilaStats[]>();
  for (const f of (s.data ?? []) as FilaStats[]) {
    porJugador.set(f.jugador_id, [...(porJugador.get(f.jugador_id) ?? []), f]);
  }
  const bajaDe = new Map<string, BajaJugador>();
  for (const x of b.data ?? []) {
    // Si tiene lesión y sanción a la vez, se muestra la lesión
    if (bajaDe.has(x.jugador_id) && x.tipo !== "lesion") continue;
    const sigue = conSeguimiento(seg, x.jugador_id, x.desde, x.tipo, x.fecha_estimada_vuelta);
    // Con el alta ya no es baja (aunque Transfermarkt aún no lo haya quitado)
    if (sigue.estado === "alta") continue;
    bajaDe.set(x.jugador_id, {
      tipo: x.tipo as BajaJugador["tipo"],
      motivo: x.motivo,
      ...sigue,
    });
  }
  return { porJugador, bajaDe };
}

function completar(
  j: Record<string, unknown> & { id: string },
  porJugador: Map<string, FilaStats[]>,
  bajaDe: Map<string, BajaJugador>,
) {
  const filas = porJugador.get(j.id) ?? [];
  return {
    ...(j as unknown as JugadorPlantilla),
    ...sumar(filas),
    amarillas_liga: filas
      .filter((f) => f.competicion === "LaLiga")
      .reduce((n, f) => n + (f.amarillas ?? 0), 0),
    baja: bajaDe.get(j.id) ?? null,
  };
}

export async function getPlantilla(): Promise<JugadorPlantilla[]> {
  const temporadaId = await getTemporadaActualId();
  if (!temporadaId) return [];

  const [jugadores, { porJugador, bajaDe }] = await Promise.all([
    supabase.from("jugadores").select(CAMPOS_JUGADOR).eq("activo", true),
    getStatsYBajas(temporadaId),
  ]);
  return (jugadores.data ?? []).map((j) => completar(j, porJugador, bajaDe));
}

export async function getJugador(id: string): Promise<JugadorFicha | null> {
  const temporadaId = await getTemporadaActualId();
  const { data: j } = await supabase
    .from("jugadores")
    .select(
      `${CAMPOS_JUGADOR}, nombre_completo, posiciones_secundarias, nacionalidades, fecha_nacimiento,
       lugar_nacimiento, altura, pie, llegada, procedencia, contrato_hasta, valor_historial, trayectoria`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!j || !temporadaId) return null;

  const { porJugador, bajaDe } = await getStatsYBajas(temporadaId, id);
  return {
    ...completar(j, porJugador, bajaDe),
    ...(j as object),
    porCompeticion: [...(porJugador.get(id) ?? [])].sort((a, b) => b.minutos - a.minutos),
  } as unknown as JugadorFicha;
}

export async function getNoticias(limite = 60) {
  const { data } = await supabase
    .from("noticias")
    .select("id, titulo, resumen, imagen, tipo, fecha, fuente, url")
    .not("url", "is", null)
    // Solo noticias con su foto, para que todas se vean bien
    .not("imagen", "is", null)
    .order("fecha", { ascending: false })
    .limit(limite);
  return (data ?? []) as Noticia[];
}

export async function getBajas(): Promise<Baja[]> {
  const [{ data }, seg] = await Promise.all([
    supabase
      .from("lesiones")
      .select("id, jugador_id, tipo, motivo, desde, fecha_estimada_vuelta, fuente, jugadores(id, nombre, foto_url)")
      .eq("activa", true)
      .order("fecha_estimada_vuelta", { ascending: true }),
    getSeguimiento(),
  ]);

  const sanciones = (data ?? []).filter((l) => l.tipo === "sancion");
  const desdeSancion = sanciones.map((l) => l.desde as string | null).filter((d) => d !== null).sort()[0];
  const { data: partidos } = sanciones.length
    ? await supabase
        .from("partidos")
        .select("rival, fecha, competicion, estado")
        .gte("fecha", desdeSancion ?? new Date().toISOString())
        .order("fecha")
    : { data: [] };

  const orden: Record<EstadoLesion, number> = { alta: 0, grupo: 1, baja: 2 };
  const lista = (data ?? []).map((l) => {
    const j = Array.isArray(l.jugadores) ? l.jugadores[0] : l.jugadores;
    const { estado, vuelta } = conSeguimiento(
      seg,
      l.jugador_id as string,
      l.desde as string | null,
      (l.tipo as string) ?? "lesion",
      l.fecha_estimada_vuelta as string | null,
    );
    return {
      id: l.id as string,
      jugadorId: (j?.id as string | undefined) ?? null,
      jugador: (j?.nombre as string | undefined) ?? "Jugador",
      foto: (j?.foto_url as string | null | undefined) ?? null,
      tipo: ((l.tipo as string) ?? "lesion") as Baja["tipo"],
      motivo: l.motivo as string,
      desde: (l.desde as string | null) ?? null,
      vuelta,
      estado,
      sancion:
        l.tipo === "sancion"
          ? sancionDe({ motivo: l.motivo as string, desde: l.desde as string | null, vuelta: l.fecha_estimada_vuelta as string | null }, partidos ?? [])
          : null,
      delClub: l.fuente === "oficial",
    };
  });
  // Los que tienen el alta o ya han cumplido la sanción salen; primero los que ya vuelven
  return lista.filter((b) => b.estado !== "alta" && !(b.sancion && sancionCumplida(b.sancion))).sort(
    (a, b) =>
      orden[a.estado] - orden[b.estado] || (a.vuelta ?? "9999").localeCompare(b.vuelta ?? "9999"),
  );
}
// Cuadros de Copa y Europa de esta temporada (backend/sync_cuadros.py)
export async function getCuadros(): Promise<Cuadro[]> {
  const temporadaId = await getTemporadaActualId();
  if (!temporadaId) return [];
  const { data } = await supabase.from("cuadros").select("slug, competicion, datos").eq("temporada_id", temporadaId);
  return (data ?? []) as Cuadro[];
}

export async function getCuadro(slug: string): Promise<Cuadro | null> {
  return (await getCuadros()).find((c) => c.slug === slug) ?? null;
}
