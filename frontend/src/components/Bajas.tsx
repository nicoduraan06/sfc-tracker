import type { Baja } from "@/lib/datos";

const formatoFecha = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
});

const iniciales = (nombre: string) =>
  nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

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
        <li key={b.id} className="flex items-center gap-3 p-4">
          <span className="relative flex size-11 shrink-0 items-center justify-center rounded-full bg-superficie-2 text-sm font-bold text-texto-2">
            {iniciales(b.jugador)}
            {/* Cruz de enfermería */}
            <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-sevilla text-[11px] font-black text-white ring-2 ring-superficie">
              +
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{b.jugador}</p>
            <p className="truncate text-sm text-texto-3">{b.motivo}</p>
          </div>
          <span className="shrink-0 rounded-full bg-superficie-2 px-2.5 py-1 text-xs font-medium text-texto-2">
            {b.vuelta ? `Vuelve ${formatoFecha.format(new Date(b.vuelta))}` : "Sin fecha"}
          </span>
        </li>
      ))}
    </ul>
  );
}
