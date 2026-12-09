"use client";

import {
  animate,
  motion,
  useAnimationControls,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import { useEffect, useRef } from "react";

// Bolas dentro de la cúpula: [x %, y %, color de la mitad de arriba]
const BOLAS: [number, number, string][] = [
  [22, 62, "#d70f1d"],
  [40, 70, "#3b82f6"],
  [60, 68, "#d70f1d"],
  [77, 60, "#a855f7"],
  [30, 46, "#f5b301"],
  [50, 52, "#d70f1d"],
  [69, 44, "#14b8a6"],
  [16, 44, "#a3a3a3"],
  [84, 42, "#d70f1d"],
  [40, 33, "#a3a3a3"],
  [59, 30, "#3b82f6"],
  [26, 27, "#d70f1d"],
  [75, 26, "#ff3d7f"],
  [49, 16, "#d70f1d"],
];

// Una bola de gachapón: mitad de color y mitad blanca, con brillo de esfera
export function Bola({
  color,
  tamano,
  style,
}: {
  color: string;
  tamano: number;
  style?: React.CSSProperties;
}) {
  return (
    <span
      className="block rounded-full"
      style={{
        width: tamano,
        height: tamano,
        background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,.95) 0 8%, transparent 24%),
          radial-gradient(circle at 50% 50%, transparent 55%, rgba(0,0,0,.28) 100%),
          linear-gradient(180deg, ${color} 0 48%, #1a1a1a 48% 52%, #f5f5f5 52%)`,
        boxShadow: "0 3px 6px rgba(0,0,0,.35)",
        ...style,
      }}
    />
  );
}

/**
 * Máquina de gachapón: cúpula de cristal llena de bolas, cuerpo rojo y una
 * manilla. Se gira arrastrando la manilla en círculo (o tocándola, y gira sola).
 * Al completar la vuelta llama a onGirar. Mientras `agitando`, las bolas bailan.
 */
