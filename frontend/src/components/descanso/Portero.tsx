"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Estadio, Intentos, Rotulo } from "@/components/descanso/Comun";

// Minijuego del portero: ahora el portero eres tú. 5 penaltis, cada uno más
// rápido. Cuando el rival chuta, toca la parte de la portería (izquierda,
// centro o derecha) a la que va el balón antes de que llegue. Si te tiras
// antes de que chute, te lo pone al otro lado. 20 puntos por parada.

const TIROS = 5;
const PUNTOS_PARADA = 20;
const duracion = (n: number) => 1150 - 110 * n; // ms que tarda el balón

type Lado = -1 | 0 | 1;
type Fase = "carrera" | "volando" | "fin";

const nuevoDestino = () => ({ lado: (Math.floor(Math.random() * 3) - 1) as Lado, alto: Math.random() < 0.45 });

export default function Portero({ onTerminar }: { onTerminar: (puntos: number) => void }) {
  const porteria = useRef<HTMLDivElement>(null);
  const [paradas, setParadas] = useState<boolean[]>([]);
  const [fase, setFase] = useState<Fase>("carrera");
  const [destino, setDestino] = useState<{ lado: Lado; alto: boolean }>(nuevoDestino);
  const [salto, setSalto] = useState<Lado | null>(null);
  const [anticipado, setAnticipado] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [ayuda, setAyuda] = useState(true);
  const n = paradas.length;
  // Para decidir al llegar el balón sin reiniciar su cuenta atrás al tocar
  const jugada = useRef({ salto, lado: destino.lado });
  useEffect(() => {
    jugada.current = { salto, lado: destino.lado };
  }, [salto, destino.lado]);
  const terminado = n >= TIROS;

  // Cada tiro: carrera del rival (tiempo al azar para que no se pueda contar)
  // y disparo
  useEffect(() => {
    if (terminado) return;
    const t = setTimeout(() => setFase("volando"), 900 + Math.random() * 900);
    return () => clearTimeout(t);
  }, [n, terminado]);

  // Llega el balón: ¿parada o gol?
  useEffect(() => {
    if (fase !== "volando") return;
    const t = setTimeout(() => {
      const { salto, lado } = jugada.current;
      const para = salto !== null && salto === lado;
      setFase("fin");
      setMensaje(para ? "¡PARADÓN!" : salto === null ? "¡Ni te has movido!" : "Gol…");
      setTimeout(() => {
        setMensaje(null);
        setParadas((p) => [...p, para]);
        // Siguiente tiro
        setDestino(nuevoDestino());
        setSalto(null);
        setAnticipado(false);
        setFase("carrera");
      }, 1100);
    }, duracion(n));
    return () => clearTimeout(t);
  }, [fase, n]);

  useEffect(() => {
    if (!terminado) return;
    const t = setTimeout(() => onTerminar(paradas.filter(Boolean).length * PUNTOS_PARADA), 700);
    return () => clearTimeout(t);
  }, [terminado, paradas, onTerminar]);

  function tocar(e: React.PointerEvent) {
    if (salto !== null || fase === "fin" || terminado || !porteria.current) return;
    setAyuda(false);
    const r = porteria.current.getBoundingClientRect();
    const tercio = (e.clientX - r.left) / r.width;
    const lado: Lado = tercio < 1 / 3 ? -1 : tercio > 2 / 3 ? 1 : 0;
    setSalto(lado);
    // Tirarse antes del disparo: el rival lo ve y chuta a otro sitio
    if (fase === "carrera") {
      setAnticipado(true);
      const otros = ([-1, 0, 1] as Lado[]).filter((l) => l !== lado);
      setDestino((d) => ({ ...d, lado: otros[Math.floor(Math.random() * 2)] }));
    }
  }

  // Posición final del balón dentro de la portería (en % de su tamaño)
  const bx = 50 + destino.lado * 34;
  const by = destino.alto ? 30 : 72;
  const vuela = fase !== "carrera";
  const parado = fase === "fin" && salto === destino.lado;

  return (
    <div className="flex h-full flex-col">
      <Intentos total={TIROS} hechos={paradas} />

      <div
        onPointerDown={tocar}
        className="relative flex-1 touch-none overflow-hidden rounded-[1.6rem] select-none"
      >
        <Estadio horizonte={34} />

        {/* Rival: coge carrerilla y chuta */}
        <motion.div
          key={`rival-${n}`}
          className="absolute top-[18%] left-1/2 flex w-12 -translate-x-1/2 flex-col items-center"
          initial={{ y: -30, scale: 0.8 }}
          animate={vuela ? { y: 6, scale: 1, rotate: [0, -14, 0] } : { y: 0, scale: 0.95 }}
          transition={{ duration: vuela ? 0.3 : 0.9, ease: "easeOut" }}
        >
          <div className="size-5 rounded-full bg-[#c98c62] ring-2 ring-black/20" />
          <div className="mt-0.5 h-9 w-10 rounded-t-lg rounded-b-md bg-gradient-to-b from-sky-400 to-sky-700 ring-2 ring-black/20" />
          <div className="flex gap-1.5">
            <div className="h-4 w-2 rounded-b bg-white" />
            <div className="h-4 w-2 rounded-b bg-white" />
          </div>
        </motion.div>

        {/* Tu portería, vista desde dentro: postes a los lados y larguero */}
        <div
          ref={porteria}
          className="absolute inset-x-2 bottom-4 top-[30%] rounded-t-md border-x-[7px] border-t-[7px] border-white shadow-[0_0_18px_#fff5]"
        >
          {/* Zonas para tocar */}
          <div className="absolute inset-0 grid grid-cols-3">
            {[-1, 0, 1].map((l) => (
              <div
                key={l}
                className={`border-white/10 transition-colors ${l === 0 ? "border-x-2 border-dashed" : ""} ${
                  salto === l ? "bg-white/10" : ""
                }`}
              />
            ))}
          </div>

          {/* Balón */}
          <motion.div
            key={`balon-${n}`}
            className="absolute z-[5] -mt-8 -ml-8 flex size-16 items-center justify-center text-[3.6rem] leading-none drop-shadow-[0_8px_8px_rgba(0,0,0,0.5)]"
            initial={{ left: "50%", top: "-4%", scale: 0.25, rotate: 0 }}
            animate={
              vuela
                ? {
                    left: parado ? `${50 + destino.lado * 22}%` : `${bx}%`,
                    top: parado ? `${by + 6}%` : `${by}%`,
                    scale: parado ? 1.05 : 1.25,
                    rotate: 720,
                  }
                : { left: "50%", top: "-4%", scale: 0.25 }
            }
            transition={{
              duration: duracion(n) / 1000,
              // Al principio casi recto: el lado se descubre a mitad de camino
              left: { duration: duracion(n) / 1000, ease: [0.55, 0, 0.9, 0.6] },
              top: { duration: duracion(n) / 1000, ease: "easeIn" },
              scale: { duration: duracion(n) / 1000, ease: "easeIn" },
            }}
          >
            ⚽
          </motion.div>

          {/* Tus guantes */}
          <motion.div
            className="absolute bottom-[18%] left-1/2 z-[6] flex -translate-x-1/2 gap-6 text-5xl"
            animate={
              salto === null
                ? { x: [-6, 6], y: 0, rotate: 0 }
                : { x: `${salto * 95}%`, y: -40, rotate: salto * 35 }
            }
            transition={
              salto === null
                ? { duration: 0.6, repeat: Infinity, repeatType: "mirror" }
                : { type: "spring", stiffness: 500, damping: 22 }
            }
          >
            <span>🧤</span>
            <span className="-scale-x-100">🧤</span>
          </motion.div>
        </div>

        {/* Ayuda */}
        <AnimatePresence>
          {ayuda && !terminado && (
            <motion.p
              className="pointer-events-none absolute inset-x-6 top-[44%] z-10 rounded-2xl bg-black/55 px-4 py-2.5 text-center text-sm font-semibold text-white"
              exit={{ opacity: 0 }}
            >
              Cuando chute, toca el lado al que va el balón. ¡No te tires antes!
            </motion.p>
          )}
        </AnimatePresence>
        {anticipado && fase !== "fin" && (
          <p className="pointer-events-none absolute inset-x-0 top-[24%] z-10 text-center text-lg font-black text-amber-300 drop-shadow">
            ¡Te has tirado antes!
          </p>
        )}

        <Rotulo texto={mensaje} bueno={mensaje === "¡PARADÓN!"} id={n} />
      </div>
    </div>
  );
}
