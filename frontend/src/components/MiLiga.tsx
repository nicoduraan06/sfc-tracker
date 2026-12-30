"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import RondaProgreso from "@/components/RondaProgreso";
import {
  compartirLiga,
  getClasificacionLiga,
  getMisLigas,
  getRondaActual,
  type Liga,
  type Miembro,
  type Ronda,
} from "@/lib/ligas";

const CLAVE = "pisalo.liga";
const MEDALLAS = ["🥇", "🥈", "🥉"];
const MAX_FILAS = 8;

// Cómo vas respecto a los demás, en una frase
function frase(yo: Miembro, ranking: Miembro[]) {
  if (ranking.length === 1) return "Estás tú solo. ¡Invita a alguien!";
  if (yo.posicion === 1) {
    const segundo = ranking.find((m) => m.posicion > 1);
    if (!segundo) return "Empatados en cabeza";
    const v = yo.puntos - segundo.puntos;
    return `Líder con ${v} ${v === 1 ? "punto" : "puntos"} de ventaja`;
  }
  const delante = [...ranking].reverse().find((m) => m.puntos > yo.puntos)!;
  const d = delante.puntos - yo.puntos;
  return `A ${d} ${d === 1 ? "punto" : "puntos"} del ${delante.posicion}º`;
}

function CrearOUnirse() {
  return (
    <div className="grid grid-cols-2 gap-2 text-center">
      <Link
        href="/ligas?nueva=crear"
        className="rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla py-3.5 text-sm font-bold text-white shadow-lg shadow-sevilla/30 transition-transform active:scale-[0.97]"
      >
        ＋ Crear liga
      </Link>
      <Link
        href="/ligas?nueva=unirse"
        className="rounded-full bg-superficie-2 py-3.5 text-sm font-bold transition-transform active:scale-[0.97]"
      >
        Tengo un código
      </Link>
    </div>
  );
}

