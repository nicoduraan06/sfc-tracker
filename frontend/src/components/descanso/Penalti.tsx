"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Balon, Estadio, Figura, Intentos, Papelillos, Rotulo, vibrar } from "@/components/descanso/Comun";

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

    setTimeout(() => {
      setMensaje(tiro.resultado);
      vibrar(tiro.resultado === "gol" ? [40, 40, 80] : 30);
    }, 420);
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
      <Intentos total={TIROS} hechos={tiros.map((t) => t.resultado === "gol")} />

      {/* Campo */}
      <div
        ref={escena}
        onPointerDown={empezar}
        onPointerUp={soltar}
        onPointerCancel={() => (inicio.current = null)}
        className="relative flex-1 touch-none overflow-hidden rounded-[1.6rem] select-none"
      >
        <Estadio horizonte={25} />

        {/* Portería */}
        <div
          ref={porteria}
          className="absolute top-[14%] left-[10%] aspect-[3/1] w-[80%] rounded-t-sm border-x-[5px] border-t-[5px] border-white shadow-[0_0_14px_#fff5]"
        >
          {/* Red: se hincha cuando entra */}
          <motion.div
            className="absolute inset-0"
            style={{
              backgroundColor: "#ffffff0d",
              backgroundImage:
                "repeating-linear-gradient(90deg, #ffffff30 0 1px, transparent 1px 12px), repeating-linear-gradient(0deg, #ffffff30 0 1px, transparent 1px 12px)",
            }}
            animate={mensaje === "gol" ? { scaleY: [1, 0.93, 1.03, 1], skewX: [0, 4, -2, 0] } : {}}
            transition={{ duration: 0.5 }}
          />
          {/* Portero */}
          <motion.div
            className="absolute bottom-0 left-1/2 h-[92%] w-[24%] -translate-x-1/2"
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
            <Figura portero camiseta="#a3e635" pantalon="#3f6212" />
          </motion.div>
        </div>

        {/* Punto de penalti y balón */}
        <div aria-hidden className="absolute bottom-[13%] left-1/2 h-2 w-4 -translate-x-1/2 rounded-full bg-white/70" />
        <motion.div
          ref={balon}
          key={tiros.length}
          className="absolute bottom-[14%] left-1/2 -ml-6 size-12 drop-shadow-[0_6px_6px_rgba(0,0,0,0.45)]"
          initial={{ scale: 0.4, opacity: 0 }}
          animate={
            enVuelo
              ? { x: enVuelo.x, y: enVuelo.y, scale: 0.5, rotate: 540, opacity: 1 }
              : { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }
          }
          transition={enVuelo ? { duration: 0.45, ease: [0.2, 0.7, 0.3, 1] } : { duration: 0.3 }}
        >
          <Balon />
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
              <p className="rounded-full bg-black/55 px-4 py-1.5 text-sm font-semibold text-white">Desliza hacia la portería</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Resultado del tiro */}
        <Papelillos activo={mensaje === "gol"} id={tiros.length} />
        <Rotulo texto={mensaje && TEXTO[mensaje]} bueno={mensaje === "gol"} id={tiros.length} />
      </div>
    </div>
  );
}
