"use client";

// Goleador, preguntas rápidas y comodín: lo que va en la porra además del marcador

import { motion } from "motion/react";
import {
  PUNTOS,
  conRival,
  type JugadorPorra,
  type Pregunta,
  type Respuestas,
} from "@/lib/porraExtra";

function Titulo({ texto, premio }: { texto: string; premio: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 px-1">
      <p className="etiqueta">{texto}</p>
      <span className="text-xs font-bold text-exito">{premio}</span>
    </div>
  );
}

export function ElegirGoleador({
  jugadores,
  valor,
  onCambio,
}: {
  jugadores: JugadorPorra[];
  valor: string | null;
  onCambio: (id: string | null) => void;
}) {
  return (
    <div>
      <Titulo texto="⚽ ¿Quién marca del Sevilla?" premio={`+${PUNTOS.goleador} si marca`} />
      <div className="-mx-5 mt-2 flex snap-x gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {jugadores.map((j) => {
          const elegido = valor === j.id;
          return (
            <button
              key={j.id}
              type="button"
              disabled={j.baja}
              onClick={() => onCambio(elegido ? null : j.id)}
              aria-pressed={elegido}
              className={`flex w-[4.5rem] shrink-0 snap-start flex-col items-center gap-1 rounded-2xl px-1 py-2 transition-all active:scale-95 disabled:opacity-35 ${
                elegido ? "bg-sevilla text-white shadow-md shadow-sevilla/30" : "bg-superficie-2 text-texto-2"
              }`}
            >
              <span className="text-lg leading-none font-black tabular-nums">{j.dorsal ?? "–"}</span>
              <span className="line-clamp-2 text-[11px] leading-tight font-semibold">{j.nombre}</span>
              {j.baja && <span className="text-[10px]">🩹 baja</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-1 px-1 text-[11px] text-texto-4">
        Opcional. Vale cualquier gol suyo, menos en propia puerta.
      </p>
    </div>
  );
}

export function PreguntasRapidas({
  preguntas,
  rival,
  valor,
  onCambio,
}: {
  preguntas: Pregunta[];
  rival: string;
  valor: Respuestas;
  onCambio: (r: Respuestas) => void;
}) {
  if (preguntas.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <Titulo texto="❓ Preguntas del partido" premio={`+${PUNTOS.pregunta} cada acierto`} />
      {preguntas.map((p) => (
        <div key={p.clave}>
          <p className="px-1 text-sm font-semibold">{conRival(p.enunciado, rival)}</p>
          <div
            className={`mt-1.5 grid gap-1.5 ${p.opciones.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
          >
            {p.opciones.map((o) => {
              const elegida = valor[p.clave] === o.valor;
              return (
                <button
                  key={o.valor}
                  type="button"
                  aria-pressed={elegida}
                  onClick={() => {
                    const r = { ...valor };
                    if (elegida) delete r[p.clave];
                    else r[p.clave] = o.valor;
                    onCambio(r);
                  }}
                  className={`rounded-xl px-2 py-2.5 text-xs leading-tight font-bold transition-all active:scale-95 ${
                    elegida ? "bg-sevilla text-white shadow-md shadow-sevilla/30" : "bg-superficie-2 text-texto-2"
                  }`}
                >
                  {conRival(o.texto, rival)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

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
            ? `Ya lo usaste contra ${gastadoContra} en esta ronda.`
            : "Duplica todo lo que sumes en este partido. Solo tienes uno por ronda."}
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
