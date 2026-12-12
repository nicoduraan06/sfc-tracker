// Fotos de perfil de los usuarios (columna usuarios.foto, ver /api/foto)

import { supabase } from "@/lib/supabase";

// La foto de cada usuario, por id. Si falla, se siguen viendo las iniciales.
export async function getFotos(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data } = await supabase.from("usuarios").select("id, foto").in("id", ids).not("foto", "is", null);
  return new Map(((data ?? []) as { id: string; foto: string }[]).map((u) => [u.id, u.foto]));
}

async function llamar(metodo: "PUT" | "DELETE", foto?: Blob) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch("/api/foto", {
    method: metodo,
    headers: {
      Authorization: `Bearer ${data.session?.access_token ?? ""}`,
      ...(foto ? { "Content-Type": "image/jpeg" } : {}),
    },
    body: foto,
  });
  if (!r.ok) {
    const j = await r.json().catch(() => null);
    throw new Error(j?.error ?? "No se ha podido conectar");
  }
  await supabase.auth.refreshSession(); // para que la cabecera se entere
}

export const guardarFoto = (foto: Blob) => llamar("PUT", foto);
export const quitarFoto = () => llamar("DELETE");
