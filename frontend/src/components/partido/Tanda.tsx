import type { TandaPenaltis } from "@/lib/directo";
import { nombreCorto } from "@/lib/equipos";

// Tanda de penaltis tiro a tiro: una fila por equipo, ● marcado y ✕ fallado
export default function Tanda({ tanda, local, visitante }: { tanda: TandaPenaltis; local: string; visitante: string }) {
  const filas: [string, boolean[]][] = [
    [local, tanda.local],
    [visitante, tanda.visitante],
  ];
  return (
    <div className="mx-auto mt-4 w-fit rounded-2xl bg-black/25 px-4 py-2.5 ring-1 ring-white/15 backdrop-blur-sm">
      <p className="mb-1.5 text-center text-[10px] font-bold uppercase tracking-widest text-white/70">Penaltis</p>
      {filas.map(([nombre, tiros]) => (
        <div key={nombre} className="flex items-center gap-3 py-0.5">
          <span className="w-20 truncate text-xs font-semibold">{nombreCorto(nombre)}</span>
          <span className="flex flex-1 gap-1">
            {tiros.map((marcado, i) => (
              <span
                key={i}
                className={`flex size-4 items-center justify-center rounded-full text-[9px] font-black ${
                  marcado ? "bg-emerald-400 text-emerald-950" : "bg-white/15 text-white/80"
                }`}
              >
                {marcado ? "●" : "✕"}
              </span>
            ))}
          </span>
          <span className="w-4 text-right text-sm font-black tabular-nums">{tiros.filter(Boolean).length}</span>
        </div>
      ))}
    </div>
  );
}
