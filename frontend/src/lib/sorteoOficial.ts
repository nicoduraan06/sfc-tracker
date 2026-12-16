// El rival del Sevilla en un sorteo, en cuanto el club lo publica en su web
// ("El Sevilla FC se medirá al CD Atlético Paso en la segunda ronda de la Copa
// del Rey"). Se reconoce comparando el título con los equipos que aún siguen
// vivos en esa competición, así que no se inventa nunca un rival.

import type { EquipoCuadro } from "@/lib/cuadros";
import { entidades, leer } from "@/lib/listaConvocatoria";

const WEB = "https://sevillafc.es";
const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Palabras que no distinguen a un equipo de otro
const GENERICAS = new Set([
  "club", "futbol", "real", "balompie", "union", "atletico", "deportivo", "sporting", "deportiva",
  "sociedad", "sevilla", "ciudad", "racing", "athletic", "city", "united", "sport", "calcio",
]);
// Noticias del sorteo de cada competición
const COMPETICION: Record<string, RegExp> = {
  "esp.copa_del_rey": /copa(?!-de-la-reina)/,
  "esp.super_cup": /supercopa/,
  "uefa.champions": /champions|ucl/,
  "uefa.europa": /europa-league|uel/,
  "uefa.europa.conf": /conference|uecl/,
};
const OTRAS = /femenin|reina|sevilla-atletico|juvenil|youth|cantera|filial|posibles|rivales|entradas/;

const palabras = (e: EquipoCuadro) =>
  [...new Set(plano(`${e.nombre} ${e.corto}`).split(/[^a-z0-9]+/))].filter((p) => p.length >= 4 && !GENERICAS.has(p));

export type RivalSorteo = { rivales: EquipoCuadro[]; titulo: string; url: string };

export async function rivalDelSorteo(
  slug: string,
  candidatos: EquipoCuadro[],
  desde: number,
): Promise<RivalSorteo | null> {
  const patron = COMPETICION[slug];
  if (!patron || candidatos.length === 0) return null;
  const portada = await leer(`${WEB}/actualidad/noticias`, 0, true);
  if (!portada) return null;
  const slugs = [...new Set([...portada.matchAll(/actualidad\/noticias\/([a-z0-9-]+)/g)].map((m) => m[1]))]
    .filter((s) => /(^|-)rival(-|$)|sorteo/.test(s) && patron.test(s) && !OTRAS.test(s))
    .slice(0, 3);
  for (const s of slugs) {
    const url = `${WEB}/actualidad/noticias/${s}`;
    const html = await leer(url, 0, true);
    if (!html) continue;
    const fecha = Date.parse(
      (/datePublished\\?"\s*:\s*\\?"([^"\\]+)/.exec(html)?.[1] ?? "").replace(" +0000 UTC", "Z").replace(" ", "T"),
    );
    if (Number.isNaN(fecha) || fecha < desde) continue;
    const titulo = entidades(/<meta property="og:title" content="([^"]*)"/.exec(html)?.[1] ?? "");
    const rivales = rivalesEnTitulo(titulo, candidatos);
    if (rivales.length === 1 || rivales.length === 2) return { rivales, titulo, url };
  }
  return null;
}

// Solo el título: el resto de la página (menús, enlaces) nombra a otros equipos.
// Vale el nombre entero ("real sociedad", "atletico paso") o una palabra que
// solo tenga ese equipo ("betis"). Si un nombre va dentro de otro más largo
// ("atletico" dentro de "atletico paso"), se queda el largo.
const PREFIJOS = /^(?:fc|cf|cd|ud|sd|ad|rcd|rc|ca|sad|cp|ue|ce|sc|afc)\s+|\s+(?:fc|cf|cd|ud|sad|ac)$/g;

export function rivalesEnTitulo(titulo: string, candidatos: EquipoCuadro[]) {
  // Sin "de", "la"...: "Atlético de Madrid" y "Atlético Madrid" son lo mismo
  const limpio = (s: string) =>
    ` ${plano(s).replace(/[^a-z0-9]+/g, " ")} `.replace(/ (?:de|del|la|el|los|las)(?= )/g, "").replace(/\s+/g, " ").trim();
  const texto = ` ${limpio(titulo)} `;
  const formas = (e: EquipoCuadro) =>
    [...new Set([e.nombre, e.corto].flatMap((n) => [limpio(n), limpio(n).replace(PREFIJOS, "").trim()]))].filter(
      (f) => f.length >= 4 && !GENERICAS.has(f),
    );
  const cuenta = new Map<string, number>();
  for (const e of candidatos) for (const p of new Set(palabras(e))) cuenta.set(p, (cuenta.get(p) ?? 0) + 1);

  // Dónde aparece cada candidato en el título
  const tramos = candidatos.map((e) => {
    const buscar = [...formas(e), ...palabras(e).filter((p) => cuenta.get(p) === 1)];
    return buscar.flatMap((f) => {
      const i = texto.indexOf(` ${f} `);
      return i < 0 ? [] : [[i, i + f.length + 1] as const];
    });
  });
  return candidatos.filter((_, n) =>
    tramos[n].some(
      ([a, b]) => !tramos.some((otros, m) => m !== n && otros.some(([c, d]) => c <= a && b <= d && d - c > b - a)),
    ),
  );
}
