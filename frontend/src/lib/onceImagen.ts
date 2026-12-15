// El once del Sevilla leído de la imagen que publica el club («XI» con dorsal y
// nombre en cada línea) cuando en su crónica en directo no lo escribe. Solo se
// usa en el servidor. Se acepta únicamente si salen 11 titulares con dorsal y la
// mayoría se reconocen en la plantilla: si no, mejor esperar a ESPN.

import sharp from "sharp";
import { createWorker } from "tesseract.js";

export type JugadorOnce = { dorsal: number | null; nombre: string; posicion?: string | null };

const plano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// El jugador de la plantilla que es «KIKE SALAS», «A. CASTRÍN» o «KOCHORASHVILI»
// (aunque el OCR se coma alguna letra). El dorsal ayuda a desempatar.
export function reconocer(leido: string, dorsal: number | null, plantilla: JugadorOnce[]): JugadorOnce | null {
  const l = plano(leido.replace(/^[a-z]\.\s*/i, ""));
  if (l.length < 3) return null;
  let mejor: { j: JugadorOnce; coste: number } | null = null;
  for (const j of plantilla) {
    const partes = plano(j.nombre).split(" ");
    const formas = [partes.join(" "), partes[partes.length - 1], partes[0], partes.slice(-2).join(" ")];
    let coste = Math.min(...formas.map((f) => distancia(l, f) / Math.max(f.length, 3)));
    if (dorsal != null && j.dorsal === dorsal) coste -= 0.15;
    if (!mejor || coste < mejor.coste) mejor = { j, coste };
  }
  return mejor && mejor.coste <= 0.25 ? mejor.j : null;
}

// Blanco sobre rojo -> negro sobre blanco, más grande: así lee mucho mejor
async function preparar(imagen: Buffer): Promise<Buffer> {
  return sharp(imagen).resize({ width: 2000 }).greyscale().negate().normalise().threshold(150).png().toBuffer();
}

type Linea = { texto: string; x: number; y: number };

// «KIKE SALAS UE —» -> «KIKE SALAS»: las palabras en mayúsculas seguidas, sin el
// ruido que deja la foto alrededor (trozos sueltos de una o dos letras)
export function limpiarLinea(texto: string): string {
  const palabras = texto
    .replace(/[|]/g, " ")
    .split(/\s+/)
    .map((p) => p.replace(/^[^A-ZÁÉÍÓÚÑÜ]+|[^A-ZÁÉÍÓÚÑÜ.]+$/g, ""));
  const nombre: string[] = [];
  for (const p of palabras) {
    const valida = /^[A-ZÁÉÍÓÚÑÜ]\.$/.test(p) || /^[A-ZÁÉÍÓÚÑÜ]{2,}$/.test(p.replace(/\.$/, ""));
    if (valida) nombre.push(p);
    else if (nombre.length) break;
  }
  while (nombre.length && nombre[nombre.length - 1].replace(".", "").length <= 2) nombre.pop();
  return nombre.join(" ");
}

// Los titulares: la columna de líneas de un solo nombre (los suplentes van todos
// juntos, separados por «|»). La columna se sitúa con los nombres que se
// reconocen en la plantilla; las demás líneas de esa columna son canteranos.
export function titularesDeLineas(lineas: Linea[], ancho: number, plantilla: JugadorOnce[]) {
  const sueltas = lineas
    .filter((l) => (l.texto.match(/\|/g) ?? []).length < 2)
    .map((l) => ({ ...l, nombre: limpiarLinea(l.texto) }))
    .filter((l) => l.nombre.replace(/[^A-ZÁÉÍÓÚÑÜ]/g, "").length >= 3);
  const conocidas = sueltas.filter((l) => reconocer(l.nombre, null, plantilla));
  if (conocidas.length < 6) return null;
  const xs = conocidas.map((l) => l.x).sort((a, b) => a - b);
  const columna = xs[Math.floor(xs.length / 2)];
  const enColumna = sueltas.filter((l) => Math.abs(l.x - columna) < ancho * 0.08).sort((a, b) => a.y - b.y);
  return enColumna.length === 11 ? enColumna.map((l) => l.nombre) : null;
}

