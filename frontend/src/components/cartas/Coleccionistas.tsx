"use client";

import { motion } from "motion/react";
import Link from "next/link";
import Avatar from "@/components/ui/Avatar";
import { RAREZAS, aura, imagenCarta, type Coleccionista } from "@/lib/cartas";

const MEDALLAS = ["🥇", "🥈", "🥉"];

/**
 * Ranking de coleccionistas de una liga: barra con las cartas que tiene cada
 * uno, páginas completas y su carta más rara en miniatura.
 */
export default function Coleccionistas({ lista, yo }: { lista: Coleccionista[]; yo?: string }) {
  if (lista.length === 0) return null;
  const nadie = lista.every((c) => c.cartas === 0);

  return (
    <section className="tarjeta overflow-hidden p-4">
      <div className="flex items-center justify-between px-1">
        <p className="etiqueta">Coleccionistas</p>
        <Link href="/cartas" className="text-xs font-semibold text-acento">
          Mi álbum →
        </Link>
      </div>

      {nadie ? (
        <p className="mt-4 text-center text-sm text-texto-3">
          Nadie tiene cartas todavía.{" "}
          <Link href="/cartas/gachapon" className="font-semibold text-acento">
            ¡Haz la primera tirada!
          </Link>
        </p>
      ) : (
        <ol className="mt-3 flex flex-col gap-2">
          {lista.map((c, i) => {
            const pct = c.total ? (c.cartas / c.total) * 100 : 0;
            const rareza = c.mejor ? RAREZAS[c.mejor.rareza] : null;
            return (
              <motion.li
                key={c.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + i * 0.06 }}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                  c.id === yo ? "bg-sevilla/10 ring-1 ring-sevilla/30" : "bg-superficie-2"
                }`}
              >
                <span className="w-6 text-center text-lg font-bold text-texto-3 tabular-nums">
                  {MEDALLAS[c.posicion - 1] ?? c.posicion}
                </span>
                <Avatar nombre={c.nombre} tamano={34} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">{c.nombre}</span>
                    <span className="shrink-0 text-sm font-black tabular-nums">
                      {c.cartas}
                      <span className="font-medium text-texto-4">/{c.total}</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-superficie-3">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#ef1b2a] to-amber-400"
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ delay: 0.2 + i * 0.06, duration: 0.8, ease: "easeOut" }}
                    />
                  </div>
                  <p className="mt-1 truncate text-[11px] text-texto-4">
                    {c.paginas > 0 && <>📖 {c.paginas} {c.paginas === 1 ? "página completa" : "páginas completas"} · </>}
                    {c.mejor && rareza ? (
                      <>
                        Mejor: <b style={{ color: rareza.color }}>{c.mejor.nombre}</b>
                      </>
                    ) : (
                      "Sin cartas aún"
                    )}
                  </p>
                </div>
                {c.mejor && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imagenCarta(c.mejor.id)}
                    alt={c.mejor.nombre}
                    className="h-14 w-[37px] shrink-0 object-contain"
                    style={aura(c.mejor.rareza, 0.35)}
                    loading="lazy"
                  />
                )}
              </motion.li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
