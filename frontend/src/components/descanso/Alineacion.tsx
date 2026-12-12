"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import type { Once } from "@/lib/descanso";

// Minijuego de la alineación: el once del Sevilla de ese partido sale unos
// segundos en el campo; luego se borran los nombres y hay que volver a
// colocarlos. Toca un nombre de abajo y después su sitio. ~9 puntos por
// acierto (los 11 = 100).

const MEMORIZAR = 7; // segundos
const COLOCAR = 45;

type Hueco = { id: number; nombre: string; dorsal: string | null };

export default function Alineacion({
  once,
  onTerminar,
}: {
  once: Once;
  onTerminar: (puntos: number) => void;
}) {
  // Filas de la delantera (arriba) a la portería (abajo), con un id por hueco
  const filas = useMemo(() => {
    let id = 0;
    return once.filas.map((f) => f.map((j) => ({ id: id++, ...j }))).reverse();
  }, [once]);
  const huecos = useMemo(() => filas.flat(), [filas]);
  const [nombres] = useState(() => {
    const lista = huecos.map((h) => h.nombre);
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    return lista;
  });

  const [fase, setFase] = useState<"memorizar" | "colocar" | "corregir">(
    "memorizar",
  );
  const [quedan, setQuedan] = useState(MEMORIZAR);
  const [elegido, setElegido] = useState<number | null>(null); // índice en `nombres`
  const [puestos, setPuestos] = useState<Record<number, number>>({}); // hueco -> índice de nombre

  // Reloj de cada fase
  useEffect(() => {
    if (fase === "corregir") return;
    const total = fase === "memorizar" ? MEMORIZAR : COLOCAR;
    const t0 = performance.now();
    const t = setInterval(() => {
      const resto = Math.max(0, total - (performance.now() - t0) / 1000);
      setQuedan(resto);
      if (resto <= 0) setFase(fase === "memorizar" ? "colocar" : "corregir");
    }, 100);
    return () => clearInterval(t);
  }, [fase]);

  const aciertos = huecos.filter(
    (h) => puestos[h.id] !== undefined && nombres[puestos[h.id]] === h.nombre,
  ).length;

  useEffect(() => {
    if (fase !== "corregir") return;
    const t = setTimeout(
      () =>
        onTerminar(Math.min(100, Math.round((aciertos * 100) / huecos.length))),
      2600,
    );
    return () => clearTimeout(t);
  }, [fase, aciertos, huecos.length, onTerminar]);

  const usados = new Set(Object.values(puestos));
  const completo = usados.size === huecos.length;

  function tocarHueco(id: number) {
    if (fase !== "colocar") return;
    setPuestos((p) => {
      const nuevo = { ...p };
      if (elegido === null) {
        // Sin nombre elegido: quitar el que haya
        delete nuevo[id];
        return nuevo;
      }
      // El nombre elegido sale de donde estuviera y entra aquí
      for (const k of Object.keys(nuevo))
        if (nuevo[+k] === elegido) delete nuevo[+k];
      nuevo[id] = elegido;
      return nuevo;
    });
    setElegido(null);
  }

  const total = fase === "memorizar" ? MEMORIZAR : COLOCAR;

  return (
    <div className="flex h-full flex-col">
      {/* Tiempo y aviso de la fase */}
      <div className="flex items-center gap-3 px-2 py-3">
        <p className="text-sm font-bold">
          {fase === "memorizar"
            ? "¡Memoriza el once!"
            : fase === "colocar"
              ? "Coloca a cada uno"
              : `${aciertos} de ${huecos.length}`}
        </p>
        {fase !== "corregir" && (
          <>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-3">
              <div
                className={`h-full rounded-full transition-[width] duration-100 ${
                  fase === "colocar" && quedan < 10
                    ? "bg-sevilla"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${(quedan / total) * 100}%` }}
              />
            </div>
            <span className="w-8 text-right text-sm font-bold tabular-nums">
              {Math.ceil(quedan)}s
            </span>
          </>
        )}
      </div>

      {/* Campo */}
      <div
        className="relative flex flex-1 flex-col justify-around overflow-hidden rounded-[1.6rem] py-3"
        style={{
          background:
            "repeating-linear-gradient(180deg, #2f9e4f 0 10%, #2a9147 10% 20%), #2a9147",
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
          <div key={i} className="relative flex justify-around px-1">
            {fila.map((h: Hueco) => {
              const puesto = puestos[h.id];
              const texto =
                fase === "memorizar"
                  ? h.nombre
                  : puesto !== undefined
                    ? nombres[puesto]
                    : null;
              const bien = fase === "corregir" && texto === h.nombre;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => tocarHueco(h.id)}
                  className={`flex flex-col items-center ${fila.length <= 3 ? "w-[96px]" : "w-[76px]"}`}
                >
                  <motion.span
                    className={`flex size-10 items-center justify-center rounded-full text-sm font-black shadow-lg ring-2 ${
                      fase === "corregir"
                        ? bien
                          ? "bg-emerald-500 text-white ring-white"
                          : "bg-sevilla text-white ring-white"
                        : elegido !== null && fase === "colocar"
                          ? "bg-white text-sevilla ring-amber-300"
                          : "bg-white text-sevilla ring-white/70"
                    }`}
                    animate={
                      elegido !== null &&
                      fase === "colocar" &&
                      puesto === undefined
                        ? { scale: [1, 1.1, 1] }
                        : {}
                    }
                    transition={{ duration: 0.9, repeat: Infinity }}
                  >
                    {fase === "corregir"
                      ? bien
                        ? "✓"
                        : "✕"
                      : fase === "memorizar"
                        ? (h.dorsal ?? "·")
                        : "?"}
                  </motion.span>
                  <span
                    className={`mt-1 max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      texto
                        ? "bg-black/60 text-white"
                        : "border border-dashed border-white/60 text-white/60"
                    }`}
                  >
                    {texto ?? "¿?"}
                  </span>
                  {fase === "corregir" && !bien && (
                    <span className="mt-0.5 max-w-full truncate text-[10px] font-bold text-amber-200">
                      {h.nombre}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Nombres para colocar */}
      <AnimatePresence>
        {fase === "colocar" && (
          <motion.div
            className="flex flex-col gap-2 pt-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <div className="flex flex-wrap justify-center gap-1.5">
              {nombres.map((n, i) =>
                usados.has(i) ? null : (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setElegido(elegido === i ? null : i)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-transform active:scale-95 ${
                      elegido === i
                        ? "scale-105 bg-amber-400 text-amber-950 shadow-lg shadow-amber-500/30"
                        : "bg-superficie-2 text-texto ring-1 ring-borde"
                    }`}
                  >
                    {n}
                  </button>
                ),
              )}
            </div>
            {completo && (
              <button
                type="button"
                onClick={() => setFase("corregir")}
                className="mx-auto rounded-full bg-sevilla px-8 py-3 text-sm font-bold text-white shadow-lg shadow-sevilla/30 active:scale-95"
              >
                ¡Listo!
              </button>
            )}
            {!completo && (
              <p className="text-center text-xs text-texto-3">
                {elegido === null
                  ? "Toca un nombre y después su sitio en el campo"
                  : "Ahora toca su sitio en el campo"}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
