import { revisarLogros } from "@/lib/avisoLogro";
import { getFotos } from "@/lib/fotos";
import { supabase } from "@/lib/supabase";

export type Liga = {
  id: string;
  nombre: string;
  codigo: string;
  creador_id: string;
  miembros: number;
};

export type Miembro = {
  id: string;
  nombre: string;
  foto: string | null;
  puntos: number;
  exactos: number;
  posicion: number;
};

// Las ligas en las que está el usuario con sesión (las reglas de Supabase ya
// filtran: solo devuelve las suyas)
export async function getMisLigas(): Promise<Liga[]> {
  const { data, error } = await supabase
    .from("ligas")
    .select("id, nombre, codigo, creador_id, liga_miembros(count)")
    .order("created_at", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((l) => ({
    id: l.id,
    nombre: l.nombre,
    codigo: l.codigo,
    creador_id: l.creador_id,
    miembros: (l.liga_miembros as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

export async function getLiga(id: string) {
  const { data, error } = await supabase
    .from("ligas")
    .select("id, nombre, codigo, creador_id")
    .eq("id", id)
    .maybeSingle();
  // Un id mal escrito (22P02) es una liga que no existe; lo demás es un fallo
  if (error && error.code !== "22P02") throw error;
  return data as Omit<Liga, "miembros"> | null;
}

// Clasificación de una liga en la ronda en curso. Solo cuentan los partidos
// que empezaron después de que cada uno entrara en la liga, así que quien llega
// nuevo empieza con 0. Con empate a puntos se comparte posición.
export async function getClasificacionLiga(ligaId: string): Promise<Miembro[]> {
  const { data, error } = await supabase.rpc("clasificacion_liga", { p_liga: ligaId });
  if (error) throw error;

  const crudas = (data ?? []) as { usuario_id: string; nombre: string; puntos: number; exactos: number }[];
  const fotos = await getFotos(crudas.map((f) => f.usuario_id));
  const filas = crudas.map((f) => ({
    id: f.usuario_id,
    nombre: f.nombre,
    foto: fotos.get(f.usuario_id) ?? null,
    puntos: Number(f.puntos),
    exactos: Number(f.exactos),
  }));
  filas.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre));
  return filas.map((f) => ({
    ...f,
    posicion: 1 + filas.filter((o) => o.puntos > f.puntos).length,
  }));
}

export type Ronda = {
  numero: number;
  jugados: number;
  objetivo: number;
};

// Ronda en curso de una liga (cada una lleva las suyas) y cuántos de sus partidos
// oficiales se han jugado ya
export async function getRondaActual(ligaId: string): Promise<Ronda | null> {
  const { data } = await supabase
    .from("rondas")
    .select("numero, inicio, partidos_objetivo")
    .eq("liga_id", ligaId)
    .is("fin", null)
    .maybeSingle();
  if (!data) return null;

  const { count } = await supabase
    .from("partidos")
    .select("id", { count: "exact", head: true })
    .eq("estado", "finalizado")
    .neq("competicion", "Amistoso")
    .gte("fecha", data.inicio);

  return {
    numero: data.numero,
    jugados: Math.min(count ?? 0, data.partidos_objetivo),
    objetivo: data.partidos_objetivo,
  };
}

export async function crearLiga(nombre: string) {
  const { data, error } = await supabase.rpc("crear_liga", { p_nombre: nombre });
  if (error) throw error;
  revisarLogros();
  return data as Omit<Liga, "miembros">;
}

export async function unirseLiga(codigo: string) {
  const { data, error } = await supabase.rpc("unirse_liga", { p_codigo: codigo });
  if (error) {
    throw new Error(
      error.message.includes("codigo_no_valido")
        ? "No existe ninguna liga con ese código."
        : "No se pudo entrar en la liga.",
    );
  }
  revisarLogros();
  avisarUnion((data as Liga).id);
  return data as Omit<Liga, "miembros">;
}

// Que los demás de la liga se enteren al momento. Sin esperar: si falla, ya lo
// mandará la sincronización.
async function avisarUnion(liga: string) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  fetch("/api/aviso-union", {
    method: "POST",
    keepalive: true,
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ liga }),
  }).catch(() => {});
}

export async function salirDeLiga(ligaId: string, usuarioId: string) {
  const { error } = await supabase
    .from("liga_miembros")
    .delete()
    .eq("liga_id", ligaId)
    .eq("usuario_id", usuarioId);
  if (error) throw error;
}

export async function verInvitacion(codigo: string) {
  const { data } = await supabase.rpc("ver_invitacion", { p_codigo: codigo });
  const fila = (data as { nombre: string; miembros: number }[] | null)?.[0];
  return fila ?? null;
}

export const enlaceInvitacion = (codigo: string) =>
  `${window.location.origin}/unirse/${codigo}`;

// Comparte el enlace con el menú nativo del móvil (WhatsApp, etc.) o, si el
// navegador no lo permite, lo copia al portapapeles.
export async function compartirLiga(nombre: string, codigo: string) {
  const url = enlaceInvitacion(codigo);
  const texto = `¡Únete a mi liga "${nombre}" en PÍSALO! Código: ${codigo}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: "PÍSALO", text: texto, url });
      return "compartido" as const;
    } catch {
      return "cancelado" as const;
    }
  }
  await navigator.clipboard.writeText(`${texto}\n${url}`);
  return "copiado" as const;
}
