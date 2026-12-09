"use client";

import { motion } from "motion/react";
import { RAREZAS, imagenCarta, numeroCarta, type CartaAlbum } from "@/lib/cartas";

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
      className="group relative aspect-[2/3] w-full [perspective:600px]"
      initial={{ opacity: 0, rotateY: -80, y: 20 }}
      animate={{ opacity: 1, rotateY: 0, y: 0 }}
      transition={{ delay: Math.min(indice, 18) * 0.035, type: "spring", stiffness: 160, damping: 18 }}
      whileTap={{ scale: 0.94 }}
    >
      {tengo ? (
        <span
          className="block size-full transition-transform duration-300 group-hover:[transform:rotateX(6deg)_rotateY(-8deg)_translateZ(10px)]"
          style={{ filter: `drop-shadow(0 6px 14px ${rareza.brillo})` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imagenCarta(carta.id!)}
            alt=""
            loading="lazy"
            className="size-full object-fill"
            draggable={false}
          />
          {rareza.holo !== "no" && (
            <span
              aria-hidden
              className="absolute inset-0 mix-blend-color-dodge"
              style={{
                WebkitMaskImage: `url(${imagenCarta(carta.id!)})`,
                maskImage: `url(${imagenCarta(carta.id!)})`,
                WebkitMaskSize: "100% 100%",
                maskSize: "100% 100%",
                backgroundImage: `linear-gradient(115deg, transparent 30%, ${rareza.color}66 45%, rgba(255,255,255,.55) 50%, ${rareza.color}66 55%, transparent 70%)`,
                backgroundSize: "300% 300%",
                animation: "holo 4s linear infinite",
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
            style={{ color: rareza.color }}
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
