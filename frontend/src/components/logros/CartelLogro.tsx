"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Medalla, { NOMBRE_NIVEL } from "@/components/logros/Medalla";
import { EVENTO_LOGRO } from "@/lib/avisoLogro";
import { getLogros, logrosSinAvisar, marcarAvisados, type Logro } from "@/lib/logros";
import { tutorialEnCurso } from "@/lib/tutorial";
import { useUsuario } from "@/lib/useUsuario";

const DURACION = 5000;
const DESCANSO = 20_000; // entre comprobaciones al cambiar de página

// Un logro, o varios a la vez (la primera vez que entra alguien que ya tenía unos cuantos)
type Cartel = { id: string; logro: Logro; varios: number };

// Ahora no es momento: a mitad de una tirada o con el tutorial abierto
const ocupado = () => document.body.dataset.tirando === "1" || tutorialEnCurso();

// Cartel que baja desde arriba al conseguir un logro, como en las consolas.
// Solo dentro de la app: no es una notificación del móvil.
export default function CartelLogro() {
  const usuario = useUsuario();
  const router = useRouter();
  const ruta = usePathname();
  const id = usuario?.id;
  const [cola, setCola] = useState<Cartel[]>([]);
  const [visible, setVisible] = useState(false);
  const ultima = useRef(0);
  const actual = cola[0];

  const mirar = useCallback(async () => {
    if (!id) return;
    ultima.current = Date.now();
    const logros = await getLogros().catch(() => null);
    if (!logros) return;
    const nuevos = logrosSinAvisar(id, logros);
    if (nuevos.length === 0) return;
    marcarAvisados(id, logros);
    setCola((c) => [
      ...c,
      ...(nuevos.length > 3
        ? [{ id: "varios", logro: nuevos[nuevos.length - 1], varios: nuevos.length }]
        : nuevos.map((logro) => ({ id: logro.id, logro, varios: 1 }))),
    ]);
  }, [id]);

  // Al hacer algo que puede dar un logro, y al volver a la app
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && Date.now() - ultima.current > DESCANSO && mirar();
    window.addEventListener(EVENTO_LOGRO, mirar);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.removeEventListener(EVENTO_LOGRO, mirar);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [mirar]);

  // Al entrar y al cambiar de página (los puntos de la porra llegan solos)
  useEffect(() => {
    if (Date.now() - ultima.current < DESCANSO) return;
    const t = setTimeout(mirar, 1200);
    return () => clearTimeout(t);
  }, [ruta, mirar]);

  // Enseña el primero de la cola en cuanto se pueda
  useEffect(() => {
    if (!actual || visible) return;
    const t = setInterval(() => {
      if (ocupado()) return;
      clearInterval(t);
      navigator.vibrate?.([30, 50, 60]);
      setVisible(true);
    }, 500);
    return () => clearInterval(t);
  }, [actual, visible]);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => setVisible(false), DURACION);
    return () => clearTimeout(t);
  }, [visible, actual]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),12px)] z-[90] flex justify-center px-3"
    >
      <AnimatePresence onExitComplete={() => setCola((c) => c.slice(1))}>
        {visible && actual && (
          <motion.button
            key={actual.id}
            type="button"
            onClick={() => {
              setVisible(false);
              router.push("/logros");
            }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.8, bottom: 0.1 }}
            onDragEnd={(_, info) => {
              if (info.offset.y < -20 || info.velocity.y < -200) setVisible(false);
            }}
            className="pointer-events-auto relative flex w-full max-w-sm touch-none items-center gap-4 overflow-hidden rounded-3xl bg-superficie p-3.5 pr-5 text-left text-texto shadow-2xl ring-1 shadow-black/30 ring-borde"
            initial={{ y: -140, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -140, opacity: 0, transition: { duration: 0.25 } }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
          >
            {/* Destello que cruza el cartel una vez */}
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-amber-300/40 to-transparent"
              initial={{ x: "-150%" }}
              animate={{ x: "450%" }}
              transition={{ delay: 0.45, duration: 0.9, ease: "easeInOut" }}
            />
            <motion.span
              className="flex"
              initial={{ scale: 0.3, rotate: -60 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 240, damping: 11, delay: 0.15 }}
            >
              <Medalla logro={actual.logro} tamano={58} />
            </motion.span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-black tracking-wider text-acento uppercase">
                {actual.varios > 1 ? "¡Logros conseguidos!" : `Logro conseguido · ${NOMBRE_NIVEL[actual.logro.nivel]}`}
              </span>
              <span className="block truncate text-lg leading-tight font-black">
                {actual.varios > 1 ? `Ya tienes ${actual.varios} medallas` : actual.logro.titulo}
              </span>
              <span className="block text-xs leading-snug text-texto-3">
                {actual.varios > 1 ? "Toca para verlas todas." : actual.logro.texto}
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
