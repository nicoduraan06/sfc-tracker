"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Competicion from "@/components/Competicion";
import Escudo from "@/components/Escudo";
import CampoAlineacion from "@/components/partido/CampoAlineacion";
import type { EquipoDirecto, EventoDirecto } from "@/lib/directo";
import { enOrden, textoPasa, type DatosEliminatoria } from "@/lib/eliminatoria";
import Tanda from "@/components/partido/Tanda";
import { nombreCorto } from "@/lib/equipos";
import { useDirecto } from "@/lib/useDirecto";
import { diaYHora } from "@/lib/fechas";
import RelojDirecto from "@/components/partido/RelojDirecto";
import VotacionMvp from "@/components/partido/VotacionMvp";
import { toca } from "@/lib/mvp";

export type PartidoFicha = {
  id: string;
  rival: string;
  rival_escudo: string | null;
  fecha: string;
  competicion: string;
  es_local: boolean;
  estado: string;
  goles_sevilla: number | null;
  goles_rival: number | null;
  ronda?: string | null;
} & Omit<DatosEliminatoria, "es_local">;

export type NoticiaConvocatoria = { titulo: string; url: string; fuente: string | null; fecha: string };

const ICONO: Record<EventoDirecto["tipo"], string> = {
  gol: "⚽",
  amarilla: "🟨",
  roja: "🟥",
  cambio: "🔁",
  descanso: "⏸️",
  inicio: "▶️",
  final: "🏁",
  var: "📺",
  otro: "•",
};

function Equipo({ nombre, escudo, goleadores }: { nombre: string; escudo: string | null; goleadores: string[] }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-2 text-center">
      <div className="flex size-16 items-center justify-center rounded-[1.3rem] bg-white shadow-xl shadow-black/25">
        <Escudo equipo={nombre} url={escudo} tamano={44} />
      </div>
      <span className="text-sm leading-tight font-bold">{nombreCorto(nombre)}</span>
      <ul className="text-[11px] leading-snug text-white/80">
        {goleadores.map((g, i) => (
          <li key={i}>{g}</li>
        ))}
      </ul>
    </div>
  );
}

