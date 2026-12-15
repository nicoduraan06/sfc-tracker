// TEMPORAL: comprueba que el OCR del once funciona en Vercel (imagen fija)
import sharp from "sharp";
import { createWorker } from "tesseract.js";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const plazo = <T,>(p: Promise<T>, ms: number, paso: string) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error(`plazo: ${paso}`)), ms))]);

export async function GET() {
  const t0 = Date.now();
  const pasos: string[] = [];
  const marca = (p: string) => pasos.push(`${p} ${Date.now() - t0}ms`);
  try {
    const r = await fetch("https://mediaverse.sevillafc.hiway.media/image/2026/12/07/6b16edff/4-5-Carrusel---copia.png?webp&q=90&size=1400x-");
    const buf = Buffer.from(await r.arrayBuffer());
    marca("imagen");
    const img = await sharp(buf).resize({ width: 2000 }).greyscale().negate().png().toBuffer();
    marca("sharp");
    const worker = await plazo(
      createWorker("spa", 1, { cachePath: "/tmp", errorHandler: (e) => pasos.push(`error ${String(e)}`), logger: (m) => { if (m.progress === 1 || m.progress === 0) pasos.push(`· ${m.status}`); } }),
      40_000,
      "createWorker",
    );
    marca("worker");
    const { data } = await plazo(worker.recognize(img), 15_000, "recognize");
    marca("ocr");
    await worker.terminate();
    return Response.json({ pasos, texto: data.text.slice(0, 300) });
  } catch (e) {
    return Response.json({ pasos, error: String(e) });
  }
}
