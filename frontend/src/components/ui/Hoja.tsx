"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";

// Panel que sube desde abajo, como las hojas de iOS. Se cierra tocando fuera,
// arrastrándolo hacia abajo o con Escape.
export default function Hoja({
  abierta,
  onCerrar,
  titulo,
  children,
}: {
  abierta: boolean;
  onCerrar: () => void;
  titulo: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abierta, onCerrar]);

  return (
    <AnimatePresence>
      {abierta && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCerrar}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={titulo}
            className="relative w-full max-w-md rounded-t-[2rem] bg-superficie p-6 pb-[max(env(safe-area-inset-bottom),24px)] shadow-2xl"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) onCerrar();
            }}
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-superficie-3" />
            <h2 className="text-xl font-bold tracking-tight">{titulo}</h2>
            <div className="-mx-6 mt-4 max-h-[70vh] overflow-y-auto overscroll-contain px-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
