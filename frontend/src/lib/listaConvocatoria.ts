// Convocatoria de un partido. Primero la oficial: la noticia de sevillafc.es
// («La lista completa la forman: …»), que trae siempre a todos. Mientras no
// sale, la de los medios. La lista se cruza con la plantilla para poner foto,
// dorsal y posición; los que no están en ella (canteranos del filial) salen
// con su nombre tal cual. Solo se usa en el servidor.

import { buscarConvocatoria } from "@/lib/convocatoria";
import { supabase } from "@/lib/supabase";

export type NoticiaConvocatoria = { titulo: string; url: string; fuente: string | null; fecha: string };

export type Convocado = {
  nombre: string; // como lo escribe la noticia
  jugador: {
    id: string;
    nombre: string;
    nombre_completo?: string | null;
    dorsal: number | null;
    posicion: string | null;
    foto_url: string | null;
  } | null;
};

const quitarTildes = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Noticias que anuncian la convocatoria en los 3 días previos (la más reciente primero)
export async function getNoticiasConvocatoria(fechaPartido: string): Promise<NoticiaConvocatoria[]> {
  const inicio = new Date(fechaPartido).getTime();
  const { data } = await supabase
    .from("noticias")
    .select("titulo, url, fuente, fecha")
    .gte("fecha", new Date(inicio - 3 * 86_400_000).toISOString())
    .lte("fecha", fechaPartido)
    .order("fecha", { ascending: false })
    .limit(200);
  return (data ?? []).filter((n) => {
    const t = quitarTildes(n.titulo);
    return /convocatoria|convocados|lista de \d+/.test(t) && !/femenin|sevilla atletico|filial|juvenil/.test(t);
  });
}

type PartidoConvocatoria = { fecha: string; rival: string };

// La convocatoria con su lista: la oficial si ya está; si no, prueba las
// noticias de los medios hasta dar con una que traiga la lista completa
export async function getConvocatoria(
  partido: PartidoConvocatoria,
): Promise<{ noticia: NoticiaConvocatoria; lista: Convocado[] } | null> {
  const oficial = await getConvocatoriaOficial(partido);
  if (oficial && oficial.lista.length >= 15) return oficial;

  const noticias = await getNoticiasConvocatoria(partido.fecha);
  if (noticias.length === 0) {
    // Recién publicada (el aviso llega antes de que se guarde): directa de los medios
    const recien = await buscarConvocatoria(new Date(partido.fecha).getTime() - 30 * 3600_000);
    if (recien) {
      noticias.push({ titulo: recien.titulo, url: recien.url, fuente: null, fecha: new Date(recien.fecha).toISOString() });
    }
  }
  let mejor: { noticia: NoticiaConvocatoria; lista: Convocado[] } | null = null;
  for (const n of noticias.slice(0, 5)) {
    const lista = await getListaConvocatoria(n.url);
    if (!mejor || lista.length > mejor.lista.length) mejor = { noticia: n, lista };
  }
  if (mejor && mejor.lista.length >= 15) return mejor;
  if (oficial) return oficial;
  return mejor ? { noticia: mejor.noticia, lista: [] } : null;
}

// ---------- La oficial (sevillafc.es) ----------

const WEB_OFICIAL = "https://sevillafc.es";
// Palabras del nombre del rival que no lo distinguen
const GENERICAS = new Set(["club", "futbol", "real", "deportivo", "sociedad", "balompie", "union", "sporting", "athletic", "atletico"]);

async function leer(url: string, revalidar: number): Promise<string | null> {
  try {
    const r = await fetch(url, {
      next: { revalidate: revalidar },
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; PISALO/1.0)" },
    });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

// La web del Sevilla mete el texto de la noticia dentro de código (\u003cp\u003e…)
const desescapar = (html: string) =>
  html
    .replace(/\\u003c/g, "<")
    .replace(/\\u003e/g, ">")
    .replace(/\\u0026/g, "&")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, " ");

