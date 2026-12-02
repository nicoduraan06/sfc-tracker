// Avisos push del partido en directo: alineación, inicio, goles, expulsiones del
// Sevilla y final. cron-job.org llama a esta dirección cada minuto; si no hay
// partido cerca, termina al momento sin consultar nada más.
//
// Necesita en Vercel (Settings -> Environment Variables):
//   SUPABASE_SECRET_KEY, ONESIGNAL_API_KEY y CRON_SECRET (una contraseña
//   inventada que también se pone en cron-job.org).

import { createClient } from "@supabase/supabase-js";
import {
  buscarPartidoEspn,
  filasAlineacion,
  getDirecto,
  type Directo,
  type EventoDirecto,
} from "@/lib/directo";
import { nombreCorto } from "@/lib/equipos";

export const dynamic = "force-dynamic";

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";
const WEB = "https://sfc-tracker.vercel.app";

type Aviso = { clave: string; titulo: string; texto: string };

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
}

const marcador = (d: Directo) =>
  `${nombreCorto(d.local.nombre)} ${d.local.goles ?? 0}-${d.visitante.goles ?? 0} ${nombreCorto(d.visitante.nombre)}`;

const apellido = (n: string) => n.split(" ").slice(-1)[0];

function clavesEvento(id: string, e: EventoDirecto) {
  return `${e.tipo}:${id}:${e.minuto}:${e.jugador ?? ""}`;
}

// Todo lo que habría que avisar con el estado actual del partido
function avisosDe(partidoId: string, d: Directo): Aviso[] {
  const avisos: Aviso[] = [];
  const sevilla = d.alineaciones.find((a) => a.equipoId === "243");

  if (sevilla && sevilla.titulares.length >= 11) {
    avisos.push({
      clave: `alineacion:${partidoId}`,
      titulo: "📝 Alineación del Sevilla",
      texto: `${sevilla.formacion ? `(${sevilla.formacion}) ` : ""}${filasAlineacion(
        sevilla.titulares,
        sevilla.formacion,
      )
        .map((fila) => fila.map((j) => apellido(j.nombre)).join(", "))
        .join("; ")}`,
    });
  }

  if (d.estado === "en_juego" || d.estado === "descanso") {
    avisos.push({ clave: `inicio:${partidoId}`, titulo: "▶️ ¡Arranca el partido!", texto: marcador(d) });
  }

  for (const e of d.eventos) {
    const deSevilla = e.equipoId === "243";
    if (e.tipo === "gol") {
      avisos.push({
        clave: clavesEvento(partidoId, e),
        titulo: deSevilla ? "⚽ ¡GOOOL DEL SEVILLA!" : "⚽ Gol del rival",
        texto: `${e.jugador ?? "Gol"} (${e.minuto}). ${marcador(d)}`,
      });
    }
    if (e.tipo === "roja" && deSevilla) {
      avisos.push({
        clave: clavesEvento(partidoId, e),
        titulo: "🟥 Expulsión en el Sevilla",
        texto: `${e.jugador ?? "Un jugador"} (${e.minuto}). ${marcador(d)}`,
      });
    }
  }

  if (d.estado === "final") {
    avisos.push({ clave: `final:${partidoId}`, titulo: "🏁 Final del partido", texto: marcador(d) });
  }
  return avisos;
}

async function enviar(aviso: Aviso, destinatarios: string[], url: string) {
  const r = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: {
      Authorization: `Key ${process.env.ONESIGNAL_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      app_id: ONESIGNAL_APP_ID,
      target_channel: "push",
      include_aliases: { external_id: destinatarios },
      headings: { en: aviso.titulo, es: aviso.titulo },
      contents: { en: aviso.texto, es: aviso.texto },
      url,
    }),
  });
  return r.ok;
}

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: "no autorizado" }, { status: 401 });
  }

  const sb = db();
  const ahora = Date.now();

  // Prueba: ?simular=<id de partido> devuelve los avisos que generaría, sin enviar nada
  const simular = new URL(req.url).searchParams.get("simular");
  if (simular) {
    const { data: p } = await sb.from("partidos").select("id, fecha").eq("id", simular).maybeSingle();
    const ev = p && (await buscarPartidoEspn(p.fecha));
    const d = ev && (await getDirecto(ev.id, ev.liga));
    return Response.json({ simulacion: true, avisos: d ? avisosDe(simular, d) : [] });
  }
  // Partido "activo": desde 2 h antes de empezar (para avisar de la alineación en
  // cuanto se publica) hasta 3 h después
  const { data: partidos } = await sb
    .from("partidos")
    .select("id, fecha")
    .gte("fecha", new Date(ahora - 3 * 3600_000).toISOString())
    .lte("fecha", new Date(ahora + 2 * 3600_000).toISOString())
    .order("fecha")
    .limit(1);
  const partido = partidos?.[0];
  if (!partido) return Response.json({ partido: null });

  const evento = await buscarPartidoEspn(partido.fecha);
  if (!evento) return Response.json({ partido: partido.id, espn: null });
  const directo = await getDirecto(evento.id, evento.liga);
  if (!directo) return Response.json({ partido: partido.id, directo: null });

  const avisos = avisosDe(partido.id, directo);
  if (avisos.length === 0) return Response.json({ partido: partido.id, avisos: 0 });

  // Si esta es la primera vez que vemos el partido ya empezado (p. ej. se acaba de
  // activar el aviso a mitad del partido), lo pasado se marca como visto sin avisar
  const { data: visto } = await sb
    .from("notificaciones_enviadas")
    .select("clave")
    .eq("clave", `visto:${partido.id}`);
  const primeraVez = !visto?.length;
  await sb
    .from("notificaciones_enviadas")
    .upsert({ clave: `visto:${partido.id}` }, { onConflict: "clave", ignoreDuplicates: true });

  const { data: usuarios } = await sb.from("usuarios").select("id").eq("avisos_directo", true);
  const destinatarios = (usuarios ?? []).map((u) => u.id as string);

  const enviados: string[] = [];
  for (const aviso of avisos) {
    // Reservar la clave: solo la primera ejecución que lo ve lo envía
    const { data: nuevo } = await sb
      .from("notificaciones_enviadas")
      .upsert({ clave: aviso.clave }, { onConflict: "clave", ignoreDuplicates: true })
      .select();
    if (!nuevo?.length) continue;
    // A mitad de partido la primera vez solo se avisa del final o la alineación
    const viejo = primeraVez && directo.estado !== "previa" && !aviso.clave.startsWith("final:");
    if (viejo || destinatarios.length === 0) continue;

    // El de la alineación abre directamente la pestaña de alineaciones
    const pagina = `${WEB}/partido/${partido.id}`;
    const url = aviso.clave.startsWith("alineacion:") ? `${pagina}?pestana=alineaciones` : pagina;
    const ok = await enviar(aviso, destinatarios, url);
    if (ok) enviados.push(aviso.titulo);
    else await sb.from("notificaciones_enviadas").delete().eq("clave", aviso.clave);
  }

  return Response.json({ partido: partido.id, estado: directo.estado, enviados });
}
