"use client";

// La porra como casa de apuestas: cada usuario tiene 10 puntos por partido y los
// reparte entre los boletos que quiera (una apuesta suelta o una combinada).
// Cada boleto ganado suma apuesta × cuota; los perdidos, nada.

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import Escudo from "@/components/Escudo";
import { Comodin } from "@/components/porra/ExtrasPorra";
import type { PartidoPorra } from "@/components/TarjetaPorra";
import { revisarLogros } from "@/lib/avisoLogro";
import {
  BILARDINES_PREMIO,
  CUOTA_PREMIO,
  MAX_BOLETOS,
  MAX_SELECCIONES,
  PUNTOS_POR_PARTIDO,
  cuota,
  ganancia,
  mercados,
  textoCuota,
  textoSeleccion,
  type BoletoApostado,
  type Mercado,
  type Modelo,
  type Seleccion,
} from "@/lib/cuotas";
import { nombreCompeticion, nombreCorto } from "@/lib/equipos";
import { comodinGastado } from "@/lib/porraExtra";
import { supabase } from "@/lib/supabase";

export type MisBoletos = { boletos: BoletoApostado[]; comodin: boolean };

const formato = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

const GRUPOS = ["Principales", "Goles", "Goleadores", "Minutos", "Más"];

const clave = (b: BoletoApostado) =>
  `${b.apuesta}|${b.selecciones.map((s) => `${s.mercado}=${s.opcion}`).sort().join(",")}`;

