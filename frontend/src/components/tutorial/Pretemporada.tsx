"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Moneda from "@/components/ui/Moneda";
import { avisarCambioSaldo } from "@/lib/bilardines";
import { activarAvisos as darDeAlta, getOneSignal } from "@/lib/onesignal";
import {
  cobrarMision,
  getPretemporada,
  MISIONES,
  type EstadoPretemporada,
  type Mision,
} from "@/lib/pretemporada";
import { useUsuario } from "@/lib/useUsuario";

// Misiones de "Pretemporada": 4 cosas para empezar a usar la app, cada una con
// su premio. Es una pizarrita flotante en una esquina, en todas las páginas;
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
      await darDeAlta();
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
  // En la porra, por encima de la barra del boleto (que va justo sobre la de abajo)
  const enPorra = ruta === "/porra";
  const posicion = enGachapon
    ? "top-[max(env(safe-area-inset-top),16px)] left-16 z-[65]"
    : enPorra
      ? "right-3 bottom-[calc(max(env(safe-area-inset-bottom),12px)+148px)] z-[45]"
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
        className={`pizarra fixed flex items-center gap-1.5 rounded-2xl !border-4 px-3 py-1.5 ${posicion}`}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileTap={{ scale: 0.92 }}
      >
        <span className="text-lg">📋</span>
        <span className="tiza text-xl leading-none font-bold">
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
              className={`pizarra fixed ${enGachapon ? "z-[67]" : "z-[47]"} w-[min(calc(100vw-24px),360px)] overflow-hidden rounded-[1.6rem] px-5 pt-4 pb-5 ${
                enGachapon
                  ? "top-[max(env(safe-area-inset-top),16px)] left-3 mt-14"
                  : enPorra
                    ? "right-3 bottom-[calc(max(env(safe-area-inset-bottom),12px)+196px)]"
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
                  <p className="tiza text-lg leading-none opacity-70">
                    Antes de empezar la liga
                  </p>
                  <h2 className="tiza text-3xl leading-tight font-bold">
                    Pretemporada
                  </h2>
                </div>
                <p className="tiza pb-1 text-2xl font-bold">
                  {cobradas}/{misiones.length}
                </p>
              </div>
              {/* Progreso, como una raya de tiza */}
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-[#f3f1e8]"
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
                      className="relative flex items-center gap-3 rounded-2xl bg-black/20 px-3 py-2.5"
                    >
                      <span className="text-2xl">
                        {m.cobrada ? "✅" : info.emoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`tiza block text-xl leading-tight font-bold ${m.cobrada ? "line-through opacity-60" : ""}`}
                        >
                          {info.titulo}
                        </span>
                        {!m.cobrada && !m.hecha && (
                          <span className="block text-xs text-[#f3f1e8]/60">
                            {info.texto}
                          </span>
                        )}
                      </span>
                      {m.cobrada ? (
                        <span className="flex items-center gap-1 text-sm font-bold text-[#f3f1e8]/50">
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
                          className="tiza shrink-0 rounded-full border-2 border-[#f3f1e8]/80 px-3 py-0.5 text-lg font-bold active:scale-95"
                        >
                          {cobrando === "avisos" ? "…" : "Activar"}
                        </button>
                      ) : (
                        <Link
                          href={info.href}
                          className="tiza shrink-0 rounded-full border-2 border-[#f3f1e8]/80 px-3 py-0.5 text-lg font-bold active:scale-95"
                        >
                          Ir →
                        </Link>
                      )}
                      <AnimatePresence>
                        {ganado === m.mision && (
                          <motion.span
                            className="tiza pointer-events-none absolute right-6 text-3xl font-bold text-[#ffd76a]"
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
                className="tiza mt-3 w-full text-center text-lg opacity-60"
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
