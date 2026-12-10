// Tutorial de bienvenida, regalo de 50 Bilardines y misiones de Pretemporada.
// Todo lo comprueba y lo paga la base de datos (sql/018_tutorial_pretemporada.sql).

import { supabase } from "@/lib/supabase";

export type Mision = "avisos" | "liga" | "porra" | "tirada";

export type EstadoPretemporada = {
  /** null = aún no se le ha ofrecido el tutorial */
  tutorial: "visto" | "saltado" | null;
  /** ya recibió los 50 Bilardines de bienvenida */
  regalo: boolean;
  /** Bilardines por misión */
  premio: number;
  /** hecha: null en la de avisos (eso lo sabe el móvil) */
  misiones: { mision: Mision; hecha: boolean | null; cobrada: boolean }[];
};

export const MISIONES: Record<Mision, { titulo: string; texto: string; href: string; emoji: string }> = {
  avisos: { titulo: "Activa los avisos", texto: "Goles, alineación y porra al momento", href: "/perfil", emoji: "🔔" },
  liga: { titulo: "Entra en una liga", texto: "Crea la tuya o únete con un código", href: "/ligas", emoji: "🏆" },
  porra: { titulo: "Haz tu primera porra", texto: "Pronostica el resultado del próximo partido", href: "/porra", emoji: "⚽" },
  tirada: { titulo: "Tira en el gachapón", texto: "Consigue tu primera carta", href: "/gachapon", emoji: "🎰" },
};

export async function getPretemporada(): Promise<EstadoPretemporada | null> {
  const { data, error } = await supabase.rpc("mi_pretemporada");
  if (error) return null;
  return data as EstadoPretemporada | null;
}

export async function marcarTutorial(estado: "visto" | "saltado") {
  await supabase.rpc("marcar_tutorial", { p_estado: estado });
}

/** true si se han dado ahora los 50 Bilardines (false si ya los tenía) */
export async function cobrarRegaloBienvenida(): Promise<boolean> {
  const { data, error } = await supabase.rpc("cobrar_regalo_bienvenida");
  return !error && Boolean(data);
}

/** Cobra una misión hecha. true si se ha pagado ahora. */
export async function cobrarMision(mision: Mision): Promise<boolean> {
  if (mision === "avisos") {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return false;
    const r = await fetch("/api/mision-avisos", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => null);
    return Boolean(j?.pagada);
  }
  const { data, error } = await supabase.rpc("cobrar_mision", { p_mision: mision });
  return !error && Boolean(data);
}
