"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Balon, Estadio, Intentos, Papelillos, Rotulo, vibrar } from "@/components/descanso/Comun";

// Minijuego del larguero: 5 tiros. Una aguja sube y baja por la barra de la
// derecha; toca para chutar y el balón va a esa altura. Hay que darle al
// larguero: justo en él son 20 puntos y menos cuanto más lejos. Cada tiro la
// aguja va más rápida.

const TIROS = 5;
const MAXIMO = 1.25; // la barra llega un poco por encima del larguero (1)
const MARGEN = 0.13; // más lejos de esto, 0 puntos

const velocidad = (n: number) => 0.85 + 0.3 * n; // recorridos de la barra por segundo

type Tiro = { altura: number; lado: number; puntos: number };

const puntosDe = (altura: number) => Math.max(0, Math.round(20 * (1 - Math.abs(altura - 1) / MARGEN)));

function textoDe(t: Tiro) {
  if (t.puntos >= 17) return "¡LARGUERO!";
  if (t.puntos > 0) return t.altura > 1 ? "¡Rozando por arriba!" : "¡Rozando por abajo!";
  return t.altura > 1 ? "Por encima…" : "Gol… pero no vale";
}

export default function Larguero({ onTerminar }: { onTerminar: (puntos: number) => void }) {
  const aguja = useRef<HTMLDivElement>(null);
  const valor = useRef(0);
  const [tiros, setTiros] = useState<Tiro[]>([]);
  const [vuelo, setVuelo] = useState<Tiro | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [lado, setLado] = useState(0);
  const n = tiros.length;
  const terminado = n >= TIROS;

  // La aguja sube y baja sin parar mientras no se ha chutado
  useEffect(() => {
    if (vuelo || terminado) return;
    let id = 0;
    const t0 = performance.now();
    const fase0 = Math.random();
    const paso = (ahora: number) => {
      const recorrido = (((ahora - t0) / 1000) * velocidad(n) + fase0) % 2;
      const v = (recorrido < 1 ? recorrido : 2 - recorrido) * MAXIMO;
      valor.current = v;
      if (aguja.current) aguja.current.style.bottom = `${(v / MAXIMO) * 100}%`;
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [vuelo, terminado, n]);

  useEffect(() => {
    if (!terminado) return;
    const t = setTimeout(() => onTerminar(Math.min(100, tiros.reduce((a, t) => a + t.puntos, 0))), 700);
    return () => clearTimeout(t);
  }, [terminado, tiros, onTerminar]);

  function chutar() {
    if (vuelo || terminado) return;
    const altura = valor.current;
    const tiro = { altura, lado, puntos: puntosDe(altura) };
    setVuelo(tiro);
    setTimeout(() => {
      setMensaje(textoDe(tiro));
      if (tiro.puntos > 0) vibrar(tiro.puntos >= 17 ? [60, 30, 60] : 30);
    }, 450);
    setTimeout(() => {
      setMensaje(null);
      setVuelo(null);
      setTiros((t) => [...t, tiro]);
      // El siguiente, desde otro sitio de la portería
      setLado((Math.random() - 0.5) * 1.1);
    }, 1700);
  }

  // Dónde acaba el balón (en % de la portería): si da en el larguero, rebota
  const destinoX = 50 + (vuelo?.lado ?? lado) * 50;
  const golpea = vuelo && vuelo.puntos >= 17;

  return (
    <div className="flex h-full flex-col">
      <Intentos total={TIROS} hechos={tiros.map((t) => t.puntos >= 10)} />

      <div
        onPointerDown={chutar}
        className="relative flex-1 touch-none overflow-hidden rounded-[1.6rem] select-none"
      >
        <Estadio horizonte={34} />

        {/* Portería: el larguero brilla */}
        <div className="absolute top-[22%] left-[6%] aspect-[3/1] w-[74%]">
          <div className="absolute inset-0 rounded-t-sm border-x-[5px] border-white shadow-[0_0_14px_#fff5]" />
          <motion.div
            className="absolute inset-x-0 top-0 h-[6px] -translate-y-full rounded-full bg-white"
            animate={
              golpea
                ? { backgroundColor: ["#ffffff", "#fbbf24", "#ffffff"], boxShadow: "0 0 24px #fbbf24" }
                : { boxShadow: "0 0 14px #ffffff80" }
            }
            transition={{ duration: 0.6, delay: 0.42 }}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: "#ffffff0d",
              backgroundImage:
                "repeating-linear-gradient(90deg, #ffffff30 0 1px, transparent 1px 12px), repeating-linear-gradient(0deg, #ffffff30 0 1px, transparent 1px 12px)",
            }}
          />

          {/* Balón */}
          <motion.div
            key={`balon-${n}`}
            className="absolute z-[5] -mt-6 -ml-6 size-12 drop-shadow-[0_6px_6px_rgba(0,0,0,0.45)]"
            initial={{ left: "50%", top: "330%", scale: 1.6, rotate: 0 }}
            animate={
              vuelo
                ? golpea
                  ? {
                      left: [`50%`, `${destinoX}%`, `${destinoX + 8}%`],
                      top: ["330%", "0%", "140%"],
                      scale: [1.6, 0.6, 0.9],
                      rotate: 720,
                    }
                  : {
                      left: `${destinoX}%`,
                      top: `${100 - vuelo.altura * 100}%`,
                      scale: 0.55,
                      rotate: 540,
                    }
                : { left: "50%", top: "330%", scale: 1.6 }
            }
            transition={
              vuelo
                ? golpea
                  ? { duration: 1, times: [0, 0.45, 1], ease: "easeOut" }
                  : { duration: 0.45, ease: [0.2, 0.7, 0.3, 1] }
                : { duration: 0.3 }
            }
          >
            <Balon />
          </motion.div>

          {/* Dónde va a chutar */}
          {!vuelo && !terminado && (
            <motion.div
              className="absolute bottom-0 h-1 w-6 -translate-x-1/2 rounded-full bg-amber-300"
              style={{ left: `${destinoX}%` }}
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1, repeat: Infinity }}
            />
          )}
        </div>

        {/* Barra de altura con la aguja */}
        <div className="absolute top-[12%] right-[4%] bottom-[38%] w-7 rounded-full bg-black/40 ring-1 ring-white/15">
          {/* Zona del larguero */}
          <div
            className="absolute inset-x-0 bg-emerald-400/70"
            style={{
              bottom: `${((1 - MARGEN / 2) / MAXIMO) * 100}%`,
              height: `${(MARGEN / MAXIMO) * 100}%`,
            }}
          />
          <div
            className="absolute inset-x-0 h-[3px] bg-white"
            style={{ bottom: `${(1 / MAXIMO) * 100}%` }}
          />
          <div
            ref={aguja}
            className="absolute -inset-x-1.5 h-2 translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_10px_#fbbf24]"
          />
        </div>

        {n === 0 && !vuelo && (
          <p className="pointer-events-none absolute inset-x-6 bottom-[8%] rounded-2xl bg-black/55 px-4 py-2.5 text-center text-sm font-semibold text-white">
            Toca cuando la aguja esté en la raya verde para darle al larguero.
          </p>
        )}

        {/* Puntos de cada tiro, para saber cuánto has afinado */}
        {mensaje && vuelo && vuelo.puntos > 0 && (
          <motion.p
            className="pointer-events-none absolute inset-x-0 top-[58%] z-10 text-center text-2xl font-black text-amber-300 drop-shadow-[0_3px_6px_rgba(0,0,0,0.6)]"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
          >
            +{vuelo.puntos}
          </motion.p>
        )}
        <Papelillos activo={Boolean(mensaje && golpea)} id={n} />
        <Rotulo texto={mensaje} bueno={(vuelo?.puntos ?? 0) >= 10} id={n} />
      </div>
    </div>
  );
}
