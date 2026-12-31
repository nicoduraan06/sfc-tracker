// Avisos push lo más en directo posible: convocatoria (en cuanto la publica el
// club en sevillafc.es), porra sin hacer 1 h antes, alineación, inicio, goles, VAR, expulsiones de los dos equipos y
// final. También el mercado de fichajes (fichajesServidor.ts) y, a las 10:00, la
// tirada gratis del gachapón.
// cron-job.org llama a esta dirección cada minuto; la función responde
// al momento y, después, revisa el partido 3 veces (cada 20 s). Si no hay
// partido cerca, solo mira si ha salido la convocatoria.
//
// Necesita en Vercel (Settings -> Environment Variables):
//   SUPABASE_SECRET_KEY, ONESIGNAL_API_KEY y CRON_SECRET (una contraseña
//   inventada que también se pone en cron-job.org).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import {
  anuladosVar,
  avisosDe,
  claveAnulado,
  claveGol,
  enMarcha,
  golesDe,
  marcador,
  pasaSevilla,
  type Aviso,
} from "@/lib/avisosDirecto";
import { seguirBoletos } from "@/lib/boletosDirecto";
import { getConvocatoria, getOnceOficial } from "@/lib/listaConvocatoria";
import { buscarPartidoEspn, getDirecto, type Directo } from "@/lib/directo";
import { nombreCorto } from "@/lib/equipos";
import { seguirMercado } from "@/lib/fichajesServidor";
import { anunciarMvp, guardarCandidatos, horaMadrid } from "@/lib/mvpServidor";
import {
  COMPETICION_CORTA,
  posiblesRivales,
  rondaPorSortear,
  ultimoPartidoSevilla,
  type Cuadro,
} from "@/lib/cuadros";
import { rivalDelSorteo } from "@/lib/sorteoOficial";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";
const WEB = "https://sfc-tracker.vercel.app";
const REVISIONES = 3; // por llamada
const PAUSA = 20_000; // entre revisiones
const VENTANA_CONVOCATORIA = 30 * 3600_000; // sale 24-25 h antes del partido
const VENTANA_PORRA = 60; // minutos antes del partido: aviso de porra sin hacer
const HORA_TIRADA = 10; // hora de Madrid: se renueva a las 00:00, pero de madrugada no se avisa
// La alineación sale 1 h - 1 h 30 antes: se vigila desde 2 h antes

type Partido = { id: string; fecha: string; es_local: boolean; estado: string };

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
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
      // Prioridad alta: que el móvil no lo retrase ni lo descarte por ahorrar batería
      priority: 10,
    }),
  });
  return r.ok;
}

// Si el marcador baja (gol anulado por el VAR), se liberan las claves de esos
// goles para que, si luego sube otra vez, vuelva a avisarse. Y se avisa del gol
// anulado, salvo que el comentario de ESPN ya lo haya contado (entonces ese
// aviso, con el nombre del jugador, sale desde avisosDe con la misma clave)
async function golesAnulados(sb: SupabaseClient, partidoId: string, d: Directo): Promise<Aviso[]> {
  const anulados: Aviso[] = [];
  // Solo con el partido en juego y un marcador completo: si ESPN devuelve un
  // marcador vacío un momento, no es que se hayan anulado todos los goles
  if (d.estado === "previa" || d.local.goles === null || d.visitante.goles === null) return anulados;
  for (const deSevilla of [true, false]) {
    const lado = deSevilla ? "sev" : "riv";
    const prefijo = `gol:${partidoId}:${lado}:`;
    const { data } = await sb.from("notificaciones_enviadas").select("clave").like("clave", `${prefijo}%`);
    const avisados = (data ?? []).map((f) => Number(String(f.clave).slice(prefijo.length)));
    const goles = golesDe(d, deSevilla);
    const sobran = avisados.filter((n) => n > goles);
    if (sobran.length === 0) continue;
    await sb
      .from("notificaciones_enviadas")
      .delete()
      .in(
        "clave",
        sobran.map((n) => claveGol(partidoId, deSevilla, n)),
      );

    // Cuántas veces ha bajado ya el marcador de este equipo
    const { data: caidas } = await sb
      .from("notificaciones_enviadas")
      .select("clave")
      .like("clave", `caida:${partidoId}:${lado}:%`);
    const n = (caidas?.length ?? 0) + 1;
    await sb.from("notificaciones_enviadas").upsert({ clave: `caida:${partidoId}:${lado}:${n}` });
    if (anuladosVar(d, deSevilla) >= n) continue;
    anulados.push({
      clave: claveAnulado(partidoId, deSevilla, n),
      titulo: deSevilla ? "❌ Gol anulado al Sevilla" : "✅ Gol anulado al rival",
      texto: `El VAR lo quita. ${marcador(d)}`,
    });
  }
  return anulados;
}

