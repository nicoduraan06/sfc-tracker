import Link from "next/link";
import FotoJugador from "@/components/plantilla/FotoJugador";
import type { Baja } from "@/lib/datos";
import { nombreCorto } from "@/lib/equipos";
import { CAUSA_SANCION, claseVuelta, esEnfermedad, etiquetaVuelta, tiempoDeBaja } from "@/lib/jugadores";

const DIA = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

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

  const grupos = [
    { titulo: "Lesionados", suyas: bajas.filter((b) => b.tipo === "lesion") },
    { titulo: "Sancionados", suyas: bajas.filter((b) => b.tipo === "sancion") },
  ].filter((g) => g.suyas.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {grupos.map((g) => (
        <section key={g.titulo}>
          <h3 className="mb-2 px-1 text-sm font-semibold text-texto-3">
            {g.titulo} <span className="tabular-nums">· {g.suyas.length}</span>
          </h3>
          <Lista bajas={g.suyas} />
        </section>
      ))}
    </div>
  );
}

// Cuántos partidos le han caído y cuáles son
function castigo(s: NonNullable<Baja["sancion"]>) {
  const n = s.partidos.length;
  return {
    cuantos: n ? `${n} ${n === 1 ? "partido" : "partidos"}` : null,
    cuales: s.partidos.map((p) => `${nombreCorto(p.rival)} (${DIA.format(new Date(p.fecha))})`).join(", "),
  };
}

function Lista({ bajas }: { bajas: Baja[] }) {
  return (
    <ul className="tarjeta divide-y divide-borde-suave overflow-hidden">
      {bajas.map((b) => {
        const s = b.sancion && castigo(b.sancion);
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
                  <span className={`absolute -bottom-0.5 -right-1 block h-5 w-3.5 rounded-[3px] ring-2 ring-superficie ${b.sancion?.causa === "amarillas" ? "bg-yellow-400" : "bg-red-600"}`} />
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
                <p className="mt-0.5 text-sm leading-snug text-texto-2">
                  {b.sancion
                    ? [CAUSA_SANCION[b.sancion.causa], b.sancion.competicion].filter(Boolean).join(" · ")
                    : b.motivo}
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className={`text-xs text-texto-4 ${s ? "" : "truncate"}`}>
                    {s?.cuales ? `Se pierde: ${s.cuales}` : [tiempo && tiempo[0].toUpperCase() + tiempo.slice(1), b.delClub && "Parte del club"]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${claseVuelta(!s?.cuantos && v.buena)}`}>
                    {s?.cuantos ?? v.texto}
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
