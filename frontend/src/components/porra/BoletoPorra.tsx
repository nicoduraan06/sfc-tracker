"use client";

// La porra como boleto de apuestas: mercados con su cuota, el usuario elige lo
// que quiera (una apuesta o varias, que van combinadas) y si acierta todo suma
// cuota × 10 puntos.

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import Escudo from "@/components/Escudo";
import { Comodin } from "@/components/porra/ExtrasPorra";
import type { PartidoPorra } from "@/components/TarjetaPorra";
import { revisarLogros } from "@/lib/avisoLogro";
import {
  MAX_SELECCIONES,
  cuota,
  mercados,
  puntosDe,
  textoCuota,
  type Mercado,
  type Modelo,
  type Seleccion,
} from "@/lib/cuotas";
import { nombreCompeticion, nombreCorto } from "@/lib/equipos";
import { comodinGastado } from "@/lib/porraExtra";
import { supabase } from "@/lib/supabase";

export type MiBoleto = { boleto: Seleccion[]; cuota: number; comodin: boolean };

const formato = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

const GRUPOS = ["Principales", "Goles", "Goleadores", "Minutos", "Más"];

const iguales = (a: Seleccion[], b: Seleccion[]) =>
  a.length === b.length && a.every((x) => b.some((y) => y.mercado === x.mercado && y.opcion === x.opcion));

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
  mio?: MiBoleto;
  usuarioId: string;
  onGuardado: () => void;
}) {
  const [boleto, setBoleto] = useState<Seleccion[]>(mio?.boleto ?? []);
  const [comodin, setComodin] = useState(mio?.comodin ?? false);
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
  const cambiado = !mio || !iguales(mio.boleto, boleto) || mio.comodin !== comodin;

  const texto = (s: Seleccion) => {
    const m = lista.find((x) => x.clave === s.mercado);
    const o = m?.opciones.find((x) => x.valor === s.opcion);
    if (s.mercado === "exacto") return `Resultado ${s.opcion} (Sevilla-${rival})`;
    if (s.mercado === "goleador") return `Marca ${o?.texto ?? "?"}`;
    return m && o ? `${m.titulo}: ${o.texto}` : s.opcion;
  };

  function elegir(mercado: string, opcion: string) {
    setError(null);
    setBoleto((b) => {
      const ya = b.find((x) => x.mercado === mercado);
      if (ya?.opcion === opcion) return b.filter((x) => x.mercado !== mercado);
      const sin = b.filter((x) => x.mercado !== mercado);
      if (sin.length >= MAX_SELECCIONES) return b;
      return [...sin, { mercado, opcion }];
    });
  }

  async function llamar(metodo: "POST" | "DELETE") {
    setGuardando(true);
    setError(null);
    const { data } = await supabase.auth.getSession();
    const r = await fetch(metodo === "POST" ? "/api/boleto" : `/api/boleto?partido=${partido.id}`, {
      method: metodo,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
      body: metodo === "POST" ? JSON.stringify({ partido: partido.id, boleto, comodin }) : undefined,
    }).catch(() => null);
    setGuardando(false);
    if (!r?.ok) {
      const e = await r?.json().catch(() => null);
      setError(e?.error ?? "No se pudo guardar el boleto.");
      return;
    }
    if (metodo === "DELETE") {
      setBoleto([]);
      setComodin(false);
    }
    setHecho(metodo === "POST" ? "¡Boleto guardado! ✓" : "Boleto quitado");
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
        {mio && (
          <span className="flex items-center gap-1 text-xs font-bold text-exito">
            <span className="flex size-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] text-white">
              ✓
            </span>
            Boleto hecho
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
          apagado.
        </p>
      </div>

      {/* El boleto */}
      <div className="mt-5 rounded-2xl bg-superficie-2 p-4">
        <div className="flex items-baseline justify-between">
          <p className="etiqueta">
            Tu boleto {boleto.length > 1 && "· combinada"}
          </p>
          <p className="text-xs text-texto-4">
            {boleto.length}/{MAX_SELECCIONES}
          </p>
        </div>
        {boleto.length === 0 ? (
          <p className="mt-2 text-sm text-texto-3">Toca una cuota para añadirla. Puedes elegir una sola o combinar varias.</p>
        ) : (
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
        )}

        <div className="mt-3">
          <Comodin activo={comodin} gastadoContra={comodin ? null : gastado} onCambio={setComodin} />
        </div>

        <div className="mt-3 flex items-end justify-between">
          <div>
            <p className="text-xs text-texto-3">Cuota</p>
            <p className="text-2xl font-black tabular-nums">{total ? textoCuota(total) : "—"}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-texto-3">Si aciertas todo</p>
            <p className="text-2xl font-black text-exito tabular-nums">
              {total ? `${puntosDe(total, comodin)} pts` : "—"}
            </p>
          </div>
        </div>

        {error && <p className="mt-3 text-center text-sm text-acento">{error}</p>}

        <button
          type="button"
          onClick={() => llamar("POST")}
          disabled={guardando || !cambiado || boleto.length === 0 || total === null}
          className={`mt-3 w-full rounded-full py-3.5 text-sm font-bold transition-all active:scale-[0.97] ${
            hecho
              ? "bg-emerald-500 text-white"
              : cambiado && boleto.length > 0
                ? "bg-gradient-to-b from-[#ef1b2a] to-sevilla text-white shadow-lg shadow-sevilla/30"
                : "bg-superficie text-texto-3"
          }`}
        >
          {hecho ?? (guardando ? "Guardando…" : mio ? (cambiado ? "Cambiar boleto" : "Guardado · cámbialo hasta el inicio") : "Guardar boleto")}
        </button>
        {mio && (
          <button
            type="button"
            onClick={() => llamar("DELETE")}
            disabled={guardando}
            className="mt-2 w-full text-xs font-medium text-texto-4"
          >
            Quitar mi boleto
          </button>
        )}
      </div>
    </section>
  );
}
