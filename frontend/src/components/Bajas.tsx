import Link from "next/link";
import FotoJugador from "@/components/plantilla/FotoJugador";
import type { Baja } from "@/lib/datos";
import { claseVuelta, esEnfermedad, etiquetaVuelta, tiempoDeBaja } from "@/lib/jugadores";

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
      {bajas.map((b) => {
        const v = etiquetaVuelta(b);
        const enfermo = b.tipo === "lesion" && esEnfermedad(b.motivo);
        const tiempo = tiempoDeBaja(b.desde);
        return (
          <li key={b.id}>
            <Link
              href={b.jugadorId ? `/plantilla/${b.jugadorId}` : "/plantilla"}
              className="flex items-start gap-3 p-4 active:bg-superficie-2"
            >
              <span className="relative shrink-0">
                <FotoJugador nombre={b.jugador} url={b.foto} tamano={48} />
                {b.tipo === "sancion" ? (
                  <span className="absolute -bottom-0.5 -right-1 block h-5 w-3.5 rounded-[3px] bg-red-600 ring-2 ring-superficie" />
                ) : enfermo ? (
                  <span className="absolute -bottom-1 -right-1.5 flex size-6 items-center justify-center rounded-full bg-superficie text-sm ring-2 ring-superficie">
                    🤒
                  </span>
                ) : (
                  <span className="absolute -bottom-0.5 -right-1 flex size-5 items-center justify-center rounded-full bg-sevilla text-[11px] font-black text-white ring-2 ring-superficie">
                    +
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{b.jugador}</p>
                <p className="mt-0.5 text-sm leading-snug text-texto-2">{b.motivo}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-texto-4">
                    {[tiempo && tiempo[0].toUpperCase() + tiempo.slice(1), b.delClub && "Parte del club"]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${claseVuelta(v.buena)}`}>
                    {v.texto}
                  </span>
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
