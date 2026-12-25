"use client";

import { AnimatePresence, motion, useAnimationControls } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import Carta3D from "@/components/cartas/Carta3D";
import Moneda from "@/components/ui/Moneda";
import { RAREZAS, dorsoCarta, numeroCarta, tituloPagina, type Rareza, type Tirada } from "@/lib/cartas";

type Fase = "bola" | "agitando" | "abriendo" | "carta";

// Cuántas veces se agita la bola antes de abrirse (más suspense cuanto más rara)
const SACUDIDAS: Record<Rareza, number> = { común: 1, rara: 1, "muy rara": 2, épica: 2, legendaria: 3, mítica: 3 };
const GORDA = (r: Rareza) => r === "legendaria" || r === "mítica";

/**
 * Lo que pasa después de girar la manilla: la bola cae al centro, la tocas,
 * se agita, se abre con un estallido del color de la rareza y sale la carta
 * de espaldas para darse la vuelta.
 */
export default function Revelado({
  tirada,
  onOtra,
  onAlbum,
  puedeOtra,
  directo = false,
}: {
  tirada: Tirada | null;
  onOtra: () => void;
  onAlbum: () => void;
  puedeOtra: boolean;
  directo?: boolean; // la bola ya se ha abierto en la escena 3D: sale directamente la carta
}) {
  const [fase, setFase] = useState<Fase>(directo ? "carta" : "bola");
  const bola = useAnimationControls();
  const [ancho, setAncho] = useState(260);

  useEffect(() => {
    const medir = () => setAncho(Math.min(300, window.innerWidth * 0.68, (window.innerHeight - 300) / 1.5));
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  const rareza = tirada ? RAREZAS[tirada.rareza] : null;

  // Partículas del estallido (ángulo, distancia, tamaño)
  const particulas = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        angulo: (i / 28) * Math.PI * 2 + (i % 3) * 0.2,
        distancia: 120 + ((i * 37) % 110),
        tamano: 4 + ((i * 13) % 8),
      })),
    [],
  );

  async function abrir() {
    if (!tirada || fase !== "bola") return;
    setFase("agitando");
    const n = SACUDIDAS[tirada.rareza];
    for (let i = 0; i < n; i++) {
      navigator.vibrate?.(GORDA(tirada.rareza) ? 60 : 25);
      await bola.start({
        rotate: [0, -18, 16, -12, 8, 0],
        x: [0, -10, 9, -6, 4, 0],
        scale: [1, 1.04, 1, 1.04, 1],
        transition: { duration: 0.55 },
      });
      await new Promise((r) => setTimeout(r, i === n - 1 ? 150 : 380));
    }
    navigator.vibrate?.(GORDA(tirada.rareza) ? [80, 40, 120] : 40);
    setFase("abriendo");
    setTimeout(() => setFase("carta"), GORDA(tirada.rareza) ? 900 : 550);
  }

  if (!tirada || !rareza) return null;
  const gorda = GORDA(tirada.rareza);
  const brilloBola =
    fase === "agitando" && (tirada.rareza === "épica" || gorda)
      ? `0 0 60px 20px ${rareza.brillo}`
      : "0 0 0 0 transparent";

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* Fondo: más oscuro cuanto más rara la carta */}
      <motion.div
        className="absolute inset-0 bg-black"
        initial={{ opacity: directo ? 0 : 0.7 }}
        animate={{ opacity: fase === "agitando" && gorda ? 0.97 : 0.93 }}
      />
      {fase === "carta" && (
        <motion.div
          aria-hidden
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{ background: `radial-gradient(circle at 50% 42%, ${rareza.brillo}, transparent 62%)` }}
        />
      )}

      {/* Rayos que giran detrás de la carta. Se pintan una vez a la mitad de tamaño y se
          amplían: a tamaño completo el móvil se atasca justo al salir la carta */}
      {(fase === "abriendo" || fase === "carta") && tirada.rareza !== "común" && (
        <motion.div
          aria-hidden
          className="absolute top-[42%] left-1/2 size-[90vmax] -translate-x-1/2 -translate-y-1/2"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: gorda ? 0.55 : 0.3, scale: 2, rotate: 360 }}
          transition={{ opacity: { duration: 0.6 }, scale: { duration: 0.8 }, rotate: { duration: 30, repeat: Infinity, ease: "linear" } }}
          style={{
            willChange: "transform",
            background: `repeating-conic-gradient(from 0deg, ${rareza.color}55 0deg 8deg, transparent 8deg 22deg)`,
            maskImage: "radial-gradient(circle, black 0%, transparent 45%)",
            WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 45%)",
          }}
        />
      )}

      {/* Destello blanco al abrir una legendaria o mítica */}
      <AnimatePresence>
        {fase === "abriendo" && gorda && (
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-white"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, times: [0, 0.25, 1] }}
          />
        )}
      </AnimatePresence>

      <div className="relative flex flex-col items-center" style={{ minHeight: ancho * 1.5 }}>
        {/* La bola */}
        <AnimatePresence>
          {(fase === "bola" || fase === "agitando") && (
            <motion.button
              type="button"
              onClick={abrir}
              aria-label="Abrir la bola"
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
              initial={{ y: 220, scale: 0.35 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 160, damping: 11 }}
            >
              <motion.span
                animate={bola}
                className="block rounded-full"
                style={{ boxShadow: brilloBola, transition: "box-shadow .4s" }}
              >
                {/* La misma bola que sale de la máquina: roja y con el escudo */}
                <span
                  className="relative flex size-[150px] items-center justify-center rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle at 32% 26%, rgba(255,255,255,.9) 0 7%, rgba(255,255,255,.25) 16%, transparent 32%), radial-gradient(circle at 50% 55%, #d0141f 0%, #9e0b15 60%, #4a0408 100%)",
                    boxShadow: "inset -10px -14px 28px rgba(0,0,0,.45), 0 12px 30px rgba(0,0,0,.5)",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/escudo-gachapon.webp" alt="" className="w-[42%] drop-shadow-md" />
                </span>
              </motion.span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Las dos mitades que salen volando al abrirse */}
        {fase === "abriendo" && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
            <motion.span
              className="absolute -top-[75px] -left-[75px] block h-[75px] w-[150px] rounded-t-full"
              style={{ background: "radial-gradient(circle at 32% 60%, rgba(255,255,255,.7) 0 6%, transparent 30%), linear-gradient(180deg, #e0202b, #b10f1b)" }}
              initial={{ y: 0, rotate: 0 }}
              animate={{ y: -320, x: -60, rotate: -70, opacity: 0 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            />
            <motion.span
              className="absolute top-0 -left-[75px] block h-[75px] w-[150px] rounded-b-full bg-gradient-to-b from-[#b10f1b] to-[#5a050b]"
              initial={{ y: 0, rotate: 0 }}
              animate={{ y: 320, x: 60, rotate: 50, opacity: 0 }}
              transition={{ duration: 0.8, ease: "easeIn" }}
            />
            {particulas.map((p, i) => (
              <motion.span
                key={i}
                className="absolute block rounded-full"
                style={{
                  width: p.tamano,
                  height: p.tamano,
                  background: i % 4 === 0 ? "#fff" : rareza.color,
                  boxShadow: `0 0 8px ${rareza.color}`,
                }}
                initial={{ x: 0, y: 0, opacity: 1 }}
                animate={{ x: Math.cos(p.angulo) * p.distancia, y: Math.sin(p.angulo) * p.distancia, opacity: 0 }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            ))}
          </div>
        )}

        {/* La carta: sale de espaldas y se da la vuelta */}
        {fase === "carta" && (
          <motion.div
            className="relative"
            style={{ width: ancho, height: ancho * 1.5, transformStyle: "preserve-3d", perspective: 1200 }}
            initial={{ scale: 0.2, rotateY: 180, y: 40 }}
            animate={{ scale: 1, rotateY: 0, y: 0 }}
            transition={{
              scale: { type: "spring", stiffness: 140, damping: 14 },
              y: { type: "spring", stiffness: 140, damping: 14 },
              rotateY: { delay: gorda ? 0.6 : 0.25, duration: 0.7, ease: [0.3, 1.4, 0.5, 1] },
            }}
          >
            <div className="absolute inset-0" style={{ backfaceVisibility: "hidden" }}>
              <Carta3D carta={tirada} ancho={ancho} real />
            </div>
            <div
              className="absolute inset-0"
              style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={dorsoCarta(tirada)}
                alt=""
                className="size-full"
                style={{ filter: `drop-shadow(0 0 18px ${rareza.color})` }}
              />
            </div>
          </motion.div>
        )}
      </div>

      {/* Texto */}
      <div className="relative mt-6 min-h-36 text-center text-white">
        {fase === "bola" && (
          <motion.p
            className="text-lg font-bold"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1.6, repeat: Infinity, delay: 0.6 }}
          >
            Toca la bola para abrirla
          </motion.p>
        )}
        {fase === "carta" && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: gorda ? 1.2 : 0.8 }}
          >
            <p className="text-sm font-black tracking-[0.25em]" style={{ color: rareza.color }}>
              {rareza.nombre.toUpperCase()} · {numeroCarta(tirada.numero)}
            </p>
            <h2 className="mt-1 text-2xl font-black">{tirada.nombre}</h2>
            {tirada.nueva ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm font-black text-sevilla">
                ¡NUEVA! · eres el nº {tirada.serie} en tenerla
              </p>
            ) : (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-bold">
                Repetida · +{tirada.devuelto} <Moneda tamano={18} />
              </p>
            )}
            {/* Página (o álbum) completada con esta carta */}
            {tirada.premios?.map((p, i) => (
              <motion.div
                key={p.pagina}
                initial={{ opacity: 0, scale: 0.6, rotate: -4 }}
                animate={{ opacity: 1, scale: [0.6, 1.12, 1], rotate: 0 }}
                transition={{ delay: (gorda ? 2.2 : 1.7) + i * 0.5, duration: 0.6 }}
                className="relative mt-3 overflow-hidden rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-amber-600 px-4 py-3 text-amber-950 shadow-lg shadow-amber-500/40"
              >
                <motion.span
                  aria-hidden
                  className="absolute inset-y-0 w-1/3 -skew-x-12 bg-white/50"
                  initial={{ x: "-150%" }}
                  animate={{ x: "400%" }}
                  transition={{ delay: (gorda ? 2.5 : 2) + i * 0.5, duration: 1.1, repeat: Infinity, repeatDelay: 1.5 }}
                />
                <p className="relative text-xs font-black tracking-widest uppercase">
                  {p.pagina === "album" ? "🏆 ¡Álbum completo!" : "📖 ¡Página completa!"}
                </p>
                <p className="relative flex items-center justify-center gap-1.5 text-lg font-black">
                  {p.pagina === "album" ? "Tienes todas las cartas" : tituloPagina(p.pagina)} · +{p.premio}{" "}
                  <Moneda tamano={20} />
                </p>
              </motion.div>
            ))}
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={onAlbum}
                className="flex-1 rounded-full bg-white/15 px-5 py-3 font-bold whitespace-nowrap ring-1 ring-white/25 active:scale-95"
              >
                Al álbum
              </button>
              {puedeOtra && (
                <button
                  type="button"
                  onClick={onOtra}
                  className="flex-1 rounded-full bg-white px-5 py-3 font-black whitespace-nowrap text-sevilla active:scale-95"
                >
                  Otra tirada
                </button>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
