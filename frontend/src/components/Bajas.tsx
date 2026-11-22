import type { Baja } from "@/lib/datos";

const formatoFecha = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
});

export default function Bajas({ bajas }: { bajas: Baja[] }) {
  if (bajas.length === 0) return null;

  return (
    <section className="w-full max-w-2xl rounded-2xl border border-white/10 bg-neutral-900 p-6 shadow-xl">
      <h2 className="text-xs font-semibold uppercase tracking-widest text-red-500">
        Bajas · {bajas.length}
      </h2>
      <ul className="mt-4 divide-y divide-white/5 text-sm">
        {bajas.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{b.jugador}</p>
              <p className="text-xs text-neutral-400">{b.motivo}</p>
            </div>
            <span className="shrink-0 text-xs text-neutral-400">
              {b.vuelta
                ? `Vuelta: ${formatoFecha.format(new Date(b.vuelta))}`
                : "Sin fecha"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}