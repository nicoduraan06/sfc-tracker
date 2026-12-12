// Guarda los candidatos a MVP de un partido (lo llaman /api/avisos-directo
// cada minuto durante el partido y /api/mvp si aún no estaban).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Directo, JugadorAlineacion } from "@/lib/directo";
import { elegirCandidatos, toca } from "@/lib/mvp";

type Ficha = { id: string; nombre: string; dorsal: number | string | null };

const palabras = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/\s+/);

// ESPN y Transfermarkt escriben distinto los nombres ("Enrique Salas" / "Kike
// Salas"): primero el nombre igual, luego dorsal y alguna palabra en común y,
// si no, el apellido cuando solo lo lleva uno
function fichaDe(j: JugadorAlineacion, plantilla: Ficha[]) {
  const suyo = palabras(j.nombre);
  const comun = (f: Ficha) => palabras(f.nombre).some((p) => suyo.includes(p));
  const igual = plantilla.find((f) => palabras(f.nombre).join(" ") === suyo.join(" "));
  if (igual) return igual;
  const dorsal = plantilla.find((f) => f.dorsal !== null && `${f.dorsal}` === j.dorsal && comun(f));
  if (dorsal) return dorsal;
  const apellido = plantilla.filter((f) => palabras(f.nombre).at(-1) === suyo.at(-1));
  return apellido.length === 1 ? apellido[0] : undefined;
}

export async function guardarCandidatos(sb: SupabaseClient, partidoId: string, d: Directo) {
  if (!toca(d)) return false;
  const [{ data: ya, error }, { data: plantilla }] = await Promise.all([
    sb.from("mvp_candidatos").select("jugador").eq("partido_id", partidoId),
    sb.from("jugadores").select("id, nombre, dorsal").eq("activo", true),
  ]);
  if (error) throw error;
  const candidatos = elegirCandidatos(
    d,
    (ya ?? []).map((c) => c.jugador as string),
  );
  if (candidatos.length === 0) return false;
  const { error: fallo } = await sb.from("mvp_candidatos").upsert(
    candidatos.map(({ jugador, motivo }, orden) => ({
      partido_id: partidoId,
      jugador: jugador.id,
      jugador_id: fichaDe(jugador, (plantilla ?? []) as Ficha[])?.id ?? null,
      nombre: jugador.nombre,
      dorsal: jugador.dorsal,
      motivo,
      orden,
    })),
  );
  if (fallo) throw fallo;
  return true;
}
