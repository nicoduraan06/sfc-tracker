"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import Carta3D from "@/components/cartas/Carta3D";
import { RAREZAS, numeroCarta, type CartaAlbum } from "@/lib/cartas";

// La carta en grande, a pantalla completa, para inclinarla y darle la vuelta
export default function VistaCarta({ carta, onCerrar }: { carta: CartaAlbum | null; onCerrar: () => void }) {
  const [ancho, setAncho] = useState(280);

  useEffect(() => {
    const medir = () => setAncho(Math.min(340, window.innerWidth * 0.74, (window.innerHeight - 260) / 1.5));
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  useEffect(() => {
    if (!carta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [carta, onCerrar]);

  const rareza = carta ? RAREZAS[carta.rareza] : null;

  return (
    <AnimatePresence>
      {carta?.id && rareza && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div
            className="absolute inset-0 bg-black/80 backdrop-blur-xl"
            onClick={onCerrar}
            style={{ backgroundImage: `radial-gradient(circle at 50% 40%, ${rareza.brillo}, transparent 60%)` }}
          />
          <motion.div
            className="relative"
            initial={{ scale: 0.4, rotateY: -180, y: 80 }}
            animate={{ scale: 1, rotateY: 0, y: 0 }}
            exit={{ scale: 0.5, opacity: 0, y: 60 }}
            transition={{ type: "spring", stiffness: 120, damping: 16 }}
            style={{ perspective: 1200 }}
          >
            <Carta3D carta={carta as CartaAlbum & { id: string }} ancho={ancho} real />
          </motion.div>

          <motion.div
            className="relative text-center text-white"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.25 } }}
            exit={{ opacity: 0 }}
          >
            <p className="text-xs font-black tracking-[0.2em]" style={{ color: rareza.color }}>
              {numeroCarta(carta.numero)} · {rareza.nombre.toUpperCase()}
            </p>
            <h2 className="mt-1 text-2xl font-black">{carta.nombre}</h2>
            {carta.subtitulo && <p className="text-sm text-white/70">{carta.subtitulo}</p>}
            <p className="mt-3 text-xs text-white/50">Inclínala con el dedo · tócala para darle la vuelta</p>
          </motion.div>

          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="absolute top-[max(env(safe-area-inset-top),16px)] right-4 flex size-10 items-center justify-center rounded-full bg-white/15 text-xl text-white backdrop-blur transition-transform active:scale-90"
          >
            ✕
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
