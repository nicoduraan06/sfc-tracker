"use client";

// El comodín, uno cada 5 partidos: duplica lo que se gane en el partido

import { motion } from "motion/react";

export function Comodin({
  activo,
  gastadoContra,
  onCambio,
}: {
  activo: boolean;
  gastadoContra: string | null;
  onCambio: (v: boolean) => void;
}) {
  const bloqueado = gastadoContra !== null;
  return (
    <button
      type="button"
      disabled={bloqueado}
      aria-pressed={activo}
      onClick={() => onCambio(!activo)}
      className={`relative flex w-full items-center gap-3 overflow-hidden rounded-2xl p-3 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
        activo
          ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-orange-500/30"
          : "bg-superficie-2"
      }`}
    >
      <motion.span
        animate={activo ? { rotate: [0, -12, 12, 0], scale: [1, 1.2, 1] } : { rotate: 0, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="text-3xl"
      >
        🃏
      </motion.span>
      <span className="flex-1">
        <span className="block text-sm font-black">
          Comodín ×2 {activo && "· activado"}
        </span>
        <span className={`block text-xs ${activo ? "text-white/85" : "text-texto-3"}`}>
          {bloqueado
            ? `Ya lo usaste contra ${gastadoContra}. Tienes uno cada 5 partidos.`
            : "Duplica todo lo que sumes en este partido. Solo tienes uno cada 5 partidos."}
        </span>
      </span>
      <span
        className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          activo ? "bg-white/40" : "bg-texto-4/30"
        }`}
      >
        <motion.span
          layout
          className="size-5 rounded-full bg-white shadow"
          style={{ marginLeft: activo ? "auto" : 0 }}
        />
      </span>
    </button>
  );
}
