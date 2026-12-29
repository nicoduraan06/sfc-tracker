"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import Escudo from "@/components/Escudo";
import { Comodin, ElegirGoleador, PreguntasRapidas } from "@/components/porra/ExtrasPorra";
import { revisarLogros } from "@/lib/avisoLogro";
import { nombreCompeticion, nombreCorto } from "@/lib/equipos";
import {
  cargarJugadores,
  cargarPreguntas,
  comodinGastado,
  maximo,
  type JugadorPorra,
  type Pregunta,
  type Respuestas,
} from "@/lib/porraExtra";
import { supabase } from "@/lib/supabase";

export type PartidoPorra = {
  id: string;
  rival: string;
  rival_escudo: string | null;
  fecha: string;
  competicion: string;
  es_local: boolean;
};

export type MiPorra = {
  partido_id: string;
  goles_local: number;
  goles_visitante: number;
  goleador_id: string | null;
  respuestas: Respuestas;
  comodin: boolean;
};

const mismas = (a: Respuestas, b: Respuestas) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);

const formatoDia = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Madrid",
});

const formatoHora = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

const MAX_GOLES = 15;

function cierraEn(ms: number) {
  const min = Math.floor(ms / 60000);
  if (min < 60) return `Cierra en ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `Cierra en ${horas} h ${min % 60} min`;
  const dias = Math.floor(horas / 24);
  return `Cierra en ${dias} ${dias === 1 ? "día" : "días"}`;
}

// Selector de goles con botones grandes, cómodo para el pulgar
export function Selector({
  valor,
  onCambio,
  etiqueta,
  max = MAX_GOLES,
}: {
  valor: number;
  onCambio: (v: number) => void;
  etiqueta: string;
  max?: number;
}) {
  const boton =
    "flex size-10 items-center justify-center rounded-full bg-superficie-2 text-xl font-bold text-texto-2 transition-transform active:scale-90 disabled:opacity-30";

  return (
    <div className="flex flex-col items-center gap-2" role="group" aria-label={etiqueta}>
      <button
        type="button"
        className={boton}
        onClick={() => onCambio(Math.min(max, valor + 1))}
        disabled={valor >= max}
        aria-label={`Sumar un gol (${etiqueta})`}
      >
        +
      </button>
      <span className="relative flex h-16 w-14 items-center justify-center overflow-hidden rounded-2xl bg-superficie-2 text-4xl font-black tabular-nums">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={valor}
            initial={{ y: -30, opacity: 0, scale: 0.6 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.6 }}
            transition={{ type: "spring", stiffness: 500, damping: 30 }}
          >
            {valor}
          </motion.span>
        </AnimatePresence>
      </span>
      <button
        type="button"
        className={boton}
        onClick={() => onCambio(Math.max(0, valor - 1))}
        disabled={valor <= 0}
        aria-label={`Restar un gol (${etiqueta})`}
      >
        −
      </button>
    </div>
  );
}

function mensajeError(texto: string) {
  if (texto.includes("comodin_usado")) return "Ya has usado el comodín en esta ronda.";
  if (texto.includes("goleador_no_valido")) return "Ese jugador ya no está en la plantilla.";
  return "No se pudo guardar.";
}

export function Equipo({ nombre, escudo }: { nombre: string; escudo?: string | null }) {
  return (
    <div className="flex w-20 flex-col items-center gap-2 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-white shadow-md ring-1 ring-black/5">
        <Escudo equipo={nombre} url={escudo} tamano={38} />
      </div>
      <span className="text-sm leading-tight font-bold">{nombreCorto(nombre)}</span>
    </div>
  );
}

export default function TarjetaPorra({
  partido,
  mia,
  usuarioId,
  ahora,
  onGuardada,
}: {
  partido: PartidoPorra;
  mia?: MiPorra;
  usuarioId: string;
  ahora: number | null;
  onGuardada: () => void;
}) {
  const [local, setLocal] = useState(mia?.goles_local ?? 0);
  const [visitante, setVisitante] = useState(mia?.goles_visitante ?? 0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recienGuardada, setRecienGuardada] = useState(false);
  const [goleador, setGoleador] = useState<string | null>(mia?.goleador_id ?? null);
  const [respuestas, setRespuestas] = useState<Respuestas>(mia?.respuestas ?? {});
  const [comodin, setComodin] = useState(mia?.comodin ?? false);
  const [jugadores, setJugadores] = useState<JugadorPorra[]>([]);
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [gastado, setGastado] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    Promise.all([cargarJugadores(), cargarPreguntas(partido.id), comodinGastado(usuarioId, partido.id)]).then(
      ([j, p, g]) => {
        if (cancelado) return;
        setJugadores(j);
        setPreguntas(p);
        setGastado(g);
      },
    );
    return () => {
      cancelado = true;
    };
  }, [partido.id, usuarioId]);

  const fecha = new Date(partido.fecha);
  const horaPorConfirmar = fecha.getUTCHours() === 0 && fecha.getUTCMinutes() === 0;
  const equipoLocal = partido.es_local ? "Sevilla FC" : partido.rival;
  const equipoVisitante = partido.es_local ? partido.rival : "Sevilla FC";

  const cambiada =
    !mia ||
    mia.goles_local !== local ||
    mia.goles_visitante !== visitante ||
    (mia.goleador_id ?? null) !== goleador ||
    !mismas(mia.respuestas ?? {}, respuestas) ||
    mia.comodin !== comodin;
  const extras = { goleador_id: goleador, respuestas, comodin };
  const golesSevilla = partido.es_local ? local : visitante;
  const golesRival = partido.es_local ? visitante : local;
  const lectura =
    golesSevilla > golesRival ? "Gana el Sevilla" : golesSevilla < golesRival ? "Pierde el Sevilla" : "Empate";

  async function guardar() {
    setGuardando(true);
    setError(null);
    let fallo: string | null = null;

    if (mia) {
      // Si la porra ya está cerrada, las reglas de Supabase no dejan modificar
      // ninguna fila y la respuesta llega vacía
      const { data, error } = await supabase
        .from("porras")
        .update({ goles_local: local, goles_visitante: visitante, ...extras })
        .eq("usuario_id", usuarioId)
        .eq("partido_id", partido.id)
        .select();
      if (error) fallo = mensajeError(error.message);
      else if (!data?.length) fallo = "La porra de este partido ya está cerrada.";
    } else {
      const { error } = await supabase.from("porras").insert({
        usuario_id: usuarioId,
        partido_id: partido.id,
        goles_local: local,
        goles_visitante: visitante,
        ...extras,
      });
      if (error) {
        fallo = error.code === "42501" ? "La porra de este partido ya está cerrada." : mensajeError(error.message);
      }
    }

    setGuardando(false);
    if (fallo) {
      setError(fallo);
      return;
    }
    setRecienGuardada(true);
    setTimeout(() => setRecienGuardada(false), 2200);
    onGuardada();
    revisarLogros();
  }

  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ease: [0.22, 1, 0.36, 1], duration: 0.5 }}
      className={`tarjeta relative overflow-hidden p-5 ${mia ? "ring-2 ring-emerald-500/40" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-sevilla/10 px-3 py-1 text-xs font-bold text-acento">
          {nombreCompeticion(partido.competicion)}
        </span>
        {mia ? (
          <span className="flex items-center gap-1 text-xs font-bold text-exito">
            <span className="flex size-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white">
              ✓
            </span>
            Porra hecha
          </span>
        ) : (
          ahora !== null && (
            <span className="text-xs font-semibold text-texto-3">
              {cierraEn(fecha.getTime() - ahora)}
            </span>
          )
        )}
      </div>

      <p className="mt-2 text-sm text-texto-3 first-letter:uppercase">
        {formatoDia.format(fecha)}
        {horaPorConfirmar ? " · hora por confirmar" : ` · ${formatoHora.format(fecha)}`}
      </p>

      <div className="mt-5 flex items-center justify-between">
        <Equipo nombre={equipoLocal} escudo={partido.es_local ? null : partido.rival_escudo} />
        <Selector valor={local} onCambio={setLocal} etiqueta={`goles de ${nombreCorto(equipoLocal)}`} />
        <span className="text-2xl font-black text-texto-4">:</span>
        <Selector
          valor={visitante}
          onCambio={setVisitante}
          etiqueta={`goles de ${nombreCorto(equipoVisitante)}`}
        />
        <Equipo nombre={equipoVisitante} escudo={partido.es_local ? partido.rival_escudo : null} />
      </div>

      <p className="mt-4 text-center text-sm font-semibold text-texto-2">{lectura}</p>

      <div className="mt-5 flex flex-col gap-5 border-t border-black/5 pt-5 dark:border-white/10">
        {jugadores.length > 0 && (
          <ElegirGoleador jugadores={jugadores} valor={goleador} onCambio={setGoleador} />
        )}
        <PreguntasRapidas
          preguntas={preguntas}
          rival={partido.rival}
          valor={respuestas}
          onCambio={setRespuestas}
        />
        <Comodin activo={comodin} gastadoContra={comodin ? null : gastado} onCambio={setComodin} />
        <p className="text-center text-xs text-texto-3">
          Si lo aciertas todo:{" "}
          <span className="font-black text-texto">
            {maximo(goleador !== null, Object.keys(respuestas).length, comodin)} puntos
          </span>
        </p>
      </div>

      {error && <p className="mt-3 text-center text-sm text-acento">{error}</p>}

      <button
        type="button"
        onClick={guardar}
        disabled={guardando || !cambiada}
        className={`relative mt-4 w-full overflow-hidden rounded-full py-3.5 text-sm font-bold transition-all active:scale-[0.97] ${
          recienGuardada
            ? "bg-emerald-500 text-white"
            : cambiada
              ? "bg-gradient-to-b from-[#ef1b2a] to-sevilla text-white shadow-lg shadow-sevilla/30"
              : "bg-superficie-2 text-texto-3"
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={recienGuardada ? "ok" : guardando ? "g" : cambiada ? (mia ? "a" : "n") : "s"}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="block"
          >
            {recienGuardada
              ? "¡Guardada! ✓"
              : guardando
                ? "Guardando…"
                : cambiada
                  ? mia
                    ? "Actualizar porra"
                    : "Guardar porra"
                  : "Guardada · cámbiala hasta el inicio"}
          </motion.span>
        </AnimatePresence>
      </button>
    </motion.section>
  );
}
