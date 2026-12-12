"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Balon, Estadio, vibrar } from "@/components/descanso/Comun";

// Minijuego de los toques: 30 segundos para dar todos los toques que puedas
// sin que el balón toque el suelo. Se toca el balón: si le das por un lado, sale
// hacia el otro. Cada vez cae más rápido. Si cae, vuelve a salir arriba (se
// pierde tiempo). 4 puntos por toque (25 toques = 100).

const SEGUNDOS = 30;
const PUNTOS_TOQUE = 4;
const RADIO = 34;
const ANIMOS = ["¡Qué arte!", "¡Vaya control!", "¡Imparable!"];

type Bola = { x: number; y: number; vx: number; vy: number; giro: number; cayendo: boolean };

export default function Toques({ onTerminar }: { onTerminar: (puntos: number) => void }) {
  const escena = useRef<HTMLDivElement>(null);
  const balon = useRef<HTMLDivElement>(null);
  const bola = useRef<Bola>({ x: 0, y: 0, vx: 0, vy: 0, giro: 0, cayendo: false });
  const inicio = useRef<number | null>(null);
  const ultimoToque = useRef(0);
  const [toques, setToques] = useState(0);
  const [quedan, setQuedan] = useState(SEGUNDOS);
  const [caidas, setCaidas] = useState(0);
  const [empezado, setEmpezado] = useState(false);
  const [fin, setFin] = useState(false);
  const [golpe, setGolpe] = useState<{ x: number; y: number } | null>(null);
  const cuenta = useRef(0);

  // Bucle de física: gravedad, rebote en los lados y suelo
  useEffect(() => {
    const el = escena.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    bola.current = { x: width / 2, y: height * 0.35, vx: 0, vy: 0, giro: 0, cayendo: false };
    let anterior = performance.now();
    let id = 0;

    const paso = (ahora: number) => {
      const dt = Math.min(0.033, (ahora - anterior) / 1000);
      anterior = ahora;
      const b = bola.current;
      const suelo = height - 28 - RADIO;

      if (inicio.current !== null && !b.cayendo) {
        const t = (ahora - inicio.current) / 1000;
        // Más gravedad con el tiempo
        const g = height * (2.2 + 1.4 * (t / SEGUNDOS));
        b.vy += g * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.giro += b.vx * dt * 2;
        if (b.x < RADIO) {
          b.x = RADIO;
          b.vx = Math.abs(b.vx) * 0.8;
        } else if (b.x > width - RADIO) {
          b.x = width - RADIO;
          b.vx = -Math.abs(b.vx) * 0.8;
        }
        if (b.y < RADIO) {
          b.y = RADIO;
          b.vy = Math.abs(b.vy) * 0.4;
        }
        if (b.y >= suelo) {
          // Al suelo: se pierde el balón un momento y vuelve a salir arriba
          b.y = suelo;
          b.cayendo = true;
          setCaidas((c) => c + 1);
          setTimeout(() => {
            bola.current = { x: width / 2, y: height * 0.3, vx: 0, vy: 0, giro: 0, cayendo: false };
          }, 900);
        }
      }
      if (balon.current) {
        balon.current.style.transform = `translate(${b.x - RADIO}px, ${b.y - RADIO}px) rotate(${b.giro}deg)`;
        balon.current.style.opacity = b.cayendo ? "0.35" : "1";
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, []);

  // Reloj
  useEffect(() => {
    if (!empezado || fin) return;
    const t = setInterval(() => {
      const pasados = (performance.now() - (inicio.current ?? performance.now())) / 1000;
      const resto = Math.max(0, SEGUNDOS - pasados);
      setQuedan(resto);
      if (resto <= 0) {
        setFin(true);
        inicio.current = null;
      }
    }, 100);
    return () => clearInterval(t);
  }, [empezado, fin]);

  useEffect(() => {
    if (!fin) return;
    const t = setTimeout(() => onTerminar(Math.min(100, cuenta.current * PUNTOS_TOQUE)), 1400);
    return () => clearTimeout(t);
  }, [fin, onTerminar]);

  function tocar(e: React.PointerEvent) {
    if (fin || !escena.current) return;
    const r = escena.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const b = bola.current;
    if (b.cayendo) return;
    // Un poco de margen alrededor del balón: con el dedo no se afina tanto
    if (Math.hypot(x - b.x, y - b.y) > RADIO * 1.7) return;
    const ahora = performance.now();
    if (ahora - ultimoToque.current < 120) return;
    ultimoToque.current = ahora;
    if (inicio.current === null) {
      inicio.current = ahora;
      setEmpezado(true);
    }
    b.vy = -r.height * 1.25;
    b.vx = ((b.x - x) / RADIO) * r.width * 0.9 + (Math.random() - 0.5) * 60;
    cuenta.current += 1;
    vibrar(12);
    setGolpe({ x: b.x, y: b.y });
    setToques(cuenta.current);
  }

  return (
    <div className="flex h-full flex-col">
      {/* Tiempo */}
      <div className="flex items-center gap-3 px-2 py-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-3">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ${quedan < 8 ? "bg-sevilla" : "bg-emerald-500"}`}
            style={{ width: `${(quedan / SEGUNDOS) * 100}%` }}
          />
        </div>
        <span className="w-8 text-right text-sm font-bold tabular-nums">{Math.ceil(quedan)}s</span>
      </div>

      <div
        ref={escena}
        onPointerDown={tocar}
        className="relative flex-1 touch-none overflow-hidden rounded-[1.6rem] select-none"
      >
        <Estadio horizonte={70} />

        {/* Contador */}
        <div className="pointer-events-none absolute inset-x-0 top-[12%] text-center">
          <motion.p
            key={toques}
            className="text-7xl font-black tabular-nums text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
            initial={{ scale: 1.4 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 18 }}
          >
            {toques}
          </motion.p>
          <p className="text-xs font-semibold tracking-widest text-white/60 uppercase">toques</p>
          {caidas > 0 && <p className="mt-1 text-xs text-white/50">Al suelo: {caidas}</p>}
        </div>

        {/* Onda de cada toque */}
        {golpe && (
          <motion.span
            key={`onda-${toques}`}
            className="pointer-events-none absolute rounded-full border-4 border-white/70"
            style={{ left: golpe.x - RADIO, top: golpe.y - RADIO, width: RADIO * 2, height: RADIO * 2 }}
            initial={{ scale: 0.9, opacity: 0.9 }}
            animate={{ scale: 2, opacity: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          />
        )}

        {/* Ánimos cada 10 toques */}
        {toques >= 10 && !fin && (
          <motion.p
            key={`animo-${Math.floor(toques / 10)}`}
            className="pointer-events-none absolute inset-x-0 top-[34%] text-center text-3xl font-black text-amber-300 drop-shadow-[0_3px_8px_rgba(0,0,0,0.6)]"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: [0.4, 1.1, 1, 1], opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.3, times: [0, 0.2, 0.75, 1] }}
          >
            {ANIMOS[Math.min(ANIMOS.length, Math.floor(toques / 10)) - 1]}
          </motion.p>
        )}

        {/* Balón */}
        <div
          ref={balon}
          className="pointer-events-none absolute top-0 left-0 drop-shadow-[0_8px_6px_rgba(0,0,0,0.4)]"
          style={{ width: RADIO * 2, height: RADIO * 2 }}
        >
          <Balon />
        </div>

        <AnimatePresence>
          {!empezado && (
            <motion.p
              className="pointer-events-none absolute inset-x-8 top-[58%] rounded-2xl bg-black/55 px-4 py-2.5 text-center text-sm font-semibold text-white"
              exit={{ opacity: 0 }}
            >
              Toca el balón para darle. Si le das por un lado, sale hacia el otro.
            </motion.p>
          )}
          {fin && (
            <motion.p
              className="pointer-events-none absolute inset-x-0 top-[45%] text-center text-5xl font-black text-white drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]"
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 14 }}
            >
              ¡Tiempo!
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
