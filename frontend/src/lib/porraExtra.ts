// El comodín de la ronda y los puntos de las porras antiguas (de marcador).

import { nombreCorto } from "@/lib/equipos";
import { supabase } from "@/lib/supabase";

export type Detalle = { marcador?: number; goleador?: number; preguntas?: number; comodin?: boolean };

// Si ya ha gastado el comodín en otro de estos 5 partidos (la ronda sin liga): contra quién
export async function comodinGastado(usuarioId: string, partidoId: string): Promise<string | null> {
  const { data: ronda } = await supabase.from("rondas").select("inicio").is("liga_id", null).is("fin", null).maybeSingle();
  if (!ronda) return null;
  const { data } = await supabase
    .from("porras")
    .select("partido_id, partidos!inner(rival, fecha)")
    .eq("usuario_id", usuarioId)
    .eq("comodin", true)
    .neq("partido_id", partidoId)
    .gte("partidos.fecha", ronda.inicio);
  const p = (data ?? [])[0] as unknown as { partidos: { rival: string } } | undefined;
  return p ? nombreCorto(p.partidos.rival) : null;
}

export function textoDetalle(d: Detalle | null | undefined) {
  if (!d) return "";
  const partes = [`marcador +${d.marcador ?? 0}`];
  if (d.goleador !== undefined) partes.push(`goleador +${d.goleador}`);
  if (d.preguntas !== undefined) partes.push(`preguntas +${d.preguntas}`);
  return partes.join(" · ") + (d.comodin ? " · comodín ×2" : "");
}
