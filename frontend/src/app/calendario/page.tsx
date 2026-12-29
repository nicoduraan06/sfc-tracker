import type { Metadata } from "next";
import Link from "next/link";
import Calendario from "@/components/calendario/Calendario";
import { getCalendario } from "@/lib/datos";

export const revalidate = 300;
export const metadata: Metadata = { title: "Calendario · PÍSALO" };

export default async function CalendarioPage() {
  const { proximos, jugados } = await getCalendario();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-5">
      <div>
        <Link href="/" className="toque text-sm font-medium text-acento">
          ← Inicio
        </Link>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Calendario</h1>
        <p className="text-sm text-texto-3">Todos los partidos del Sevilla esta temporada.</p>
      </div>
      <Calendario proximos={proximos} jugados={jugados} />
    </main>
  );
}