const nombreBonito = (s: string) =>
  s.toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

type Worker = Awaited<ReturnType<typeof createWorker>>;

async function lineasDe(worker: Worker, imagen: Buffer): Promise<Linea[]> {
  const { data } = await worker.recognize(imagen, {}, { blocks: true });
  // La posición de cada línea es la de su primera palabra en mayúsculas (el
  // dorsal, en rojo, a veces se lee y a veces no)
  return (data.blocks ?? []).flatMap((b) =>
    b.paragraphs.flatMap((p) =>
      p.lines.map((l) => {
        const w = l.words.find((x) => /[A-ZÁÉÍÓÚÑÜ]{2,}|^[A-Z]\.$/.test(x.text)) ?? l.words[0];
        return { texto: l.text.trim(), x: w?.bbox.x0 ?? l.bbox.x0, y: l.bbox.y0 };
      }),
    ),
  );
}

// Dónde está la columna de los titulares: la x de los nombres sueltos que se
// reconocen en la plantilla
function columnaDe(lineas: Linea[], plantilla: JugadorOnce[]): number | null {
  const xs = lineas
    .filter((l) => (l.texto.match(/\|/g) ?? []).length < 2)
    .filter((l) => reconocer(limpiarLinea(l.texto), null, plantilla))
    .map((l) => l.x)
    .sort((a, b) => a - b);
  return xs.length >= 5 ? xs[Math.floor(xs.length / 2)] : null;
}

function validar(titulares: string[] | null, plantilla: JugadorOnce[]): string[] | null {
  if (!titulares) return null;
  const conocidos = titulares.map((n) => reconocer(n, null, plantilla));
  // La mayoría tienen que ser de la plantilla y sin repetir
  const ids = conocidos.filter(Boolean).map((j) => j!.nombre);
  if (ids.length < 8 || new Set(ids).size !== ids.length) return null;
  return titulares.map((n, i) => conocidos[i]?.nombre ?? nombreBonito(n));
}

// Los 11 de la imagen, con el nombre de la plantilla si se reconoce (si no, como
// viene: canteranos). null si la imagen no es un once o no se lee bien.
export async function leerOnceDeImagen(url: string, plantilla: JugadorOnce[]): Promise<string[] | null> {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!r?.ok) return null;
  const original = Buffer.from(await r.arrayBuffer());
  const imagen = await preparar(original);
  const { width = 2000, height = 1000 } = await sharp(imagen).metadata();
  const worker = await createWorker("spa", 1, { cachePath: "/tmp" });
  try {
    const lineas = await lineasDe(worker, imagen);
    const directa = validar(titularesDeLineas(lineas, width, plantilla), plantilla);
    if (directa) return directa;
    // Segunda pasada: solo la franja de la columna, sin la foto alrededor
    const x = columnaDe(lineas, plantilla);
    if (x == null) return null;
    const izquierda = Math.max(0, Math.round(x - width * 0.06));
    const ancho = Math.min(width - izquierda, Math.round(width * 0.3));
    for (const umbral of [150, 120, 180]) {
      const franja = await sharp(original)
        .resize({ width: 2000 })
        .extract({ left: izquierda, top: 0, width: ancho, height })
        .greyscale()
        .negate()
        .normalise()
        .threshold(umbral)
        .extend({ top: 20, bottom: 20, left: 20, right: 20, background: "#ffffff" })
        .png()
        .toBuffer();
      const lineasFranja = await lineasDe(worker, franja);
      const once = validar(titularesDeLineas(lineasFranja, ancho, plantilla), plantilla);
      if (once) return once;
    }
    return null;
  } finally {
    await worker.terminate();
  }
}
