"use client";

import { motion } from "motion/react";
import FotoJugador from "@/components/plantilla/FotoJugador";
import { filasAlineacion, type Alineacion } from "@/lib/directo";

// Busca la foto de un jugador del Sevilla por su apellido (ESPN y Transfermarkt
// escriben los nombres un poco distinto: "Enrique Salas" / "Kike Salas")
export function fotoDe(nombre: string, fotos: Record<string, string>) {
  const partes = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(" ");
  return fotos[partes[partes.length - 1]] ?? fotos[partes[0]] ?? null;
}

const apellido = (n: string) => n.split(" ").slice(-1)[0];

export default function CampoAlineacion({
  alineacion,
  fotos,
}: {
  alineacion: Alineacion;
  fotos: Record<string, string>;
}) {
  // De arriba (delanteros) a abajo (portero)
  const filas = filasAlineacion(alineacion.titulares, alineacion.formacion).reverse();

  return (
    <div>
      <div
        className="relative flex aspect-[5/7] w-full flex-col justify-around overflow-hidden rounded-[1.75rem] py-4 shadow-xl shadow-emerald-900/30"
        style={{
          background: "repeating-linear-gradient(180deg, #2f9e4f 0 10%, #2a9147 10% 20%), #2a9147",
        }}
      >
        <svg
          viewBox="0 0 100 140"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
          stroke="white"
          strokeOpacity="0.3"
          strokeWidth="0.5"
          aria-hidden
        >
          <rect x="4" y="4" width="92" height="132" rx="1" />
          <line x1="4" y1="70" x2="96" y2="70" />
          <circle cx="50" cy="70" r="11" />
          <rect x="22" y="116" width="56" height="20" />
          <rect x="22" y="4" width="56" height="20" />
        </svg>

        {filas.map((fila, i) => (
          <div key={i} className="relative flex justify-around px-2">
            {fila.map((j, k) => (
              <motion.div
                key={`${j.nombre}-${k}`}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 20, delay: 0.05 * (i * 4 + k) }}
                className="flex w-[72px] flex-col items-center"
              >
                <span className="relative">
                  <FotoJugador
                    nombre={j.nombre}
                    url={fotoDe(j.nombre, fotos)}
                    tamano={44}
                    className="shadow-lg shadow-black/30 ring-2 ring-white"
                  />
                  {j.dorsal && (
                    <span className="absolute -left-1 -top-1 flex size-5 items-center justify-center rounded-full bg-sevilla text-[10px] font-black text-white ring-2 ring-white">
                      {j.dorsal}
                    </span>
                  )}
                </span>
                <span className="mt-1 max-w-full truncate rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {apellido(j.nombre)}
                </span>
              </motion.div>
            ))}
          </div>
        ))}
      </div>

      {alineacion.suplentes.length > 0 && (
        <div className="mt-4">
          <p className="etiqueta px-1">Suplentes</p>
          <ul className="mt-2 grid grid-cols-2 gap-1.5">
            {alineacion.suplentes.map((j, i) => (
              <li key={`${j.nombre}-${i}`} className="flex items-center gap-2 rounded-2xl bg-superficie-2 px-3 py-2 text-sm">
                <span className="w-5 text-center text-xs font-bold text-texto-4">{j.dorsal}</span>
                <span className="truncate font-medium">{j.nombre}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
