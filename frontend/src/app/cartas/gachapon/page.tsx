"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Maquina from "@/components/cartas/Maquina";
import Revelado from "@/components/cartas/Revelado";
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

export default function GachaponPage() {
  const usuario = useUsuario();
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoGachapon | null>(null);
  const [modo, setModo] = useState<Modo | null>(null);
  const [agitando, setAgitando] = useState(false);
  const [tirada, setTirada] = useState<Tirada | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ancho, setAncho] = useState(280);

  const cargar = useCallback(() => {
    getEstadoGachapon()
      .then((e) => {
        setEstado(e);
        // Por defecto, la gratis si queda; si no, la de pago si hay saldo
        setModo(e.gratis ? "gratis" : e.saldo >= e.precio ? "pago" : null);
      })
      .catch(() => setError("No se ha podido conectar con la máquina."));
  }, []);

  useEffect(() => {
    if (usuario) cargar();
  }, [usuario, cargar]);

  useEffect(() => {
    const medir = () => setAncho(Math.min(300, window.innerWidth - 64));
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  async function girar() {
    if (!modo) return;
    setError(null);
    setAgitando(true);
    const espera = new Promise((r) => setTimeout(r, 1600));
    try {
      const [t] = await Promise.all([tirar(modo === "gratis"), espera]);
      avisarCambioSaldo();
      avisarLigaDeCarta(t.rareza);
      setTirada(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "La máquina se ha atascado. Inténtalo otra vez.");
      cargar();
    } finally {
      setAgitando(false);
    }
  }

  function otra() {
    setTirada(null);
    cargar();
  }

  if (usuario === null) {
    return (
      <div className="tarjeta mt-6 flex flex-col items-center gap-3 p-8 text-center">
        <span className="text-5xl">🎰</span>
        <p className="font-medium">Entra con tu cuenta para usar el gachapón.</p>
        <Link href="/login" className="rounded-full bg-sevilla px-6 py-3 font-bold text-white">
          Entrar
        </Link>
      </div>
    );
  }

  const puedePagar = !!estado && estado.saldo >= estado.precio;

  return (
    <div className="flex flex-col items-center gap-5 pb-6">
      <div className="flex w-full items-center justify-between">
        <Link href="/cartas" className="text-sm font-semibold text-acento">
          ← Álbum
        </Link>
        {estado && (
          <span className="flex items-center gap-1.5 rounded-full bg-superficie-2 py-1 pr-3 pl-1 text-sm font-bold tabular-nums">
            <Moneda tamano={24} /> {estado.saldo}
          </span>
        )}
      </div>

      <div className="text-center">
        <h1 className="text-4xl font-black tracking-tight italic">Gachapón</h1>
        <p className="text-sm text-texto-3">Gira la manilla y descubre qué leyenda te toca</p>
      </div>

      <Maquina activa={!!modo && !agitando && !tirada} agitando={agitando} onGirar={girar} ancho={ancho} />

      {/* Elegir tirada */}
      <div className="flex w-full max-w-sm gap-2">
        <button
          type="button"
          disabled={!estado?.gratis || agitando}
          onClick={() => setModo("gratis")}
          className={`flex-1 rounded-2xl p-3 text-left transition-all active:scale-95 disabled:opacity-40 ${
            modo === "gratis" ? "bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-lg" : "bg-superficie-2"
          }`}
        >
          <span className="block text-sm font-black">🎁 Gratis</span>
          <span className={`block text-[11px] ${modo === "gratis" ? "text-white/80" : "text-texto-3"}`}>
            {estado?.gratis ? "1 al día · hasta muy rara" : "Vuelve mañana"}
          </span>
        </button>
        <button
          type="button"
          disabled={!puedePagar || agitando}
          onClick={() => setModo("pago")}
          className={`flex-1 rounded-2xl p-3 text-left transition-all active:scale-95 disabled:opacity-40 ${
            modo === "pago" ? "bg-gradient-to-br from-sevilla to-sevilla-oscuro text-white shadow-lg" : "bg-superficie-2"
          }`}
        >
          <span className="flex items-center gap-1 text-sm font-black">
            <Moneda tamano={16} /> {estado?.precio ?? 50}
          </span>
          <span className={`block text-[11px] ${modo === "pago" ? "text-white/80" : "text-texto-3"}`}>
            {puedePagar ? "Todas las rarezas" : "Te faltan Bilardines"}
          </span>
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.p
          key={error ?? (agitando ? "a" : modo ?? "n")}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className={`text-center text-sm font-semibold ${error ? "text-acento" : "text-texto-2"}`}
        >
          {error ??
            (agitando
              ? "Mezclando bolas…"
              : modo
                ? "👉 Gira la manilla (o tócala)"
                : estado
                  ? "Gana Bilardines en la porra para seguir tirando"
                  : "")}
        </motion.p>
      </AnimatePresence>

      {/* Seguro de épica */}
      {estado && (
        <div className="tarjeta w-full max-w-sm p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-bold">Épica asegurada</span>
            <span className="text-texto-3">
              {estado.seguro === 1 ? "¡en la próxima de pago!" : `en ${estado.seguro} tiradas de pago`}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-superficie-3">
            <motion.div
              className="h-full rounded-full"
              style={{ background: `linear-gradient(90deg, ${RAREZAS["épica"].color}, ${RAREZAS.legendaria.color})` }}
              initial={{ width: 0 }}
              animate={{ width: `${((20 - estado.seguro) / 19) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Probabilidades */}
      <div className="tarjeta w-full max-w-sm p-4">
        <p className="etiqueta">Probabilidades por tirada</p>
        <ul className="mt-3 flex flex-col gap-1.5">
          {PROBABILIDADES.map(([r, p]) => (
            <li key={r} className="flex items-center gap-2 text-sm">
              <span className="size-2.5 rounded-full" style={{ background: RAREZAS[r].color }} />
              <span className="flex-1 font-semibold">{RAREZAS[r].nombre}</span>
              <span className="tabular-nums text-texto-3">{p.toLocaleString("es-ES")} %</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-texto-4">
          Las repetidas se convierten en Bilardines: de 5 (común) a 50 (mítica).
        </p>
      </div>

      <AnimatePresence>
        {tirada && (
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
