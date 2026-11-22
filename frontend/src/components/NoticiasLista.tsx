"use client";

import { useState } from "react";
import type { Noticia } from "@/lib/datos";

const FILTROS = [
  { clave: "todas", texto: "Todas" },
  { clave: "lesion", texto: "Lesiones" },
  { clave: "fichaje", texto: "Fichajes" },
  { clave: "rumor", texto: "Rumores" },
  { clave: "general", texto: "General" },
] as const;

const ETIQUETA: Record<Noticia["tipo"], { texto: string; color: string }> = {
  lesion: { texto: "Lesión", color: "bg-red-500/15 text-red-300" },
  fichaje: { texto: "Fichaje", color: "bg-green-500/15 text-green-300" },
  rumor: { texto: "Rumor", color: "bg-amber-500/15 text-amber-300" },
  general: { texto: "General", color: "bg-neutral-700/60 text-neutral-300" },
};

const formato = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

export default function NoticiasLista({ noticias }: { noticias: Noticia[] }) {
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["clave"]>("todas");

  const visibles =
    filtro === "todas" ? noticias : noticias.filter((n) => n.tipo === filtro);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.clave}
            type="button"
            onClick={() => setFiltro(f.clave)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              filtro === f.clave
                ? "bg-red-600 text-white"
                : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"
            }`}
          >
            {f.texto}
          </button>
        ))}
      </div>

      {visibles.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-400">No hay noticias de este tipo.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {visibles.map((n) => {
            const etiqueta = ETIQUETA[n.tipo] ?? ETIQUETA.general;
            return (
              <li
                key={n.id}
                className="rounded-2xl border border-white/10 bg-neutral-900 p-4"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${etiqueta.color}`}>
                    {etiqueta.texto}
                  </span>
                  <span className="text-neutral-500">
                    {n.fuente} · {formato.format(new Date(n.fecha))}
                  </span>
                </div>
                <a
                  href={n.url ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 block font-medium leading-snug transition-colors hover:text-red-400"
                >
                  {n.titulo}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}