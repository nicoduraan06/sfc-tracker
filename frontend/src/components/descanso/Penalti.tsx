"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

// Minijuego del penalti: 5 tiros. Se desliza desde el balón hacia la portería:
// la dirección marca el lado y lo largo del gesto, la altura. El portero se
// tira a un lado y cada vez acierta más. 20 puntos por gol (máximo 100).

const TIROS = 5;
const PUNTOS_GOL = 20;

type Resultado = "gol" | "parada" | "fuera" | "palo";
type Tiro = {
  // Destino en la portería: u de -1 (palo izquierdo) a 1 (derecho), v de 0
  // (suelo) a 1 (larguero). Fuera de esos márgenes, el balón se va fuera.
  u: number;
  v: number;
  portero: number; // hacia dónde se tira (u)
  resultado: Resultado;
};

const TEXTO: Record<Resultado, string> = {
  gol: "¡GOOOL!",
  parada: "¡PARADÓN!",
  fuera: "¡Fuera!",
  palo: "¡Al palo!",
};

function decidir(u: number, v: number, n: number): Tiro {
  // El portero acierta el lado cada vez más (30 % el primero, 62 % el quinto)
  const ladoTiro = u < -0.33 ? -1 : u > 0.33 ? 1 : 0;
  const acierta = Math.random() < 0.3 + 0.08 * n;
  const otros = [-1, 0, 1].filter((l) => l !== ladoTiro);
  const lado = acierta ? ladoTiro : otros[Math.floor(Math.random() * otros.length)];
  const portero = lado * 0.6;

  let resultado: Resultado;
  const au = Math.abs(u);
  if ((au > 0.95 && au < 1.06 && v < 1.06) || (v > 0.95 && v < 1.06 && au < 1.06)) resultado = "palo";
  else if (au >= 1.06 || v >= 1.06) resultado = "fuera";
  else {
    // Alcance del portero: en el centro llega a todo lo que va a su altura; al
    // tirarse, cubre su lado salvo la escuadra
    const alcanza =
      lado === 0 ? Math.abs(u) < 0.32 : Math.abs(u - portero) < 0.42 && !(au > 0.72 && v > 0.72);
    resultado = alcanza ? "parada" : "gol";
  }
  return { u, v, portero, resultado };
}