// En cuanto ESPN da el final, se guarda el resultado: la portada pasa al
// siguiente partido y la porra se puede puntuar sin esperar a la sincronización.
// Si se dio por terminado antes de tiempo (una eliminatoria que se va a la
// prórroga), vuelve a estar en directo.
async function guardarFinal(sb: SupabaseClient, partido: Partido, d: Directo) {
  if (enMarcha(d) && partido.estado === "finalizado") {
    await sb.from("partidos").update({ estado: "en_directo" }).eq("id", partido.id);
    partido.estado = "en_directo";
    revalidatePath("/");
    return;
  }
  if (d.estado !== "final") return;
  // Una sola vez (la sincronización también puede haberlo marcado ya como
  // terminado, pero sin penaltis ni eliminatoria)
  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave: `guardado:${partido.id}` }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return;
  const sev = golesDe(d, true);
  const riv = golesDe(d, false);
  const deSevilla = <T,>(local: T, visitante: T) => (d.local.esSevilla ? [local, visitante] : [visitante, local]);
  const [penSev, penRiv] = d.tanda
    ? deSevilla(d.tanda.local.filter(Boolean).length, d.tanda.visitante.filter(Boolean).length)
    : [null, null];
  const g = d.eliminatoria?.global;
  const [globalSev, globalRiv] = g ? deSevilla(g.local, g.visitante) : [null, null];
  await sb
    .from("partidos")
    .update({
      estado: "finalizado",
      goles_sevilla: sev,
      goles_rival: riv,
      prorroga: d.prorroga,
      penaltis_sevilla: penSev,
      penaltis_rival: penRiv,
      global_sevilla: globalSev,
      global_rival: globalRiv,
      pasa: pasaSevilla(d),
    })
    .eq("id", partido.id);
  partido.estado = "finalizado";
  revalidatePath("/");
  revalidatePath("/porra");
  revalidatePath("/calendario");
}

async function destinatariosDirecto(sb: SupabaseClient) {
  const { data } = await sb.from("usuarios").select("id").eq("avisos_directo", true);
  return (data ?? []).map((u) => u.id as string);
}

// Convocatoria del próximo partido: suele salir 24-25 h antes, así que se busca
// desde 30 h antes del partido y se avisa en cuanto un medio
// publica la lista. Misma clave que el aviso de la sincronización de noticias,
// así que solo llega uno de los dos, el que la vea antes.
async function avisarConvocatoria(sb: SupabaseClient) {
  const ahora = Date.now();
  const { data: proximo } = await sb
    .from("partidos")
    .select("id, fecha, rival, es_local")
    .gt("fecha", new Date(ahora).toISOString())
    .lte("fecha", new Date(ahora + VENTANA_CONVOCATORIA).toISOString())
    .order("fecha")
    .limit(1);
  const p = proximo?.[0];
  if (!p) return { convocatoria: null };

  const clave = `convocatoria:${p.id}`;
  const { data: ya } = await sb.from("notificaciones_enviadas").select("clave").eq("clave", clave);
  if (ya?.length) return { convocatoria: "ya avisada" };

  // Solo con la noticia oficial del club (sin caché: se mira cada minuto)
  const noticia = (await getConvocatoria(p, true))?.noticia;
  if (!noticia) return { convocatoria: "aún no" };

  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return { convocatoria: "ya avisada" };
  const destinatarios = await destinatariosDirecto(sb);
  if (destinatarios.length === 0) return { convocatoria: "sin destinatarios" };

  const local = nombreCorto(p.es_local ? "Sevilla FC" : p.rival);
  const visitante = nombreCorto(p.es_local ? p.rival : "Sevilla FC");
  const aviso = { clave, titulo: "📋 Convocatoria", texto: `${local} - ${visitante}: ${noticia.titulo}` };
  // Abre nuestra página de la convocatoria (desde ahí se puede ir a la noticia)
  const ok = await enviar(aviso, destinatarios, `${WEB}/partido/${p.id}/convocatoria`);
  if (!ok) await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
  return { convocatoria: ok ? noticia.titulo : "error al enviar" };
}

