"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Penalti from "@/components/descanso/Penalti";
import Portero from "@/components/descanso/Portero";
import Moneda from "@/components/ui/Moneda";
import { avisarCambioSaldo } from "@/lib/bilardines";
import {
  elegirJuegos,
  empezarRonda,
  getDescanso,
  JUEGOS,
  PUNTOS_POR_JUEGO,
  premioRonda,
  terminarRonda,
  type EstadoDescanso,
  type Juego,
  type ResultadoRonda,
} from "@/lib/descanso";
import { nombreCorto } from "@/lib/equipos";
import { useUsuario } from "@/lib/useUsuario";

// Modo de prueba en desarrollo (?probar): simula el descanso sin servidor
const quiereProbar = () =>
  process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).has("probar");

const ESTADO_PRUEBA: EstadoDescanso = {
  abierto: true,
  partido: {
    id: "prueba",
    local: "Sevilla FC",
    visitante: "Real Betis",
    golesLocal: 1,
    golesVisitante: 0,
    fecha: new Date().toISOString(),
  },
  yo: { rondas: 0, mejor: null, maximo: null, ganado: 0, tope: 7 },
};

type Fase =
  | { tipo: "sala" }
  | { tipo: "presentando"; ronda: string; juegos: Juego[]; indice: number; puntos: number[] }
  | { tipo: "jugando"; ronda: string; juegos: Juego[]; indice: number; puntos: number[] }
  | { tipo: "enviando" }
  | { tipo: "resultado"; resultado: ResultadoRonda };

