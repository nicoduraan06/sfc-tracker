"use client";

import { AnimatePresence, motion } from "motion/react";

// Piezas que comparten los minijuegos del descanso

/** Fila de bolitas con el resultado de cada intento (✓ / ✕) */
export function Intentos({ total, hechos }: { total: number; hechos: boolean[] }) {
  return (
    <div className="flex justify-center gap-2 py-3">
      {Array.from({ length: total }, (_, i) => {
        const ok = hechos[i];
        const hecho = i < hechos.length;
        return (
          <motion.span
            key={i}
            animate={hecho ? { scale: [1.5, 1] } : {}}
            className={`flex size-7 items-center justify-center rounded-full text-sm font-black ring-2 ${
              !hecho
                ? "bg-superficie-2 ring-superficie-3"
                : ok
                  ? "bg-emerald-500 text-white ring-emerald-300"
                  : "bg-sevilla text-white ring-red-300"
            }`}
          >
            {hecho ? (ok ? "✓" : "✕") : ""}
          </motion.span>
        );
      })}
    </div>
  );
}

/** Rótulo grande que aparece en medio al acabar cada intento */
export function Rotulo({ texto, bueno, id }: { texto: string | null; bueno: boolean; id: string | number }) {
  return (
    <AnimatePresence>
      {texto && (
        <motion.p
          key={`${texto}-${id}`}
          className={`pointer-events-none absolute inset-x-0 top-[48%] z-10 text-center text-5xl font-black tracking-tight drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)] ${
            bueno ? "text-white" : "text-amber-300"
          }`}
          initial={{ scale: 0.3, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ type: "spring", stiffness: 320, damping: 14 }}
        >
          {texto}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/** Vibración corta al golpear, parar... (en los móviles que la tienen) */
export const vibrar = (ms: number | number[]) => {
  if (typeof navigator !== "undefined") navigator.vibrate?.(ms);
};

// Público: puntitos rojos, blancos y apagados repetidos por la grada
const PUBLICO = [
  "radial-gradient(circle at 5px 6px, #d8182b 2.4px, transparent 2.9px)",
  "radial-gradient(circle at 16px 5px, #f4f4f5 2.4px, transparent 2.9px)",
  "radial-gradient(circle at 27px 7px, #8f1220 2.4px, transparent 2.9px)",
  "radial-gradient(circle at 10px 16px, #64748b 2.4px, transparent 2.9px)",
  "radial-gradient(circle at 21px 17px, #e02034 2.4px, transparent 2.9px)",
  "radial-gradient(circle at 32px 16px, #d4d4d8 2.4px, transparent 2.9px)",
].join(", ");

/** Fondo de estadio de noche: focos, grada con público, vallas y césped */
export function Estadio({ horizonte = 30 }: { horizonte?: number }) {
  return (
    <div aria-hidden className="absolute inset-0">
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(180deg, #0a101d 0%, #17253f ${horizonte}%, #1c6532 ${horizonte + 0.2}%, #2c9149 65%, #217238 100%)`,
        }}
      />
      {/* Grada */}
      <div className="absolute inset-x-0 overflow-hidden" style={{ top: 0, height: `${horizonte}%` }}>
        <motion.div
          className="absolute inset-x-0 -bottom-1 h-[85%] opacity-60"
          style={{ backgroundImage: PUBLICO, backgroundSize: "35px 22px" }}
          animate={{ y: [0, -2, 0] }}
          transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0a101d] via-[#0a101d99] to-transparent" />
        {/* Vallas de publicidad */}
        <div className="absolute inset-x-0 bottom-0 flex h-4 items-center justify-around overflow-hidden bg-sevilla text-[9px] font-black tracking-[0.2em] text-white/90">
          <span>PÍSALO</span>
          <span>EL DESCANSO</span>
          <span>PÍSALO</span>
          <span className="hidden sm:inline">EL DESCANSO</span>
        </div>
      </div>
      {/* Césped a rayas, más anchas cuanto más cerca */}
      <div
        className="absolute inset-x-0 bottom-0"
        style={{
          top: `${horizonte}%`,
          backgroundImage:
            "linear-gradient(180deg, #0000 0 7%, #ffffff12 7% 16%, #0000 16% 28%, #ffffff12 28% 43%, #0000 43% 61%, #ffffff12 61% 82%, #0000 82%)",
        }}
      />
      {/* Focos y sus haces de luz */}
      {["left-6", "right-6"].map((lado, i) => (
        <div key={lado} className={`absolute top-2 ${lado}`}>
          <div
            className="absolute top-1 left-1/2 h-[60vh] w-56 -translate-x-1/2 opacity-[0.13]"
            style={{
              background: "linear-gradient(180deg, #fff, transparent 85%)",
              clipPath: "polygon(47% 0, 53% 0, 100% 100%, 0 100%)",
              transformOrigin: "top",
              rotate: i ? "22deg" : "-22deg",
            }}
          />
          <div className="size-3 rounded-full bg-white shadow-[0_0_30px_12px_#fff6]" />
        </div>
      ))}
    </div>
  );
}

/** Balón dibujado (el emoji cambia de un móvil a otro). Llena su caja. */
export function Balon() {
  // Pentágono de centro (cx, cy), radio r y girado g grados
  const penta = (cx: number, cy: number, r: number, g: number) =>
    Array.from({ length: 5 }, (_, i) => {
      const a = ((i * 72 + g - 90) * Math.PI) / 180;
      return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
  return (
    <svg viewBox="0 0 100 100" aria-hidden className="h-full w-full">
      <defs>
        <radialGradient id="balon-luz" cx="36%" cy="30%" r="75%">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.6" stopColor="#eceef2" />
          <stop offset="1" stopColor="#9aa3b2" />
        </radialGradient>
        <clipPath id="balon-borde">
          <circle cx="50" cy="50" r="47" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#balon-luz)" stroke="#2b2f3a" strokeWidth="2" />
      <g clipPath="url(#balon-borde)">
        <g stroke="#3b4150" strokeWidth="2.2" fill="none">
          {Array.from({ length: 5 }, (_, i) => {
            const a = ((i * 72 - 90) * Math.PI) / 180;
            return (
              <line
                key={i}
                x1={(50 + 17 * Math.cos(a)).toFixed(1)}
                y1={(50 + 17 * Math.sin(a)).toFixed(1)}
                x2={(50 + 34 * Math.cos(a)).toFixed(1)}
                y2={(50 + 34 * Math.sin(a)).toFixed(1)}
              />
            );
          })}
          <polygon points={penta(50, 50, 33, 36)} />
        </g>
        <polygon points={penta(50, 50, 17, 0)} fill="#1c202b" />
        {Array.from({ length: 5 }, (_, i) => {
          const a = ((i * 72 - 90) * Math.PI) / 180;
          return (
            <polygon
              key={i}
              points={penta(50 + 46 * Math.cos(a), 50 + 46 * Math.sin(a), 15, i * 72 + 180)}
              fill="#1c202b"
            />
          );
        })}
      </g>
    </svg>
  );
}

/** Futbolista dibujado. El portero lleva guantes y los brazos abiertos. Llena su caja. */
export function Figura({
  camiseta,
  pantalon,
  piel = "#e0a67c",
  pelo = "#3b2417",
  portero = false,
}: {
  camiseta: string;
  pantalon: string;
  piel?: string;
  pelo?: string;
  portero?: boolean;
}) {
  const brazos = portero
    ? ["M24 37 L8 20", "M56 37 L72 20"] // abiertos, listo para volar
    : ["M24 37 L15 58", "M56 37 L65 58"];
  const manos = portero
    ? [
        [7, 18],
        [73, 18],
      ]
    : [
        [14, 60],
        [66, 60],
      ];
  return (
    <svg viewBox="0 0 80 110" aria-hidden className="h-full w-full overflow-visible">
      {/* Piernas, medias y botas */}
      <g strokeLinecap="round" fill="none">
        <path d="M33 70 L30 88 M47 70 L50 88" stroke={piel} strokeWidth="8" />
        <path d="M30 88 L29 100 M50 88 L51 100" stroke={camiseta} strokeWidth="9" />
        <path d="M29 104 L23 105 M51 104 L57 105" stroke="#111827" strokeWidth="7" />
      </g>
      <path d="M25 60 h30 l3 17 h-15 l-3 -7 l-3 7 h-15 z" fill={pantalon} />
      {/* Brazos: manga, brazo y mano o guante */}
      {brazos.map((d, i) => (
        <g key={d} strokeLinecap="round">
          <path d={d} stroke={camiseta} strokeWidth="10" fill="none" />
          <circle
            cx={manos[i][0]}
            cy={manos[i][1]}
            r={portero ? 8 : 4.5}
            fill={portero ? "#f8fafc" : piel}
            stroke={portero ? "#dc2626" : "none"}
            strokeWidth="2.5"
          />
        </g>
      ))}
      {/* Cuerpo */}
      <path d="M24 32 q16 -7 32 0 l-1 32 h-30 z" fill={camiseta} />
      <path d="M47 29.5 q5 0.8 9 2.5 l-1 32 h-7 z" fill="#000" opacity="0.14" />
      <path d="M35 29 q5 6 10 0" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="2" />
      {/* Cabeza */}
      <rect x="36" y="22" width="8" height="8" fill={piel} />
      <circle cx="40" cy="15" r="10.5" fill={piel} />
      <path d="M29.5 14 a10.5 10.5 0 0 1 21 0 q-4 -5 -10 -4.5 q-7 0 -11 4.5 z" fill={pelo} />
    </svg>
  );
}

// Papelitos al azar, pero siempre los mismos para cada número
const azar = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
const COLORES = ["#ffffff", "#e30613", "#fbbf24", "#ffffff", "#f87171"];

/** Papelillos que saltan cuando sale bien */
export function Papelillos({ activo, id }: { activo: boolean; id: string | number }) {
  if (!activo) return null;
  return (
    <div key={id} aria-hidden className="pointer-events-none absolute top-[45%] left-1/2 z-[9]">
      {Array.from({ length: 26 }, (_, i) => {
        const x = (azar(i + 1) - 0.5) * 360;
        const sube = 90 + azar(i + 40) * 170;
        return (
          <motion.span
            key={i}
            className="absolute h-3 w-2 rounded-[2px]"
            style={{ backgroundColor: COLORES[i % COLORES.length] }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{ x, y: [0, -sube, 220], opacity: [1, 1, 0], rotate: 300 + azar(i + 80) * 500 }}
            transition={{ duration: 1.15, times: [0, 0.35, 1], ease: "easeOut" }}
          />
        );
      })}
    </div>
  );
}
