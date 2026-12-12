"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { PreguntaTrivia } from "@/lib/descanso";

// Trivia de la 1ª parte: 3 preguntas, 15 segundos cada una. No se dice si se
// ha acertado hasta el final: las respuestas las corrige el servidor.

const SEGUNDOS = 15;

export default function Trivia({
  preguntas,
  onTerminar,
}: {
  preguntas: PreguntaTrivia[];
  onTerminar: (respuestas: number[]) => void;
}) {
  const [respuestas, setRespuestas] = useState<number[]>([]);
  const [elegida, setElegida] = useState<number | null>(null);
  const [quedan, setQuedan] = useState(SEGUNDOS);
  const i = respuestas.length;
  // Respondiendo (en la pausa antes de pasar): el reloj ya no cuenta
  const respondiendo = useRef(false);
  const actual = preguntas[i];

  // Reloj de cada pregunta: si se acaba, cuenta como sin responder (-1)
  useEffect(() => {
    if (!actual) return;
    const t0 = performance.now();
    const t = setInterval(() => {
      const resto = Math.max(0, SEGUNDOS - (performance.now() - t0) / 1000);
      setQuedan(resto);
      if (resto <= 0 && !respondiendo.current) {
        clearInterval(t);
        setRespuestas((r) => [...r, -1]);
      }
    }, 100);
    return () => clearInterval(t);
  }, [actual]);

  const enviada = useRef(false);
  useEffect(() => {
    if (i !== preguntas.length || enviada.current) return;
    enviada.current = true;
    onTerminar(respuestas);
  }, [i, preguntas.length, respuestas, onTerminar]);

  function elegir(k: number) {
    if (elegida !== null || respondiendo.current) return;
    respondiendo.current = true;
    setElegida(k);
    setTimeout(() => {
      respondiendo.current = false;
      setElegida(null);
      setRespuestas((r) => [...r, k]);
    }, 450);
  }

  if (!actual) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-2 py-3">
        <p className="text-sm font-bold">
          Pregunta {i + 1} de {preguntas.length}
        </p>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-3">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ${quedan < 5 ? "bg-sevilla" : "bg-emerald-500"}`}
            style={{ width: `${(quedan / SEGUNDOS) * 100}%` }}
          />
        </div>
        <span className="w-8 text-right text-sm font-bold tabular-nums">
          {Math.ceil(quedan)}s
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          className="flex flex-1 flex-col justify-center gap-6 px-1"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
        >
          <h2 className="text-center text-2xl leading-tight font-black tracking-tight">
            {actual.texto}
          </h2>
          <div className="flex flex-col gap-2.5">
            {actual.opciones.map((o, k) => (
              <motion.button
                key={k}
                type="button"
                onClick={() => elegir(k)}
                whileTap={{ scale: 0.97 }}
                className={`tarjeta px-5 py-4 text-left text-base font-bold transition-colors ${
                  elegida === k
                    ? "!border-amber-400 !bg-amber-400 text-amber-950"
                    : ""
                }`}
              >
                {o}
              </motion.button>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
