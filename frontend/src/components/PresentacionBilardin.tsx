"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Moneda3D from "@/components/ui/Moneda3D";
import { BILARDINES_PREMIO, CUOTA_PREMIO, hayCuotas } from "@/lib/cuotas";

// Pantalla completa que presenta el Bilardín: sale la primera vez que el
// usuario tiene Bilardines (y cuando la abre desde el monedero).

const PASOS = [
  {
    titulo: (saldo: number) => (saldo > 0 ? `¡Tus primeros ${saldo} Bilardines!` : "El Bilardín"),
    texto: () => (
      <p>
        Esta es la moneda de PÍSALO. <b>Arrástrala con el dedo</b> para verla por los dos lados. Cuando
        quieras volver a ver su historia, toca la moneda en tu monedero.
      </p>
    ),
  },
  {
    titulo: () => "¿Para qué sirve?",
    texto: () => (
      <ul className="flex flex-col gap-3 text-left">
        <li>
          🏆 <b>Se gana en la porra.</b> Cada 5 partidos se cierra la ronda y el podio de cada liga cobra
          (más cuantos más jugadores).{" "}
          {hayCuotas()
            ? `Y ganar un boleto de cuota ${CUOTA_PREMIO} o más suma +${BILARDINES_PREMIO}.`
            : "Y cada porra exacta suma +10."}
        </li>
        <li>
          🎰 <b>Se gasta en el gachapón.</b> Cada tirada cuesta 50 y te da una carta de un jugador del
          Sevilla para tu álbum.
        </li>
        <li>
          🪙 <b>Siempre a mano.</b> Tu saldo está arriba a la derecha; tócalo para ver el historial.
        </li>
      </ul>
    ),
  },
  {
    titulo: () => "La historia",
    texto: () => (
      <div className="flex flex-col gap-3 text-left">
        <p>
          Se llama así por <b>Carlos Salvador Bilardo</b>, campeón del mundo con Argentina en el 86 y
          entrenador del Sevilla en la temporada 1992-93, la del fichaje de <b>Diego Armando Maradona</b>.
        </p>
        <p>
          De aquel Sevilla de Bilardo y Maradona quedó para siempre un grito desde el banquillo:{" "}
          <b>«¡Písalo, písalo!»</b>. Una frase tan suya que se hizo leyenda.
        </p>
        <p>
          Por eso la app se llama PÍSALO, y por eso la lleva grabada cada moneda, con el Narigón
          señalando al frente.
        </p>
      </div>
    ),
  },
];

export default function PresentacionBilardin({
  abierta,
  saldo = 0,
  onCerrar,
  encima = false,
}: {
  abierta: boolean;
  saldo?: number;
  onCerrar: () => void;
  /** por encima del tutorial */
  encima?: boolean;
}) {
  const [paso, setPaso] = useState(0);
  // true solo en el navegador (en el servidor no hay document para el portal)
  const enCliente = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // Sin scroll de fondo mientras está abierta
  useEffect(() => {
    if (!abierta) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, [abierta]);

  const cerrar = () => {
    onCerrar();
    setTimeout(() => setPaso(0), 400);
  };
  const ultimo = paso === PASOS.length - 1;

  // En un portal: la cabecera (con desenfoque) y las páginas (animadas) no
  // dejarían que "fixed" ocupe toda la pantalla
  if (!enCliente) return null;
  return createPortal(
    <AnimatePresence>
      {abierta && (
        <motion.div
          role="dialog"
          aria-modal
          aria-label="El Bilardín"
          className={`fixed inset-0 ${encima ? "z-[80]" : "z-[60]"} flex flex-col items-center overflow-y-auto bg-black/85 px-6 pt-[max(env(safe-area-inset-top),24px)] pb-[max(env(safe-area-inset-bottom),24px)] text-white backdrop-blur-xl`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* Resplandor dorado detrás de la moneda */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute top-[8%] size-[420px] rounded-full"
            style={{ background: "radial-gradient(circle, rgba(250,204,21,.35), transparent 65%)" }}
            animate={{ scale: [1, 1.12, 1], opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />

          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar"
            className="absolute top-[max(env(safe-area-inset-top),16px)] right-4 z-10 flex size-10 items-center justify-center rounded-full bg-white/10 text-xl"
          >
            ×
          </button>

          <motion.div
            className="relative mt-6"
            initial={{ y: -260, scale: 0.3 }}
            animate={{ y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 60, damping: 11, delay: 0.15 }}
          >
            <Moneda3D real tamano={230} />
          </motion.div>

          <div className="relative mt-8 flex w-full max-w-sm flex-1 flex-col">
            <AnimatePresence mode="wait">
              <motion.div
                key={paso}
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.25 }}
                className="flex flex-col gap-3 text-center"
              >
                <h2 className="bg-gradient-to-b from-amber-200 to-amber-500 bg-clip-text text-3xl font-black tracking-tight text-transparent">
                  {PASOS[paso].titulo(saldo)}
                </h2>
                <div className="text-[15px] leading-relaxed text-white/85">{PASOS[paso].texto()}</div>
              </motion.div>
            </AnimatePresence>

            <div className="mt-auto flex flex-col items-center gap-4 pt-8">
              <div className="flex gap-2">
                {PASOS.map((_, i) => (
                  <span
                    key={i}
                    className={`h-2 rounded-full transition-all ${i === paso ? "w-6 bg-amber-400" : "w-2 bg-white/30"}`}
                  />
                ))}
              </div>
              <button
                type="button"
                className="w-full rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-5 py-3.5 text-sm font-black text-amber-950 shadow-lg shadow-amber-500/30 transition-transform active:scale-[0.97]"
                onClick={() => (ultimo ? cerrar() : setPaso(paso + 1))}
              >
                {ultimo ? "¡A por más Bilardines!" : "Siguiente"}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
