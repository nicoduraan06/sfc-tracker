"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import { BotonEnlace } from "@/components/ui/Boton";
import RondaProgreso from "@/components/RondaProgreso";
import {
  getClasificacionLiga,
  getMisLigas,
  getRondaActual,
  type Liga,
  type Miembro,
  type Ronda,
} from "@/lib/ligas";

const CLAVE = "pisalo.liga";
const MEDALLAS = ["🥇", "🥈", "🥉"];

// Clasificación de una de tus ligas, bien visible en la página de la porra.
// Si estás en varias, se cambia con las pestañas y se recuerda la elegida.
export default function MiLiga({ usuarioId, version }: { usuarioId: string; version: number }) {
  const [ligas, setLigas] = useState<Liga[] | null>(null);
  const [elegida, setElegida] = useState<string | null>(null);
  const [ranking, setRanking] = useState<Miembro[] | null>(null);
  const [ronda, setRonda] = useState<Ronda | null>(null);

  useEffect(() => {
    let cancelado = false;
    getMisLigas()
      .then((l) => {
        if (cancelado) return;
        setLigas(l);
        const guardada = localStorage.getItem(CLAVE);
        setElegida(l.find((x) => x.id === guardada)?.id ?? l[0]?.id ?? null);
      })
      .catch(() => !cancelado && setLigas([]));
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
      .catch(() => !cancelado && setRanking([]));
    return () => {
      cancelado = true;
    };
  }, [elegida, version]);

  function elegir(id: string) {
    localStorage.setItem(CLAVE, id);
    setRanking(null);
    setElegida(id);
  }

  if (ligas === null) {
    return <div className="tarjeta h-56 animate-pulse" />;
  }

  if (ligas.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-6 text-white shadow-xl shadow-sevilla/25">
        <span aria-hidden className="absolute -right-4 -top-6 text-8xl opacity-20">🏆</span>
        <p className="text-lg font-black">Juega contra tus amigos</p>
        <p className="mt-1 text-sm text-white/80">
          Crea una liga e invítalos, o únete a la suya con su código.
        </p>
        <Link
          href="/ligas"
          className="mt-4 inline-flex rounded-full bg-white px-5 py-3 text-sm font-bold text-sevilla shadow-lg transition-transform active:scale-[0.97]"
        >
          Crear o unirme a una liga
        </Link>
      </div>
    );
  }

  const liga = ligas.find((l) => l.id === elegida);
  const yo = ranking?.find((m) => m.id === usuarioId);
  const top = ranking?.slice(0, 3) ?? [];

  return (
    <div className="tarjeta overflow-hidden">
      {ligas.length > 1 && (
        <div className="carrusel gap-1.5 border-b border-borde-suave p-2">
          {ligas.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => elegir(l.id)}
              className={`relative rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                l.id === elegida ? "text-white" : "text-texto-3"
              }`}
            >
              {l.id === elegida && (
                <motion.span
                  layoutId="liga-elegida"
                  className="absolute inset-0 rounded-full bg-sevilla"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <span className="relative">{l.nombre}</span>
            </button>
          ))}
        </div>
      )}

      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="etiqueta">Tu liga</p>
            <p className="truncate text-xl font-black tracking-tight">{liga?.nombre}</p>
          </div>
          {yo && (
            <div className="text-right">
              <p className="text-3xl font-black leading-none text-acento tabular-nums">{yo.posicion}º</p>
              <p className="mt-1 text-xs font-semibold text-texto-3 tabular-nums">{yo.puntos} pts</p>
            </div>
          )}
        </div>

        {ronda && (
          <div className="mt-4">
            <RondaProgreso ronda={ronda} />
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.ol
            key={elegida ?? ""}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="mt-4 flex flex-col gap-1.5"
          >
            {ranking === null &&
              [0, 1, 2].map((i) => <li key={i} className="h-12 animate-pulse rounded-2xl bg-superficie-2" />)}
            {top.map((m) => (
              <li
                key={m.id}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                  m.id === usuarioId ? "bg-sevilla/10 ring-1 ring-sevilla/30" : "bg-superficie-2"
                }`}
              >
                <span className="w-6 text-center text-lg">{MEDALLAS[m.posicion - 1] ?? m.posicion}</span>
                <Avatar nombre={m.nombre} foto={m.foto} tamano={32} />
                <span className="flex-1 truncate font-semibold">{m.nombre}</span>
                <span className="font-black tabular-nums">{m.puntos}</span>
                <span className="text-xs text-texto-4">pts</span>
              </li>
            ))}
            {yo && yo.posicion > 3 && (
              <li className="flex items-center gap-3 rounded-2xl bg-sevilla/10 px-3 py-2.5 ring-1 ring-sevilla/30">
                <span className="w-6 text-center font-bold text-texto-3">{yo.posicion}</span>
                <Avatar nombre={yo.nombre} foto={yo.foto} tamano={32} />
                <span className="flex-1 truncate font-semibold">{yo.nombre} (tú)</span>
                <span className="font-black tabular-nums">{yo.puntos}</span>
                <span className="text-xs text-texto-4">pts</span>
              </li>
            )}
          </motion.ol>
        </AnimatePresence>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <BotonEnlace href={`/ligas/${elegida}`} variante="secundario" className="py-3">
            Ver la liga
          </BotonEnlace>
          <BotonEnlace href="/ligas" variante="secundario" className="py-3">
            Mis ligas
          </BotonEnlace>
        </div>
      </div>
    </div>
  );
}
