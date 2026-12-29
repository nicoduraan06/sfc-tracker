import Link from "next/link";
import { notFound } from "next/navigation";
import CuadroCompeticion from "@/components/cuadro/CuadroCompeticion";
import { getCuadro } from "@/lib/datos";
import { nombreCompeticion } from "@/lib/equipos";
import { supabase } from "@/lib/supabase";

export const revalidate = 60;

export const metadata = { title: "Cuadro · PÍSALO" };

export default async function CompeticionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const cuadro = await getCuadro(decodeURIComponent(slug));
  if (!cuadro) notFound();

  // Partidos del Sevilla en esta competición, para enlazar a su ficha
  const ids = cuadro.datos.rondas.flatMap((r) => r.cruces.flatMap((c) => c.partidos.map((p) => p.id)));
  const { data } = await supabase.from("partidos").select("id, espn_id").in("espn_id", ids.length ? ids : ["-"]);
  const fichas = Object.fromEntries((data ?? []).map((p) => [p.espn_id as string, p.id as string]));

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6">
      <Link href="/" className="toque self-start px-1 text-sm font-medium text-acento">
        ← Inicio
      </Link>
      <h1 className="sr-only">Cuadro de {nombreCompeticion(cuadro.competicion)}</h1>
      <CuadroCompeticion cuadro={cuadro} fichas={fichas} />
    </main>
  );
}
