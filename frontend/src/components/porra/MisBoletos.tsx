"use client";

// Tus boletos: los del partido de ahora y los de partidos anteriores, con forma
// de ticket y lo que pasó con cada apuesta.

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { nombreCorto } from "@/lib/equipos";
import {
  BILARDINES_PREMIO,
  CUOTA_PREMIO,
  esDeJugador,
  ganancia,
  textoCuota,
  textoSeleccion,
  type BoletoApostado,
  type Seleccion,
} from "@/lib/cuotas";
import type { DirectoBoleto } from "@/lib/boletosDirecto";
import { supabase } from "@/lib/supabase";

export type BoletoConResultado = BoletoApostado & {
  ganado?: number | null;
  aciertos?: (boolean | null)[] | null;
  // Cómo va durante el partido (se rellena cada minuto en el servidor)
  directo?: DirectoBoleto | null;
};

// La cuota que vale: la recalculada si alguna parte no cuenta (un suplente)
export const cuotaFinal = (b: BoletoConResultado) => b.directo?.cuota ?? b.cuota;

const formatoDia = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

export function estado(b: BoletoConResultado) {
  if (b.ganado === null || b.ganado === undefined) {
    // Aún sin resolver: lo que se sabe en directo
    if (b.directo?.sel?.some((x) => x.v === false)) return "perdido" as const;
    if (b.directo?.ganado_desde) return "ya_ganado" as const;
    return "pendiente" as const;
  }
  // Si alguna parte no contó y solo se devuelve lo apostado, está anulado; si
  // se ganó lo demás con la cuota recalculada, ganado
  if (b.aciertos?.includes(null) && b.ganado <= b.apuesta) return "anulado" as const;
  return b.ganado > 0 ? ("ganado" as const) : ("perdido" as const);
}

