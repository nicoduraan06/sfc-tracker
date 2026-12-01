"use client";

import { motion } from "motion/react";
import { formatoValor } from "@/lib/jugadores";

type Punto = { fecha: string; valor: number; club: string | null };

// Evolución del valor de mercado: línea que se dibuja sola al aparecer
export default function GraficaValor({ historial }: { historial: Punto[] }) {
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

  return (
    <div>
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
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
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
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
        />
        <circle cx={x(ultimo.fecha)} cy={y(ultimo.valor)} r="4" fill="#d70f1d" />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-texto-4">
        <span>{new Date(historial[0].fecha).getFullYear()}</span>
        <span>
          Máximo: {formatoValor(pico.valor)} ({new Date(pico.fecha).getFullYear()})
        </span>
        <span>Hoy</span>
      </div>
    </div>
  );
}
