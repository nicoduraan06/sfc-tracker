"use client";

// Cabecera de la porra: el partido, cuánto falta para que cierre y cuántos de
// tus 10 puntos llevas apostados.

import { motion } from "motion/react";
import Escudo from "@/components/Escudo";
import type { PartidoPorra } from "@/components/porra/Marcador";
import { PUNTOS_POR_PARTIDO } from "@/lib/cuotas";
import { nombreCompeticion, nombreCorto } from "@/lib/equipos";

const formato = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

function faltan(ms: number) {
  const min = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

export default function CabeceraPartido({
  partido,
  ahora,
  abierta,
  apostado,
  comodin,
}: {
  partido: PartidoPorra;
  ahora: number;
  abierta: boolean;
  apostado: number;
  comodin: boolean;
}) {
  const local = partido.es_local ? "Sevilla FC" : partido.rival;
  const visitante = partido.es_local ? partido.rival : "Sevilla FC";
  const quedan = PUNTOS_POR_PARTIDO - apostado;
  const ms = new Date(partido.fecha).getTime() - ahora;

  return (
    <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-5 text-white shadow-xl shadow-sevilla/25">
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-52 rounded-full bg-white/10" />
      <span aria-hidden className="pointer-events-none absolute -bottom-20 -left-12 size-44 rounded-full bg-black/10" />

      <div className="relative flex items-center justify-between gap-2">
        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
          {nombreCompeticion(partido.competicion)}
        </span>
        {abierta ? (
          <span className="flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-xs font-bold">
            <span aria-hidden>⏱</span> Cierra en {faltan(ms)}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-xs font-bold">
            <span className="size-2 rounded-full bg-white" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
            En juego
          </span>
        )}
      </div>

      <div className="relative mt-5 flex items-center justify-center gap-5">
        {[local, visitante].map((eq, i) => (
          <div key={eq} className="flex items-center gap-5">
            {i === 1 && <span className="text-xl font-black text-white/60">vs</span>}
            <div className="flex w-24 flex-col items-center gap-2 text-center">
              <div className="flex size-16 items-center justify-center rounded-2xl bg-white shadow-lg">
                <Escudo equipo={eq} url={eq === "Sevilla FC" ? null : partido.rival_escudo} tamano={42} />
              </div>
              <span className="text-sm leading-tight font-bold">{nombreCorto(eq)}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="relative mt-3 text-center text-xs text-white/75 first-letter:uppercase">
        {formato.format(new Date(partido.fecha))}
      </p>

      {/* Tus 10 puntos */}
      <div className="relative mt-5 rounded-2xl bg-black/20 p-3.5">
        <div className="flex items-baseline justify-between">
          <p className="text-xs font-semibold text-white/80">
            {abierta
              ? quedan > 0
                ? "Puntos para apostar"
                : "Has apostado todos tus puntos"
              : apostado > 0
                ? "Puntos apostados"
                : "No apostaste en este partido"}
          </p>
          <p className="text-sm font-black tabular-nums">
            {abierta ? (
              <>
                {quedan}
                <span className="text-white/60"> / {PUNTOS_POR_PARTIDO}</span>
              </>
            ) : (
              `${apostado} / ${PUNTOS_POR_PARTIDO}`
            )}
            {comodin && <span className="ml-1.5">🃏×2</span>}
          </p>
        </div>
        <div className="mt-2 flex gap-1">
          {Array.from({ length: PUNTOS_POR_PARTIDO }, (_, i) => (
            <motion.span
              key={i}
              className={`h-2 flex-1 rounded-full ${i < apostado ? "bg-white/30" : "bg-white"}`}
              initial={false}
              animate={{ scaleY: i < apostado ? 0.6 : 1 }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
