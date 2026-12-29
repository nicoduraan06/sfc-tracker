// El mercado, en el servidor (api/avisos-directo): avisa de cuándo abre y
// cierra y, en cuanto el club anuncia un fichaje o una cesión en su web, avisa
// y lo mete en la plantilla (Transfermarkt completa después su ficha).

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import type { Aviso } from "@/lib/avisosDirecto";
import {
  avisoApertura,
  avisoCierre,
  avisoMovimiento,
  importePrensa,
  leerMovimiento,
  PUEDE_SER,
  type Guardado,
  type NoticiaClub,
} from "@/lib/fichajes";
import { desescapar, entidades, leer } from "@/lib/listaConvocatoria";

type Enviar = (aviso: Aviso, destinatarios: string[], url: string) => Promise<boolean>;
type Mercado = { id: string; nombre: string; abre: string; cierra: string | null };
type Jugador = { id: string; nombre: string; activo: boolean };

const NOTICIAS = "https://sevillafc.es/actualidad/noticias";
const MIN = 60_000;
const DIA = 86_400_000;
const RECIENTE = 2 * DIA; // las noticias más viejas no se avisan
const MAX_NOTICIAS = 15;

// Noticias ya leídas que no son un fichaje: mientras la función siga despierta
// no se vuelven a descargar
const descartadas = new Set<string>();

