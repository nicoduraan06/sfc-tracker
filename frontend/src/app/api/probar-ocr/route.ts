// TEMPORAL: comprueba que el OCR del once funciona en Vercel (imagen fija)
import { leerOnceDeImagen } from "@/lib/onceImagen";
import { supabase } from "@/lib/supabase";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET() {
  const t0 = Date.now();
  const { data } = await supabase.from("jugadores").select("nombre, dorsal").eq("activo", true);
  try {
    const once = await leerOnceDeImagen(
      "https://mediaverse.sevillafc.hiway.media/image/2026/12/07/6b16edff/4-5-Carrusel---copia.png?webp&q=90&size=1400x-",
      data ?? [],
    );
    return Response.json({ once, ms: Date.now() - t0 });
  } catch (e) {
    return Response.json({ error: String(e), ms: Date.now() - t0 });
  }
}