export default function DescansoPage() {
  const usuario = useUsuario();
  const cargando = usuario === undefined;
  const [estado, setEstado] = useState<EstadoDescanso | null>(null);
  const [PRUEBA, setPrueba] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fase, setFase] = useState<Fase>({ tipo: "sala" });
  const rondaPrueba = useRef(0);

  const cargar = useCallback(async () => {
    if (quiereProbar()) {
      setPrueba(true);
      setEstado((e) => e ?? ESTADO_PRUEBA);
      return;
    }
    try {
      setEstado(await getDescanso());
    } catch {
      setError("No se ha podido conectar con El Descanso");
    }
  }, []);

  // Se mira cada 20 s si ya es (o sigue siendo) el descanso
  useEffect(() => {
    const t0 = setTimeout(cargar, 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") cargar();
    }, 20_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [cargar, usuario]);

  async function jugar() {
    setError(null);
    try {
      const { ronda, juegos } = PRUEBA
        ? { ronda: `prueba-${++rondaPrueba.current}`, juegos: elegirJuegos() }
        : await empezarRonda();
      setFase({ tipo: "presentando", ronda, juegos, indice: 0, puntos: [] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido empezar");
      cargar();
    }
  }

  // Presentación de cada minijuego antes de jugarlo
  useEffect(() => {
    if (fase.tipo !== "presentando") return;
    const t = setTimeout(() => setFase({ ...fase, tipo: "jugando" }), 1800);
    return () => clearTimeout(t);
  }, [fase]);

  const terminarJuego = useCallback(
    async (puntos: number) => {
      if (fase.tipo !== "jugando") return;
      const todos = [...fase.puntos, puntos];
      if (fase.indice + 1 < fase.juegos.length) {
        setFase({ ...fase, tipo: "presentando", indice: fase.indice + 1, puntos: todos });
        return;
      }
      const total = todos.reduce((a, b) => a + b, 0);
      setFase({ tipo: "enviando" });
      try {
        let resultado: ResultadoRonda;
        if (PRUEBA) {
          const maximo = fase.juegos.length * PUNTOS_POR_JUEGO;
          const premio = premioRonda(total, maximo);
          const ganado = estado?.yo?.ganado ?? 0;
          resultado = { puntos: total, maximo, premio, pagado: Math.max(0, premio - ganado) };
          setEstado((e) =>
            e?.yo
              ? {
                  ...e,
                  yo: {
                    ...e.yo,
                    rondas: e.yo.rondas + 1,
                    mejor: Math.max(e.yo.mejor ?? 0, total),
                    maximo,
                    ganado: Math.max(ganado, premio),
                  },
                }
              : e,
          );
        } else {
          resultado = await terminarRonda(fase.ronda, total);
          if (resultado.pagado > 0) avisarCambioSaldo();
          cargar();
        }
        setFase({ tipo: "resultado", resultado });
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se ha podido guardar la ronda");
        setFase({ tipo: "sala" });
      }
    },
    [fase, estado, cargar, PRUEBA],
  );

  const partido = estado?.partido;
  const yo = estado?.yo;

  // Mientras se juega, pantalla completa
  if (fase.tipo === "presentando" || fase.tipo === "jugando") {
    const juego = JUEGOS[fase.juegos[fase.indice]];
    return (
      <main className="fixed inset-0 z-[70] flex flex-col bg-fondo px-3 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),12px)]">
        <div className="flex items-center justify-between px-2">
          <p className="tiza text-xl opacity-70">
            Juego {fase.indice + 1} de {fase.juegos.length}
          </p>
          {fase.indice > 0 && (
            <p className="tiza text-xl font-bold">{fase.puntos.reduce((a, b) => a + b, 0)} pts</p>
          )}
        </div>
        <AnimatePresence mode="wait">
          {fase.tipo === "presentando" ? (
            <motion.div
              key={`intro-${fase.indice}`}
              className="flex flex-1 flex-col items-center justify-center gap-4 text-center"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.2 }}
            >
              <motion.span
                className="text-7xl"
                animate={{ rotate: [0, -12, 12, 0] }}
                transition={{ duration: 0.8, repeat: Infinity }}
              >
                {juego.emoji}
              </motion.span>
              <h2 className="tiza text-5xl font-bold">{juego.nombre}</h2>
              <p className="max-w-xs text-sm text-texto-2">{juego.instrucciones}</p>
            </motion.div>
          ) : (
            <motion.div
              key={`juego-${fase.indice}`}
              className="flex-1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {fase.juegos[fase.indice] === "penalti" && <Penalti onTerminar={terminarJuego} />}
              {fase.juegos[fase.indice] === "portero" && <Portero onTerminar={terminarJuego} />}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pt-6 pb-32">
      <div className="pizarra relative overflow-hidden rounded-[1.8rem] px-6 pt-5 pb-6 text-center">
        <p className="tiza text-lg opacity-70">Minijuegos del descanso</p>
        <h1 className="tiza text-5xl leading-tight font-bold">El Descanso ☕</h1>

        {partido && (
          <p className="mt-2 text-sm font-semibold">
            {nombreCorto(partido.local)}{" "}
            <span className="tiza text-2xl">
              {partido.golesLocal ?? "-"} - {partido.golesVisitante ?? "-"}
            </span>{" "}
            {nombreCorto(partido.visitante)}
          </p>
        )}

        {!estado && !error && <p className="tiza mt-6 text-2xl opacity-60">Mirando el partido…</p>}

        {estado && !estado.abierto && (
          <div className="mt-5 flex flex-col items-center gap-3">
            <p className="text-sm text-[#f3f1e8]/80">
              Se abre en el descanso de cada partido del Sevilla. Te avisamos en cuanto el árbitro pite: rondas de
              minijuegos, cuenta tu mejor ronda y ganas hasta {yo?.tope ?? 7} Bilardines.
            </p>
            <Link href="/" className="tiza mt-1 rounded-full border-2 border-[#f3f1e8]/60 px-5 py-1 text-xl">
              Volver al inicio
            </Link>
          </div>
        )}

        {estado?.abierto && (
          <div className="mt-5 flex flex-col items-center gap-4">
            {yo && (
              <div className="flex w-full justify-around rounded-2xl bg-black/20 py-3">
                <div>
                  <p className="tiza text-3xl font-bold">{yo.mejor ?? "–"}</p>
                  <p className="text-[11px] tracking-wider text-[#f3f1e8]/60 uppercase">Mejor ronda</p>
                </div>
                <div>
                  <p className="tiza flex items-center justify-center gap-1 text-3xl font-bold">
                    {yo.ganado}/{yo.tope} <Moneda tamano={22} />
                  </p>
                  <p className="text-[11px] tracking-wider text-[#f3f1e8]/60 uppercase">Ganados</p>
                </div>
              </div>
            )}

            {!cargando && !usuario && !PRUEBA ? (
              <Link
                href="/login?siguiente=/descanso"
                className="rounded-full bg-gradient-to-b from-amber-200 to-amber-500 px-8 py-3 text-lg font-black text-amber-950 shadow-lg"
              >
                Entra para jugar
              </Link>
            ) : (
              <motion.button
                type="button"
                onClick={jugar}
                disabled={fase.tipo === "enviando"}
                whileTap={{ scale: 0.94 }}
                animate={{ scale: [1, 1.04, 1] }}
                transition={{ duration: 1.6, repeat: Infinity }}
                className="rounded-full bg-gradient-to-b from-amber-200 to-amber-500 px-10 py-3.5 text-xl font-black tracking-wide text-amber-950 shadow-lg shadow-amber-500/30 disabled:opacity-60"
              >
                {yo?.rondas ? "Otra ronda" : "¡A jugar!"}
              </motion.button>
            )}
            <p className="text-xs text-[#f3f1e8]/60">
              Juega las rondas que quieras hasta que empiece la segunda parte: cuenta la mejor.
            </p>
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-2xl bg-sevilla/15 px-4 py-3 text-center text-sm text-red-200 ring-1 ring-sevilla/40">
          {error}
        </p>
      )}

      {/* Resultado de la ronda */}
      <AnimatePresence>
        {(fase.tipo === "resultado" || fase.tipo === "enviando") && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="pizarra w-full max-w-sm rounded-[1.8rem] px-6 py-6 text-center"
              initial={{ scale: 0.7 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
            >
              {fase.tipo === "enviando" ? (
                <p className="tiza text-3xl">Contando puntos…</p>
              ) : (
                <>
                  <p className="tiza text-xl opacity-70">Final de la ronda</p>
                  <p className="tiza text-6xl font-bold">
                    {fase.resultado.puntos}
                    <span className="text-3xl opacity-60">/{fase.resultado.maximo}</span>
                  </p>
                  {fase.resultado.pagado > 0 ? (
                    <motion.p
                      className="mt-3 flex items-center justify-center gap-2 text-2xl font-black text-amber-300"
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.3 }}
                    >
                      +{fase.resultado.pagado} <Moneda tamano={28} />
                    </motion.p>
                  ) : (
                    <p className="mt-3 text-sm text-[#f3f1e8]/75">
                      No mejora tu mejor ronda. ¡Inténtalo otra vez!
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setFase({ tipo: "sala" })}
                    className="tiza mt-5 rounded-full border-2 border-[#f3f1e8]/60 px-6 py-1 text-2xl"
                  >
                    Seguir
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
