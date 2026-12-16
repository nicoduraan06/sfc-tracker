// Convocatoria de un partido, siempre de la noticia oficial de sevillafc.es
// («La lista completa la forman: …»): el club la publica en todos los partidos
// oficiales, con la lista entera. Se cruza con la plantilla para poner foto,
// dorsal y posición; los que no están en ella (canteranos del filial) salen con
// su nombre tal cual. Solo se usa en el servidor.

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

export type Convocatoria = { noticia: NoticiaConvocatoria; lista: Convocado[] };

type PartidoConvocatoria = { fecha: string; rival: string };

const quitarTildes = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const WEB_OFICIAL = "https://sevillafc.es";
// Palabras del nombre del rival que no lo distinguen
const GENERICAS = new Set(["club", "futbol", "real", "balompie", "union"]);
// Convocatorias oficiales que no son del primer equipo
const OTRAS = /femenin|sevilla-atletico|juvenil|cantera|sub-?\d|seleccion|espana/;

// fresca: sin caché (el aviso push, que mira cada minuto)
export async function leer(url: string, revalidar: number, fresca = false): Promise<string | null> {
  try {
    const r = await fetch(url, {
      ...(fresca ? { cache: "no-store" as const } : { next: { revalidate: revalidar } }),
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; PISALO/1.0)" },
    });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

// La web del Sevilla mete el texto de la noticia dentro de código (\u003cp\u003e…)
export const desescapar = (html: string) =>
  html
    .replace(/<\/?script[^>]*>/gi, " ")
    .replace(/\\u003c/g, "<")
    .replace(/\\u003e/g, ">")
    .replace(/\\u0026/g, "&")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, " ");

