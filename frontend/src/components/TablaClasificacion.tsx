"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import Escudo from "@/components/Escudo";
import { aplicarDirecto, MARCADOR_LALIGA, type EventoEspn, type FilaDirecto } from "@/lib/clasificacionDirecto";
import { nombreCorto, zonaTabla } from "@/lib/equipos";

export type FilaClasificacion = {
  equipo: string;
  posicion: number;
  puntos: number;
  partidos_jugados: number;
  ganados: number;
  empatados: number;
  perdidos: number;
  goles_favor: number;
  goles_contra: number;
};

const EQUIPO_PROPIO = "Sevilla FC";

const LEYENDA = [
  { color: "bg-blue-500", texto: "Champions" },
  { color: "bg-orange-500", texto: "Europa League" },
  { color: "bg-green-500", texto: "Conference" },
  { color: "bg-red-600", texto: "Descenso" },
];

function Fila({ f, indice }: { f: FilaDirecto; indice: number }) {
  const propio = f.equipo === EQUIPO_PROPIO;
  const dg = f.goles_favor - f.goles_contra;
  const zona = zonaTabla(f.posicion);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.35, delay: Math.min(indice, 10) * 0.025, ease: [0.22, 1, 0.36, 1] }}
      className={`relative flex items-center gap-3 px-4 py-2.5 text-sm ${
        propio
          ? "my-1 rounded-2xl bg-gradient-to-r from-sevilla to-sevilla-oscuro font-semibold text-white shadow-lg shadow-sevilla/25"
          : ""
      }`}
    >
      <span
        className={`absolute inset-y-2 left-0 w-1 rounded-full ${zona && !propio ? zona.color : ""}`}
      />
      <span className={`w-5 text-center tabular-nums ${propio ? "" : "text-texto-3"}`}>
        {f.posicion}
      </span>
      <Escudo equipo={f.equipo} tamano={22} />
      <span className="flex min-w-0 flex-1 flex-col items-start">
        <span className="max-w-full truncate">{nombreCorto(f.equipo)}</span>
        {f.directo && (
          <span
            className={`mt-0.5 flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
              propio ? "bg-white/20 text-white" : "bg-sevilla/15 text-sevilla"
            }`}
          >
            {!f.directo.acabado && (
              <span className="size-1.5 rounded-full bg-current" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
            )}
            {f.directo.marcador}
            {f.directo.minuto ? ` · ${f.directo.minuto}` : f.directo.acabado ? " · Final" : ""}
          </span>
        )}
      </span>
      <span className={`w-6 text-center tabular-nums ${propio ? "text-white/80" : "text-texto-3"}`}>
        {f.partidos_jugados}
      </span>
      <span className={`w-8 text-center tabular-nums ${propio ? "text-white/80" : "text-texto-3"}`}>
        {dg > 0 ? `+${dg}` : dg}
      </span>
      <span className="w-7 text-right font-bold tabular-nums">{f.puntos}</span>
    </motion.li>
  );
}

// Por defecto se ve solo la zona de la tabla alrededor del Sevilla; con el
// botón se despliega entera.
export default function TablaClasificacion({
  filas,
  jornada,
}: {
  filas: FilaClasificacion[];
  jornada: number;
}) {
  const [completa, setCompleta] = useState(false);
  const [eventos, setEventos] = useState<EventoEspn[]>([]);

  // Los partidos de LaLiga de hoy, cada 30 s, para sumar los que se están jugando
  useEffect(() => {
    let vivo = true;
    const leer = () =>
      fetch(MARCADOR_LALIGA, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => vivo && setEventos(d.events ?? []))
        .catch(() => {});
    leer();
    const id = setInterval(leer, 30_000);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, []);
  const tabla = aplicarDirecto(filas, eventos);
  const enDirecto = tabla.some((f) => f.directo && !f.directo.acabado);

  const i = Math.max(0, tabla.findIndex((f) => f.equipo === EQUIPO_PROPIO));
  const desde = Math.max(0, Math.min(i - 2, tabla.length - 5));
  const visibles = completa ? tabla : tabla.slice(desde, desde + 5);

  return (
    <div className="tarjeta p-2">
      <div className="flex items-center gap-3 px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-texto-4">
        <span className="w-5 text-center">#</span>
        <span className="flex-1">
          {enDirecto ? (
            <span className="flex items-center gap-1.5 text-sevilla">
              <span className="size-1.5 rounded-full bg-sevilla" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
              En directo
            </span>
          ) : (
            `Jornada ${jornada}`
          )}
        </span>
        <span className="w-6 text-center">PJ</span>
        <span className="w-8 text-center">DG</span>
        <span className="w-7 text-right">Pts</span>
      </div>

      <ul>
        <AnimatePresence initial={false}>
          {visibles.map((f, n) => (
            <Fila key={f.equipo} f={f} indice={completa ? n : 0} />
          ))}
        </AnimatePresence>
      </ul>

      <AnimatePresence>
        {completa && (
          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-wrap gap-x-4 gap-y-1 px-4 pt-3 text-xs text-texto-3"
          >
            {LEYENDA.map((l) => (
              <li key={l.texto} className="flex items-center gap-1.5">
                <span className={`inline-block size-2 rounded-full ${l.color}`} />
                {l.texto}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setCompleta((c) => !c)}
        className="mt-2 w-full rounded-2xl bg-superficie-2 py-3 text-sm font-semibold transition-transform active:scale-[0.98]"
      >
        {completa ? "Ver menos" : "Ver tabla completa"}
      </button>
    </div>
  );
}