// Una hora antes del partido de la porra, aviso a quien aún no la ha hecho.
// Misma clave que el de la sincronización (backend/sync_avisos.py), así que
// solo llega uno; este va al minuto y no depende del cron de GitHub.
async function avisarPorraPendiente(sb: SupabaseClient) {
  const { data: abierta } = await sb.rpc("partido_porra_abierta");
  if (!abierta) return { porra: null };
  const { data: p } = await sb
    .from("partidos")
    .select("id, fecha, rival, es_local, estado, competicion")
    .eq("id", abierta)
    .maybeSingle();
  if (!p || p.estado !== "programado" || p.competicion === "Amistoso") return { porra: null };

  const inicio = new Date(p.fecha);
  const minutos = (inicio.getTime() - Date.now()) / 60_000;
  // La API manda 00:00 UTC cuando la liga aún no ha fijado la hora
  const horaConfirmada = !(inicio.getUTCHours() === 0 && inicio.getUTCMinutes() === 0);
  if (!horaConfirmada || minutos <= 0 || minutos > VENTANA_PORRA) return { porra: null };

  const clave = `partido_1h:${p.id}`;
  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return { porra: "ya avisada" };

  const [{ data: usuarios }, { data: porras }] = await Promise.all([
    sb.from("usuarios").select("id").eq("avisos_porra", true),
    sb.from("porras").select("usuario_id").eq("partido_id", p.id),
  ]);
  const conPorra = new Set((porras ?? []).map((x) => x.usuario_id as string));
  const sinPorra = (usuarios ?? []).map((u) => u.id as string).filter((id) => !conPorra.has(id));
  if (sinPorra.length === 0) return { porra: "todos la tienen" };

  const local = nombreCorto(p.es_local ? "Sevilla FC" : p.rival);
  const visitante = nombreCorto(p.es_local ? p.rival : "Sevilla FC");
  const cuando = minutos >= 55 ? "en 1 hora" : `en ${Math.round(minutos)} minutos`;
  const aviso = {
    clave,
    titulo: "⏰ ¡Última llamada!",
    texto: `${local} - ${visitante} empieza ${cuando} y aún no has hecho tu porra.`,
  };
  const ok = await enviar(aviso, sinPorra, `${WEB}/porra`);
  if (!ok) await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
  return { porra: ok ? `avisados ${sinPorra.length}` : "error al enviar" };
}

// La tirada gratis del gachapón, una vez al día a quien aún no la ha usado
async function avisarTiradaGratis(sb: SupabaseClient) {
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  const clave = `tirada_gratis:${hoy}`;
  const { data: ids, error } = await sb.rpc("sin_tirada_gratis");
  if (error) return { tirada: error.message };
  if (!ids?.length) return { tirada: "nadie pendiente" };
  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return { tirada: "ya avisada" };
  const aviso = {
    clave,
    titulo: "🎁 Ya tienes tu tirada gratis",
    texto: "Entra en el gachapón y descubre qué carta te toca hoy.",
  };
  const ok = await enviar(aviso, ids as string[], `${WEB}/gachapon`);
  if (!ok) await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
  return { tirada: ok ? `avisados ${ids.length}` : "error al enviar" };
}

