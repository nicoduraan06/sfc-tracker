"use client";

// Tarjeta del inicio que lleva al resumen de temporada (tipo Wrapped). Sale al
// jugarse la última jornada de LaLiga y se va sola unas semanas después.

import Link from "next/link";
import { useEffect, useState } from "react";
import { resumenDisponible } from "@/lib/resumen";
import { useUsuario } from "@/lib/useUsuario";

export default function AccesoResumen() {
  const usuario = useUsuario();
  const [temporada, setTemporada] = useState<string | null>(null);

  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    resumenDisponible()
      .then((t) => vivo && setTemporada(t))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [usuario]);

  if (!usuario || !temporada) return null;

  return (
    <Link
      href="/resumen"
      className="relative flex items-center gap-4 overflow-hidden rounded-3xl p-5 text-white shadow-lg transition-transform active:scale-[0.98]"
      style={{ background: "radial-gradient(120% 120% at 0% 0%, #ff3b47 0%, #d70f1d 45%, #5c050c 100%)" }}
    >
      <span className="text-5xl">🎁</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-black tracking-widest uppercase opacity-85">
          Temporada {temporada}
        </span>
        <span className="block text-xl leading-tight font-black">Tu temporada en PÍSALO ya está aquí</span>
        <span className="block text-sm opacity-90">Tus puntos, tu mejor boleto, tu jugador fetiche…</span>
      </span>
      <span aria-hidden className="text-2xl font-black">
        ›
      </span>
    </Link>
  );
}