async function leerNoticia(slug: string): Promise<(NoticiaClub & { fecha: number }) | null> {
  const html = await leer(`${NOTICIAS}/${slug}`, 0, true);
  if (!html) return null;
  const meta = (p: string) => entidades(new RegExp(`<meta property="og:${p}" content="([^"]*)"`).exec(html)?.[1] ?? "").trim();
  const fecha = Date.parse(
    (/datePublished\\?"\s*:\s*\\?"([^"\\]+)/.exec(html)?.[1] ?? "").replace(" +0000 UTC", "Z").replace(" ", "T"),
  );
  const parrafos = [
    ...new Set(
      [...desescapar(html).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((m) =>
        entidades(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim(),
      ),
    ),
  ].filter((p) => p.length > 40 && !/datos|socio|tratamiento|abonad/i.test(p)); // fuera el aviso legal del pie
  return { slug, titulo: meta("title"), entradilla: meta("description"), parrafos, fecha };
}

const palabras = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// Busca fichajes nuevos en la web del club y los guarda (con el jugador ya en
// la plantilla, o fuera de ella si se va)
async function buscarFichajes(sb: SupabaseClient): Promise<string[]> {
  const portada = await leer(NOTICIAS, 0, true);
  if (!portada) return [];
  const slugs = [...new Set([...portada.matchAll(/actualidad\/noticias\/([a-z0-9-]+)/g)].map((m) => m[1]))]
    .filter((s) => PUEDE_SER.test(s) && !descartadas.has(s))
    .slice(0, MAX_NOTICIAS);
  if (slugs.length === 0) return [];
  const [{ data: ya, error: e1 }, { data: todos, error: e2 }] = await Promise.all([
    sb.from("fichajes").select("slug, nombre, tipo, mas_adelante").gte("fecha", new Date(Date.now() - 365 * DIA).toISOString()),
    sb.from("jugadores").select("id, nombre, activo"),
  ]);
  // Sin la plantilla no se sabe quién llega y quién se va
  if (e1 || e2 || !todos?.length) throw new Error(`fichajes: ${e1?.message ?? e2?.message ?? "sin plantilla"}`);

  const jugadores = todos as Jugador[];
  const nuevas = slugs.filter((s) => !ya!.some((f) => f.slug === s));
  const noticias = (await Promise.all(nuevas.map(leerNoticia))).filter((n) => n !== null);
  const hechos: string[] = [];
  for (const n of noticias.sort((a, b) => a.fecha - b.fecha)) {
    const m = n.fecha > Date.now() - RECIENTE ? leerMovimiento(n, jugadores.filter((j) => j.activo)) : null;
    const repetido = m && ya!.some((f) => f.nombre === m.nombre && f.tipo === m.tipo && (m.masAdelante || !f.mas_adelante));
    if (!m || repetido) {
      descartadas.add(n.slug);
      continue;
    }
    // El precio: el que diga el club o, si no, el que den los medios
    let importe = m.importe;
    if (importe === null && (m.tipo === "venta" || m.tipo === "fichaje")) {
      const { data: prensa } = await sb
        .from("noticias")
        .select("titulo, resumen, fuente")
        .ilike("titulo", `%${m.nombre.split(" ").at(-1)}%`)
        .gte("fecha", new Date(Date.now() - 4 * DIA).toISOString());
      importe = importePrensa(prensa ?? [], m.nombre);
    }
    // Reservar la noticia: si dos llamadas coinciden, solo sigue una
    const { data: nueva, error } = await sb
      .from("fichajes")
      .upsert(
        {
          slug: n.slug,
          tipo: m.tipo,
          nombre: m.nombre,
          club: m.club,
          mas_adelante: m.masAdelante,
          importe,
          importe_prensa: importe !== null && m.importe === null,
          jugador_id: m.jugador?.id ?? null,
          fecha: new Date(n.fecha).toISOString(),
        },
        { onConflict: "slug", ignoreDuplicates: true },
      )
      .select();
    if (error || !nueva?.length) continue;
    try {
      const llega = (m.tipo === "fichaje" || m.tipo === "cesion") && !m.masAdelante;
      if (llega) {
        const ficha = {
          // Sin puesto no saldría en la plantilla: hasta que llegue su ficha, al medio
          posicion: m.posicion ?? "Midfield",
          posicion_detalle: m.posicionDetalle,
          llegada: new Date(n.fecha).toISOString().slice(0, 10),
          procedencia: m.club,
          activo: true,
        };
        // Un canterano o alguien que vuelve ya tiene ficha: se recupera la suya
        const suyas = palabras(m.nombre);
        const antes = jugadores.filter((j) => !j.activo && palabras(j.nombre).join(" ") === suyas.join(" "));
        const r = antes.length
          ? await sb.from("jugadores").update({ activo: true, llegada: ficha.llegada, procedencia: m.club }).eq("id", antes[0].id).select("id").single()
          : await sb.from("jugadores").insert({ nombre: m.nombre, ...ficha }).select("id").single();
        if (r.error) throw r.error;
        await sb.from("fichajes").update({ jugador_id: r.data.id }).eq("slug", n.slug);
        jugadores.push({ id: r.data.id as string, nombre: m.nombre, activo: true });
      } else if (m.jugador && (m.tipo === "venta" || m.tipo === "salida" || m.tipo === "salida_cedido")) {
        const { error: e } = await sb.from("jugadores").update({ activo: false }).eq("id", m.jugador.id);
        if (e) throw e;
        m.jugador.activo = false;
      }
    } catch (e) {
      // Que se vuelva a intentar en la próxima revisión
      await sb.from("fichajes").delete().eq("slug", n.slug);
      throw e;
    }
    hechos.push(`${m.tipo}: ${m.nombre}`);
  }
  if (hechos.length) {
    revalidatePath("/plantilla");
    revalidatePath("/");
  }
  return hechos;
}

async function avisar(sb: SupabaseClient, enviar: Enviar, aviso: Aviso, url: string): Promise<boolean> {
  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave: aviso.clave }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return false;
  const { data } = await sb.from("usuarios").select("id").eq("avisos_club", true);
  const destinatarios = (data ?? []).map((u) => u.id as string);
  if (destinatarios.length === 0) return false;
  const ok = await enviar(aviso, destinatarios, url).catch(() => false);
  if (!ok) await sb.from("notificaciones_enviadas").delete().eq("clave", aviso.clave);
  return ok;
}

// Se llama cada minuto; minuto: el de la hora actual. Casi siempre no hay nada
// que hacer, así que solo mira cada 5 minutos con el mercado abierto (cada 2 el
// último día) y cada 30 con él cerrado. Los minutos 59 y 0 se miran siempre,
// que es cuando cierra y abre.
export async function seguirMercado(sb: SupabaseClient, enviar: Enviar, web: string, minuto: number) {
  if (minuto % 5 !== 0 && minuto % 2 !== 0 && minuto !== 59) return null;
  const ahora = Date.now();
  const { data, error } = await sb.from("mercados").select("id, nombre, abre, cierra");
  if (error) throw error;
  const mercados = (data ?? []) as Mercado[];
  // Hasta un día después del cierre: a veces se anuncia de madrugada
  const abierto = mercados.find((m) => ahora >= Date.parse(m.abre) && (!m.cierra || ahora < Date.parse(m.cierra) + DIA));
  const ultimoDia = Boolean(abierto?.cierra && ahora > Date.parse(abierto.cierra) - DIA);
  const acabaDe = (t: string | null) => t !== null && ahora >= Date.parse(t) && ahora < Date.parse(t) + 60 * MIN;
  const cierran = mercados.filter((m) => acabaDe(m.cierra));

  const hechos: string[] = [];
  for (const m of mercados.filter((x) => acabaDe(x.abre)))
    if (await avisar(sb, enviar, { clave: `mercado:${m.id}:abre`, ...avisoApertura(m.nombre) }, `${web}/noticias`))
      hechos.push(`abre ${m.id}`);

  const toca = cierran.length > 0 || minuto % (ultimoDia ? 2 : abierto ? 5 : 30) === 0;
  if (toca) {
    // Si la web del club falla, los avisos de cierre salen igual
    const nuevos = await buscarFichajes(sb).catch((e) => {
      console.error("fichajes", e);
      return [];
    });
    hechos.push(...nuevos);
    // Los guardados en el último día sin avisar (también si OneSignal falló antes)
    const { data: ultimos } = await sb.from("fichajes").select("*").gte("creado_en", new Date(ahora - DIA).toISOString());
    for (const f of (ultimos ?? []) as (Guardado & { slug: string; jugador_id: string | null })[]) {
      const enPlantilla = (f.tipo === "fichaje" || f.tipo === "cesion" || f.tipo === "renovacion") && f.jugador_id;
      const url = enPlantilla ? `${web}/plantilla/${f.jugador_id}` : `${NOTICIAS}/${f.slug}`;
      await avisar(sb, enviar, { clave: `fichaje:${f.slug}`, ...avisoMovimiento(f) }, url);
    }
  }

  for (const m of cierran) {
    const { data: suyos, error: e } = await sb
      .from("fichajes")
      .select("tipo, nombre, club, importe")
      .gte("fecha", m.abre)
      .lte("fecha", new Date(ahora).toISOString())
      .eq("mas_adelante", false)
      .order("fecha");
    if (e) throw e; // mejor tarde que decir que no ha fichado a nadie
    if (await avisar(sb, enviar, { clave: `mercado:${m.id}:cierra`, ...avisoCierre(m.nombre, suyos as Guardado[]) }, `${web}/plantilla`))
      hechos.push(`cierra ${m.id}`);
  }
  return hechos;
}