export default function VistaPartido({
  partido,
  fotos,
  convocatoria,
  conPorra,
}: {
  partido: PartidoFicha;
  fotos: Record<string, string>;
  convocatoria: NoticiaConvocatoria | null;
  /** es el partido de la porra abierta */
  conPorra: boolean;
}) {
  const directo = useDirecto(partido.fecha);
  const [pestana, setPestana] = useState<"directo" | "alineaciones">("directo");
  const [verRival, setVerRival] = useState(false);

  // El aviso de la alineación abre directamente esa pestaña (?pestana=alineaciones)
  useEffect(() => {
    const t = setTimeout(() => {
      if (new URLSearchParams(window.location.search).get("pestana") === "alineaciones") {
        setPestana("alineaciones");
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Mientras ESPN no responde, lo que tenemos guardado
  const sevilla = { nombre: "Sevilla FC", escudo: null as string | null };
  const rival = { nombre: partido.rival, escudo: partido.rival_escudo };
  const casa: EquipoDirecto | null = directo?.local ?? null;
  const fuera: EquipoDirecto | null = directo?.visitante ?? null;
  const local = partido.es_local ? sevilla : rival;
  const visitante = partido.es_local ? rival : sevilla;

  const golesLocal = casa?.goles ?? (partido.es_local ? partido.goles_sevilla : partido.goles_rival);
  const golesVisitante = fuera?.goles ?? (partido.es_local ? partido.goles_rival : partido.goles_sevilla);
  const estado = directo?.estado ?? (partido.estado === "finalizado" ? "final" : "previa");
  const hayMarcador = estado !== "previa" && golesLocal !== null && golesVisitante !== null;

  // Eliminatorias: "Tras la prórroga · Penaltis 0-2 · Global 4-5 · ✅ Pasa el Sevilla"
  const guardado = enOrden({ ...partido });
  const penaltis = directo?.tanda
    ? [directo.tanda.local.filter(Boolean).length, directo.tanda.visitante.filter(Boolean).length]
    : guardado.penaltis;
  const global = directo?.eliminatoria?.global
    ? [directo.eliminatoria.global.local, directo.eliminatoria.global.visitante]
    : guardado.global;
  const pasa = directo?.eliminatoria?.pasa ? directo.eliminatoria.pasa === "243" : (partido.pasa ?? null);
  const resumenEliminatoria =
    estado === "previa"
      ? null
      : [
          (directo?.prorroga ?? partido.prorroga) && estado === "final" ? "Tras la prórroga" : null,
          penaltis && !directo?.tanda ? `Penaltis ${penaltis[0]}-${penaltis[1]}` : null,
          global ? `Global ${global[0]}-${global[1]}` : null,
          estado === "final" ? textoPasa(pasa, directo?.eliminatoria?.final) : null,
        ]
          .filter(Boolean)
          .join(" · ") || null;

  const goles = (directo?.eventos ?? []).filter((e) => e.tipo === "gol");
  const goleadores = (equipoId?: string) =>
    goles.filter((g) => g.equipoId === equipoId).map((g) => `${g.jugador ?? "Gol"} ${g.minuto}`);

  const alineaciones = directo?.alineaciones ?? [];
  const alSevilla = alineaciones.find((a) => a.equipoId === "243");
  const alRival = alineaciones.find((a) => a.equipoId !== "243");
  const alineacion = verRival ? alRival : alSevilla;

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">
        {nombreCorto(local.nombre)} - {nombreCorto(visitante.nombre)}
      </h1>
      {/* Marcador */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-6 text-white shadow-2xl shadow-sevilla/30">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)" }}
        />
        <div className="relative flex items-center justify-between">
          <Competicion competicion={partido.competicion} ronda={partido.ronda} />
          {estado === "en_juego" && (
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-black text-sevilla">
              <span className="size-2 rounded-full bg-sevilla" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
              EN DIRECTO
            </span>
          )}
          {estado === "descanso" && (
            <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-sevilla">DESCANSO</span>
          )}
          {(estado === "pausa" || estado === "penaltis") && (
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-black text-sevilla">
              <span className="size-2 rounded-full bg-sevilla" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
              {estado === "penaltis" || directo?.pausa === "penaltis" ? "PENALTIS" : "PRÓRROGA"}
            </span>
          )}
          {estado === "final" && (
            <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-bold">Final</span>
          )}
        </div>

        <div className="relative mt-5 flex items-start justify-between gap-2">
          <Equipo nombre={local.nombre} escudo={local.escudo} goleadores={goleadores(casa?.id)} />
          <div className="flex flex-col items-center pt-3">
            {hayMarcador ? (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`${golesLocal}-${golesVisitante}`}
                  initial={{ scale: 1.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 18 }}
                  className="text-5xl font-black tabular-nums tracking-tight"
                >
                  {golesLocal}-{golesVisitante}
                </motion.span>
              </AnimatePresence>
            ) : (
              <span className="text-2xl font-black">VS</span>
            )}
          </div>
          <Equipo nombre={visitante.nombre} escudo={visitante.escudo} goleadores={goleadores(fuera?.id)} />
        </div>

        {estado !== "previa" && estado !== "final" && (
          <div className="relative">
            <RelojDirecto
              reloj={directo?.reloj}
              minuto={directo?.minuto}
              descanso={estado === "descanso"}
              pausa={directo?.pausa}
              penaltis={estado === "penaltis"}
            />
          </div>
        )}

        {directo?.tanda && (
          <div className="relative">
            <Tanda tanda={directo.tanda} local={local.nombre} visitante={visitante.nombre} />
          </div>
        )}

        {resumenEliminatoria && (
          <p className="relative mt-3 text-center text-sm font-bold">{resumenEliminatoria}</p>
        )}

        <p className="relative mt-4 text-center text-sm text-white/80 first-letter:uppercase">
          {diaYHora(partido.fecha)}
        </p>
      </section>

      <VotacionMvp
        partidoId={partido.id}
        activa={estado === "final" || Boolean(directo && toca(directo))}
        enLaLiga={partido.competicion === "Primera Division" && estado !== "final"}
      />

      {convocatoria && estado === "previa" && (
        <Link
          href={`/partido/${partido.id}/convocatoria`}
          className="tarjeta flex items-center gap-3 p-4 transition-transform active:scale-[0.98]"
        >
          <span className="text-3xl">📋</span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold uppercase tracking-wide text-acento">Convocatoria</span>
            <span className="line-clamp-2 font-semibold">{convocatoria.titulo}</span>
            <span className="block text-xs text-texto-4">{convocatoria.fuente}</span>
          </span>
          <span aria-hidden className="text-xl text-texto-4">›</span>
        </Link>
      )}

      {conPorra && estado === "previa" && (
        <Link
          href="/porra"
          className="tarjeta flex items-center gap-3 p-4 transition-transform active:scale-[0.98]"
        >
          <span className="text-3xl">🎟️</span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Haz tu porra</span>
            <span className="block text-sm text-texto-3">Tienes 10 puntos para apostar antes de que empiece.</span>
          </span>
          <span aria-hidden className="text-xl text-texto-4">›</span>
        </Link>
      )}

      {/* Pestañas */}
      <div className="flex rounded-full bg-superficie-2 p-1">
        {(["directo", "alineaciones"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPestana(p)}
            className={`relative flex-1 rounded-full py-2.5 text-sm font-semibold transition-colors ${
              pestana === p ? "text-texto" : "text-texto-3"
            }`}
          >
            {pestana === p && (
              <motion.span
                layoutId="pestana-partido"
                className="absolute inset-0 rounded-full bg-superficie shadow"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{p === "directo" ? "Minuto a minuto" : "Alineaciones"}</span>
          </button>
        ))}
      </div>

      {pestana === "directo" && (
        <section className="tarjeta p-4">
          {directo === undefined && <p className="p-4 text-center text-sm text-texto-3">Cargando…</p>}
          {directo !== undefined && (directo?.eventos.length ?? 0) === 0 && (
            <p className="p-4 text-center text-sm text-texto-3">
              {estado === "previa"
                ? "Aquí verás los goles, tarjetas y cambios en cuanto empiece el partido."
                : "No hay datos de este partido."}
            </p>
          )}
          <ol className="flex flex-col">
            {[...(directo?.eventos ?? [])]
              .filter((e) => e.tipo !== "otro")
              .reverse()
              .map((e, i) => {
                const deSevilla = e.equipoId === "243";
                return (
                  <motion.li
                    key={`${e.minuto}-${e.texto}`}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(i, 10) * 0.03 }}
                    className={`flex items-start gap-3 border-b border-borde-suave py-3 last:border-0 ${
                      e.tipo === "gol" ? "font-semibold" : ""
                    }`}
                  >
                    <span className="w-10 shrink-0 text-right text-xs font-bold text-texto-3 tabular-nums">
                      {e.minuto}
                    </span>
                    <span className="text-lg leading-none">{ICONO[e.tipo]}</span>
                    <span className={`flex-1 text-sm ${deSevilla ? "text-texto" : "text-texto-2"}`}>
                      {e.texto}
                    </span>
                  </motion.li>
                );
              })}
          </ol>
          {directo && <p className="mt-2 text-center text-[10px] text-texto-4">Datos: ESPN</p>}
        </section>
      )}

      {pestana === "alineaciones" && (
        <section>
          {!alSevilla ? (
            <div className="tarjeta p-6 text-center">
              <p className="text-3xl">⏳</p>
              <p className="mt-2 font-semibold">Aún no hay alineación oficial</p>
              <p className="mt-1 text-sm text-texto-3">
                Los equipos la publican aproximadamente una hora antes del partido. Aparecerá aquí
                sola.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex rounded-full bg-superficie-2 p-1 text-xs font-semibold">
                  {[false, true].map((r) => (
                    <button
                      key={String(r)}
                      type="button"
                      onClick={() => setVerRival(r)}
                      disabled={r && !alRival}
                      className={`rounded-full px-3 py-1.5 transition-colors ${
                        verRival === r ? "bg-sevilla text-white" : "text-texto-3"
                      }`}
                    >
                      {r ? nombreCorto(partido.rival) : "Sevilla"}
                    </button>
                  ))}
                </div>
                {alineacion?.formacion && (
                  <span className="text-sm font-bold text-texto-2">{alineacion.formacion}</span>
                )}
              </div>
              {alineacion && <CampoAlineacion alineacion={alineacion} fotos={verRival ? {} : fotos} />}
            </>
          )}
        </section>
      )}
    </div>
  );
}
