import Link from "next/link";
import FotoJugador from "@/components/plantilla/FotoJugador";
import type { Baja } from "@/lib/datos";

const formatoFecha = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
});

export default function Bajas({ bajas }: { bajas: Baja[] }) {
  if (bajas.length === 0) {
    return (
      <div className="tarjeta flex items-center gap-3 p-4 text-sm font-medium">
        <span className="flex size-9 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          ✓
        </span>
        Plantilla al completo, sin bajas.
      </div>
    );
  }

  return (
    <ul className="tarjeta divide-y divide-borde-suave overflow-hidden">
      {bajas.map((b) => (
        <li key={b.id}>
          <Link
            href={b.jugadorId ? `/plantilla/${b.jugadorId}` : "/plantilla"}
            className="flex items-center gap-3 p-4 active:bg-superficie-2"
          >
            <span className="relative">
              <FotoJugador nombre={b.jugador} url={b.foto} tamano={44} />
              {b.tipo === "sancion" ? (
                <span className="absolute -bottom-0.5 -right-1 block h-5 w-3.5 rounded-[3px] bg-red-600 ring-2 ring-superficie" />
              ) : (
                <span className="absolute -bottom-0.5 -right-1 flex size-5 items-center justify-center rounded-full bg-sevilla text-[11px] font-black text-white ring-2 ring-superficie">
                  +
                </span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{b.jugador}</p>
              <p className="truncate text-sm text-texto-3">{b.motivo}</p>
            </div>
            <span className="shrink-0 rounded-full bg-superficie-2 px-2.5 py-1 text-xs font-medium text-texto-2">
              {b.vuelta ? `Vuelve ${formatoFecha.format(new Date(b.vuelta))}` : "Sin fecha"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
