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
  puntos: number;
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
  const { data } = await supabase
    .from("ligas")
    .select("id, nombre, codigo, creador_id")
    .eq("id", id)
    .maybeSingle();
  return data as Omit<Liga, "miembros"> | null;
}

// Clasificación de una liga: los puntos de la porra de la temporada de cada
// miembro. Con empate a puntos se comparte posición.
export async function getClasificacionLiga(ligaId: string): Promise<Miembro[]> {
  const { data, error } = await supabase
    .from("liga_miembros")
    .select("usuario_id, usuarios(nombre, puntos_totales_temporada_actual)")
    .eq("liga_id", ligaId);
  if (error) throw error;

  const filas = (data ?? []).map((m) => {
    const u = (Array.isArray(m.usuarios) ? m.usuarios[0] : m.usuarios) as {
      nombre: string;
      puntos_totales_temporada_actual: number | null;
    } | null;
    return {
      id: m.usuario_id as string,
      nombre: u?.nombre ?? "?",
      puntos: u?.puntos_totales_temporada_actual ?? 0,
    };
  });

  filas.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre));
  return filas.map((f) => ({
    ...f,
    posicion: 1 + filas.filter((o) => o.puntos > f.puntos).length,
  }));
}

export async function crearLiga(nombre: string) {
  const { data, error } = await supabase.rpc("crear_liga", { p_nombre: nombre });
  if (error) throw error;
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
  return data as Omit<Liga, "miembros">;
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
