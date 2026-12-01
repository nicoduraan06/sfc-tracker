"use client";

import { LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import FotoJugador from "@/components/plantilla/FotoJugador";
import Insignias from "@/components/plantilla/Insignias";
import type { JugadorPlantilla } from "@/lib/datos";
import { apellido, onceTipo } from "@/lib/jugadores";

function Lineas() {
  // Líneas del campo en blanco semitransparente (medio campo arriba = ataque)
  return (
    <svg
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
      fill="none"
      stroke="white"
      strokeOpacity="0.35"
      strokeWidth="0.5"
      aria-hidden
    >
      <rect x="4" y="4" width="92" height="132" rx="1" />
      <line x1="4" y1="70" x2="96" y2="70" />
      <circle cx="50" cy="70" r="11" />
      <circle cx="50" cy="70" r="0.8" fill="white" fillOpacity="0.35" />
      {/* Áreas */}
      <rect x="22" y="4" width="56" height="20" />
      <rect x="36" y="4" width="28" height="7" />
      <rect x="22" y="116" width="56" height="20" />
      <rect x="36" y="129" width="28" height="7" />
      <path d="M40 24 A 11 11 0 0 0 60 24" />
      <path d="M40 116 A 11 11 0 0 1 60 116" />
    </svg>
  );
}

function Ficha({ j }: { j: JugadorPlantilla }) {
  return (
    <Link href={`/plantilla/${j.id}`} className="group flex flex-col items-center active:scale-95">
      <span className="relative">
        <FotoJugador
          nombre={j.nombre}
          url={j.foto_url}
          tamano={50}
          className={`ring-2 shadow-lg shadow-black/30 ${j.baja ? "opacity-60 ring-red-400" : "ring-white"}`}
        />
        {j.dorsal !== null && (
          <span className="absolute -left-1 -top-1 flex size-5 items-center justify-center rounded-full bg-sevilla text-[10px] font-black text-white ring-2 ring-white">
            {j.dorsal}
          </span>
        )}
        <Insignias j={j} className="absolute -bottom-0.5 -right-1" />
      </span>
      <span className="mt-1 max-w-[76px] truncate rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
        {apellido(j.nombre)}
      </span>
    </Link>
  );
}

export default function Campo({ plantilla }: { plantilla: JugadorPlantilla[] }) {
  const [soloDisponibles, setSoloDisponibles] = useState(false);
  const { once, banquillo } = onceTipo(plantilla, soloDisponibles);

  return (
    <LayoutGroup>
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="text-sm text-texto-3">Once tipo (4-3-3) según los minutos jugados</p>
        <button
          type="button"
          role="switch"
          aria-checked={soloDisponibles}
          onClick={() => setSoloDisponibles((v) => !v)}
          className="flex shrink-0 items-center gap-2 text-xs font-semibold text-texto-2"
        >
          Sin bajas
          <span
            className={`relative h-6 w-10 rounded-full transition-colors ${
              soloDisponibles ? "bg-emerald-500" : "bg-superficie-3"
            }`}
          >
            <motion.span
              layout
              transition={{ type: "spring", stiffness: 600, damping: 35 }}
              className={`absolute top-0.5 size-5 rounded-full bg-white shadow ${
                soloDisponibles ? "right-0.5" : "left-0.5"
              }`}
            />
          </span>
        </button>
      </div>

      <div
        className="relative mt-3 aspect-[5/7] w-full overflow-hidden rounded-[1.75rem] shadow-xl shadow-emerald-900/30"
        style={{
          background:
            "repeating-linear-gradient(180deg, #2f9e4f 0 10%, #2a9147 10% 20%), #2a9147",
        }}
      >
        {/* Luz de estadio */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_50%_at_50%_0%,rgba(255,255,255,0.18),transparent)]" />
        <Lineas />

        {once.map((h, i) => (
          <motion.div
            key={h.jugador.id}
            layoutId={`jugador-${h.jugador.id}`}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${h.x}%`, top: `${h.y}%` }}
            initial={{ opacity: 0, scale: 0.3 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ type: "spring", stiffness: 260, damping: 20, delay: 0.1 + i * 0.05 }}
          >
            <Ficha j={h.jugador} />
          </motion.div>
        ))}
      </div>

      <div className="mt-5">
        <p className="etiqueta px-1">Banquillo</p>
        <ul className="carrusel -mx-4 mt-2 gap-3 px-4 pb-2">
          {banquillo.map((j) => (
            <motion.li key={j.id} layoutId={`jugador-${j.id}`} className="w-[76px]">
              <Link
                href={`/plantilla/${j.id}`}
                className="flex flex-col items-center gap-1 text-center active:scale-95"
              >
                <span className="relative">
                  <FotoJugador
                    nombre={j.nombre}
                    url={j.foto_url}
                    tamano={58}
                    className={j.baja ? "opacity-60" : ""}
                  />
                  <Insignias j={j} className="absolute -bottom-0.5 -right-0.5" />
                </span>
                <span className="w-full truncate text-xs font-semibold">{apellido(j.nombre)}</span>
                <span className="text-[10px] text-texto-4">{j.dorsal ?? "–"}</span>
              </Link>
            </motion.li>
          ))}
        </ul>
      </div>
    </LayoutGroup>
  );
}
