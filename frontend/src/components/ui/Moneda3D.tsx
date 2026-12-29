"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { esLigero } from "@/lib/ligero";

// Versión en Three.js: solo se descarga si se pide la moneda "real"
const MonedaWebGL = dynamic(() => import("@/components/ui/MonedaWebGL"), { ssr: false });

// Moneda de verdad en 3D: cara con Bilardo, canto dorado con grosor y cruz con
// el nombre. Gira sola despacio y se puede hacer girar arrastrando el dedo.
const CAPAS = 14; // láminas que forman el canto

export default function Moneda3D({
  tamano = 240,
  entrada = true,
  onToque,
  real = false,
}: {
  tamano?: number;
  entrada?: boolean;
  onToque?: () => void; // al tocarla sin arrastrar
  real?: boolean; // en 3D de verdad; mientras carga se ve la versión ligera
}) {
  const [listo, setListo] = useState(false);
  const arrastrada = useRef(false);
  const giro = useMotionValue(entrada ? 900 : 0);
  const inclinacion = useMotionValue(0);
  const transform = useTransform(
    [giro, inclinacion],
    ([y, x]) => `rotateX(${x}deg) rotateY(${y}deg)`,
  );
  const grosor = tamano * 0.07;
  // Reflejo que cruza la cara al girar
  const brillo = useTransform(giro, (g) => `${((g % 360) / 360) * 120 - 60}%`);

  // Entrada girando a toda velocidad y luego vaivén suave
  useEffect(() => {
    let parar = () => {};
    const entradaAnim = animate(giro, 0, { duration: entrada ? 2.2 : 0, ease: [0.16, 1, 0.3, 1] });
    entradaAnim.then(() => {
      const c = animate(giro, [0, 25, 0, -25, 0], { duration: 6, repeat: Infinity, ease: "easeInOut" });
      parar = () => c.stop();
    });
    return () => {
      entradaAnim.stop();
      parar();
    };
  }, [giro, entrada]);

  return (
    <motion.div
      className="relative cursor-grab touch-none active:cursor-grabbing"
      style={{ width: tamano, height: tamano, perspective: tamano * 4 }}
      role={onToque ? "button" : undefined}
      aria-label={onToque ? "Ver la historia del Bilardín" : undefined}
      onPointerDown={() => (arrastrada.current = false)}
      onTap={() => !arrastrada.current && onToque?.()}
      onPanStart={() => {
        arrastrada.current = true;
        giro.stop();
      }}
      onPan={(_, info) => {
        giro.set(giro.get() + info.delta.x * 0.8);
        inclinacion.set(Math.max(-35, Math.min(35, inclinacion.get() - info.delta.y * 0.4)));
      }}
      onPanEnd={(_, info) => {
        // Inercia: sigue girando según la velocidad del dedo y vuelve de frente
        const destino = Math.round((giro.get() + info.velocity.x * 0.6) / 360) * 360;
        animate(giro, destino, { type: "spring", stiffness: 40, damping: 12, velocity: info.velocity.x });
        animate(inclinacion, 0, { type: "spring", stiffness: 120, damping: 14 });
      }}
    >
      {real && !esLigero() && (
        <MonedaWebGL tamano={tamano} control={{ giro, inclinacion }} onListo={() => setListo(true)} />
      )}
      <motion.div
        className="relative size-full"
        style={{ transformStyle: "preserve-3d", transform, opacity: real && listo ? 0 : 1, transition: "opacity .4s" }}
      >
        {/* Canto: láminas doradas apiladas */}
        {Array.from({ length: CAPAS }, (_, i) => (
          <div
            key={i}
            className="absolute inset-0 rounded-full"
            style={{
              transform: `translateZ(${-grosor / 2 + (grosor * i) / (CAPAS - 1)}px)`,
              background: `linear-gradient(90deg, #8a5a00, #e8b923 ${30 + (i % 3) * 5}%, #fff1a8 50%, #c98f0a 70%, #6e4500)`,
            }}
          />
        ))}
        {/* Cara: Bilardo */}
        <div
          className="absolute inset-0 overflow-hidden rounded-full"
          style={{ transform: `translateZ(${grosor / 2 + 0.5}px)`, backfaceVisibility: "hidden" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bilardin.webp" alt="Bilardín" className="size-full select-none" draggable={false} />
          <motion.div
            aria-hidden
            className="absolute inset-0"
            style={{
              background: "linear-gradient(115deg, transparent 35%, rgba(255,255,255,.55) 50%, transparent 65%)",
              x: brillo,
            }}
          />
        </div>
        {/* Cruz */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-center rounded-full text-center"
          style={{
            transform: `rotateY(180deg) translateZ(${grosor / 2 + 0.5}px)`,
            backfaceVisibility: "hidden",
            background: "radial-gradient(circle at 35% 30%, #fff3b0, #e8b923 40%, #a87000 100%)",
            boxShadow: "inset 0 0 0 6px #c98f0a, inset 0 0 0 9px #fff1a8, inset 0 0 30px rgba(0,0,0,.35)",
            color: "#6e4500",
          }}
        >
          <span style={{ fontSize: tamano * 0.11 }} className="font-black tracking-tight italic">
            BILARDÍN
          </span>
          <span style={{ fontSize: tamano * 0.3 }} className="leading-none font-black">
            1
          </span>
          <span style={{ fontSize: tamano * 0.06 }} className="font-bold tracking-[0.3em]">
            SEVILLA · 1992
          </span>
        </div>
      </motion.div>
    </motion.div>
  );
}
