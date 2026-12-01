"use client";

import { animate, motion, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { ResultadoPartido } from "@/components/Racha";
import { letraDe, COLOR_LETRA } from "@/components/Racha";
import { zonaTabla } from "@/lib/equipos";

// Número que cuenta desde 0 hasta su valor al aparecer en pantalla
function Contador({ valor, sufijo = "" }: { valor: number; sufijo?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const visible = useInView(ref, { once: true });
  const [mostrado, setMostrado] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const control = animate(0, valor, {
      duration: 1.1,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setMostrado(Math.round(v)),
    });
    return () => control.stop();
  }, [visible, valor]);

  return (
    <span ref={ref} className="tabular-nums">
      {mostrado}
      {sufijo}
    </span>
  );
}

function Casilla({
  etiqueta,
  children,
  pie,
}: {
  etiqueta: string;
  children: React.ReactNode;
  pie?: React.ReactNode;
}) {
  return (
    <div className="tarjeta flex flex-col justify-between p-4">
      <p className="etiqueta">{etiqueta}</p>
      <div className="mt-2 text-3xl font-black tracking-tight">{children}</div>
      {pie && <div className="mt-1 text-xs font-medium text-texto-3">{pie}</div>}
    </div>
  );
}

export default function Resumen({
  posicion,
  puntos,
  jugados,
  resultados,
}: {
  posicion: number;
  puntos: number;
  jugados: number;
  resultados: ResultadoPartido[];
}) {
  const zona = zonaTabla(posicion);
  // La forma solo cuenta partidos oficiales, no amistosos
  const ultimos = resultados
    .filter((r) => r.competicion !== "Amistoso")
    .slice(0, 5)
    .reverse();

  return (
    <div className="grid grid-cols-2 gap-3">
      <Casilla
        etiqueta="Posición"
        pie={
          zona ? (
            <span className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${zona.color}`} />
              {zona.texto}
            </span>
          ) : (
            "En LaLiga"
          )
        }
      >
        <Contador valor={posicion} sufijo="º" />
      </Casilla>

      <Casilla etiqueta="Puntos" pie={`${jugados} partidos jugados`}>
        <Contador valor={puntos} />
      </Casilla>

      <div className="tarjeta col-span-2 flex items-center justify-between gap-3 p-4">
        <div>
          <p className="etiqueta">Forma</p>
          <p className="mt-1 text-xs font-medium text-texto-3">Últimos {ultimos.length} partidos</p>
        </div>
        <div className="flex gap-1.5">
          {ultimos.map((r, i) => {
            const letra = letraDe(r);
            return (
              <motion.span
                key={r.id}
                initial={{ scale: 0, rotate: -90 }}
                whileInView={{ scale: 1, rotate: 0 }}
                viewport={{ once: true }}
                transition={{ type: "spring", stiffness: 400, damping: 20, delay: 0.1 + i * 0.07 }}
                className={`flex size-8 items-center justify-center rounded-full text-xs font-bold text-white ${COLOR_LETRA[letra]}`}
              >
                {letra}
              </motion.span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
