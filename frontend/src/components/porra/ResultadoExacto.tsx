"use client";

// Resultado exacto: los dos escudos con sus goles. Al sumar o restar goles la
// cuota cambia al momento; con un toque se añade (o se quita) del boleto.

import { motion } from "motion/react";
import { useState } from "react";
import { Equipo, Selector, type PartidoPorra } from "@/components/porra/Marcador";
import { MAX_GOLES_EXACTO, cuota, textoCuota, type Modelo, type Seleccion } from "@/lib/cuotas";
import { nombreCorto } from "@/lib/equipos";

export default function ResultadoExacto({
  partido,
  modelo,
  boleto,
  abierta,
  onCambio,
}: {
  partido: PartidoPorra;
  modelo: Modelo;
  boleto: Seleccion[];
  abierta: boolean;
  onCambio: (opcion: string | null) => void;
}) {
  const elegido = boleto.find((s) => s.mercado === "exacto")?.opcion;
  // Goles del Sevilla y del rival (lo que se guarda va siempre en ese orden)
  const [propio, setPropio] = useState<[number, number]>(() => {
    if (!elegido) return [1, 0];
    const [s, r] = elegido.split("-").map(Number);
    return [s, r];
  });
  // Si está en el boleto manda el boleto; si no, lo que se está mirando
  const [sevilla, rival] = elegido ? (elegido.split("-").map(Number) as [number, number]) : propio;
  const opcion = `${sevilla}-${rival}`;

  const sola = cuota([{ mercado: "exacto", opcion }], modelo);
  const resto = boleto.filter((s) => s.mercado !== "exacto");
  const cabe = resto.length === 0 || cuota([...resto, { mercado: "exacto", opcion }], modelo) !== null;

  function cambiar(s: number, r: number) {
    setPropio([s, r]);
    // Si ya estaba en el boleto, se cambia el resultado allí mismo
    if (elegido) onCambio(`${s}-${r}`);
  }

  const local = partido.es_local ? "Sevilla FC" : partido.rival;
  const visitante = partido.es_local ? partido.rival : "Sevilla FC";
  const golesLocal = partido.es_local ? sevilla : rival;
  const golesVisitante = partido.es_local ? rival : sevilla;
  const ponerLocal = (v: number) => (partido.es_local ? cambiar(v, rival) : cambiar(sevilla, v));
  const ponerVisitante = (v: number) => (partido.es_local ? cambiar(sevilla, v) : cambiar(v, rival));

  return (
    <section className="tarjeta p-4">
      <p className="text-sm font-bold">Resultado exacto</p>
      <div className="mt-3 flex items-center justify-between gap-1">
        <Equipo nombre={local} escudo={partido.es_local ? null : partido.rival_escudo} />
        <Selector
          valor={golesLocal}
          onCambio={ponerLocal}
          etiqueta={`goles de ${nombreCorto(local)}`}
          max={MAX_GOLES_EXACTO}
        />
        <span className="text-2xl font-black text-texto-4">-</span>
        <Selector
          valor={golesVisitante}
          onCambio={ponerVisitante}
          etiqueta={`goles de ${nombreCorto(visitante)}`}
          max={MAX_GOLES_EXACTO}
        />
        <Equipo nombre={visitante} escudo={partido.es_local ? partido.rival_escudo : null} />
      </div>
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        disabled={!abierta || (!elegido && (sola === null || !cabe))}
        onClick={() => onCambio(elegido ? null : opcion)}
        aria-pressed={!!elegido}
        className={`mt-4 flex w-full items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold transition-colors disabled:opacity-40 ${
          elegido
            ? "bg-gradient-to-b from-[#ef1b2a] to-sevilla text-white shadow-lg shadow-sevilla/30"
            : "bg-superficie-2"
        }`}
      >
        <span>
          {elegido
            ? "✓ En tu boleto · toca para quitar"
            : sola === null
              ? "Resultado casi imposible"
              : !cabe
                ? "No casa con tu boleto"
                : `Añadir ${golesLocal}-${golesVisitante} al boleto`}
        </span>
        <motion.span key={opcion} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="text-base font-black tabular-nums">
          {sola === null ? "—" : textoCuota(sola)}
        </motion.span>
      </motion.button>
    </section>
  );
}