function Boton({
  texto,
  c,
  elegida,
  bloqueada,
  onClick,
}: {
  texto: string;
  c: number | null;
  elegida: boolean;
  bloqueada: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={bloqueada && !elegida}
      aria-pressed={elegida}
      onClick={onClick}
      className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 text-center transition-all active:scale-95 disabled:opacity-30 ${
        elegida ? "bg-sevilla text-white shadow-md shadow-sevilla/30" : "bg-superficie-2"
      }`}
    >
      <span className={`text-[11px] leading-tight font-semibold ${elegida ? "text-white/90" : "text-texto-3"}`}>
        {texto}
      </span>
      <span className="text-sm font-black tabular-nums">{c === null ? "—" : textoCuota(c)}</span>
    </button>
  );
}

export default function BoletoPorra({
  partido,
  modelo,
  mio,
  usuarioId,
  onGuardado,
}: {
  partido: PartidoPorra;
  modelo: Modelo;
  mio?: MisBoletos;
  usuarioId: string;
  onGuardado: () => void;
}) {
  // Los boletos ya apostados (fijos) y el que se está montando
  const [boletos, setBoletos] = useState<BoletoApostado[]>(mio?.boletos ?? []);
  const [boleto, setBoleto] = useState<Seleccion[]>([]);
  const [apuesta, setApuesta] = useState(PUNTOS_POR_PARTIDO);
  // Comodín ya activado en el servidor (no se puede quitar) o elegido para la próxima apuesta
  const [comodinFijo, setComodinFijo] = useState(mio?.comodin ?? false);
  const [comodinNuevo, setComodinNuevo] = useState(false);
  const comodin = comodinFijo || comodinNuevo;
  // Paso de "¿seguro?" antes de apostar o activar el comodín
  const [confirmar, setConfirmar] = useState<"boleto" | "comodin" | null>(null);
  const [grupo, setGrupo] = useState("Principales");
  const [jugadores, setJugadores] = useState<{ id: string; nombre: string }[]>([]);
  const [gastado, setGastado] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);

  const rival = nombreCorto(partido.rival);
  const fecha = new Date(partido.fecha);

  useEffect(() => {
    let cancelado = false;
    const ids = Object.keys(modelo.goleadores);
    Promise.all([
      ids.length ? supabase.from("jugadores").select("id, nombre").in("id", ids) : Promise.resolve({ data: [] }),
      comodinGastado(usuarioId, partido.id),
    ]).then(([{ data }, g]) => {
      if (cancelado) return;
      setJugadores((data ?? []) as { id: string; nombre: string }[]);
      setGastado(g);
    });
    return () => {
      cancelado = true;
    };
  }, [modelo, partido.id, usuarioId]);

  const lista: Mercado[] = useMemo(() => {
    const ms = mercados(rival, jugadores);
    // Goleadores de más a menos probable
    const g = ms.find((m) => m.clave === "goleador");
    if (g) g.opciones.sort((a, b) => (modelo.goleadores[b.valor] ?? 0) - (modelo.goleadores[a.valor] ?? 0));
    return ms;
  }, [rival, jugadores, modelo]);

  // Cuota suelta de cada opción, y si se puede añadir a lo que ya lleva el boleto
  const precios = useMemo(() => {
    const r = new Map<string, { sola: number | null; cabe: boolean }>();
    for (const m of lista) {
      if (m.grupo !== grupo) continue;
      const resto = boleto.filter((x) => x.mercado !== m.clave);
      for (const o of m.opciones) {
        const sel = { mercado: m.clave, opcion: o.valor };
        r.set(`${m.clave}|${o.valor}`, {
          sola: cuota([sel], modelo),
          cabe: resto.length === 0 || cuota([...resto, sel], modelo) !== null,
        });
      }
    }
    return r;
  }, [lista, grupo, boleto, modelo]);

  const total = boleto.length ? cuota(boleto, modelo) : null;
  const apostado = boletos.reduce((s, b) => s + b.apuesta, 0);
  const quedan = PUNTOS_POR_PARTIDO - apostado;
  const enJuego = Math.min(apuesta, quedan);
  const maximo = boletos.reduce((s, b) => s + ganancia(b.apuesta, b.cuota), 0) * (comodin ? 2 : 1);
  const nombres = useMemo(() => new Map(jugadores.map((j) => [j.id, j.nombre])), [jugadores]);

  const texto = (s: Seleccion) => {
    if (s.mercado === "exacto") return `Resultado ${s.opcion} (Sevilla-${rival})`;
    return textoSeleccion(s, rival, nombres);
  };

  function elegir(mercado: string, opcion: string) {
    setError(null);
    setConfirmar(null);
    setBoleto((b) => {
      const ya = b.find((x) => x.mercado === mercado);
      if (ya?.opcion === opcion) return b.filter((x) => x.mercado !== mercado);
      const sin = b.filter((x) => x.mercado !== mercado);
      if (sin.length >= MAX_SELECCIONES) return b;
      return [...sin, { mercado, opcion }];
    });
  }

  // Apuesta el boleto que se está montando (o solo activa el comodín). No hay vuelta atrás.
  async function apostar(soloComodin: boolean) {
    if (!soloComodin && (!total || enJuego < 1)) return;
    setGuardando(true);
    setError(null);
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/boleto", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
      body: JSON.stringify({
        partido: partido.id,
        boletos: soloComodin ? [] : [{ selecciones: boleto, apuesta: enJuego }],
        comodin: soloComodin || comodin,
      }),
    }).catch(() => null);
    setGuardando(false);
    setConfirmar(null);
    if (!r?.ok) {
      const e = await r?.json().catch(() => null);
      setError(e?.error ?? "No se pudo hacer la apuesta.");
      return;
    }
    const res = await r.json().catch(() => null);
    // Las cuotas buenas son las del servidor
    if (Array.isArray(res?.boletos)) setBoletos((b) => [...b, ...res.boletos]);
    if (soloComodin || comodin) setComodinFijo(true);
    setComodinNuevo(false);
    if (!soloComodin) {
      setBoleto([]);
      setApuesta(Math.max(1, quedan - enJuego));
    }
    setHecho(soloComodin ? "¡Comodín activado! 🃏" : "¡Apuesta hecha! ✓");
    setTimeout(() => setHecho(null), 2200);
    onGuardado();
    revisarLogros();
  }

  return (
    <section className="tarjeta relative overflow-hidden p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-sevilla/10 px-3 py-1 text-xs font-bold text-acento">
          {nombreCompeticion(partido.competicion)}
        </span>
        {boletos.length > 0 && (
          <span className="flex items-center gap-1 text-xs font-bold text-exito">
            <span className="flex size-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white">
              ✓
            </span>
            {boletos.length} {boletos.length === 1 ? "boleto" : "boletos"}
          </span>
        )}
      </div>
      <p className="mt-2 text-sm text-texto-3 first-letter:uppercase">{formato.format(fecha)}</p>

      <div className="mt-4 flex items-center justify-center gap-4">
        {[partido.es_local ? "Sevilla FC" : partido.rival, partido.es_local ? partido.rival : "Sevilla FC"].map(
          (eq, i) => (
            <div key={eq} className="flex items-center gap-4">
              {i === 1 && <span className="text-lg font-black text-texto-4">vs</span>}
              <div className="flex w-20 flex-col items-center gap-1.5 text-center">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-white shadow-md ring-1 ring-black/5">
                  <Escudo equipo={eq} url={eq === "Sevilla FC" ? null : partido.rival_escudo} tamano={32} />
                </div>
                <span className="text-xs leading-tight font-bold">{nombreCorto(eq)}</span>
              </div>
            </div>
          ),
        )}
      </div>

      {/* Pestañas de mercados */}
      <div className="-mx-5 mt-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none]">
        {GRUPOS.map((g) => {
          const n = boleto.filter((s) => lista.find((m) => m.clave === s.mercado)?.grupo === g).length;
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGrupo(g)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                grupo === g ? "bg-texto text-fondo" : "bg-superficie-2 text-texto-3"
              }`}
            >
              {g}
              {n > 0 && <span className="ml-1 text-acento">·{n}</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-5">
        {lista
          .filter((m) => m.grupo === grupo)
          .map((m) => (
            <div key={m.clave}>
              <p className="etiqueta px-1">{m.titulo}</p>
              <div
                className={`mt-2 grid gap-1.5 ${
                  m.clave === "exacto"
                    ? "grid-cols-5"
                    : m.clave === "goleador"
                      ? "grid-cols-2"
                      : m.opciones.length === 3
                        ? "grid-cols-3"
                        : "grid-cols-2"
                }`}
              >
                {m.opciones.map((o) => {
                  const p = precios.get(`${m.clave}|${o.valor}`);
                  return (
                    <Boton
                      key={o.valor}
                      texto={o.texto}
                      c={p?.sola ?? null}
                      elegida={boleto.some((s) => s.mercado === m.clave && s.opcion === o.valor)}
                      bloqueada={!p?.cabe || p?.sola === null}
                      onClick={() => elegir(m.clave, o.valor)}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        <p className="px-1 text-[11px] text-texto-4">
          Todo cuenta a los 90 minutos (con el descuento, sin prórroga). Lo que no casa con tu boleto sale
          apagado. Si ganas un boleto de cuota {CUOTA_PREMIO} o más, te llevas además {BILARDINES_PREMIO}{" "}
          Bilardines (uno por partido).
        </p>
      </div>

      {/* El boleto que se está montando */}
      <div className="mt-5 rounded-2xl bg-superficie-2 p-4">
        <div className="flex items-baseline justify-between">
          <p className="etiqueta">{boleto.length > 1 ? "Combinada" : "Nuevo boleto"}</p>
          <p className="text-xs font-semibold text-texto-3">
            Te quedan <span className="font-black text-texto">{quedan}</span> de {PUNTOS_POR_PARTIDO} puntos
          </p>
        </div>
        {boleto.length === 0 ? (
          <p className="mt-2 text-sm text-texto-3">
            {quedan > 0
              ? "Toca una cuota para empezar un boleto. Puedes elegir una sola o combinar varias."
              : "Ya has apostado tus 10 puntos en este partido. ¡Suerte!"}
          </p>
        ) : (
          <>
            <ul className="mt-2 flex flex-col gap-1">
              <AnimatePresence initial={false}>
                {boleto.map((s) => (
                  <motion.li
                    key={s.mercado}
                    layout
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    className="flex items-center gap-2 text-sm"
                  >
                    <span className="flex-1 font-medium">{texto(s)}</span>
                    <button
                      type="button"
                      onClick={() => elegir(s.mercado, s.opcion)}
                      aria-label="Quitar del boleto"
                      className="flex size-6 items-center justify-center rounded-full text-texto-4 active:bg-superficie"
                    >
                      ✕
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            <div className="mt-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-texto-3">Cuota</p>
                <p className="text-xl font-black tabular-nums">{total ? textoCuota(total) : "—"}</p>
                {total !== null && total >= CUOTA_PREMIO && (
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    Si sale: +{BILARDINES_PREMIO} Bilardines
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Apostar un punto menos"
                  onClick={() => setApuesta(Math.max(1, enJuego - 1))}
                  disabled={enJuego <= 1}
                  className="flex size-9 items-center justify-center rounded-full bg-superficie text-lg font-bold disabled:opacity-30"
                >
                  −
                </button>
                <div className="w-14 text-center">
                  <p className="text-xl leading-none font-black tabular-nums">{Math.max(enJuego, 0)}</p>
                  <p className="text-[10px] text-texto-4">puntos</p>
                </div>
                <button
                  type="button"
                  aria-label="Apostar un punto más"
                  onClick={() => setApuesta(Math.min(quedan, enJuego + 1))}
                  disabled={enJuego >= quedan}
                  className="flex size-9 items-center justify-center rounded-full bg-superficie text-lg font-bold disabled:opacity-30"
                >
                  +
                </button>
              </div>
            </div>
            {confirmar === "boleto" ? (
              <div className="mt-3 rounded-2xl bg-amber-500/10 p-3 text-center">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Vas a apostar {enJuego} {enJuego === 1 ? "punto" : "puntos"} a {total ? textoCuota(total) : "—"}.
                  Una vez hecha, la apuesta no se puede retirar ni cambiar.
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmar(null)}
                    disabled={guardando}
                    className="flex-1 rounded-full bg-superficie py-2.5 text-sm font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => apostar(false)}
                    disabled={guardando}
                    className="flex-1 rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla py-2.5 text-sm font-bold text-white"
                  >
                    {guardando ? "Apostando…" : "Apostar"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmar("boleto")}
                disabled={!total || quedan < 1 || boletos.length >= MAX_BOLETOS}
                className="mt-3 w-full rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla py-3 text-sm font-bold text-white shadow-lg shadow-sevilla/30 transition-transform active:scale-[0.97] disabled:opacity-30 disabled:shadow-none"
              >
                {quedan < 1
                  ? "No te quedan puntos"
                  : `Apostar ${enJuego} · si sale, +${total ? ganancia(enJuego, total) : 0} pts`}
              </button>
            )}
          </>
        )}
      </div>

      {/* Los boletos del partido */}
      <div className="mt-4 rounded-2xl bg-superficie-2 p-4">
        <div className="flex items-baseline justify-between">
          <p className="etiqueta">Tus boletos</p>
          <p className="text-xs text-texto-4">
            {apostado}/{PUNTOS_POR_PARTIDO} puntos apostados
          </p>
        </div>
        {boletos.length === 0 ? (
          <p className="mt-2 text-sm text-texto-3">
            Aún no has apostado. Puedes meterlo todo a uno o repartir: una difícil y otra fácil para
            asegurar. Ojo: lo apostado ya no se puede retirar.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {boletos.map((b, i) => (
                <motion.li
                  key={clave(b) + i}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center gap-3 rounded-xl bg-superficie p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug font-medium">
                      {b.selecciones.map((s) => texto(s)).join(" + ")}
                    </p>
                    <p className="mt-0.5 text-xs text-texto-3">
                      {b.apuesta} {b.apuesta === 1 ? "punto" : "puntos"} a {textoCuota(b.cuota)} ·{" "}
                      <span className="font-bold text-exito">si sale, +{ganancia(b.apuesta, b.cuota)}</span>
                      {b.cuota >= CUOTA_PREMIO && (
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          {" "}
                          y +{BILARDINES_PREMIO} Bilardines
                        </span>
                      )}
                    </p>
                  </div>
                  <span aria-label="Apostado" className="shrink-0 text-sm text-texto-4">
                    🔒
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}

        <div className="mt-3">
          <Comodin
            activo={comodin}
            gastadoContra={comodin ? null : gastado}
            onCambio={(v) => {
              if (comodinFijo) return; // ya activado: no se quita
              if (!v) return setComodinNuevo(false);
              // Sin boletos aún, se activa con la primera apuesta; con boletos, se confirma ahora
              if (boletos.length === 0) setComodinNuevo(true);
              else setConfirmar("comodin");
            }}
          />
          {comodinFijo && <p className="mt-1 text-center text-[11px] text-texto-4">Comodín activado en este partido 🔒</p>}
          {comodinNuevo && boletos.length === 0 && (
            <p className="mt-1 text-center text-[11px] text-texto-4">Se activará con tu primera apuesta.</p>
          )}
          {confirmar === "comodin" && (
            <div className="mt-2 rounded-2xl bg-amber-500/10 p-3 text-center">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                El comodín duplica lo que ganes en este partido y solo tienes uno por ronda. Una vez activado, no
                se puede quitar.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmar(null)}
                  disabled={guardando}
                  className="flex-1 rounded-full bg-superficie py-2.5 text-sm font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => apostar(true)}
                  disabled={guardando}
                  className="flex-1 rounded-full bg-amber-500 py-2.5 text-sm font-bold text-white"
                >
                  Activar comodín
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 flex items-end justify-between">
          <p className="text-xs text-texto-3">Si salen todos</p>
          <p className="text-2xl font-black text-exito tabular-nums">{boletos.length ? `${maximo} pts` : "—"}</p>
        </div>
        {quedan > 0 && boletos.length > 0 && (
          <p className="mt-1 text-right text-[11px] text-texto-4">
            Te quedan {quedan} sin apostar: puedes apostarlos hasta que empiece el partido. Lo que no apuestes no
            suma.
          </p>
        )}

        {error && <p className="mt-3 text-center text-sm text-acento">{error}</p>}
        <AnimatePresence>
          {hecho && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 rounded-full bg-emerald-500 py-2.5 text-center text-sm font-bold text-white"
            >
              {hecho}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