export default function Penalti({ onTerminar }: { onTerminar: (puntos: number) => void }) {
  const escena = useRef<HTMLDivElement>(null);
  const porteria = useRef<HTMLDivElement>(null);
  const balon = useRef<HTMLDivElement>(null);
  const inicio = useRef<{ x: number; y: number } | null>(null);
  const [tiros, setTiros] = useState<Tiro[]>([]);
  const [enVuelo, setEnVuelo] = useState<{ tiro: Tiro; x: number; y: number; ancho: number } | null>(null);
  const [mensaje, setMensaje] = useState<Resultado | null>(null);
  const [ayuda, setAyuda] = useState(true);
  const terminado = tiros.length >= TIROS;

  useEffect(() => {
    if (!terminado || enVuelo) return;
    const t = setTimeout(
      () => onTerminar(tiros.filter((x) => x.resultado === "gol").length * PUNTOS_GOL),
      900,
    );
    return () => clearTimeout(t);
  }, [terminado, enVuelo, tiros, onTerminar]);

  function empezar(e: React.PointerEvent) {
    if (enVuelo || terminado) return;
    inicio.current = { x: e.clientX, y: e.clientY };
  }

  function soltar(e: React.PointerEvent) {
    const desde = inicio.current;
    inicio.current = null;
    if (!desde || enVuelo || terminado || !escena.current || !porteria.current || !balon.current) return;
    const dx = e.clientX - desde.x;
    const dy = e.clientY - desde.y;
    if (dy > -25) return; // no es un chut hacia arriba
    setAyuda(false);

    const alto = escena.current.getBoundingClientRect().height;
    const largo = Math.hypot(dx, dy) / alto;
    const u = (dx / -dy) * 1.5;
    const v = Math.max(0.04, (largo - 0.12) / 0.45);
    const tiro = decidir(u, v, tiros.length);

    // Destino en píxeles respecto al balón (si se para, se queda en el portero)
    const p = porteria.current.getBoundingClientRect();
    const b = balon.current.getBoundingClientRect();
    const uFinal = tiro.resultado === "parada" ? (tiro.u + tiro.portero) / 2 : tiro.u;
    const vFinal = tiro.resultado === "parada" ? Math.min(tiro.v, 0.7) : tiro.v;
    const x = p.left + p.width / 2 + (uFinal * p.width) / 2 - (b.left + b.width / 2);
    const y = p.bottom - vFinal * p.height - (b.top + b.height / 2);
    setEnVuelo({ tiro, x, y, ancho: p.width });

    setTimeout(() => setMensaje(tiro.resultado), 420);
    setTimeout(() => {
      setTiros((t) => [...t, tiro]);
      setMensaje(null);
      setEnVuelo(null);
    }, 1700);
  }

  const portero = enVuelo?.tiro.portero ?? 0;
  const tirandose = enVuelo ? Math.sign(portero) : 0;

  return (
    <div className="flex h-full flex-col">
      {/* Marcador de tiros */}
      <div className="flex justify-center gap-2 py-3">
        {Array.from({ length: TIROS }, (_, i) => {
          const t = tiros[i];
          return (
            <motion.span
              key={i}
              animate={t ? { scale: [1.5, 1] } : {}}
              className={`flex size-7 items-center justify-center rounded-full text-sm font-black ring-2 ${
                !t
                  ? "bg-white/5 ring-white/15"
                  : t.resultado === "gol"
                    ? "bg-emerald-500 text-white ring-emerald-300"
                    : "bg-sevilla text-white ring-red-300"
              }`}
            >
              {t ? (t.resultado === "gol" ? "✓" : "✕") : ""}
            </motion.span>
          );
        })}
      </div>

      {/* Campo */}
      <div
        ref={escena}
        onPointerDown={empezar}
        onPointerUp={soltar}
        onPointerCancel={() => (inicio.current = null)}
        className="relative flex-1 touch-none overflow-hidden rounded-[1.6rem] select-none"
        style={{
          background:
            "linear-gradient(180deg, #0b1220 0%, #16233a 30%, #1f6b35 30.2%, #2a8a45 60%, #23773b 100%)",
        }}
      >
        {/* Franjas del césped */}
        <div
          aria-hidden
          className="absolute inset-x-0 top-[30%] bottom-0 opacity-25"
          style={{ backgroundImage: "repeating-linear-gradient(180deg, #fff1 0 34px, transparent 34px 68px)" }}
        />
        {/* Focos */}
        <div aria-hidden className="absolute top-2 left-6 size-3 rounded-full bg-white/80 shadow-[0_0_30px_12px_#fff6]" />
        <div aria-hidden className="absolute top-2 right-6 size-3 rounded-full bg-white/80 shadow-[0_0_30px_12px_#fff6]" />

        {/* Portería */}
        <div
          ref={porteria}
          className="absolute top-[14%] left-[10%] aspect-[3/1] w-[80%] rounded-t-sm border-x-[5px] border-t-[5px] border-white shadow-[0_0_14px_#fff5]"
          style={{
            backgroundColor: "#ffffff0d",
            backgroundImage:
              "repeating-linear-gradient(90deg, #ffffff30 0 1px, transparent 1px 12px), repeating-linear-gradient(0deg, #ffffff30 0 1px, transparent 1px 12px)",
          }}
        >
          {/* Portero */}
          <motion.div
            className="absolute bottom-0 left-1/2 flex h-[82%] w-[18%] -translate-x-1/2 flex-col items-center"
            animate={
              enVuelo
                ? {
                    x: (portero * (enVuelo.ancho ?? 0)) / 2,
                    y: tirandose ? -8 : -14,
                    rotate: tirandose * 62,
                  }
                : { x: [-10, 10], y: 0, rotate: 0 }
            }
            transition={
              enVuelo
                ? { type: "spring", stiffness: 260, damping: 18, delay: 0.08 }
                : { duration: 0.9, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }
            }
          >
            <div className="size-[34%] shrink-0 rounded-full bg-[#e8b38a] ring-2 ring-black/20" style={{ aspectRatio: 1 }} />
            <div className="relative mt-0.5 w-full flex-1 rounded-t-xl rounded-b-md bg-gradient-to-b from-lime-300 to-lime-500 ring-2 ring-black/15">
              <span className="absolute -top-1 -left-3 text-lg">🧤</span>
              <span className="absolute -top-1 -right-3 -scale-x-100 text-lg">🧤</span>
            </div>
          </motion.div>
        </div>

        {/* Punto de penalti y balón */}
        <div aria-hidden className="absolute bottom-[13%] left-1/2 h-2 w-4 -translate-x-1/2 rounded-full bg-white/70" />
        <motion.div
          ref={balon}
          key={tiros.length}
          className="absolute bottom-[14%] left-1/2 -ml-6 flex size-12 items-center justify-center text-[2.6rem] leading-none drop-shadow-[0_6px_6px_rgba(0,0,0,0.45)]"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={
            enVuelo
              ? { x: enVuelo.x, y: enVuelo.y, scale: 0.5, rotate: 540, opacity: 1 }
              : { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }
          }
          transition={enVuelo ? { duration: 0.45, ease: [0.2, 0.7, 0.3, 1] } : { duration: 0.3 }}
        >
          ⚽
        </motion.div>

        {/* Ayuda del primer tiro */}
        <AnimatePresence>
          {ayuda && !terminado && (
            <motion.div
              className="pointer-events-none absolute inset-x-0 bottom-[30%] flex flex-col items-center gap-2"
              exit={{ opacity: 0 }}
            >
              <motion.span
                className="text-4xl"
                animate={{ y: [40, -50], opacity: [0, 1, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
              >
                👆
              </motion.span>
              <p className="tiza rounded-full bg-black/45 px-4 py-1 text-xl">Desliza hacia la portería</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Resultado del tiro */}
        <AnimatePresence>
          {mensaje && (
            <motion.p
              key={mensaje + tiros.length}
              className={`pointer-events-none absolute inset-x-0 top-[48%] text-center text-5xl font-black tracking-tight drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)] ${
                mensaje === "gol" ? "text-white" : "text-amber-300"
              }`}
              initial={{ scale: 0.3, opacity: 0, rotate: -8 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ type: "spring", stiffness: 320, damping: 14 }}
            >
              {TEXTO[mensaje]}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