export default function Maquina({
  activa,
  agitando,
  onGirar,
  ancho = 300,
  soltando = false,
}: {
  activa: boolean;
  agitando: boolean;
  onGirar: () => void;
  ancho?: number;
  soltando?: boolean; // la bola premiada sale por la boca y cae al suelo
}) {
  const escala = ancho / 300;
  const manilla = useRef<HTMLDivElement>(null);
  const giro = useMotionValue(0);
  const ultimoAngulo = useRef<number | null>(null);
  const acumulado = useRef(0);
  const lanzada = useRef(false);
  const bolas = useAnimationControls();

  // La máquina se inclina un poco siguiendo el dedo, para que se vea en 3D
  const incX = useMotionValue(0);
  const incY = useMotionValue(0);
  const rotX = useSpring(incY, { stiffness: 120, damping: 16 });
  const rotY = useSpring(incX, { stiffness: 120, damping: 16 });
  const brillo = useTransform(rotY, [-12, 12], ["20%", "60%"]);

  useEffect(() => {
    if (agitando) {
      bolas.start((i: number) => ({
        x: [
          0,
          (i % 2 ? 1 : -1) * 14 * escala,
          (i % 3 ? -1 : 1) * 10 * escala,
          0,
        ],
        y: [0, -26 * escala, 8 * escala, 0],
        rotate: [0, 180, 300, 360],
        transition: { duration: 0.45, repeat: Infinity, delay: (i % 5) * 0.04 },
      }));
    } else {
      bolas.start((i: number) => ({
        x: 0,
        y: [0, -2 * escala, 0],
        rotate: 0,
        transition: {
          y: {
            duration: 2.5 + (i % 4) * 0.4,
            repeat: Infinity,
            ease: "easeInOut",
          },
          default: { duration: 0.5 },
        },
      }));
    }
  }, [agitando, bolas, escala]);

  useEffect(() => {
    if (activa) lanzada.current = false;
  }, [activa]);

  function completar() {
    if (lanzada.current) return;
    lanzada.current = true;
    navigator.vibrate?.(30);
    animate(giro, Math.ceil(giro.get() / 360) * 360 + 360, {
      duration: 0.6,
      ease: "easeOut",
    });
    onGirar();
  }

  function angulo(e: React.PointerEvent) {
    const r = manilla.current!.getBoundingClientRect();
    return (
      (Math.atan2(
        e.clientY - (r.top + r.height / 2),
        e.clientX - (r.left + r.width / 2),
      ) *
        180) /
      Math.PI
    );
  }

  return (
    <motion.div
      className="relative select-none"
      style={{ width: ancho, height: ancho * 1.45, perspective: 900 * escala }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        incX.set(((e.clientX - r.left) / r.width - 0.5) * 16);
        incY.set(-((e.clientY - r.top) / r.height - 0.5) * 10);
      }}
      onPointerLeave={() => {
        incX.set(0);
        incY.set(0);
      }}
    >
      <motion.div
        className="relative size-full"
        style={{ rotateX: rotX, rotateY: rotY, transformStyle: "preserve-3d" }}
      >
        {/* Sombra en el suelo */}
        <div
          aria-hidden
          className="absolute bottom-[-3%] left-1/2 h-[6%] w-[80%] -translate-x-1/2 rounded-[50%] bg-black/40 blur-md"
        />

        {/* Cúpula de cristal */}
        <div
          className="absolute left-1/2 top-0 -translate-x-1/2 overflow-hidden rounded-full"
          style={{
            width: ancho * 0.86,
            height: ancho * 0.86,
            background:
              "radial-gradient(circle at 50% 120%, rgba(215,15,29,.18), transparent 60%), radial-gradient(circle at 50% 50%, rgba(255,255,255,.06), rgba(255,255,255,.14))",
            boxShadow: `inset 0 0 0 ${5 * escala}px rgba(230,230,235,.9), inset 0 0 ${30 * escala}px rgba(255,255,255,.35), 0 ${10 * escala}px ${30 * escala}px rgba(0,0,0,.3)`,
            transform: `translateZ(${20 * escala}px)`,
          }}
        >
          {BOLAS.map(([x, y, color], i) => (
            <motion.span
              key={i}
              custom={i}
              animate={bolas}
              className="absolute"
              style={{
                left: `${x}%`,
                top: `${y}%`,
                marginLeft: -21 * escala,
                marginTop: -21 * escala,
              }}
            >
              <Bola color={color} tamano={42 * escala} />
            </motion.span>
          ))}
          {/* Reflejos del cristal */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute top-[8%] h-[45%] w-[22%] rounded-full bg-gradient-to-b from-white/60 to-transparent blur-[2px]"
            style={{ left: brillo, rotate: -25 }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute right-[14%] bottom-[16%] h-[10%] w-[10%] rounded-full bg-white/30 blur-[3px]"
          />
        </div>

        {/* Aro metálico entre cúpula y cuerpo */}
        <div
          className="absolute left-1/2 -translate-x-1/2 rounded-full"
          style={{
            top: ancho * 0.8,
            width: ancho * 0.7,
            height: ancho * 0.09,
            background:
              "linear-gradient(180deg, #f5f5f7, #9ca3af 55%, #6b7280)",
            boxShadow: "0 4px 10px rgba(0,0,0,.35)",
            transform: `translateZ(${24 * escala}px)`,
          }}
        />

        {/* Cuerpo */}
        <div
          className="absolute left-1/2 -translate-x-1/2 overflow-hidden"
          style={{
            top: ancho * 0.86,
            width: ancho * 0.8,
            height: ancho * 0.56,
            borderRadius: `${18 * escala}px ${18 * escala}px ${26 * escala}px ${26 * escala}px`,
            background:
              "linear-gradient(160deg, #ef1b2a 0%, #c20d1a 45%, #7a0811 100%)",
            boxShadow: `inset 0 ${3 * escala}px 0 rgba(255,255,255,.35), inset 0 -${8 * escala}px ${16 * escala}px rgba(0,0,0,.35), 0 ${14 * escala}px ${24 * escala}px rgba(0,0,0,.35)`,
            transform: `translateZ(${16 * escala}px)`,
          }}
        >
          <div
            aria-hidden
            className="absolute inset-0 opacity-15"
            style={{
              backgroundImage:
                "repeating-linear-gradient(115deg, #fff 0 10px, transparent 10px 30px)",
            }}
          />
          {/* Rótulo */}
          <div
            className="absolute left-[8%] top-[10%] rounded-lg bg-white px-2 py-1 text-center shadow-md"
            style={{ fontSize: 11 * escala }}
          >
            <p className="leading-none font-black tracking-tight text-sevilla italic">
              PÍSALO
            </p>
            <p
              className="leading-none font-bold tracking-widest text-neutral-500"
              style={{ fontSize: 7 * escala }}
            >
              CARTAS
            </p>
          </div>
          {/* Boca por donde sale la bola */}
          <div
            className="absolute left-[8%] bottom-[12%] rounded-t-full rounded-b-lg bg-black"
            style={{
              width: ancho * 0.24,
              height: ancho * 0.18,
              boxShadow: `inset 0 ${6 * escala}px ${10 * escala}px rgba(0,0,0,.9), 0 0 0 ${3 * escala}px #9ca3af`,
            }}
          />
        </div>

        {/* Bola premiada: asoma por la boca, cae al suelo, bota y rueda hacia ti */}
        {soltando && (
          <span
            className="absolute"
            style={{
              left: ancho * 0.2,
              top: ancho * 1.185,
              transform: `translateZ(${40 * escala}px)`,
              zIndex: 5,
            }}
          >
            <motion.span
              className="block"
              initial={{
                x: 0,
                y: -ancho * 0.03,
                scale: 0.4,
                opacity: 0,
                rotate: 0,
              }}
              animate={{
                opacity: 1,
                x: [
                  0,
                  0,
                  ancho * 0.06,
                  ancho * 0.12,
                  ancho * 0.18,
                  ancho * 0.21,
                ],
                y: [
                  -ancho * 0.03,
                  0,
                  ancho * 0.2,
                  ancho * 0.13,
                  ancho * 0.2,
                  ancho * 0.2,
                ],
                scale: [0.4, 1, 1.05, 1.08, 1.12, 1.15],
                rotate: [0, 0, 120, 220, 320, 380],
              }}
              transition={{
                default: {
                  duration: 1.3,
                  times: [0, 0.2, 0.45, 0.62, 0.8, 1],
                  ease: "easeOut",
                },
                opacity: { duration: 0.15 },
              }}
            >
              <Bola color="#d70f1d" tamano={ancho * 0.17} />
            </motion.span>
          </span>
        )}

        {/* Manilla */}
        <div
          ref={manilla}
          role="button"
          aria-label="Girar la manilla"
          aria-disabled={!activa}
          tabIndex={activa ? 0 : -1}
          className={`absolute touch-none rounded-full ${activa ? "cursor-grab active:cursor-grabbing" : ""}`}
          style={{
            top: ancho * 0.97,
            right: ancho * 0.18,
            width: ancho * 0.3,
            height: ancho * 0.3,
            background:
              "radial-gradient(circle at 35% 30%, #ffffff, #d1d5db 45%, #6b7280 100%)",
            boxShadow: `0 ${6 * escala}px ${14 * escala}px rgba(0,0,0,.45), inset 0 0 0 ${3 * escala}px rgba(255,255,255,.6)`,
            transform: `translateZ(${34 * escala}px)`,
          }}
          onKeyDown={(e) =>
            activa && (e.key === "Enter" || e.key === " ") && completar()
          }
          onPointerDown={(e) => {
            if (!activa) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            ultimoAngulo.current = angulo(e);
            acumulado.current = 0;
          }}
          onPointerMove={(e) => {
            if (!activa || ultimoAngulo.current === null) return;
            const a = angulo(e);
            let d = a - ultimoAngulo.current;
            if (d > 180) d -= 360;
            if (d < -180) d += 360;
            ultimoAngulo.current = a;
            if (d > 0) {
              acumulado.current += d;
              giro.set(giro.get() + d);
            }
            if (acumulado.current > 300) completar();
          }}
          onPointerUp={() => {
            // Un toque sin girar: la manilla da la vuelta sola
            if (activa && acumulado.current < 20) completar();
            ultimoAngulo.current = null;
          }}
        >
          <motion.div className="relative size-full" style={{ rotate: giro }}>
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                width: "86%",
                height: "22%",
                background: "linear-gradient(180deg, #d70f1d, #7a0811)",
                boxShadow:
                  "0 2px 4px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.4)",
              }}
            />
            <div
              className="absolute top-1/2 right-[4%] -translate-y-1/2 rounded-full bg-white"
              style={{
                width: "22%",
                height: "22%",
                boxShadow: "0 2px 4px rgba(0,0,0,.4)",
              }}
            />
          </motion.div>
          {activa && (
            <span
              aria-hidden
              className="pointer-events-none absolute -inset-2 rounded-full border-2 border-white/70"
              style={{ animation: "latido 1.4s ease-in-out infinite" }}
            />
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