// Clasificación de una de tus ligas, en la pestaña Liga de la porra.
// Si estás en varias, se cambia con los chips y se recuerda la elegida.
export default function MiLiga({ usuarioId, version }: { usuarioId: string; version: number }) {
  const [ligas, setLigas] = useState<Liga[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [elegida, setElegida] = useState<string | null>(null);
  const [ranking, setRanking] = useState<Miembro[] | null>(null);
  const [ronda, setRonda] = useState<Ronda | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    getMisLigas()
      .then((l) => {
        if (cancelado) return;
        setLigas(l);
        const guardada = localStorage.getItem(CLAVE);
        setElegida(l.find((x) => x.id === guardada)?.id ?? l[0]?.id ?? null);
      })
      .catch(() => !cancelado && setFallo(true));
    return () => {
      cancelado = true;
    };
  }, [usuarioId]);

  useEffect(() => {
    let cancelado = false;
    getRondaActual().then((r) => !cancelado && setRonda(r));
    return () => {
      cancelado = true;
    };
  }, [version]);

  useEffect(() => {
    if (!elegida) return;
    let cancelado = false;
    getClasificacionLiga(elegida)
      .then((r) => !cancelado && setRanking(r))
      .catch(() => !cancelado && setFallo(true));
    return () => {
      cancelado = true;
    };
  }, [elegida, version]);

  function elegir(id: string) {
    localStorage.setItem(CLAVE, id);
    setRanking(null);
    setElegida(id);
  }

  if (fallo) {
    return (
      <p className="tarjeta p-6 text-center text-texto-3">No se ha podido cargar tu liga. Inténtalo en un rato.</p>
    );
  }

  if (ligas === null) {
    return <div className="tarjeta h-72 animate-pulse" />;
  }

  if (ligas.length === 0) {
    return (
      <div className="tarjeta flex flex-col items-center p-7 text-center">
        <motion.span
          className="text-6xl"
          animate={{ rotate: [0, -8, 8, -4, 0] }}
          transition={{ duration: 1.2, delay: 0.2 }}
        >
          🏆
        </motion.span>
        <p className="mt-3 text-lg font-black">Juega contra tus amigos</p>
        <p className="mt-1 text-sm text-texto-3">
          En una liga compites con tus puntos de cada partido. Tus apuestas siguen siendo privadas.
        </p>
        <div className="mt-5 w-full">
          <CrearOUnirse />
        </div>
      </div>
    );
  }

  const liga = ligas.find((l) => l.id === elegida);
  const yo = ranking?.find((m) => m.id === usuarioId);
  const filas = (ranking ?? []).slice(0, MAX_FILAS);
  const max = Math.max(1, ...(ranking ?? []).map((m) => m.puntos));

  async function invitar() {
    if (!liga) return;
    const r = await compartirLiga(liga.nombre, liga.codigo);
    if (r === "copiado") {
      setAviso("Invitación copiada. Pégala en WhatsApp.");
      setTimeout(() => setAviso(null), 2500);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-lg font-black tracking-tight">Tus ligas</h2>
        <Link href="/ligas" className="toque text-sm font-medium text-acento">
          Ver todas ›
        </Link>
      </div>

      {ligas.length > 1 && (
        <div className="carrusel -mx-4 gap-1.5 px-4">
          {ligas.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => elegir(l.id)}
              className={`relative shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                l.id === elegida ? "text-white" : "bg-superficie-2 text-texto-3"
              }`}
            >
              {l.id === elegida && (
                <motion.span
                  layoutId="liga-elegida"
                  className="absolute inset-0 rounded-full bg-sevilla shadow-md shadow-sevilla/30"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <span className="relative">{l.nombre}</span>
            </button>
          ))}
        </div>
      )}

      <div className="tarjeta overflow-hidden">
        {/* Tu posición */}
        <div className="flex items-center gap-4 p-5">
          <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-[#ef1b2a] to-sevilla text-white shadow-lg shadow-sevilla/30">
            <span className="text-2xl leading-none font-black tabular-nums">{yo ? `${yo.posicion}º` : "–"}</span>
            <span className="text-[10px] font-semibold text-white/75">de {ranking?.length ?? "–"}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-black tracking-tight">{liga?.nombre}</p>
            <p className="text-sm text-texto-3">
              {yo && ranking ? (
                <>
                  <b className="text-texto tabular-nums">{yo.puntos} pts</b> · {frase(yo, ranking)}
                </>
              ) : (
                "Cargando…"
              )}
            </p>
          </div>
        </div>

        {ronda && (
          <div className="px-5 pb-4">
            <RondaProgreso ronda={ronda} />
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.ol
            key={elegida ?? ""}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col gap-1 border-t border-borde-suave p-3"
          >
            {ranking === null &&
              [0, 1, 2].map((i) => <li key={i} className="h-12 animate-pulse rounded-2xl bg-superficie-2" />)}
            {filas.map((m, i) => (
              <motion.li
                key={m.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                className={`relative flex items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 ${
                  m.id === usuarioId ? "bg-sevilla/10 ring-1 ring-sevilla/30" : ""
                }`}
              >
                {/* Barra de puntos al fondo */}
                <motion.span
                  aria-hidden
                  className="absolute inset-y-1 left-0 rounded-r-xl bg-superficie-2"
                  initial={{ width: 0 }}
                  animate={{ width: `${(m.puntos / max) * 100}%` }}
                  transition={{ delay: 0.15 + i * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
                <span className="relative w-6 text-center text-lg font-bold text-texto-3 tabular-nums">
                  {MEDALLAS[m.posicion - 1] ?? m.posicion}
                </span>
                <Avatar nombre={m.nombre} foto={m.foto} tamano={32} className="relative" />
                <span className="relative flex-1 truncate font-semibold">
                  {m.nombre}
                  {m.id === usuarioId && <span className="text-texto-4"> (tú)</span>}
                </span>
                <span className="relative font-black tabular-nums">{m.puntos}</span>
              </motion.li>
            ))}
            {yo && yo.posicion > MAX_FILAS && (
              <li className="flex items-center gap-3 rounded-2xl bg-sevilla/10 px-3 py-2.5 ring-1 ring-sevilla/30">
                <span className="w-6 text-center font-bold text-texto-3">{yo.posicion}</span>
                <Avatar nombre={yo.nombre} foto={yo.foto} tamano={32} />
                <span className="flex-1 truncate font-semibold">{yo.nombre} (tú)</span>
                <span className="font-black tabular-nums">{yo.puntos}</span>
              </li>
            )}
          </motion.ol>
        </AnimatePresence>

        <div className="grid grid-cols-2 gap-2 border-t border-borde-suave p-3">
          <Link
            href={`/ligas/${elegida}`}
            className="rounded-full bg-superficie-2 py-3 text-center text-sm font-bold transition-transform active:scale-[0.97]"
          >
            Ver la liga ›
          </Link>
          <button
            type="button"
            onClick={invitar}
            className="rounded-full bg-superficie-2 py-3 text-sm font-bold transition-transform active:scale-[0.97]"
          >
            Invitar amigos
          </button>
        </div>
      </div>

      <AnimatePresence>
        {aviso && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-center text-sm font-medium text-exito"
          >
            {aviso}
          </motion.p>
        )}
      </AnimatePresence>

      <div className="tarjeta p-4">
        <p className="mb-3 text-center text-sm font-semibold">¿Quieres jugar en otra liga?</p>
        <CrearOUnirse />
      </div>

      <p className="px-2 text-center text-xs text-texto-4">
        🔒 En la liga solo se ven los puntos de cada uno, nunca sus apuestas.
      </p>
    </div>
  );
}
