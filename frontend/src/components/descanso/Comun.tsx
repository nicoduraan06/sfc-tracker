"use client";

import { AnimatePresence, motion } from "motion/react";

// Piezas que comparten los minijuegos del descanso

/** Fila de bolitas con el resultado de cada intento (✓ / ✕) */
export function Intentos({ total, hechos }: { total: number; hechos: boolean[] }) {
  return (
    <div className="flex justify-center gap-2 py-3">
      {Array.from({ length: total }, (_, i) => {
        const ok = hechos[i];
        const hecho = i < hechos.length;
        return (
          <motion.span
            key={i}
            animate={hecho ? { scale: [1.5, 1] } : {}}
            className={`flex size-7 items-center justify-center rounded-full text-sm font-black ring-2 ${
              !hecho
                ? "bg-white/5 ring-white/15"
                : ok
                  ? "bg-emerald-500 text-white ring-emerald-300"
                  : "bg-sevilla text-white ring-red-300"
            }`}
          >
            {hecho ? (ok ? "✓" : "✕") : ""}
          </motion.span>
        );
      })}
    </div>
  );
}

/** Rótulo grande que aparece en medio al acabar cada intento */
export function Rotulo({ texto, bueno, id }: { texto: string | null; bueno: boolean; id: string | number }) {
  return (
    <AnimatePresence>
      {texto && (
        <motion.p
          key={`${texto}-${id}`}
          className={`pointer-events-none absolute inset-x-0 top-[48%] z-10 text-center text-5xl font-black tracking-tight drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)] ${
            bueno ? "text-white" : "text-amber-300"
          }`}
          initial={{ scale: 0.3, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ type: "spring", stiffness: 320, damping: 14 }}
        >
          {texto}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/** Fondo de estadio de noche: cielo, focos y césped a rayas */
export function Estadio({ horizonte = 30 }: { horizonte?: number }) {
  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background: `linear-gradient(180deg, #0b1220 0%, #16233a ${horizonte}%, #1f6b35 ${horizonte + 0.2}%, #2a8a45 60%, #23773b 100%)`,
        }}
      />
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 opacity-25"
        style={{
          top: `${horizonte}%`,
          backgroundImage: "repeating-linear-gradient(180deg, #fff1 0 34px, transparent 34px 68px)",
        }}
      />
      <div aria-hidden className="absolute top-2 left-6 size-3 rounded-full bg-white/80 shadow-[0_0_30px_12px_#fff6]" />
      <div aria-hidden className="absolute top-2 right-6 size-3 rounded-full bg-white/80 shadow-[0_0_30px_12px_#fff6]" />
    </>
  );
}
