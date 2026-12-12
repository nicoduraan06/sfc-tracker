"use client";

import { motion } from "motion/react";
import { HOLO, HOLO_OPACIDAD, RAREZAS, aura, imagenCarta, numeroCarta, tinta, type CartaAlbum } from "@/lib/cartas";

// Una casilla del álbum: la carta si la tienes o un hueco misterioso del color de su rareza
export default function Casilla({
  carta,
  indice,
  onAbrir,
}: {
  carta: CartaAlbum;
  indice: number;
  onAbrir: (carta: CartaAlbum) => void;
}) {
  const rareza = RAREZAS[carta.rareza];
  const tengo = carta.id !== null;

  return (
    <motion.button
      type="button"
      onClick={() => onAbrir(carta)}
      aria-label={tengo ? `${carta.nombre}, ${rareza.nombre}` : `Carta ${numeroCarta(carta.numero)}, ${rareza.nombre}, sin conseguir`}
      className="group relative aspect-[2/3] w-full"
      // Entrada ligera (solo opacidad y un poco de desplazamiento): la página ya
      // pasa en 3D y girar también cada carta a la vez daba tirones
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(indice, 12) * 0.025, duration: 0.3, ease: "easeOut" }}
      whileTap={{ scale: 0.94 }}
    >
      {tengo ? (
        <span
          className="block size-full transition-transform duration-300 group-hover:-translate-y-1"
          style={aura(carta.rareza, 0.55, true)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imagenCarta(carta.id!)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-fill"
            draggable={false}
          />
          {rareza.holo !== "no" && (
            <span
              aria-hidden
              className="absolute inset-0 mix-blend-overlay"
              style={{
                WebkitMaskImage: `url(${imagenCarta(carta.id!)})`,
                maskImage: `url(${imagenCarta(carta.id!)})`,
                WebkitMaskSize: "100% 100%",
                maskSize: "100% 100%",
                backgroundImage: HOLO[rareza.holo as keyof typeof HOLO],
                // Quieto en la cuadrícula; se mueve en la vista grande
                backgroundSize: "300% 300%",
                backgroundPosition: "40% 50%",
                opacity: HOLO_OPACIDAD[rareza.holo],
              }}
            />
          )}
          {carta.veces > 1 && (
            <span className="absolute -top-1.5 -right-1.5 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-black text-black shadow-md">
              ×{carta.veces}
            </span>
          )}
        </span>
      ) : (
        <span
          className="relative flex size-full flex-col items-center justify-between overflow-hidden rounded-[7%] bg-gradient-to-br from-superficie-2 to-superficie p-2"
          style={{ boxShadow: `inset 0 0 0 1.5px ${rareza.color}99, inset 0 0 24px ${rareza.brillo}` }}
        >
          <span className="text-[10px] font-bold tabular-nums text-texto-4">{numeroCarta(carta.numero)}</span>
          <span
            className="text-4xl font-black"
            style={{ color: rareza.color, textShadow: `0 0 18px ${rareza.brillo}` }}
          >
            ?
          </span>
          <span
            className="text-[9px] font-bold tracking-wider uppercase"
            style={{ color: tinta(rareza.color) }}
          >
            {rareza.nombre}
          </span>
          {/* Destello que cruza el hueco de vez en cuando */}
          <span
            aria-hidden
            className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent"
            style={{ animation: `brillo 5s var(--ease-suave) infinite ${(indice % 7) * 0.6}s` }}
          />
        </span>
      )}
    </motion.button>
  );
}
