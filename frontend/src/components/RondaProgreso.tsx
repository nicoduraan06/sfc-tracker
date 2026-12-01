"use client";

import { motion } from "motion/react";
import type { Ronda } from "@/lib/ligas";

// "Ronda 3 · 2 de 5 partidos" con una barra por partido que se va llenando
export default function RondaProgreso({ ronda }: { ronda: Ronda }) {
  const quedan = ronda.objetivo - ronda.jugados;

  return (
    <div>
      <div className="flex items-baseline justify-between text-xs font-semibold">
        <span className="text-texto-2">Ronda {ronda.numero}</span>
        <span className="text-texto-4">
          {quedan === 0
            ? "Repartiendo premios…"
            : `${quedan} ${quedan === 1 ? "partido" : "partidos"} para el reparto`}
        </span>
      </div>
      <div className="mt-2 flex gap-1">
        {Array.from({ length: ronda.objetivo }, (_, i) => (
          <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-superficie-3">
            {i < ronda.jugados && (
              <motion.div
                className="h-full rounded-full bg-sevilla"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                style={{ transformOrigin: "left" }}
                transition={{ delay: 0.2 + i * 0.1, duration: 0.4 }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
