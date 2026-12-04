"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { formatoValor } from "@/lib/jugadores";

type Punto = { fecha: string; valor: number; club: string | null };

const formatoFecha = new Intl.DateTimeFormat("es-ES", { month: "short", year: "numeric" });

// Evolución del valor de mercado. La línea se dibuja al cargar (sin depender
// del scroll, que en algunos iPhone no llegaba a dispararse) y, deslizando el
// dedo por encima, se ve lo que valía en cada momento.
export default function GraficaValor({ historial }: { historial: Punto[] }) {
  const caja = useRef<HTMLDivElement>(null);
  const [activo, setActivo] = useState<number | null>(null);

  if (historial.length < 2) return null;

  const ancho = 300;
  const alto = 90;
  const max = Math.max(...historial.map((p) => p.valor));
  const t0 = new Date(historial[0].fecha).getTime();
  const t1 = new Date(historial[historial.length - 1].fecha).getTime();
  const x = (f: string) => ((new Date(f).getTime() - t0) / Math.max(1, t1 - t0)) * ancho;
  const y = (v: number) => alto - (v / max) * (alto - 10) - 4;

  const linea = historial.map((p, i) => `${i ? "L" : "M"}${x(p.fecha).toFixed(1)},${y(p.valor).toFixed(1)}`).join(" ");
  const area = `${linea} L${ancho},${alto} L0,${alto} Z`;
  const pico = historial.reduce((a, b) => (b.valor > a.valor ? b : a));
  const ultimo = historial[historial.length - 1];

  // Punto más cercano a donde está el dedo
  const elegir = (clientX: number) => {
    const r = caja.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((clientX - r.left) / r.width) * ancho;
    let mejor = 0;
    historial.forEach((p, i) => {
      if (Math.abs(x(p.fecha) - px) < Math.abs(x(historial[mejor].fecha) - px)) mejor = i;
    });
    setActivo(mejor);
  };

  const punto = activo !== null ? historial[activo] : null;
  const anterior = activo ? historial[activo - 1] : null;
  const cambio = punto && anterior ? punto.valor - anterior.valor : null;
  const izquierda = punto ? (x(punto.fecha) / ancho) * 100 : 0;

  return (
    <div>
      <div
        ref={caja}
        className="relative cursor-crosshair select-none"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => elegir(e.clientX)}
        onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons || activo !== null) && elegir(e.clientX)}
        onPointerUp={(e) => e.pointerType !== "mouse" && setActivo(null)}
        onPointerLeave={() => setActivo(null)}
        onPointerCancel={() => setActivo(null)}
      >
        {/* Bocadillo con el valor en ese momento */}
        <AnimatePresence>
          {punto && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.12 }}
              className="pointer-events-none absolute -top-16 z-10 whitespace-nowrap rounded-2xl bg-texto px-3 py-2 text-fondo shadow-xl"
              // Se desplaza con el dedo: pegado a la izquierda al principio de la
              // gráfica y a la derecha al final, para no salirse nunca de la tarjeta
              style={{ left: `${izquierda}%`, translateX: `-${izquierda}%` }}
            >
              <p className="text-base leading-tight font-black tabular-nums">
                {formatoValor(punto.valor)}
                {cambio !== null && cambio !== 0 && (
                  <span className={`ml-1.5 text-xs font-bold ${cambio > 0 ? "text-emerald-500" : "text-red-500"}`}>
                    {cambio > 0 ? "▲" : "▼"} {formatoValor(Math.abs(cambio))}
                  </span>
                )}
              </p>
              <p className="text-[11px] opacity-70 first-letter:uppercase">
                {formatoFecha.format(new Date(punto.fecha))}
                {punto.club && ` · ${punto.club}`}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <svg viewBox={`0 0 ${ancho} ${alto}`} className="h-24 w-full overflow-visible" aria-hidden>
          <defs>
            <linearGradient id="relleno-valor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d70f1d" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#d70f1d" stopOpacity="0" />
            </linearGradient>
          </defs>
          <motion.path
            d={area}
            fill="url(#relleno-valor)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8, duration: 0.6 }}
          />
          <motion.path
            d={linea}
            fill="none"
            stroke="#d70f1d"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.2, ease: "easeInOut", delay: 0.2 }}
          />
          {punto ? (
            <>
              <line
                x1={x(punto.fecha)}
                x2={x(punto.fecha)}
                y1={0}
                y2={alto}
                stroke="currentColor"
                strokeOpacity="0.35"
                strokeDasharray="3 3"
                className="text-texto"
              />
              <circle cx={x(punto.fecha)} cy={y(punto.valor)} r="6" fill="#d70f1d" stroke="white" strokeWidth="2" />
            </>
          ) : (
            <circle cx={x(ultimo.fecha)} cy={y(ultimo.valor)} r="4" fill="#d70f1d" />
          )}
        </svg>
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-texto-4">
        <span>{new Date(historial[0].fecha).getFullYear()}</span>
        <span>
          Máximo: {formatoValor(pico.valor)} ({new Date(pico.fecha).getFullYear()})
        </span>
        <span>Hoy</span>
      </div>
      <p className="mt-2 text-center text-[11px] text-texto-4">Desliza el dedo por la gráfica para ver cada momento</p>
    </div>
  );
}
