"use client";

import { animate, motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  RAREZAS,
  dorsoCarta,
  imagenCarta,
  numeroCarta,
  type CartaAlbum,
} from "@/lib/cartas";

const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" });

// Holograma de cada rareza: degradado que se desplaza al inclinar la carta
const HOLO = {
  suave: "linear-gradient(115deg, transparent 20%, rgba(94,234,212,.35) 40%, rgba(255,255,255,.5) 50%, rgba(94,234,212,.35) 60%, transparent 80%)",
  morado:
    "linear-gradient(115deg, transparent 15%, rgba(192,132,252,.55) 35%, rgba(244,114,182,.45) 45%, rgba(255,255,255,.6) 50%, rgba(129,140,248,.5) 58%, transparent 85%)",
  oro: "linear-gradient(115deg, transparent 15%, rgba(253,224,71,.55) 35%, rgba(255,255,255,.75) 50%, rgba(234,179,8,.55) 62%, transparent 85%)",
  arcoiris:
    "linear-gradient(115deg, rgba(255,0,0,.4), rgba(255,154,0,.4) 14%, rgba(208,222,33,.4) 28%, rgba(79,220,74,.4) 42%, rgba(63,218,216,.4) 56%, rgba(47,201,226,.4) 70%, rgba(28,127,238,.4) 84%, rgba(95,21,242,.4))",
} as const;

const CAPAS = 6; // láminas que dan grosor al canto

/**
 * Carta en 3D: se inclina siguiendo el dedo (o el ratón), brilla según la
 * rareza y, si es girable, da la vuelta al tocarla para enseñar el dorso.
 */