export async function getConvocatoriaOficial(
  partido: PartidoConvocatoria,
): Promise<{ noticia: NoticiaConvocatoria; lista: Convocado[] } | null> {
  const inicio = new Date(partido.fecha).getTime();
  // Solo en los días previos: antes no hay, y después no hace falta
  if (Date.now() < inicio - 4 * 86_400_000 || Date.now() > inicio + 6 * 3600_000) return null;
  const portada = await leer(`${WEB_OFICIAL}/actualidad/noticias`, 300);
  if (!portada) return null;
  const rival = quitarTildes(partido.rival)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4 && !GENERICAS.has(p));
  const slugs = [...new Set([...portada.matchAll(/actualidad\/noticias\/((?:convocatoria|lista|convocados|citados)[a-z0-9-]*)/g)].map((m) => m[1]))]
    .filter((s) => !/femenin|atletico|juvenil|cantera|sub-?\d/.test(s))
    .filter((s) => rival.length === 0 || rival.some((p) => s.includes(p)));
  for (const slug of slugs.slice(0, 3)) {
    const url = `${WEB_OFICIAL}/actualidad/noticias/${slug}`;
    const html = await leer(url, 600);
    if (!html) continue;
    const fecha = Date.parse(
      (/datePublished\\?"\s*:\s*\\?"([^"\\]+)/.exec(html)?.[1] ?? "").replace(" +0000 UTC", "Z").replace(" ", "T"),
    );
    if (Number.isNaN(fecha) || fecha < inicio - 4 * 86_400_000 || fecha > inicio) continue;
    const titulo = entidades(/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] ?? "Convocatoria del Sevilla FC");
    // Sin las etiquetas <script> (el texto va dentro), pero con su contenido
    const lista = await cruzar(nombresDeLaLista(parrafos(desescapar(html.replace(/<\/?script[^>]*>/gi, " ")))));
    return {
      noticia: { titulo, url, fuente: "Sevilla FC · oficial", fecha: new Date(fecha).toISOString() },
      lista,
    };
  }
  return null;
}

// ---------- La de los medios ----------

const entidades = (t: string) =>
  t
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&#8217;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

// Párrafos de texto de la noticia
function parrafos(html: string): string[] {
  const limpio = html.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  return [...limpio.matchAll(/<(p|li)[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => entidades(m[2].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 30);
}

// Trozos de una frase con pinta de lista de nombres. «Tamiou K. Robbie Ure»
// (falta una coma tras la inicial) se separa en dos.
function trozosDeLista(frase: string): string[] {
  return frase
    .split(/,\s*|\s+y\s+(?=[A-ZÁÉÍÓÚÑ])/)
    .flatMap((t) => t.split(/(?<=\S\s+[A-ZÁÉÍÓÚÑ]\.)\s+(?=[A-ZÁÉÍÓÚÑ][a-záéíóúñ])/));
}

// Frases que hablan de los que NO van: sus nombres no son convocados
const NO_VAN = /baja|lesi[oó]n|no (viaja|entra|est[aá]|va)|se cae|fuera de|descart|ausen|sancion|recuper/i;

function limpiarNombre(t: string, primero: boolean) {
  // Sin el punto final, salvo el de una inicial («Tamiou K.»)
  let n = t.trim().replace(/(?<!\s[A-ZÁÉÍÓÚÑ])[.;:]+$/, "");
  // El primero lleva delante «Los convocados son», «la forman:», «Porteros:»...
  if (primero) n = n.split(/:\s*|\b(?:son|por|forman|a|lista)\s+(?=[A-ZÁÉÍÓÚÑ])/).pop()!.trim();
  return n;
}

// La lista de convocados de la noticia. Si está en una frase («La lista la
// forman X, Y... y Z»), esa; si viene por posiciones (porteros, defensas...),
// se juntan todas las frases con pinta de lista.
function nombresDeLaLista(textos: string[]): string[] {
  const listas: string[][] = [];
  for (const p of textos) {
    for (const frase of p.split(/(?<=[a-záéíóúñ)])\.\s+(?=[A-ZÁÉÍÓÚÑ"«])/)) {
      if (NO_VAN.test(frase)) continue;
      const trozos = trozosDeLista(frase);
      const cortos = trozos.filter((t) => t.trim().split(/\s+/).length <= 4);
      if (trozos.length < 2 || cortos.length < trozos.length * 0.75) continue;
      const nombres = trozos
        .map((t, i) => limpiarNombre(t, i === 0))
        .filter((n) => /^[A-ZÁÉÍÓÚÑ]/.test(n) && n.split(/\s+/).length <= 4);
      if (nombres.length >= 2) listas.push(nombres);
    }
  }
  const grande = listas.reduce<string[]>((m, l) => (l.length > m.length ? l : m), []);
  if (grande.length >= 15) return grande;
  // Por posiciones: todas juntas, sin repetir
  const vistos = new Set<string>();
  return listas.flat().filter((n) => {
    const k = quitarTildes(n);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

type JugadorBD = NonNullable<Convocado["jugador"]>;

const palabrasDe = (s: string) =>
  quitarTildes(s)
    .replace(/[^a-z0-9\s.]/g, " ")
    .split(/[\s.]+/)
    .filter((p) => p.length > 1);

// Busca el jugador de la plantilla que corresponde a cómo lo nombra la noticia:
// «Vlachodimos» u «Odysseas», «A. Castrín», «Vargas», «Gerard Fernández
// 'Peque'»... Si el nombre lleva palabras que el jugador no tiene («Rafa
// Romero» ≠ Isaac Romero), no es él, salvo el apodo entre comillas, que basta.
function emparejar(nombre: string, plantilla: JugadorBD[]): JugadorBD | null {
  const unico = (prueba: (suyas: string[]) => boolean) => {
    const c = plantilla.filter((j) => prueba([...palabrasDe(j.nombre), ...palabrasDe(j.nombre_completo ?? "")]));
    return c.length === 1 ? c[0] : null;
  };
  const apodo = /['‘’"“”«]([^'‘’"“”»]+)['‘’"“”»]/.exec(nombre)?.[1];
  if (apodo) {
    const a = palabrasDe(apodo);
    const j = a.length ? unico((suyas) => a.every((p) => suyas.includes(p))) : null;
    if (j) return j;
  }
  const palabras = palabrasDe(nombre.replace(/['‘’"“”«»]/g, " "));
  if (palabras.length === 0) return null;
  return unico((suyas) => palabras.every((p) => suyas.includes(p)));
}

// Pone a cada nombre su jugador de la plantilla (sin repetir)
async function cruzar(nombres: string[]): Promise<Convocado[]> {
  if (nombres.length === 0) return [];
  const { data } = await supabase
    .from("jugadores")
    .select("id, nombre, nombre_completo, dorsal, posicion, foto_url")
    .eq("activo", true);
  const plantilla = (data ?? []) as JugadorBD[];
  const vistos = new Set<string>();
  return nombres.flatMap((nombre) => {
    const jugador = emparejar(nombre, plantilla);
    const clave = jugador?.id ?? quitarTildes(nombre);
    if (vistos.has(clave)) return [];
    vistos.add(clave);
    return [{ nombre, jugador }];
  });
}

export async function getListaConvocatoria(url: string): Promise<Convocado[]> {
  const html = await leer(url, 1800);
  if (!html) return [];
  const nombres = nombresDeLaLista(parrafos(html));
  return nombres.length >= 10 ? cruzar(nombres) : [];
}
