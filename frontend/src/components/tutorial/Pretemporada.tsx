"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Moneda from "@/components/ui/Moneda";
import { avisarCambioSaldo } from "@/lib/bilardines";
import { getOneSignal } from "@/lib/onesignal";
import { cobrarMision, getPretemporada, MISIONES, type EstadoPretemporada, type Mision } from "@/lib/pretemporada";
import { useUsuario } from "@/lib/useUsuario";

// Misiones de "Pretemporada" en el Inicio: 4 cosas para empezar a usar la app,
// cada una con su premio. Desaparece cuando están todas cobradas.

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

  if (!usuario || !estado) return null;
  const misiones = estado.misiones.map((m) => ({ ...m, hecha: m.mision === "avisos" ? avisos : Boolean(m.hecha) }));
  const cobradas = misiones.filter((m) => m.cobrada).length;
  if (cobradas === misiones.length && !ganado) return null;

  return (
    <section data-tutorial="pretemporada" className="pizarra relative overflow-hidden rounded-[1.6rem] px-5 pt-4 pb-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="tiza text-lg leading-none opacity-70">Antes de empezar la liga</p>
          <h2 className="tiza text-3xl leading-tight font-bold">Pretemporada</h2>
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
            <li key={m.mision} className="relative flex items-center gap-3 rounded-2xl bg-black/20 px-3 py-2.5">
              <span className="text-2xl">{m.cobrada ? "✅" : info.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className={`tiza block text-xl leading-tight font-bold ${m.cobrada ? "line-through opacity-60" : ""}`}>
                  {info.titulo}
                </span>
                {!m.cobrada && !m.hecha && <span className="block text-xs text-[#f3f1e8]/60">{info.texto}</span>}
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
                  {cobrando === m.mision ? "…" : <>Cobrar +{estado.premio}</>} <Moneda tamano={16} />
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
    </section>
  );
}
