"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Moneda from "@/components/ui/Moneda";
import { avisarCambioSaldo } from "@/lib/bilardines";
import { getOneSignal } from "@/lib/onesignal";
import {
  cobrarMision,
  getPretemporada,
  MISIONES,
  type EstadoPretemporada,
  type Mision,
} from "@/lib/pretemporada";
import { useUsuario } from "@/lib/useUsuario";

// Misiones de "Pretemporada": 4 cosas para empezar a usar la app, cada una con
// su premio. Es una ventanita flotante en una esquina, en todas las páginas;
// al tocarla se abre la lista. Desaparece cuando están todas cobradas.

async function avisosActivos(): Promise<boolean> {
  const os = await getOneSignal();
  return Boolean(os?.User.PushSubscription.optedIn);
}

export default function Pretemporada() {
  const usuario = useUsuario();
  const [estado, setEstado] = useState<EstadoPretemporada | null>(null);
  const [avisos, setAvisos] = useState(false);
  const [cobrando, setCobrando] = useState<Mision | null>(null);
  const [ganado, setGanado] = useState<Mision | null>(null);
  const [abierta, setAbierta] = useState(false);
  const ruta = usePathname();

  const cargar = useCallback(async () => {
    const [e, a] = await Promise.all([getPretemporada(), avisosActivos()]);
    setEstado(e);
    setAvisos(a);
  }, []);

  useEffect(() => {
    if (!usuario) return;
    const t = setTimeout(cargar, 0);
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [usuario, cargar]);

  // Al cambiar de página se vuelve a mirar (p. ej. al volver de hacer la porra)
  useEffect(() => {
    if (!usuario) return;
    const t = setTimeout(() => {
      cargar();
      setAbierta(false);
    }, 0);
    return () => clearTimeout(t);
  }, [ruta, usuario, cargar]);

  async function cobrar(m: Mision) {
    setCobrando(m);
    const pagada = await cobrarMision(m);
    setCobrando(null);
    if (pagada) {
      setGanado(m);
      avisarCambioSaldo();
      setTimeout(() => setGanado(null), 1600);
    }
    cargar();
  }

  async function activarAvisos() {
    setCobrando("avisos");
    try {
      const os = await getOneSignal();
      if (os) {
        await os.Notifications.requestPermission();
        if (os.Notifications.permission) await os.User.PushSubscription.optIn();
      }
    } finally {
      setCobrando(null);
    }
    // OneSignal tarda un poco en apuntarlo
    if (await avisosActivos()) setTimeout(() => cobrar("avisos"), 3000);
  }

  if (!usuario || !estado || ruta.startsWith("/login")) return null;
  const misiones = estado.misiones.map((m) => ({
    ...m,
    hecha: m.mision === "avisos" ? avisos : Boolean(m.hecha),
  }));
  const cobradas = misiones.filter((m) => m.cobrada).length;
  if (cobradas === misiones.length && !ganado) return null;
  const porCobrar = misiones.filter((m) => m.hecha && !m.cobrada).length;
  // En el gachapón no hay barra de abajo y abajo está el botón de tirar
  const enGachapon = ruta.startsWith("/gachapon");
  const posicion = enGachapon
    ? "top-[max(env(safe-area-inset-top),16px)] left-16 z-[65]"
    : "right-3 bottom-[calc(max(env(safe-area-inset-bottom),12px)+84px)] z-[45]";

  return (
    <>
      {/* Botón de la esquina */}
      <motion.button
        type="button"
        data-tutorial="pretemporada"
        onClick={() => setAbierta((a) => !a)}
        aria-expanded={abierta}
        aria-label={`Pretemporada: ${cobradas} de ${misiones.length} misiones`}
        className={`fixed flex items-center gap-1.5 rounded-full border border-borde bg-superficie px-3.5 py-2 shadow-xl shadow-black/25 ${posicion}`}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileTap={{ scale: 0.92 }}
      >
        <span className="text-lg">📋</span>
        <span className="text-sm font-black tabular-nums">
          {cobradas}/{misiones.length}
        </span>
        {porCobrar > 0 && (
          <motion.span
            className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-gradient-to-b from-amber-200 to-amber-500 text-[11px] font-black text-amber-950 shadow"
            animate={{ scale: [1, 1.25, 1] }}
            transition={{ duration: 1.2, repeat: Infinity }}
          >
            {porCobrar}
          </motion.span>
        )}
      </motion.button>

      <AnimatePresence>
        {abierta && (
          <>
            <motion.div
              key="fondo"
              className={`fixed inset-0 ${enGachapon ? "z-[66]" : "z-[46]"} bg-black/40`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAbierta(false)}
            />
            <motion.section
              key="panel"
              className={`fixed ${enGachapon ? "z-[67]" : "z-[47]"} w-[min(calc(100vw-24px),360px)] overflow-hidden rounded-[1.75rem] border border-borde bg-superficie px-5 pt-4 pb-4 shadow-2xl shadow-black/30 ${
                enGachapon
                  ? "top-[max(env(safe-area-inset-top),16px)] left-3 mt-14"
                  : "right-3 bottom-[calc(max(env(safe-area-inset-bottom),12px)+132px)]"
              }`}
              style={{
                transformOrigin: enGachapon ? "top left" : "bottom right",
              }}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            >
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="etiqueta">
                    Antes de empezar la liga
                  </p>
                  <h2 className="text-2xl font-black tracking-tight">
                    Pretemporada
                  </h2>
                </div>
                <p className="pb-1 text-xl font-black tabular-nums">
                  {cobradas}/{misiones.length}
                </p>
              </div>
              {/* Progreso */}
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-superficie-3">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500"
                  initial={false}
                  animate={{ width: `${(cobradas / misiones.length) * 100}%` }}
                />
              </div>

              <ul className="mt-3 flex flex-col gap-2">
                {misiones.map((m) => {
                  const info = MISIONES[m.mision];
                  return (
                    <li
                      key={m.mision}
                      className="relative flex items-center gap-3 rounded-2xl bg-superficie-2 px-3 py-2.5"
                    >
                      <span className="text-2xl">
                        {m.cobrada ? "✅" : info.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm leading-tight font-bold ${m.cobrada ? "text-texto-4 line-through" : ""}`}
                        >
                          {info.titulo}
                        </span>
                        {!m.cobrada && !m.hecha && (
                          <span className="block text-xs text-texto-3">
                            {info.texto}
                          </span>
                        )}
                      </span>
                      {m.cobrada ? (
                        <span className="flex items-center gap-1 text-sm font-bold text-texto-4">
                          +{estado.premio} <Moneda tamano={16} />
                        </span>
                      ) : m.hecha ? (
                        <button
                          type="button"
                          onClick={() => cobrar(m.mision)}
                          disabled={cobrando !== null}
                          className="flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-b from-amber-200 to-amber-500 px-3 py-1.5 text-sm font-black text-amber-950 shadow-lg shadow-amber-500/30 active:scale-95 disabled:opacity-60"
                        >
                          {cobrando === m.mision ? (
                            "…"
                          ) : (
                            <>Cobrar +{estado.premio}</>
                          )}{" "}
                          <Moneda tamano={16} />
                        </button>
                      ) : m.mision === "avisos" ? (
                        <button
                          type="button"
                          onClick={activarAvisos}
                          disabled={cobrando !== null}
                          className="shrink-0 rounded-full bg-sevilla px-3.5 py-1.5 text-xs font-bold text-white active:scale-95"
                        >
                          {cobrando === "avisos" ? "…" : "Activar"}
                        </button>
                      ) : (
                        <Link
                          href={info.href}
                          className="shrink-0 rounded-full bg-sevilla px-3.5 py-1.5 text-xs font-bold text-white active:scale-95"
                        >
                          Ir →
                        </Link>
                      )}
                      <AnimatePresence>
                        {ganado === m.mision && (
                          <motion.span
                            className="pointer-events-none absolute right-6 text-2xl font-black text-amber-500"
                            initial={{ y: 0, opacity: 1 }}
                            animate={{ y: -40, opacity: 0 }}
                            transition={{ duration: 1.4 }}
                          >
                            +{estado.premio}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                onClick={() => setAbierta(false)}
                className="mt-3 w-full text-center text-sm font-semibold text-texto-3"
              >
                Cerrar
              </button>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
