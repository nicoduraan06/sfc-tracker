"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Maquina from "@/components/cartas/Maquina";
import Revelado from "@/components/cartas/Revelado";
import Hoja from "@/components/ui/Hoja";
import Moneda from "@/components/ui/Moneda";
import { avisarCambioSaldo } from "@/lib/bilardines";
import {
  PROBABILIDADES,
  RAREZAS,
  avisarLigaDeCarta,
  getEstadoGachapon,
  tirar,
  type EstadoGachapon,
  type Tirada,
} from "@/lib/cartas";
import { useUsuario } from "@/lib/useUsuario";

type Modo = "gratis" | "pago";
// sala: vista general · acercando: la cámara va hacia la manivela y espera a que la gires
// girando: las bolas se mezclan (y el servidor decide la carta) · soltando: cae la bola
type Fase = "sala" | "acercando" | "girando" | "soltando" | "revelado";

// Punto de la máquina al que se acerca la cámara (entre la manivela y la boca), en
// proporción al ancho de la máquina
const FOCO = { x: 0.5, y: 1.2 };
const ZOOM = 1.45;

// Motas de polvo que flotan dentro del haz de luz: [x %, y %, tamaño, duración, retraso]
const POLVO = Array.from({ length: 26 }, (_, i) => [
  38 + ((i * 37) % 24),
  10 + ((i * 53) % 75),
  1 + (i % 3),
  9 + (i % 5) * 2,
  -(i % 7) * 1.6,
]);

