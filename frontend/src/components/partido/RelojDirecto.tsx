"use client";

import type { MotivoPausa, RelojEspn } from "@/lib/directo";
import { useReloj } from "@/lib/useReloj";

const PARTES = ["", "1ª parte", "2ª parte", "Prórroga 1ª", "Prórroga 2ª"];
const INICIO = [0, 0, 45 * 60, 90 * 60, 105 * 60];
const DURACION = [45 * 60, 45 * 60, 45 * 60, 15 * 60, 15 * 60];

const aSegundos = (t: string) => {
  const [m, s] = t.split(":").map(Number);
  return m * 60 + (s || 0);
};

// Reloj grande del partido en directo, centrado bajo el marcador: los minutos
// como en un videomarcador, el descuento aparte y una barra con lo que va de parte.
export default function RelojDirecto({
  reloj,
  minuto,
  descanso,
  pausa,
  penaltis,
}: {
  reloj: RelojEspn | null | undefined;
  minuto?: string | null;
  descanso?: boolean;
  // Eliminatorias: parado antes de la prórroga, en su descanso o antes de la tanda
  pausa?: MotivoPausa | null;
  // Tanda de penaltis en juego
  penaltis?: boolean;
}) {
  const texto = useReloj(reloj);

  const parado: [string, string] | null = descanso
    ? ["DESCANSO", "Vuelve en unos minutos"]
    : penaltis
      ? ["PENALTIS", "Tanda en juego"]
      : pausa === "prorroga"
        ? ["PRÓRROGA", "Empieza en unos minutos"]
        : pausa === "descanso_prorroga"
          ? ["DESCANSO", "De la prórroga"]
          : pausa === "penaltis"
            ? ["PENALTIS", "La tanda empieza enseguida"]
            : null;
  if (parado) {
    return (
      <div className="mx-auto mt-5 flex w-fit flex-col items-center rounded-2xl bg-black/25 px-6 py-2.5 ring-1 ring-white/15 backdrop-blur-sm">
        <span className="text-2xl font-black tracking-[0.2em]">{parado[0]}</span>
        <span className="text-[10px] font-semibold uppercase tracking-widest text-white/65">{parado[1]}</span>
      </div>
    );
  }

  const valor = texto ?? minuto;
  if (!valor) return null;

  const [principal, descuento] = valor.split(" ");
  const periodo = reloj?.periodo ?? 0;
  const porcentaje =
    texto && periodo > 0
      ? Math.min(100, Math.max(0, ((aSegundos(principal) - INICIO[periodo]) / DURACION[periodo]) * 100))
      : null;

  return (
    <div className="mx-auto mt-5 w-fit min-w-44 rounded-2xl bg-black/25 px-5 pb-2.5 pt-2 text-center ring-1 ring-white/15 backdrop-blur-sm">
      <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-white/75">
        <span
          className="size-1.5 rounded-full bg-white"
          style={{ animation: "latido 1.2s ease-in-out infinite" }}
        />
        {PARTES[periodo] || "En juego"}
      </div>
      <div className="mt-0.5 flex items-baseline justify-center gap-2">
        <span className="text-4xl font-black leading-none tabular-nums tracking-tight">{principal}</span>
        {descuento && (
          <span className="rounded-md bg-white px-1.5 py-0.5 text-sm font-black tabular-nums text-sevilla">
            {descuento}
          </span>
        )}
      </div>
      {porcentaje !== null && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/20">
          <div
            className="h-full rounded-full bg-white transition-[width] duration-1000 ease-linear"
            style={{ width: `${porcentaje}%` }}
          />
        </div>
      )}
    </div>
  );
}
