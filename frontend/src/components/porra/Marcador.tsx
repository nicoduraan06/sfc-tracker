"use client";

import { AnimatePresence, motion } from "motion/react";
import Escudo from "@/components/Escudo";
import { nombreCorto } from "@/lib/equipos";

export type PartidoPorra = {
  id: string;
  rival: string;
  rival_escudo: string | null;
  fecha: string;
  competicion: string;
  es_local: boolean;
};

const MAX_GOLES = 15;

// Selector de goles con botones grandes, cómodo para el pulgar
export function Selector({
  valor,
  onCambio,
  etiqueta,
  max = MAX_GOLES,
}: {
  valor: number;
  onCambio: (v: number) => void;
  etiqueta: string;
  max?: number;
}) {
  const boton =
    "flex size-10 items-center justify-center rounded-full bg-superficie-2 text-xl font-bold text-texto-2 transition-transform active:scale-90 disabled:opacity-30";

  return (
    <div className="flex flex-col items-center gap-2" role="group" aria-label={etiqueta}>
      <button
        type="button"
        className={boton}
        onClick={() => onCambio(Math.min(max, valor + 1))}
        disabled={valor >= max}
        aria-label={`Sumar un gol (${etiqueta})`}
      >
        +
      </button>
      <span className="relative flex h-16 w-14 items-center justify-center overflow-hidden rounded-2xl bg-superficie-2 text-4xl font-black tabular-nums">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={valor}
            initial={{ y: -30, opacity: 0, scale: 0.6 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.6 }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          >
            {valor}
          </motion.span>
        </AnimatePresence>
      </span>
      <button
        type="button"
        className={boton}
        onClick={() => onCambio(Math.max(0, valor - 1))}
        disabled={valor <= 0}
        aria-label={`Restar un gol (${etiqueta})`}
      >
        −
      </button>
    </div>
  );
}

export function Equipo({ nombre, escudo }: { nombre: string; escudo?: string | null }) {
  return (
    <div className="flex w-20 flex-col items-center gap-2 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-white shadow-md ring-1 ring-black/5">
        <Escudo equipo={nombre} url={escudo} tamano={38} />
      </div>
      <span className="text-sm leading-tight font-bold">{nombreCorto(nombre)}</span>
    </div>
  );
}

