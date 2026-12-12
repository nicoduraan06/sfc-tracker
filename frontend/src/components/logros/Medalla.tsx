"use client";

import { motion } from "motion/react";
import type { Logro, Nivel } from "@/lib/logros";

const METAL: Record<Nivel, { borde: string; fondo: string; brillo: string }> = {
  bronce: {
    borde: "linear-gradient(145deg, #f0c39a, #a5622f 45%, #e0a878 70%, #7c4520)",
    fondo: "radial-gradient(circle at 35% 25%, #e2ab7c, #a5673a 75%)",
    brillo: "rgb(165 98 47 / .35)",
  },
  plata: {
    borde: "linear-gradient(145deg, #ffffff, #9aa3af 45%, #eef1f5 70%, #747d8a)",
    fondo: "radial-gradient(circle at 35% 25%, #eef1f5, #a9b2be 75%)",
    brillo: "rgb(120 130 145 / .35)",
  },
  oro: {
    borde: "linear-gradient(145deg, #fff3b0, #c98f0a 45%, #ffe27a 70%, #8a5a00)",
    fondo: "radial-gradient(circle at 35% 25%, #ffe68a, #dca012 75%)",
    brillo: "rgb(232 185 35 / .45)",
  },
  leyenda: {
    borde: "linear-gradient(145deg, #ffe27a, #d70f1d 40%, #ffd76a 65%, #7a0811)",
    fondo: "radial-gradient(circle at 35% 25%, #ff5a66, #a20a15 75%)",
    brillo: "rgb(215 15 29 / .5)",
  },
};

export const NOMBRE_NIVEL: Record<Nivel, string> = {
  bronce: "Bronce",
  plata: "Plata",
  oro: "Oro",
  leyenda: "Leyenda",
};

// Moneda de metal con su dibujo; si aún no lo tienes, apagada y con un anillo
// que se va llenando
export default function Medalla({ logro, tamano = 64, nuevo = false }: { logro: Logro; tamano?: number; nuevo?: boolean }) {
  const m = METAL[logro.nivel];
  const parte = logro.llevo / logro.meta;

  return (
    <span className="relative inline-flex shrink-0" style={{ width: tamano, height: tamano }}>
      {logro.conseguido ? (
        <motion.span
          className="flex size-full items-center justify-center rounded-full"
          style={{ background: m.borde, padding: tamano * 0.07, boxShadow: `0 ${tamano * 0.08}px ${tamano * 0.22}px ${m.brillo}` }}
          initial={nuevo ? { scale: 0.3, rotate: -40 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 12 }}
        >
          <span
            className="relative flex size-full items-center justify-center overflow-hidden rounded-full"
            style={{ background: m.fondo, boxShadow: "inset 0 2px 5px rgb(0 0 0 / .3)", fontSize: tamano * 0.42 }}
          >
            <span style={{ filter: "drop-shadow(0 2px 2px rgb(0 0 0 / .3))" }}>{logro.emoji}</span>
            <span
              aria-hidden
              className="absolute inset-0"
              style={{ background: "linear-gradient(160deg, rgb(255 255 255 / .45), transparent 45%)" }}
            />
          </span>
        </motion.span>
      ) : (
        <span
          className="flex size-full items-center justify-center rounded-full"
          style={{
            padding: tamano * 0.06,
            background: `conic-gradient(var(--acento) ${parte * 360}deg, var(--superficie-3) 0deg)`,
          }}
        >
          <span
            className="flex size-full items-center justify-center rounded-full bg-superficie-2"
            style={{ fontSize: tamano * 0.4 }}
          >
            <span className="opacity-35 grayscale">{logro.emoji}</span>
          </span>
        </span>
      )}
      {nuevo && (
        <span className="absolute -top-1 -right-2 rounded-full bg-sevilla px-1.5 py-0.5 text-[9px] font-black text-white shadow-md">
          NUEVO
        </span>
      )}
    </span>
  );
}
