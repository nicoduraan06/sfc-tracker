"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import FotoJugador from "@/components/plantilla/FotoJugador";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { ganadores, getMvp, horaDeMvp, MVP_LALIGA, votarMvp, type EstadoMvp } from "@/lib/mvp";
import { useUsuario } from "@/lib/useUsuario";

const REFRESCO = 10_000;

// Votación de un partido: undefined = cargando, null = no hay
function useMvp(partidoId: string | null, usuarioId: string | null | undefined) {
  const [mvp, setMvp] = useState<EstadoMvp | null | undefined>(undefined);

  useEffect(() => {
    if (!partidoId || usuarioId === undefined) return;
    let vivo = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    const cargar = async () => {
      clearTimeout(t);
      const e = await getMvp(partidoId).catch(() => undefined);
      if (!vivo) return;
      if (e !== undefined) setMvp(e);
      // Los porcentajes se mueven solos mientras se pueda votar
      if (e?.abierta && document.visibilityState === "visible") t = setTimeout(cargar, REFRESCO);
    };
    cargar();
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [partidoId, usuarioId]);

  return [mvp, setMvp] as const;
}

const votos = (n: number) => `${n} ${n === 1 ? "voto" : "votos"}`;

// "Cierra en 5 h" / "Cierra en 40 min"
function cierre(fecha: string) {
  const min = Math.max(1, Math.round((new Date(fecha).getTime() - Date.now()) / 60_000));
  return min >= 60 ? `Cierra en ${Math.floor(min / 60)} h` : `Cierra en ${min} min`;
}

export default function VotacionMvp({
  partidoId,
  activa,
  enLaLiga,
}: {
  partidoId: string;
  activa: boolean;
  /** Partido de LaLiga aún en juego: también se puede votar en la suya */
  enLaLiga: boolean;
}) {
  const usuario = useUsuario();
  const [mvp, setMvp] = useMvp(activa ? partidoId : null, usuario === undefined ? undefined : (usuario?.id ?? null));
  const [elegido, setElegido] = useState<string | null>(null);
  const [cambiando, setCambiando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const caja = useRef<HTMLElement>(null);
  const hay = Boolean(mvp);

  // El aviso abre la página en #mvp, pero la votación tarda un poco en llegar
  useEffect(() => {
    if (hay && window.location.hash === "#mvp") {
      caja.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [hay]);

  if (!mvp) return null;

  const votando = mvp.abierta && (!mvp.miVoto || cambiando);
  const primeros = votando ? [] : ganadores(mvp);
  // Con los resultados, del más votado al menos
  const lista = votando
    ? mvp.candidatos
    : [...mvp.candidatos].sort((a, b) => (b.votos ?? 0) - (a.votos ?? 0));
  // Una votación que se cerró sin votos no tiene nada que enseñar
  if (!mvp.abierta && mvp.total === 0) return null;

  async function votar() {
    if (!elegido) return;
    setEnviando(true);
    setError(null);
    try {
      setMvp(await votarMvp(partidoId, elegido));
      setCambiando(false);
      navigator.vibrate?.(30);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido votar");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <motion.section
      ref={caja}
      id="mvp"
      className="tarjeta scroll-mt-24 p-5"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="etiqueta">MVP de la afición</p>
          <h2 className="mt-1 text-lg leading-snug font-black tracking-tight">
            {votando
              ? "¿Quién ha sido el mejor?"
              : mvp.abierta
                ? "Así va la votación"
                : `🏅 ${primeros.map((c) => c.nombre).join(" y ")}`}
          </h2>
        </div>
        <span className="shrink-0 rounded-full bg-superficie-2 px-3 py-1 text-xs font-semibold text-texto-3">
          {mvp.abierta ? cierre(mvp.cierra) : votos(mvp.total)}
        </span>
      </header>

      <ul className="mt-4 flex flex-col gap-2" role={votando ? "radiogroup" : undefined} aria-label="Candidatos">
        {lista.map((c) => {
          const marcado = votando ? elegido === c.id : mvp.miVoto === c.id;
          const parte = mvp.total ? (c.votos ?? 0) / mvp.total : 0;
          const primero = primeros.some((p) => p.id === c.id);
          const dentro = (
            <>
              {/* Su porcentaje, como una barra que llena la fila */}
              {!votando && (
                <motion.span
                  aria-hidden
                  className={`absolute inset-0 origin-left ${primero ? "bg-amber-400/30" : "bg-superficie-3/70"}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: parte }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
              <FotoJugador nombre={c.nombre} url={c.foto} tamano={46} className="relative" />
              <span className="relative min-w-0 flex-1">
                <span className="block truncate font-bold">{c.nombre}</span>
                <span className="block truncate text-xs text-texto-3">
                  {!votando && marcado ? "Tu voto · " : ""}
                  {c.motivo}
                </span>
              </span>
              {votando ? (
                <span
                  aria-hidden
                  className={`relative flex size-6 items-center justify-center rounded-full text-xs font-black ring-2 transition-colors ${
                    marcado ? "bg-sevilla text-white ring-sevilla" : "text-transparent ring-superficie-3"
                  }`}
                >
                  ✓
                </span>
              ) : (
                <span className="relative text-lg font-black tabular-nums">{Math.round(parte * 100)}%</span>
              )}
            </>
          );
          const clase = `relative flex w-full items-center gap-3 overflow-hidden rounded-2xl bg-superficie-2 px-3 py-2.5 text-left ring-2 transition-[transform,box-shadow] ${
            marcado ? (votando ? "ring-sevilla" : "ring-sevilla/40") : "ring-transparent"
          }`;
          return (
            <motion.li key={c.id} layout="position" transition={{ type: "spring", stiffness: 400, damping: 36 }}>
              {votando ? (
                <button
                  type="button"
                  role="radio"
                  aria-checked={marcado}
                  onClick={() => setElegido(c.id)}
                  className={`${clase} active:scale-[0.98]`}
                >
                  {dentro}
                </button>
              ) : (
                <div className={clase}>{dentro}</div>
              )}
            </motion.li>
          );
        })}
      </ul>

      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mt-3 text-center text-sm font-medium text-acento"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {votando &&
        (usuario ? (
          <Boton className="mt-4 w-full" disabled={!elegido || enviando} onClick={votar}>
            {enviando ? "Enviando…" : cambiando ? "Cambiar mi voto" : "Votar"}
          </Boton>
        ) : (
          <BotonEnlace className="mt-4 w-full" href={`/login?siguiente=/partido/${partidoId}`}>
            Entra para votar
          </BotonEnlace>
        ))}

      {!votando && mvp.abierta && (
        <div className="mt-3 flex items-center justify-between px-1 text-xs text-texto-3">
          <span>{votos(mvp.total)} · se actualiza solo</span>
          <button
            type="button"
            className="py-1 font-semibold text-acento"
            onClick={() => {
              setElegido(mvp.miVoto);
              setCambiando(true);
            }}
          >
            Cambiar mi voto
          </button>
        </div>
      )}

      {mvp.abierta && enLaLiga && (
        <a
          href={MVP_LALIGA}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-superficie-2 px-4 py-3 text-sm transition-transform active:scale-[0.98]"
        >
          <span>
            <span className="block font-bold">Vota también al MVP oficial</span>
            <span className="block text-xs text-texto-3">En la web de LaLiga, con tu cuenta de LaLiga</span>
          </span>
          <span aria-hidden className="text-xl text-texto-4">
            ›
          </span>
        </a>
      )}
    </motion.section>
  );
}

// En Inicio: lleva a la votación del partido que se está acabando o, ya cerrada,
// enseña quién ha ganado
export function AccesoMvp({ partidos }: { partidos: { id: string; fecha: string }[] }) {
  const usuario = useUsuario();
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    const mirar = () => setId(partidos.find((p) => horaDeMvp(p.fecha))?.id ?? null);
    const primero = setTimeout(mirar, 0);
    const cada = setInterval(mirar, 60_000);
    return () => {
      clearTimeout(primero);
      clearInterval(cada);
    };
  }, [partidos]);

  const [mvp] = useMvp(id, usuario === undefined ? undefined : (usuario?.id ?? null));
  if (!id || !mvp || (!mvp.abierta && mvp.total === 0)) return null;
  const primeros = ganadores(mvp);
  const nombres = primeros.map((c) => c.nombre).join(" y ");

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
      <Link
        href={`/partido/${id}#mvp`}
        className="tarjeta flex items-center gap-4 p-4 transition-transform active:scale-[0.98]"
      >
        <span className="flex -space-x-4">
          {(primeros.length ? primeros : mvp.candidatos).slice(0, 3).map((c) => (
            <FotoJugador key={c.id} nombre={c.nombre} url={c.foto} tamano={44} className="ring-2 ring-superficie" />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{!mvp.abierta ? `🏅 ${nombres}` : mvp.miVoto ? "Así va el MVP" : "Vota al MVP del partido"}</span>
          <span className="block truncate text-sm text-texto-3">
            {!mvp.abierta
              ? `MVP de la afición · ${votos(mvp.total)}`
              : primeros.length
                ? `Va ganando ${nombres}`
                : `${cierre(mvp.cierra)}${mvp.total ? ` · ${votos(mvp.total)}` : ""}`}
          </span>
        </span>
        <span aria-hidden className="text-xl text-texto-4">
          ›
        </span>
      </Link>
    </motion.div>
  );
}