export default function Carta3D({
  carta,
  ancho = 280,
  girable = true,
  flotar = true,
}: {
  carta: CartaAlbum & { id: string };
  ancho?: number;
  girable?: boolean;
  flotar?: boolean;
}) {
  const alto = ancho * 1.5;
  const rareza = RAREZAS[carta.rareza];
  const caja = useRef<HTMLDivElement>(null);
  const arrastre = useRef(false);
  const inicio = useRef({ x: 0, y: 0 });
  const [girada, setGirada] = useState(false);

  // Posición del dedo sobre la carta, de 0 a 1 (0,5 = centro)
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const suave = { stiffness: 180, damping: 18 };
  const rotX = useSpring(useTransform(py, [0, 1], [16, -16]), suave);
  const rotY = useSpring(useTransform(px, [0, 1], [-20, 20]), suave);
  const vuelta = useSpring(0, { stiffness: 90, damping: 14 });
  const rotYTotal = useTransform([rotY, vuelta], ([a, b]: number[]) => a + b);

  // Brillo que sigue al dedo y holograma que se desplaza
  const brilloX = useTransform(px, (v) => `${v * 100}%`);
  const brilloY = useTransform(py, (v) => `${v * 100}%`);
  const reflejo = useMotionTemplate`radial-gradient(circle at ${brilloX} ${brilloY}, rgba(255,255,255,.55), transparent 55%)`;
  const holoPos = useTransform([px, py], ([x, y]: number[]) => `${x * 100}% ${y * 100}%`);

  // Vaivén suave cuando nadie la toca
  useEffect(() => {
    if (!flotar) return;
    const a = animate(px, [0.5, 0.62, 0.5, 0.38, 0.5], { duration: 7, repeat: Infinity, ease: "easeInOut" });
    const b = animate(py, [0.5, 0.42, 0.5, 0.58, 0.5], { duration: 9, repeat: Infinity, ease: "easeInOut" });
    return () => {
      a.stop();
      b.stop();
    };
  }, [flotar, px, py]);

  useEffect(() => {
    vuelta.set(girada ? 180 : 0);
  }, [girada, vuelta]);

  function mover(e: React.PointerEvent) {
    const r = caja.current?.getBoundingClientRect();
    if (!r) return;
    px.stop();
    py.stop();
    px.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    py.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  }

  function soltar() {
    animate(px, 0.5, { type: "spring", stiffness: 120, damping: 12 });
    animate(py, 0.5, { type: "spring", stiffness: 120, damping: 12 });
  }

  const holo = rareza.holo !== "no" ? HOLO[rareza.holo] : null;
  const grosor = Math.max(3, ancho * 0.012);
  // El canto y los brillos tienen la forma exacta de la carta (su imagen hace de máscara)
  const mascara = (url: string) => ({
    WebkitMaskImage: `url(${url})`,
    maskImage: `url(${url})`,
    WebkitMaskSize: "100% 100%",
    maskSize: "100% 100%",
  });
  const formaCara = mascara(imagenCarta(carta.id));

  return (
    <div
      ref={caja}
      className="relative touch-none select-none"
      style={{ width: ancho, height: alto, perspective: ancho * 4 }}
      onPointerDown={(e) => {
        arrastre.current = false;
        inicio.current = { x: e.clientX, y: e.clientY };
        mover(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" && !e.buttons) return;
        if (e.buttons && Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y) > 8) {
          arrastre.current = true;
        }
        mover(e);
      }}
      onPointerLeave={soltar}
      onPointerUp={(e) => {
        if (girable && !arrastre.current) setGirada((g) => !g);
        if (e.pointerType !== "mouse") soltar();
      }}
      role={girable ? "button" : undefined}
      aria-label={girable ? (girada ? "Ver la carta" : "Dar la vuelta a la carta") : undefined}
    >
      {/* Halo del color de la rareza */}
      <div
        aria-hidden
        className="absolute inset-[6%] blur-2xl"
        style={{ background: rareza.brillo, animation: "latido 3s ease-in-out infinite" }}
      />
      <motion.div
        className="relative size-full"
        style={{ transformStyle: "preserve-3d", rotateX: rotX, rotateY: rotYTotal }}
      >
        {/* Canto */}
        {Array.from({ length: CAPAS }, (_, i) => (
          <div
            key={i}
            aria-hidden
            className="absolute inset-0"
            style={{
              ...formaCara,
              transform: `translateZ(${-grosor / 2 + (grosor * i) / (CAPAS - 1)}px)`,
              background: `linear-gradient(90deg, ${rareza.color}, #fff 50%, ${rareza.color})`,
            }}
          />
        ))}

        {/* Cara */}
        <div
          className="absolute inset-0"
          style={{ transform: `translateZ(${grosor / 2 + 0.5}px)`, backfaceVisibility: "hidden" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imagenCarta(carta.id)}
            alt={carta.nombre ?? ""}
            className="size-full object-fill"
            draggable={false}
          />
          {holo && (
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 mix-blend-color-dodge"
              style={{
                ...formaCara,
                backgroundImage: holo,
                backgroundSize: "250% 250%",
                backgroundPosition: holoPos,
                opacity: rareza.holo === "suave" ? 0.45 : rareza.holo === "arcoiris" ? 0.5 : 0.65,
              }}
            />
          )}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 mix-blend-overlay"
            style={{ ...formaCara, backgroundImage: reflejo }}
          />
        </div>

        {/* Dorso con los datos de la carta */}
        <div
          className="absolute inset-0"
          style={{
            transform: `rotateY(180deg) translateZ(${grosor / 2 + 0.5}px)`,
            backfaceVisibility: "hidden",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dorsoCarta(carta.tipo)} alt="" className="size-full object-fill" draggable={false} />
          <div
            className="absolute inset-x-[9%] bottom-[7%] rounded-2xl bg-black/70 p-3 text-center text-white backdrop-blur-md"
            style={{ fontSize: ancho * 0.042 }}
          >
            <p className="font-black tabular-nums" style={{ color: rareza.color }}>
              {numeroCarta(carta.numero)} · {rareza.nombre.toUpperCase()}
            </p>
            <p className="mt-0.5 leading-tight font-bold">{carta.nombre}</p>
            {carta.serie && (
              <p className="mt-1.5 text-white/80">
                Fuiste el sevillista nº <b className="text-white">{carta.serie}</b> en conseguirla
              </p>
            )}
            <p className="text-white/80">
              {carta.poseedores === 1 ? "Solo tú la tienes" : `La tienen ${carta.poseedores} sevillistas`}
              {carta.veces > 1 && ` · te ha salido ${carta.veces} veces`}
            </p>
            {carta.conseguida_en && (
              <p className="mt-1 text-white/60" style={{ fontSize: ancho * 0.035 }}>
                {formatoFecha.format(new Date(carta.conseguida_en))}
              </p>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
