"use client";

import { animate, motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Control } from "@/components/cartas/CartaWebGL";
import { Barrera3D } from "@/components/ui/Barrera3D";
import {
  HOLO,
  HOLO_OPACIDAD,
  RAREZAS,
  aura,
  dorsoCarta,
  imagenCarta,
  numeroCarta,
  type CartaAlbum,
} from "@/lib/cartas";

// La versión en Three.js solo se descarga cuando se pide una carta "real"
const CartaWebGL = dynamic(() => import("@/components/cartas/CartaWebGL"), { ssr: false });

const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" });

const CAPAS = 6;

// Destellos alrededor de la carta: [x %, y %, tamaño respecto al ancho, retraso s]
const DESTELLOS = [
  [-6, 8, 0.07, 0], [98, 18, 0.06, 0.8], [-8, 62, 0.05, 1.5], [100, 70, 0.08, 0.4],
  [30, -5, 0.05, 1.1], [75, 98, 0.06, 1.9], [12, 97, 0.05, 0.6], [92, -4, 0.05, 2.1],
] as const; // láminas que dan grosor al canto

/**
 * Carta en 3D: se inclina siguiendo el dedo (o el ratón), brilla según la
 * rareza y, si es girable, da la vuelta al tocarla para enseñar el dorso.
 */
export default function Carta3D({
  carta,
  ancho = 280,
  girable = true,
  flotar = true,
  real = false,
}: {
  carta: CartaAlbum & { id: string };
  ancho?: number;
  girable?: boolean;
  flotar?: boolean;
  real?: boolean; // en 3D de verdad (vistas grandes); mientras carga se ve la versión ligera
}) {
  const alto = ancho * 1.5;
  const rareza = RAREZAS[carta.rareza];
  const caja = useRef<HTMLDivElement>(null);
  const arrastre = useRef(false);
  const inicio = useRef({ x: 0, y: 0 });
  const [girada, setGirada] = useState(false);
  const [listo, setListo] = useState(false); // la versión 3D real ya está pintada
  const control = useRef<Control>({ objetivo: { x: 0, y: 0 }, girada: false, tocando: false });
  // La versión 3D se crea cuando la carta ya ha terminado de entrar: un lienzo
  // WebGL dentro de algo que se está volteando se pinta mal en el iPhone
  const [montar3D, setMontar3D] = useState(false);
  useEffect(() => {
    if (!real) return;
    const t = setTimeout(() => setMontar3D(true), 1400);
    return () => clearTimeout(t);
  }, [real]);
  const en3D = real && montar3D && listo;
  // Si el móvil se queda sin gráfica, se vuelve a la versión ligera
  const sin3D = () => {
    setListo(false);
    setMontar3D(false);
  };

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
  const reflejo = useMotionTemplate`radial-gradient(circle at ${brilloX} ${brilloY}, rgba(255,255,255,.4), transparent 45%)`;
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
    control.current.girada = girada;
  }, [girada, vuelta]);

  function mover(e: React.PointerEvent) {
    const r = caja.current?.getBoundingClientRect();
    if (!r) return;
    px.stop();
    py.stop();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    px.set(x);
    py.set(y);
    control.current.objetivo = { x: (x - 0.5) * 2, y: (y - 0.5) * 2 };
    control.current.tocando = true;
  }

  function soltar() {
    control.current.objetivo = { x: 0, y: 0 };
    control.current.tocando = false;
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
      {real && montar3D && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ opacity: listo ? 1 : 0, transition: "opacity .35s" }}
        >
          <Barrera3D onFallo={sin3D}>
            <CartaWebGL
              carta={carta}
              ancho={ancho}
              control={control}
              flotar={flotar}
              onListo={() => setListo(true)}
              onPerdida={sin3D}
            />
          </Barrera3D>
        </div>
      )}
      {!en3D && (carta.rareza === "legendaria" || carta.rareza === "mítica") &&
        DESTELLOS.map(([x, y, t, d], i) => (
          <span
            key={i}
            aria-hidden
            className="pointer-events-none absolute z-10 text-white"
            style={{
              left: `${x}%`,
              top: `${y}%`,
              fontSize: ancho * t,
              color: carta.rareza === "mítica" ? ["#ff3d7f", "#3dd6ff", "#ffd93d"][i % 3] : "#fde68a",
              textShadow: "0 0 6px currentColor",
              animation: `destello 2.4s ease-in-out ${d}s infinite`,
            }}
          >
            ✦
          </span>
        ))}
      <motion.div
        className="relative size-full"
        style={{
          transformStyle: "preserve-3d",
          rotateX: rotX,
          rotateY: rotYTotal,
          opacity: en3D ? 0 : 1,
          transition: "opacity .4s",
        }}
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
          style={{
            transform: `translateZ(${grosor / 2 + 0.5}px)`,
            backfaceVisibility: "hidden",
            // En las vistas grandes, sin aura: un filtro dentro de algo en 3D que entra
            // escalado hace que el iPhone pinte la cara pequeña en una esquina durante
            // un momento (el halo de detrás ya hace de brillo)
            ...(real ? {} : aura(carta.rareza, ancho / 280)),
          }}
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
              className="pointer-events-none absolute inset-0 mix-blend-overlay"
              style={{
                ...formaCara,
                backgroundImage: holo,
                backgroundSize: "250% 250%",
                backgroundPosition: holoPos,
                opacity: HOLO_OPACIDAD[rareza.holo],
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
          <img src={dorsoCarta(carta)} alt="" className="size-full object-fill" draggable={false} />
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