// Lee una noticia oficial de convocatoria: título, fecha y la lista
export async function leerConvocatoriaOficial(url: string, fresca = false) {
  const html = await leer(url, 600, fresca);
  if (!html) return null;
  const fecha = Date.parse(
    (/datePublished\\?"\s*:\s*\\?"([^"\\]+)/.exec(html)?.[1] ?? "").replace(" +0000 UTC", "Z").replace(" ", "T"),
  );
  if (Number.isNaN(fecha)) return null;
  const titulo = entidades(/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] ?? "Convocatoria del Sevilla FC");
  const lista = await cruzar(nombresDeLaLista(parrafos(desescapar(html))));
  return { titulo, fecha, lista };
}

// La noticia oficial de la convocatoria del partido, si el club ya la ha
// publicado (en los 4 días previos)
async function getConvocatoriaOficial(partido: PartidoConvocatoria, fresca: boolean): Promise<Convocatoria | null> {
  const inicio = new Date(partido.fecha).getTime();
  if (Date.now() < inicio - 4 * 86_400_000) return null;
  const portada = await leer(`${WEB_OFICIAL}/actualidad/noticias`, 300, fresca);
  if (!portada) return null;
  const rival = quitarTildes(partido.rival)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4 && !GENERICAS.has(p));
  const slugs = [
    ...new Set(
      [...portada.matchAll(/actualidad\/noticias\/((?:convocatoria|lista|convocados|citados)[a-z0-9-]*)/g)].map((m) => m[1]),
    ),
  ]
    .filter((s) => !OTRAS.test(s))
    .filter((s) => rival.length === 0 || rival.some((p) => s.includes(p)));
  for (const slug of slugs.slice(0, 3)) {
    const url = `${WEB_OFICIAL}/actualidad/noticias/${slug}`;
    const n = await leerConvocatoriaOficial(url, fresca);
    if (!n || n.fecha < inicio - 4 * 86_400_000 || n.fecha > inicio) continue;
    return {
      noticia: { titulo: n.titulo, url, fuente: "Sevilla FC · oficial", fecha: new Date(n.fecha).toISOString() },
      lista: n.lista,
    };
  }
  return null;
}

// La convocatoria del partido: solo cuando el club la publica. Casi siempre la
// noticia oficial trae la lista en texto; si alguna vez solo trae la imagen, la
// lista se toma de un medio que la haya copiado entera (sin eso, no se inventa).
export async function getConvocatoria(partido: PartidoConvocatoria, fresca = false): Promise<Convocatoria | null> {
  const oficial = await getConvocatoriaOficial(partido, fresca);
  if (!oficial || oficial.lista.length >= 15) return oficial;
  for (const n of await getNoticiasConvocatoria(partido.fecha)) {
    const lista = await getListaDeMedio(n.url);
    if (lista.length >= 15) return { noticia: n, lista };
  }
  return oficial;
}

// Noticias de los medios que anuncian la convocatoria en los 3 días previos
async function getNoticiasConvocatoria(fechaPartido: string): Promise<NoticiaConvocatoria[]> {
  const inicio = new Date(fechaPartido).getTime();
  const { data } = await supabase
    .from("noticias")
    .select("titulo, url, fuente, fecha")
    .gte("fecha", new Date(inicio - 3 * 86_400_000).toISOString())
    .lte("fecha", fechaPartido)
    .order("fecha", { ascending: false })
    .limit(200);
  return (data ?? [])
    .filter((n) => {
      const t = quitarTildes(n.titulo);
      return /convocatoria|convocados|lista de \d+/.test(t) && !/femenin|sevilla atletico|filial|juvenil/.test(t);
    })
    .slice(0, 5);
}

async function getListaDeMedio(url: string): Promise<Convocado[]> {
  const html = await leer(url, 1800);
  if (!html) return [];
  const nombres = nombresDeLaLista(parrafos(html));
  return nombres.length >= 15 ? cruzar(nombres) : [];
}

// ---------- El once (la crónica en directo de sevillafc.es) ----------

// «19:55 | Once confirmado de los blanquirrojos: Fran González, Adrián, … y Ure.»
// El club lo publica en su narración en directo antes de que llegue a ESPN; si
// solo sube la imagen del once, se lee la imagen (ver onceImagen.ts).
export async function getOnceOficial(partido: PartidoConvocatoria): Promise<string[] | null> {
  const portada = await leer(`${WEB_OFICIAL}/actualidad/noticias`, 0, true);
  if (!portada) return null;
  const rival = quitarTildes(partido.rival)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4 && !GENERICAS.has(p));
  const slug = [...new Set([...portada.matchAll(/actualidad\/noticias\/([a-z0-9-]*directo[a-z0-9-]*)/g)].map((m) => m[1]))]
    .filter((s) => !OTRAS.test(s))
    .find((s) => rival.length === 0 || rival.some((p) => s.includes(p)));
  if (!slug) return null;
  const html = await leer(`${WEB_OFICIAL}/actualidad/noticias/${slug}`, 0, true);
  if (!html) return null;
  const texto = desescapar(html).replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
  // La primera frase con 11 nombres (la página trae otros «XI Inicial» en sus textos)
  for (const m of texto.matchAll(/\b(?:once|xi)\s+(?:confirmado|inicial|titular|del sevilla)[^:.]{0,60}:\s*([^.<]+?)\.(?:\s|$)/gi)) {
    const nombres = m[1]
      .split(/,\s*|\s+[ye]\s+(?=[A-ZÁÉÍÓÚÑ])/)
      .map((n) => entidades(n).trim())
      .filter(Boolean);
    if (nombres.length === 11 && nombres.every((n) => n.split(" ").length <= 3)) return nombres;
  }
  // Muchas veces solo pone «¡ALINEACIÓN CONFIRMADA DEL SEVILLA FC!» con la
  // imagen del once: se lee la imagen que va con esa línea
  const html2 = desescapar(html);
  const marca = /alineaci[oó]n confirmada|once confirmado|confirmado el once/i.exec(html2);
  if (!marca) return null;
  const imagenes = [...html2.slice(marca.index, marca.index + 4000).matchAll(/src="(https:\/\/mediaverse[^"]+)"/g)]
    .map((x) => x[1])
    .slice(0, 3);
  if (imagenes.length === 0) return null;
  const { data: plantilla } = await supabase.from("jugadores").select("nombre, dorsal").eq("activo", true);
  const { leerOnceDeImagen } = await import("@/lib/onceImagen");
  for (const url of imagenes) {
    const once = await leerOnceDeImagen(`${url}?webp&q=90&size=1400x-`, plantilla ?? []).catch(() => null);
    if (once) return once;
  }
  return null;
}

// ---------- Leer la lista ----------


export const entidades = (t: string) =>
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
    .split(/,\s*|\s+[ye]\s+(?=[A-ZÁÉÍÓÚÑ])/)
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
