// Guarda los candidatos a MVP de un partido (lo llaman /api/avisos-directo
// cada minuto durante el partido y /api/mvp si aún no estaban).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Directo } from "@/lib/directo";
import type { Aviso } from "@/lib/avisosDirecto";
import { avisoMvp, elegirCandidatos, toca, type EstadoMvp } from "@/lib/mvp";

export type Ficha = { id: string; nombre: string; dorsal: number | string | null };

const palabras = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/\s+/);

// ESPN y Transfermarkt escriben distinto los nombres ("Enrique Salas" / "Kike
// Salas"): primero el nombre igual, luego dorsal y alguna palabra en común y,
// si no, el apellido cuando solo lo lleva uno ("Peque" a secas: si es una de
// las palabras de un solo jugador). Igual que backend/hechos_partido.py
export function fichaDe(j: { nombre: string; dorsal: string | null }, plantilla: Ficha[]) {
  const suyo = palabras(j.nombre);
  const comun = (f: Ficha) => palabras(f.nombre).some((p) => suyo.includes(p));
  const igual = plantilla.find((f) => palabras(f.nombre).join(" ") === suyo.join(" "));
  if (igual) return igual;
  const dorsal = plantilla.find((f) => f.dorsal !== null && `${f.dorsal}` === j.dorsal && comun(f));
  if (dorsal) return dorsal;
  const apellido = plantilla.filter((f) => palabras(f.nombre).at(-1) === suyo.at(-1));
  if (apellido.length === 1) return apellido[0];
  const con = suyo.length === 1 ? plantilla.filter((f) => palabras(f.nombre).includes(suyo[0])) : [];
  return con.length === 1 ? con[0] : undefined;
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

const HORA = 3600_000;
const horaMadrid = () => Number(new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "numeric", hourCycle: "h23" }).format());

// Cierra la votación si ya han votado casi todos y, con ella cerrada, avisa del
// ganador. De madrugada no: espera a las 9
export async function anunciarMvp(sb: SupabaseClient, enviar: (a: Aviso, ids: string[], url: string) => Promise<boolean>, web: string) {
  const ahora = Date.now();
  const { data: partidos } = await sb
    .from("partidos")
    .select("id")
    .eq("estado", "finalizado")
    .gte("fecha", new Date(ahora - 24 * HORA).toISOString())
    .lte("fecha", new Date(ahora - 1.5 * HORA).toISOString());
  for (const { id } of partidos ?? []) {
    const clave = `mvp_gana:${id}`;
    const { data: ya } = await sb.from("notificaciones_enviadas").select("clave").eq("clave", clave);
    if (ya?.length) continue;
    await sb.rpc("cerrar_mvp", { p_partido: id });
    const { data } = await sb.rpc("estado_mvp", { p_usuario: null, p_partido: id });
    const mvp = data as EstadoMvp | null;
    if (!mvp || mvp.abierta || horaMadrid() < 9) continue;
    // El de FotMob llega con la sincronización: se le espera un rato
    if (!mvp.oficial && ahora - Date.parse(mvp.cierra) < HORA / 2) continue;
    const aviso = avisoMvp(mvp);
    if (!aviso) continue;
    const { data: nuevo } = await sb
      .from("notificaciones_enviadas")
      .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
      .select();
    if (!nuevo?.length) continue;
    const { data: usuarios } = await sb.from("usuarios").select("id").eq("avisos_directo", true);
    const ids = (usuarios ?? []).map((u) => u.id as string);
    const ok = ids.length > 0 && (await enviar({ clave, ...aviso }, ids, `${web}/partido/${id}#mvp`).catch(() => false));
    if (!ok) await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
    return { mvp: ok ? aviso.titulo : "sin enviar" };
  }
  return { mvp: null };
}