// La alineación en cuanto la publica el club en su crónica en directo (sale
// antes que en ESPN). Misma clave que la de ESPN: solo llega una de las dos.
async function avisarOnceOficial(sb: SupabaseClient, partido: Partido & { rival: string }) {
  const minutos = (new Date(partido.fecha).getTime() - Date.now()) / 60_000;
  if (minutos <= 0 || minutos > 90) return { once: null };
  const clave = `alineacion:${partido.id}`;
  const { data: ya } = await sb.from("notificaciones_enviadas").select("clave").eq("clave", clave);
  if (ya?.length) return { once: "ya avisada" };
  const once = await getOnceOficial(partido);
  if (!once) return { once: "aún no" };
  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return { once: "ya avisada" };
  const destinatarios = await destinatariosDirecto(sb);
  if (destinatarios.length === 0) return { once: "sin destinatarios" };
  const aviso = { clave, titulo: "📝 Alineación del Sevilla", texto: once.join(", ") };
  const ok = await enviar(aviso, destinatarios, `${WEB}/partido/${partido.id}?pestana=alineaciones`);
  if (!ok) await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
  return { once: ok ? once.join(", ") : "error al enviar" };
}

// El rival del próximo sorteo (Copa, Europa...), en cuanto el club lo publica.
// Solo mira cuando el Sevilla está esperando un sorteo. Si la noticia aún da
// dos posibles rivales ("X o Y"), se avisa así y luego, con el rival seguro
// (desde ESPN, en sync_avisos.py), otra vez.
async function avisarSorteo(sb: SupabaseClient) {
  const { data } = await sb
    .from("cuadros")
    .select("slug, competicion, datos")
    .gte("actualizado", new Date(Date.now() - 30 * 86_400_000).toISOString());
  const hechos: string[] = [];
  for (const c of (data ?? []) as Cuadro[]) {
    const ronda = rondaPorSortear(c);
    if (!ronda) continue;
    const clave = `rival:${c.slug}:${ronda}`;
    const { data: ya } = await sb.from("notificaciones_enviadas").select("clave").in("clave", [clave, `${clave}:dos`]);
    if (ya?.some((x) => x.clave === clave)) continue;
    const r = await rivalDelSorteo(c.slug, posiblesRivales(c), ultimoPartidoSevilla(c));
    if (!r) continue;
    const dos = r.rivales.length === 2;
    if (dos && ya?.length) continue;
    const reservada = dos ? `${clave}:dos` : clave;
    const { data: nuevo } = await sb
      .from("notificaciones_enviadas")
      .upsert({ clave: reservada }, { onConflict: "clave", ignoreDuplicates: true })
      .select();
    if (!nuevo?.length) continue;
    const corta = COMPETICION_CORTA[c.slug] ?? c.competicion;
    const nombres = r.rivales.map((e) => nombreCorto(e.nombre)).join(" o ");
    const aviso = {
      clave: reservada,
      titulo: `🎲 Próximo rival de ${corta}: ${nombres}`,
      texto: `${ronda} de ${c.competicion}.${dos ? " Saldrá de ese partido." : ""} Te avisamos cuando haya fecha y hora.`,
    };
    const ok = await enviar(aviso, await destinatariosDirecto(sb), `${WEB}/competicion/${c.slug}`);
    if (!ok) await sb.from("notificaciones_enviadas").delete().eq("clave", reservada);
    hechos.push(`${aviso.titulo}${ok ? "" : " (error)"}`);
  }
  return { sorteo: hechos };
}

