// Busca la lista de convocados del próximo partido directamente en los RSS de
// los medios sevillistas, sin esperar a la sincronización de noticias (cada
// 15 min). La usa /api/avisos-directo, que corre cada minuto.

const FUENTES: { url: string; filtrar: boolean }[] = [
  { url: "https://feeds.feedburner.com/Javisfc", filtrar: false },
  { url: "https://e00-marca.uecdn.es/rss/futbol/sevilla.xml", filtrar: false },
  { url: "https://www.vamosmisevillafc.com/feed/", filtrar: false },
  { url: "https://www.muchodeporte.com/rss/sevilla_fc/", filtrar: true },
  { url: "https://www.estadiodeportivo.com/sitemaps/rss.xml", filtrar: true },
];

export type NoticiaConvocatoria = { titulo: string; url: string; fecha: number };

const quitarTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const CONVOCATORIA = /convocatoria|convocados|citados|lista de \d+|(la|su) lista (del sevilla|de nervion|para)|lista del sevilla/;
// Convocatorias que no son del primer equipo del Sevilla (que la lista lleve
// canteranos es normal, eso no la descarta)
const DESCARTAR = /femenin|sevilla atletico|division de honor|youth league|seleccion|sub-?\d\d|mundial|betis/;
const DEL_SEVILLA = /sevilla|nervion|sevillista/;

const limpiar = (t: string) =>
  t
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();

const campo = (item: string, nombre: string) =>
  limpiar(new RegExp(`<${nombre}[^>]*>([\\s\\S]*?)</${nombre}>`, "i").exec(item)?.[1] ?? "");

async function leerFuente(url: string, filtrar: boolean, desde: number): Promise<NoticiaConvocatoria[]> {
  try {
    const r = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; PISALO/1.0)" },
    });
    if (!r.ok) return [];
    const xml = await r.text();
    return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].flatMap(([item]) => {
      const titulo = campo(item, "title");
      const t = quitarTildes(titulo);
      const fecha = Date.parse(campo(item, "pubDate"));
      if (!CONVOCATORIA.test(t) || DESCARTAR.test(t)) return [];
      if (filtrar && !DEL_SEVILLA.test(t)) return [];
      if (Number.isNaN(fecha) || fecha < desde) return [];
      return [{ titulo, url: campo(item, "link"), fecha }];
    });
  } catch {
    return [];
  }
}

// La primera convocatoria publicada desde `desde` (la más temprana, que es la
// que da la noticia antes)
export async function buscarConvocatoria(desde: number): Promise<NoticiaConvocatoria | null> {
  const todas = (await Promise.all(FUENTES.map((f) => leerFuente(f.url, f.filtrar, desde)))).flat();
  return todas.sort((a, b) => a.fecha - b.fecha)[0] ?? null;
}