export function Ticket({
  b,
  texto,
  indice,
}: {
  b: BoletoConResultado;
  texto: (s: Seleccion) => string;
  indice?: number;
}) {
  const e = estado(b);
  const resuelto = b.ganado !== null && b.ganado !== undefined;
  const cuotaVale = cuotaFinal(b);
  const premio = ganancia(b.apuesta, cuotaVale);
  const color = {
    pendiente: "bg-superficie-2 text-texto-2",
    ya_ganado: "bg-emerald-700 text-white",
    ganado: "bg-emerald-700 text-white",
    perdido: "bg-superficie-3 text-texto-3",
    anulado: "bg-superficie-3 text-texto-3",
  }[e];
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: (indice ?? 0) * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className={`relative overflow-hidden rounded-2xl bg-superficie ring-1 ${
        e === "ganado" || e === "ya_ganado" ? "ring-emerald-500/50" : "ring-borde-suave"
      } ${e === "perdido" ? "opacity-70" : ""}`}
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5">
        <p className="text-[11px] font-bold tracking-wide text-texto-4 uppercase">
          {b.selecciones.length > 1 ? `Combinada · ${b.selecciones.length}` : "Simple"}
        </p>
        <span className="flex items-center gap-1.5 rounded-full bg-superficie-2 px-2.5 py-0.5 text-xs font-black tabular-nums">
          {cuotaVale !== b.cuota && <s className="font-medium text-texto-4">{textoCuota(b.cuota)}</s>}
          {textoCuota(cuotaVale)}
        </span>
      </div>
      <ul className="flex flex-col gap-1 px-4 pt-2 pb-3">
        {b.selecciones.map((s, i) => {
          // Resuelto: null es que no contó. En directo: lo que se sabe ya
          const vivo = b.directo?.sel?.[i];
          const ok = resuelto ? (b.aciertos?.[i] ?? "nula") : vivo?.v;
          const nota = resuelto ? (ok === "nula" ? "No cuenta" : undefined) : vivo?.n;
          return (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span
                aria-hidden
                className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                  ok === true
                    ? "bg-emerald-500 text-white"
                    : ok === false
                      ? "bg-acento text-white"
                      : "bg-superficie-3 text-texto-2"
                }`}
              >
                {ok === true ? "✓" : ok === false ? "✕" : ok === "nula" ? "–" : "•"}
              </span>
              <span className="min-w-0">
                <span
                  className={`font-medium transition-colors ${
                    ok === false || ok === "nula"
                      ? "text-texto-3 line-through"
                      : ok === true
                        ? "text-emerald-700 dark:text-emerald-400"
                        : ""
                  }`}
                >
                  {texto(s)}
                </span>
                {nota && <span className="block text-[11px] text-texto-4">{nota}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {/* Línea de corte del ticket */}
      <div className="relative h-0 border-t border-dashed border-borde">
        <span className="absolute -top-2 -left-2 size-4 rounded-full bg-fondo" />
        <span className="absolute -top-2 -right-2 size-4 rounded-full bg-fondo" />
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <p className="text-xs text-texto-3">
          Apostado <b className="text-texto tabular-nums">{b.apuesta}</b> {b.apuesta === 1 ? "punto" : "puntos"}
        </p>
        <span className={`rounded-full px-3 py-1 text-xs font-black ${color}`}>
          {e === "pendiente" && `Si sale +${premio}`}
          {e === "ya_ganado" && `¡Ganado! +${premio}`}
          {e === "ganado" && `Ganado +${b.ganado}`}
          {e === "perdido" && "No salió"}
          {e === "anulado" && `Anulado · +${b.ganado}`}
        </span>
      </div>
      {e === "ya_ganado" && (
        <p className="-mt-1 px-4 pb-3 text-right text-[11px] font-bold text-exito">Los puntos se suman al acabar el partido</p>
      )}
      {cuotaVale >= CUOTA_PREMIO && e !== "perdido" && e !== "anulado" && (
        <p className="-mt-1 px-4 pb-3 text-right text-[11px] font-bold text-amber-600 dark:text-amber-400">
          {e === "ganado" ? `+${BILARDINES_PREMIO} Bilardines 🪙` : `y +${BILARDINES_PREMIO} Bilardines 🪙`}
        </p>
      )}
    </motion.li>
  );
}

type Anterior = {
  id: string;
  rival: string;
  fecha: string;
  es_local: boolean;
  marcador: string | null;
  puntos: number | null;
  comodin: boolean;
  boletos: BoletoConResultado[];
};

// Tus boletos de los partidos ya jugados
export function BoletosAnteriores({ usuarioId, partidoActual }: { usuarioId: string; partidoActual: string }) {
  const [lista, setLista] = useState<Anterior[] | null>(null);
  const [nombres, setNombres] = useState(new Map<string, string>());

  useEffect(() => {
    let cancelado = false;
    (async () => {
      const { data } = await supabase
        .from("porras")
        .select(
          "partido_id, puntos_obtenidos, comodin, partidos!inner(rival, fecha, es_local, goles_sevilla, goles_rival), boletos!inner(selecciones, apuesta, cuota, ganado, aciertos, directo, creado_en)",
        )
        .eq("usuario_id", usuarioId)
        .neq("partido_id", partidoActual);
      type Fila = {
        partido_id: string;
        puntos_obtenidos: number | null;
        comodin: boolean;
        partidos: { rival: string; fecha: string; es_local: boolean; goles_sevilla: number | null; goles_rival: number | null };
        boletos: (BoletoConResultado & { creado_en: string })[];
      };
      const filas = (data ?? []) as unknown as Fila[];
      const ids = [
        ...new Set(
          filas.flatMap((f) => f.boletos.flatMap((b) => b.selecciones.filter((s) => esDeJugador(s.mercado)).map((s) => s.opcion))),
        ),
      ];
      const { data: js } = ids.length ? await supabase.from("jugadores").select("id, nombre").in("id", ids) : { data: [] };
      if (cancelado) return;
      setNombres(new Map((js ?? []).map((j) => [j.id as string, j.nombre as string])));
      setLista(
        filas
          .map((f) => {
            const p = f.partidos;
            const marcador =
              p.goles_sevilla === null || p.goles_rival === null
                ? null
                : p.es_local
                  ? `${p.goles_sevilla}-${p.goles_rival}`
                  : `${p.goles_rival}-${p.goles_sevilla}`;
            return {
              id: f.partido_id,
              rival: p.rival,
              fecha: p.fecha,
              es_local: p.es_local,
              marcador,
              puntos: f.puntos_obtenidos,
              comodin: f.comodin,
              boletos: [...f.boletos]
                .sort((a, b) => a.creado_en.localeCompare(b.creado_en))
                .map((b) => ({ ...b, cuota: Number(b.cuota) })),
            };
          })
          .sort((a, b) => b.fecha.localeCompare(a.fecha)),
      );
    })();
    return () => {
      cancelado = true;
    };
  }, [usuarioId, partidoActual]);

  if (!lista || lista.length === 0) return null;
  return (
    <div className="mt-8 flex flex-col gap-6">
      <p className="etiqueta px-1">Partidos anteriores</p>
      {lista.map((a) => {
        const local = nombreCorto(a.es_local ? "Sevilla FC" : a.rival);
        const visitante = nombreCorto(a.es_local ? a.rival : "Sevilla FC");
        const texto = (s: Seleccion) => textoSeleccion(s, nombreCorto(a.rival), nombres);
        return (
          <div key={a.id}>
            <div className="flex items-baseline justify-between px-1">
              <p className="font-bold">
                {local} {a.marcador ?? "-"} {visitante}
              </p>
              <p className="text-xs text-texto-4">{formatoDia.format(new Date(a.fecha))}</p>
            </div>
            <p className="px-1 text-sm">
              {a.puntos === null ? (
                <span className="text-texto-3">Pendiente de resolver</span>
              ) : (
                <span className={a.puntos > 0 ? "font-bold text-exito" : "text-texto-3"}>
                  {a.puntos > 0 ? `+${a.puntos} puntos` : "0 puntos"}
                  {a.comodin && " · 🃏×2"}
                </span>
              )}
            </p>
            <ul className="mt-2 flex flex-col gap-2.5">
              {a.boletos.map((b, i) => (
                <Ticket key={i} b={b} texto={texto} indice={i} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
