"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import TarjetaPartido from "@/components/calendario/TarjetaPartido";
import type { PartidoCalendario } from "@/lib/datos";
import { nombreCompeticion } from "@/lib/equipos";

const formatoMes = new Intl.DateTimeFormat("es-ES", {
  month: "long",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

function porMes(partidos: PartidoCalendario[]) {
  const grupos: { mes: string; partidos: PartidoCalendario[] }[] = [];
  for (const p of partidos) {
    const mes = formatoMes.format(new Date(p.fecha));
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.mes === mes) ultimo.partidos.push(p);
    else grupos.push({ mes, partidos: [p] });
  }
  return grupos;
}

export default function Calendario({
  proximos,
  jugados,
}: {
  proximos: PartidoCalendario[];
  jugados: PartidoCalendario[];
}) {
  const [vista, setVista] = useState<"proximos" | "jugados">("proximos");
  const [competicion, setCompeticion] = useState<string | null>(null);

  const lista = vista === "proximos" ? proximos : jugados;
  const competiciones = [...new Set(lista.map((p) => p.competicion))];
  const filtrados = competicion ? lista.filter((p) => p.competicion === competicion) : lista;

  return (
    <div className="flex flex-col gap-4">
      {/* Próximos / Resultados */}
      <div className="flex rounded-full bg-superficie-2 p-1">
        {(["proximos", "jugados"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => {
              setVista(v);
              setCompeticion(null);
            }}
            className={`relative flex-1 rounded-full py-2.5 text-sm font-semibold transition-colors ${
              vista === v ? "text-texto" : "text-texto-3"
            }`}
          >
            {vista === v && (
              <motion.span
                layoutId="pestana-calendario"
                className="absolute inset-0 rounded-full bg-superficie shadow"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">
              {v === "proximos" ? `Próximos (${proximos.length})` : `Resultados (${jugados.length})`}
            </span>
          </button>
        ))}
      </div>

      {/* Filtro por competición */}
      {competiciones.length > 1 && (
        <div className="carrusel -mx-4 flex gap-2 px-4">
          {[null, ...competiciones].map((c) => (
            <button
              key={c ?? "todas"}
              type="button"
              onClick={() => setCompeticion(c)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                competicion === c ? "bg-sevilla text-white" : "bg-superficie-2 text-texto-2"
              }`}
            >
              {c ? nombreCompeticion(c) : "Todas"}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={`${vista}-${competicion}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-6"
        >
          {filtrados.length === 0 && (
            <p className="tarjeta p-6 text-center text-sm text-texto-3">
              {vista === "proximos" ? "No hay partidos programados." : "Aún no se ha jugado ningún partido."}
            </p>
          )}
          {porMes(filtrados).map((g) => (
            <section key={g.mes}>
              <h2 className="mb-2 px-1 text-sm font-bold uppercase tracking-wider text-texto-3 first-letter:uppercase">
                {g.mes}
              </h2>
              <ul className="flex flex-col gap-2">
                {g.partidos.map((p) => (
                  <li key={p.id}>
                    <TarjetaPartido partido={p} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
