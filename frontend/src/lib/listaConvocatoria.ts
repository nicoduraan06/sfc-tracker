// Convocatoria de un partido: busca la noticia que la anuncia, la lee y saca la
// lista de convocados (la frase del tipo «Los convocados son X, Y, Z... y W»),
// cruzándola con la plantilla para poner foto, dorsal y posición. Los que no
// están en la plantilla (canteranos del filial) salen con su nombre tal cual.
// Solo se usa en el servidor.

import { buscarConvocatoria } from "@/lib/convocatoria";
import { supabase } from "@/lib/supabase";

export type NoticiaConvocatoria = { titulo: string; url: string; fuente: string | null; fecha: string };

export type Convocado = {
  nombre: string; // como lo escribe la noticia
  jugador: { id: string; nombre: string; dorsal: number | null; posicion: string | null; foto_url: string | null } | null;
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

// La convocatoria con su lista: prueba las noticias por orden hasta dar con una
// que traiga la lista completa (no todos los medios la escriben)
export async function getConvocatoria(
  fechaPartido: string,
): Promise<{ noticia: NoticiaConvocatoria; lista: Convocado[] } | null> {
  const noticias = await getNoticiasConvocatoria(fechaPartido);
  if (noticias.length === 0) {
    // Recién publicada (el aviso llega antes de que se guarde): directa de los medios
    const recien = await buscarConvocatoria(new Date(fechaPartido).getTime() - 30 * 3600_000);
    if (recien) {
      noticias.push({ titulo: recien.titulo, url: recien.url, fuente: null, fecha: new Date(recien.fecha).toISOString() });
    }
  }
  if (noticias.length === 0) return null;
  for (const n of noticias.slice(0, 4)) {
    const lista = await getListaConvocatoria(n.url);
    if (lista.length >= 10) return { noticia: n, lista };
  }
  return { noticia: noticias[0], lista: [] };
}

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

// De todas las frases, la que parece una lista de nombres (muchos trozos cortos
// separados por comas). Devuelve los nombres sueltos.
function nombresDeLaLista(textos: string[]): string[] {
  let mejor: string[] = [];
  for (const p of textos) {
    for (const frase of p.split(/(?<=[a-záéíóúñ)])\.\s+(?=[A-ZÁÉÍÓÚÑ"«])/)) {
      const trozos = frase.split(/,\s*|\s+y\s+(?=[A-ZÁÉÍÓÚÑ])/);
      const cortos = trozos.filter((t) => t.trim().split(/\s+/).length <= 3);
      if (cortos.length < 10 || cortos.length < trozos.length * 0.7) continue;
      if (cortos.length <= mejor.length) continue;
      mejor = trozos.map((t, i) => {
        let n = t.trim().replace(/[.;]+$/, "");
        // El primero lleva delante «Los convocados son», «formada por», «lista:»...
        if (i === 0) n = n.split(/:\s*|\b(?:son|por|a|lista)\s+(?=[A-ZÁÉÍÓÚÑ])/).pop()!.trim();
        return n;
      });
    }
  }
  // Solo lo que empieza por mayúscula y tiene pinta de nombre
  return mejor.filter((n) => /^[A-ZÁÉÍÓÚÑ]/.test(n) && n.split(/\s+/).length <= 3);
}

type JugadorBD = NonNullable<Convocado["jugador"]>;

// Busca el jugador de la plantilla que corresponde a cómo lo nombra la noticia:
// «Vlachodimos» u «Odysseas», «A. Castrín», «Isaac», «Peque»... Si el nombre
// lleva palabras que el jugador no tiene («Rafa Romero» ≠ Isaac Romero), no es él.
function emparejar(nombre: string, plantilla: JugadorBD[]): JugadorBD | null {
  const palabras = quitarTildes(nombre)
    .split(/[\s.]+/)
    .filter((p) => p.length > 1);
  if (palabras.length === 0) return null;
  const candidatos = plantilla.filter((j) => {
    const suyas = quitarTildes(j.nombre).split(/\s+/);
    return palabras.every((p) => suyas.includes(p));
  });
  return candidatos.length === 1 ? candidatos[0] : null;
}

export async function getListaConvocatoria(url: string): Promise<Convocado[]> {
  let html: string;
  try {
    const r = await fetch(url, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; PISALO/1.0)" },
    });
    if (!r.ok) return [];
    html = await r.text();
  } catch {
    return [];
  }
  const nombres = nombresDeLaLista(parrafos(html));
  if (nombres.length < 10) return [];

  const { data } = await supabase
    .from("jugadores")
    .select("id, nombre, dorsal, posicion, foto_url")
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