export default function SalaGachapon() {
  const usuario = useUsuario();
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoGachapon | null>(null);
  const [modo, setModo] = useState<Modo | null>(null);
  const [fase, setFase] = useState<Fase>("sala");
  const [tirada, setTirada] = useState<Tirada | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  const [ancho, setAncho] = useState(260);
  const [camara, setCamara] = useState({ x: 0, y: 0 });
  const caja = useRef<HTMLDivElement>(null);

  const cargar = useCallback(() => {
    getEstadoGachapon()
      .then((e) => {
        setEstado(e);
        setModo((m) => {
          if (m === "gratis" && e.gratis) return m;
          if (m === "pago" && e.saldo >= e.precio) return m;
          return e.gratis ? "gratis" : e.saldo >= e.precio ? "pago" : null;
        });
      })
      .catch(() => setError("No se ha podido conectar con la máquina."));
  }, []);

  useEffect(() => {
    if (usuario) cargar();
  }, [usuario, cargar]);

  // Tamaño de la máquina según la pantalla (alto disponible entre el título y el panel)
  useEffect(() => {
    const medir = () =>
      setAncho(
        Math.min(
          320,
          window.innerWidth * 0.74,
          ((window.innerHeight - 330) / 1.45) * 1,
        ),
      );
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  // La cámara sigue cerca mientras se abre la bola; solo se aleja al volver a la sala
  const cerca = fase !== "sala";

  function empezar() {
    if (!modo) return;
    setError(null);
    navigator.vibrate?.(15);
    // Cuánto hay que mover la escena para que el foco quede en el centro de la pantalla
    const r = caja.current?.getBoundingClientRect();
    if (r) {
      setCamara({
        x: window.innerWidth / 2 - (r.left + FOCO.x * ancho),
        y: window.innerHeight * 0.46 - (r.top + FOCO.y * ancho),
      });
    }
    setFase("acercando");
  }

  async function girar() {
    if (!modo || fase !== "acercando") return;
    setFase("girando");
    const espera = new Promise((r) => setTimeout(r, 1700));
    try {
      const [t] = await Promise.all([tirar(modo === "gratis"), espera]);
      avisarCambioSaldo();
      avisarLigaDeCarta(t.rareza);
      setFase("soltando");
      navigator.vibrate?.([20, 60, 30]);
      await new Promise((r) => setTimeout(r, 1500));
      setTirada(t);
      setFase("revelado");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "La máquina se ha atascado. Inténtalo otra vez.",
      );
      setFase("sala");
      cargar();
    }
  }

  function otra() {
    setTirada(null);
    setFase("sala");
    cargar();
  }

  const puedePagar = !!estado && estado.saldo >= estado.precio;
  const polvo = useMemo(() => POLVO, []);

  return (
    <div className="fixed inset-0 z-[60] overflow-hidden bg-[#040405] text-white select-none">
      {/* ── La sala: pared, arcos, suelo (se acerca un poco con la cámara) ── */}
      <motion.div
        aria-hidden
        className="absolute inset-0"
        animate={{ scale: cerca ? 1.25 : 1, y: cerca ? -40 : 0 }}
        transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}
      >
        {/* Pared con un leve tono rojo */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 55% at 50% 38%, #1a0709 0%, #0b0405 45%, #040405 80%)",
          }}
        />
        {/* Arcos al fondo, apenas iluminados por el rebote del foco */}
        {[-1, 1].map((lado) =>
          [0, 1].map((k) => (
            <div
              key={`${lado}${k}`}
              className="absolute top-[14%] h-[52%] rounded-t-full"
              style={{
                width: `${16 - k * 3}%`,
                left: lado < 0 ? `${6 + k * 16}%` : undefined,
                right: lado > 0 ? `${6 + k * 16}%` : undefined,
                background: "linear-gradient(180deg, #0f0708 0%, #070304 100%)",
                boxShadow: `inset ${-lado * 2}px 2px 0 rgba(255,220,170,${0.05 + k * 0.04})`,
                opacity: 0.9,
              }}
            />
          )),
        )}
        {/* Suelo */}
        <div
          className="absolute inset-x-0 bottom-0 h-[38%]"
          style={{
            background:
              "linear-gradient(180deg, #070405 0%, #0c0809 40%, #040405 100%)",
            boxShadow: "inset 0 1px 0 rgba(255,220,170,.06)",
          }}
        />
        {/* Charco de luz en el suelo */}
        <div
          className="absolute left-1/2 h-[16%] w-[90%] max-w-[560px] -translate-x-1/2 rounded-[50%]"
          style={{
            top: "66%",
            background:
              "radial-gradient(ellipse at center, rgba(255,226,170,.28) 0%, rgba(255,200,120,.08) 45%, transparent 70%)",
            filter: "blur(4px)",
          }}
        />
      </motion.div>

      {/* ── Foco: lámpara arriba y haz de luz que cae solo sobre la máquina ── */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        animate={{
          opacity: fase === "revelado" ? 0.3 : 1,
          scale: cerca ? 1.3 : 1,
        }}
        transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}
        style={{ transformOrigin: "50% 60%" }}
      >
        <motion.div
          className="absolute inset-x-0 top-0 h-[78%]"
          style={{
            clipPath: "polygon(45% 0, 55% 0, 82% 100%, 18% 100%)",
            background:
              "linear-gradient(180deg, rgba(255,236,200,.42) 0%, rgba(255,228,180,.16) 45%, rgba(255,220,160,.05) 100%)",
            filter: "blur(10px)",
            mixBlendMode: "screen",
          }}
          animate={{ opacity: [0.92, 1, 0.95, 1, 0.92] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        />
        {/* Núcleo más brillante del haz */}
        <div
          className="absolute inset-x-0 top-0 h-[70%]"
          style={{
            clipPath: "polygon(48% 0, 52% 0, 66% 100%, 34% 100%)",
            background:
              "linear-gradient(180deg, rgba(255,245,225,.35), transparent)",
            filter: "blur(14px)",
            mixBlendMode: "screen",
          }}
        />
        {/* Lámpara */}
        <div className="absolute top-0 left-1/2 h-7 w-20 -translate-x-1/2 rounded-b-[40%] bg-gradient-to-b from-[#2a2a2e] to-[#121214] shadow-[0_8px_30px_rgba(255,230,180,.5)]">
          <div className="absolute -bottom-1 left-1/2 h-2 w-14 -translate-x-1/2 rounded-full bg-[#fff4dc] blur-[2px]" />
        </div>
        {/* Polvo flotando en la luz */}
        {polvo.map(([x, y, t, d, r], i) => (
          <span
            key={i}
            className="absolute rounded-full bg-[#fff1d6]"
            style={{
              left: `${x}%`,
              top: `${y}%`,
              width: t,
              height: t,
              opacity: 0,
              animation: `polvo ${d}s linear ${r}s infinite`,
            }}
          />
        ))}
      </motion.div>

      {/* Viñeta: todo lo que no toca el foco se hunde en negro */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 65% 60% at 50% 48%, transparent 40%, rgba(0,0,0,.85) 100%)",
        }}
      />

      {/* ── Arriba: salir, título y saldo ── */}
      <motion.div
        className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),14px)]"
        animate={{ opacity: cerca ? 0 : 1, y: cerca ? -20 : 0 }}
        style={{ pointerEvents: cerca ? "none" : "auto" }}
      >
        <button
          type="button"
          onClick={() =>
            window.history.length > 1 ? router.back() : router.push("/")
          }
          aria-label="Salir de la sala"
          className="flex size-10 items-center justify-center rounded-full bg-white/10 text-xl ring-1 ring-white/15 backdrop-blur active:scale-90"
        >
          ←
        </button>
        <div className="flex items-center gap-2">
          {estado && (
            <span className="flex items-center gap-1.5 rounded-full bg-white/10 py-1 pr-3 pl-1 text-sm font-bold tabular-nums ring-1 ring-white/15 backdrop-blur">
              <Moneda tamano={24} /> {estado.saldo}
            </span>
          )}
          <button
            type="button"
            onClick={() => setInfo(true)}
            aria-label="Probabilidades y reglas"
            className="flex size-10 items-center justify-center rounded-full bg-white/10 font-serif text-lg font-bold italic ring-1 ring-white/15 backdrop-blur active:scale-90"
          >
            i
          </button>
        </div>
      </motion.div>

      <motion.h1
        className="absolute inset-x-0 top-[max(calc(env(safe-area-inset-top)+64px),74px)] text-center text-[34px] leading-none font-black tracking-[0.18em] uppercase italic"
        style={{
          background:
            "linear-gradient(180deg, #fff6dd 0%, #f5c76b 55%, #a8741e 100%)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
          filter: "drop-shadow(0 0 18px rgba(245,180,80,.35))",
        }}
        animate={{ opacity: cerca ? 0 : 1, y: cerca ? -30 : 0 }}
      >
        Gachapón
      </motion.h1>

      {/* ── La máquina, con la cámara que se acerca ── */}
      <div className="absolute inset-x-0 top-[max(calc(env(safe-area-inset-top)+118px),128px)] flex justify-center">
        <motion.div
          ref={caja}
          style={{
            originX: `${FOCO.x * ancho}px`,
            originY: `${FOCO.y * ancho}px`,
          }}
          animate={
            cerca
              ? { scale: ZOOM, x: camara.x, y: camara.y }
              : { scale: 1, x: 0, y: 0 }
          }
          transition={{ duration: 1.1, ease: [0.65, 0, 0.35, 1] }}
        >
          <Maquina
            ancho={ancho}
            activa={fase === "acercando"}
            agitando={fase === "girando"}
            soltando={fase === "soltando"}
            onGirar={girar}
          />
        </motion.div>
      </div>

      {/* Indicación para girar la manivela */}
      <AnimatePresence>
        {fase === "acercando" && (
          <motion.div
            className="pointer-events-none absolute inset-x-0 bottom-[12%] flex flex-col items-center gap-2 text-center"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 1 } }}
            exit={{ opacity: 0 }}
          >
            <motion.span
              className="text-4xl"
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
            >
              ↻
            </motion.span>
            <p className="text-lg font-black tracking-wide">Gira la manivela</p>
            <p className="text-xs text-white/60">
              Arrastra en círculo o tócala
            </p>
          </motion.div>
        )}
        {fase === "girando" && (
          <motion.p
            className="pointer-events-none absolute inset-x-0 bottom-[14%] text-center text-lg font-black tracking-wide"
            initial={{ opacity: 0 }}
            animate={{
              opacity: [0.4, 1, 0.4],
              transition: { duration: 1, repeat: Infinity },
            }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
          >
            Mezclando bolas…
          </motion.p>
        )}
      </AnimatePresence>

      {/* Volver atrás antes de girar */}
      <AnimatePresence>
        {fase === "acercando" && (
          <motion.button
            type="button"
            onClick={() => setFase("sala")}
            aria-label="Cancelar"
            className="absolute top-[max(env(safe-area-inset-top),14px)] left-4 flex size-10 items-center justify-center rounded-full bg-white/10 text-lg ring-1 ring-white/15 backdrop-blur active:scale-90"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.8 } }}
            exit={{ opacity: 0 }}
          >
            ✕
          </motion.button>
        )}
      </AnimatePresence>

      {/* ── Panel de abajo: elegir tirada y tirar ── */}
      <motion.div
        className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-5 pb-[max(env(safe-area-inset-bottom),18px)]"
        animate={{ opacity: cerca ? 0 : 1, y: cerca ? 60 : 0 }}
        transition={{ duration: 0.5 }}
        style={{ pointerEvents: cerca ? "none" : "auto" }}
      >
        {usuario === null ? (
          <Link
            href="/login?siguiente=/gachapon"
            className="w-full max-w-sm rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 py-4 text-center font-black text-amber-950"
          >
            Entra para tirar
          </Link>
        ) : (
          <>
            <AnimatePresence>
              {error && (
                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-full bg-red-500/20 px-4 py-1.5 text-center text-sm font-semibold text-red-200 ring-1 ring-red-400/30"
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            <div className="flex w-full max-w-sm gap-2">
              <Opcion
                activa={modo === "gratis"}
                deshabilitada={!estado?.gratis}
                onClick={() => setModo("gratis")}
                titulo="🎁 Gratis"
                detalle={
                  estado?.gratis ? "1 al día · hasta muy rara" : "Vuelve mañana"
                }
              />
              <Opcion
                activa={modo === "pago"}
                deshabilitada={!puedePagar}
                onClick={() => setModo("pago")}
                titulo={
                  <span className="flex items-center gap-1">
                    <Moneda tamano={16} /> {estado?.precio ?? 50}
                  </span>
                }
                detalle={
                  puedePagar ? "Todas las rarezas" : "Te faltan Bilardines"
                }
              />
            </div>

            <motion.button
              type="button"
              onClick={empezar}
              disabled={!modo}
              whileTap={{ scale: 0.96 }}
              className="relative w-full max-w-sm overflow-hidden rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 py-4 text-lg font-black tracking-[0.2em] text-amber-950 uppercase shadow-[0_0_30px_rgba(245,180,60,.35)] disabled:opacity-40"
            >
              <motion.span
                aria-hidden
                className="absolute inset-y-0 w-1/4 -skew-x-12 bg-white/50"
                initial={{ x: "-200%" }}
                animate={{ x: "500%" }}
                transition={{
                  duration: 1.6,
                  repeat: Infinity,
                  repeatDelay: 2.2,
                }}
              />
              <span className="relative">Tirar</span>
            </motion.button>

            {estado && (
              <p className="text-center text-xs text-white/50">
                Épica asegurada{" "}
                {estado.seguro === 1
                  ? "en la próxima tirada de pago"
                  : `en ${estado.seguro} tiradas de pago`}
              </p>
            )}
          </>
        )}
      </motion.div>

      {/* Probabilidades y reglas */}
      <Hoja
        abierta={info}
        onCerrar={() => setInfo(false)}
        titulo="Cómo funciona"
      >
        <ul className="flex flex-col gap-1.5">
          {PROBABILIDADES.map(([r, p]) => (
            <li key={r} className="flex items-center gap-2 text-sm">
              <span
                className="size-2.5 rounded-full"
                style={{ background: RAREZAS[r].color }}
              />
              <span className="flex-1 font-semibold">{RAREZAS[r].nombre}</span>
              <span className="tabular-nums text-texto-3">
                {p.toLocaleString("es-ES")} %
              </span>
            </li>
          ))}
        </ul>
        {estado && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold">Épica asegurada</span>
              <span className="text-texto-3">
                {estado.seguro === 1
                  ? "¡en la próxima de pago!"
                  : `en ${estado.seguro} tiradas de pago`}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-superficie-3">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${((20 - estado.seguro) / 19) * 100}%`,
                  background: `linear-gradient(90deg, ${RAREZAS["épica"].color}, ${RAREZAS.legendaria.color})`,
                }}
              />
            </div>
          </div>
        )}
        <ul className="mt-5 flex flex-col gap-2 text-sm text-texto-2">
          <li>🎁 Una tirada gratis al día (común, rara o muy rara).</li>
          <li>
            🪙 Cada tirada de pago cuesta 50 Bilardines y puede dar cualquier
            rareza.
          </li>
          <li>
            ♻️ Las repetidas se convierten en Bilardines: de 5 (común) a 50
            (mítica).
          </li>
          <li>📖 Completar una página del álbum tiene premio.</li>
        </ul>
      </Hoja>

      <AnimatePresence>
        {tirada && fase === "revelado" && (
          <Revelado
            tirada={tirada}
            onOtra={otra}
            onAlbum={() => router.push("/cartas")}
            puedeOtra
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function Opcion({
  activa,
  deshabilitada,
  onClick,
  titulo,
  detalle,
}: {
  activa: boolean;
  deshabilitada: boolean;
  onClick: () => void;
  titulo: React.ReactNode;
  detalle: string;
}) {
  return (
    <button
      type="button"
      disabled={deshabilitada}
      onClick={onClick}
      className={`flex-1 rounded-2xl p-3 text-left ring-1 backdrop-blur transition-all active:scale-95 disabled:opacity-35 ${
        activa
          ? "bg-amber-400/20 ring-amber-300/70 shadow-[0_0_20px_rgba(245,180,60,.25)]"
          : "bg-white/5 ring-white/10"
      }`}
    >
      <span className="block text-sm font-black">{titulo}</span>
      <span className="block text-[11px] text-white/60">{detalle}</span>
    </button>
  );
}
