"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Medalla from "@/components/logros/Medalla";
import { getLogros, logrosNuevos, type Logro, type Nivel } from "@/lib/logros";

const PESO: Record<Nivel, number> = { leyenda: 3, oro: 2, plata: 1, bronce: 0 };

// Tarjeta del perfil: cuántos llevas, los mejores y el que tienes más cerca
export default function ResumenLogros({ usuarioId }: { usuarioId: string }) {
  const [logros, setLogros] = useState<Logro[] | null>(null);
  const [nuevos, setNuevos] = useState<string[]>([]);

  useEffect(() => {
    let vivo = true;
    getLogros()
      .then((l) => {
        if (!vivo) return;
        setLogros(l);
        setNuevos(logrosNuevos(usuarioId, l));
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [usuarioId]);

  if (!logros) return null;
  const hechos = logros.filter((l) => l.conseguido);
  // Primero los nuevos y los más difíciles; si faltan para llenar la fila, los más cercanos
  const cerca = logros
    .filter((l) => !l.conseguido)
    .sort((a, b) => b.llevo / b.meta - a.llevo / a.meta || PESO[a.nivel] - PESO[b.nivel]);
  const vitrina = [
    ...[...hechos].sort(
      (a, b) => Number(nuevos.includes(b.id)) - Number(nuevos.includes(a.id)) || PESO[b.nivel] - PESO[a.nivel],
    ),
    ...cerca,
  ].slice(0, 4);
  const siguiente = cerca[0];

  return (
    <Link href="/logros" className="tarjeta block p-5 transition-transform active:scale-[0.98]">
      <span className="flex items-baseline justify-between">
        <span className="etiqueta">Logros</span>
        <span className="toque text-sm font-medium text-acento">
          {nuevos.length > 0 ? `${nuevos.length} ${nuevos.length === 1 ? "nuevo" : "nuevos"} →` : "Ver todos"}
        </span>
      </span>
      <span className="mt-4 grid grid-cols-4 gap-2">
        {vitrina.map((l) => (
          <span key={l.id} className="flex flex-col items-center gap-2 text-center">
            <Medalla logro={l} tamano={58} nuevo={nuevos.includes(l.id)} />
            <span className={`text-[11px] leading-tight font-semibold ${l.conseguido ? "" : "text-texto-4"}`}>
              {l.titulo}
            </span>
          </span>
        ))}
      </span>
      <span className="mt-4 flex items-center gap-3">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-superficie-3">
          <span
            className="block h-full rounded-full bg-gradient-to-r from-sevilla to-amber-400"
            style={{ width: `${(hechos.length / logros.length) * 100}%` }}
          />
        </span>
        <span className="text-sm font-black tabular-nums">
          {hechos.length}/{logros.length}
        </span>
      </span>
      {siguiente && (
        <span className="mt-2 block text-xs text-texto-3">
          Lo siguiente: {siguiente.texto}
          {siguiente.meta > 1 && ` (${siguiente.llevo}/${siguiente.meta})`}
        </span>
      )}
    </Link>
  );
}