async function revisar(sb: SupabaseClient, partido: Partido, evento: { id: string; liga: string }) {
  const directo = await getDirecto(evento.id, evento.liga);
  if (!directo) return { directo: null };

  await guardarFinal(sb, partido, directo);
  // Los candidatos a MVP, antes del aviso que abre la votación
  await guardarCandidatos(sb, partido.id, directo).catch((e) => console.error("mvp", e));
  // Cómo van los boletos de la porra (y aviso de los ganados)
  if (directo.estado !== "previa") {
    const b = await seguirBoletos(sb, partido.id, evento, enviar, WEB).catch((e) => ({ error: String(e) }));
    console.log("avisos-directo boletos", JSON.stringify(b));
  }

  const avisos = [...(await golesAnulados(sb, partido.id, directo)), ...avisosDe(partido.id, directo)];
  if (avisos.length === 0) return { estado: directo.estado, enviados: [] };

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

  const destinatarios = await destinatariosDirecto(sb);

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
    // y el del descanso, los minijuegos
    const url = aviso.clave.startsWith("alineacion:")
      ? `${pagina}?pestana=alineaciones`
      : aviso.clave.startsWith("descanso:")
        ? `${WEB}/descanso`
        : aviso.clave.startsWith("mvp:")
          ? `${pagina}#mvp`
          : pagina;
    const ok = await enviar(aviso, destinatarios, url);
    if (ok) enviados.push(aviso.titulo);
    else await sb.from("notificaciones_enviadas").delete().eq("clave", aviso.clave);
  }
  return { estado: directo.estado, enviados };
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

  const minuto = new Date(ahora).getMinutes();
  after(async () => {
    const r = await seguirMercado(sb, enviar, WEB, minuto).catch((e) => ({ error: String(e) }));
    if (r) console.log("avisos-directo mercado", JSON.stringify(r));
  });

  // Cada 5 minutos dentro de esa hora, por si falla el primer intento
  if (minuto % 5 === 0 && horaMadrid() === HORA_TIRADA) {
    after(async () => {
      const r = await avisarTiradaGratis(sb).catch((e) => ({ error: String(e) }));
      console.log("avisos-directo tirada", JSON.stringify(r));
    });
  }

  // Sin partido cerca basta con mirar cada 5 minutos: así se gasta mucha menos
  // CPU de Vercel (el plan gratuito da 4 h al mes y esto corre cada minuto)
  const { data: proximos, error } = await sb
    .from("partidos")
    .select("id, fecha, es_local, estado, rival")
    .gte("fecha", new Date(ahora - 4 * 3600_000).toISOString())
    .lte("fecha", new Date(ahora + VENTANA_CONVOCATORIA).toISOString())
    .order("fecha")
    .limit(2);
  if (!error && !proximos?.length && minuto % 5 !== 0) return Response.json({ partido: null });

  // La convocatoria se busca siempre, haya o no partido en juego
  after(async () => {
    const r = await avisarConvocatoria(sb).catch((e) => ({ error: String(e) }));
    console.log("avisos-directo convocatoria", JSON.stringify(r));
    const porra = await avisarPorraPendiente(sb).catch((e) => ({ error: String(e) }));
    console.log("avisos-directo porra", JSON.stringify(porra));
    const mvp = await anunciarMvp(sb, enviar, WEB).catch((e) => ({ error: String(e) }));
    console.log("avisos-directo mvp", JSON.stringify(mvp));
    const sorteo = await avisarSorteo(sb).catch((e) => ({ error: String(e) }));
    console.log("avisos-directo sorteo", JSON.stringify(sorteo));
  });

  // Partido "activo": desde 2 h antes de empezar (para avisar de la alineación en
  // cuanto se publica) hasta 4 h después (con prórroga y penaltis se alarga)
  const partido = proximos?.find((p) => Date.parse(p.fecha) <= ahora + 2 * 3600_000) as
    | (Partido & { rival: string })
    | undefined;
  if (!partido) return Response.json({ partido: null });

  // El once, de la web del club (no depende de ESPN)
  after(async () => {
    const r = await avisarOnceOficial(sb, partido).catch((e) => ({ error: String(e) }));
    console.log("avisos-directo once", JSON.stringify(r));
  });

  const evento = await buscarPartidoEspn(partido.fecha);
  if (!evento) return Response.json({ partido: partido.id, espn: null });

  // Se contesta ya a cron-job.org y las revisiones siguen en segundo plano
  after(async () => {
    for (let i = 0; i < REVISIONES; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, PAUSA));
      const r = await revisar(sb, partido, evento).catch((e) => ({ error: String(e) }));
      console.log(`avisos-directo ${partido.id} #${i + 1}`, JSON.stringify(r));
      // Terminado y avisado: no hace falta seguir mirando
      if ("estado" in r && r.estado === "final") break;
    }
  });

  return Response.json({ partido: partido.id, revisando: REVISIONES });
}
