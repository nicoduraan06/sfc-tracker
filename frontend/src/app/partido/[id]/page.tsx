import Link from "next/link";
import { notFound } from "next/navigation";
import VistaPartido, { type PartidoFicha } from "@/components/partido/VistaPartido";
import { supabase } from "@/lib/supabase";

export const revalidate = 60;

export const metadata = { title: "Partido · PÍSALO" };

const quitarTildes = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default async function PartidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: partido } = await supabase
    .from("partidos")
    .select("id, rival, rival_escudo, fecha, competicion, es_local, estado, goles_sevilla, goles_rival")
    .eq("id", id)
    .maybeSingle();
  if (!partido) notFound();

  // Fotos de la plantilla por apellido, para ponerle cara a la alineación
  const { data: jugadores } = await supabase
    .from("jugadores")
    .select("nombre, foto_url")
    .eq("activo", true)
    .not("foto_url", "is", null);
  const fotos: Record<string, string> = {};
  for (const j of jugadores ?? []) {
    const partes = quitarTildes(j.nombre).split(" ");
    fotos[partes[partes.length - 1]] ??= j.foto_url;
    fotos[partes[0]] ??= j.foto_url;
  }

  // Convocatoria: la noticia más reciente que la anuncie en los 3 días previos
  const inicio = new Date(partido.fecha).getTime();
  const { data: noticias } = await supabase
    .from("noticias")
    .select("titulo, url, fuente, fecha")
    .gte("fecha", new Date(inicio - 3 * 86_400_000).toISOString())
    .lte("fecha", partido.fecha)
    .order("fecha", { ascending: false })
    .limit(200);
  const convocatoria =
    (noticias ?? []).find((n) => /convocatoria|convocados|lista de \d+/.test(quitarTildes(n.titulo))) ?? null;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6">
      <Link href="/" className="px-1 text-sm font-medium text-acento">
        ← Inicio
      </Link>
      <VistaPartido partido={partido as PartidoFicha} fotos={fotos} convocatoria={convocatoria} />
    </main>
  );
}
