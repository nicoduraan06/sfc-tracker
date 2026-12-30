"use client";

// La porra como casa de apuestas: cada usuario tiene 10 puntos por partido y los
// reparte entre los boletos que quiera (una apuesta suelta o una combinada).
// Cada boleto ganado suma apuesta × cuota; los perdidos, nada.
//
// Pantalla: cabecera del partido y tres pestañas (Apostar · Mis boletos · Liga).
// Al tocar cuotas aparece abajo una barra con el boleto; al tocarla se abre una
// hoja para elegir los puntos y apostar. Lo apostado ya no se puede retirar.

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import CabeceraPartido from "@/components/porra/CabeceraPartido";
import ComoFunciona from "@/components/porra/ComoFunciona";
import { Comodin } from "@/components/porra/Comodin";
import { BoletosAnteriores, cuotaFinal, Ticket, type BoletoConResultado } from "@/components/porra/MisBoletos";
import ResultadoExacto from "@/components/porra/ResultadoExacto";
import type { PartidoPorra } from "@/components/porra/Marcador";
import Hoja from "@/components/ui/Hoja";
import { revisarLogros } from "@/lib/avisoLogro";
import {
  BILARDINES_PREMIO,
  CUOTA_PREMIO,
  MAX_BOLETOS,
  MAX_SELECCIONES,
  PUNTOS_POR_PARTIDO,
  claveSeleccion,
  cuota,
  esDeJugador,
  ganancia,
  mercados,
  probabilidad,
  textoCuota,
  textoSeleccion,
  type Mercado,
  type Modelo,
  type Seleccion,
} from "@/lib/cuotas";
import { nombreCorto } from "@/lib/equipos";
import { comodinGastado } from "@/lib/porraExtra";
import { supabase } from "@/lib/supabase";

export type MisBoletos = { boletos: BoletoConResultado[]; comodin: boolean };

const GRUPOS: [string, string][] = [
  ["Principales", "⭐"],
  ["Goles", "⚽"],
  ["Jugadores", "👟"],
  ["Córners", "🚩"],
  ["Tiros", "🎯"],
  ["Tarjetas", "🟨"],
  ["Minutos", "⏱"],
];
const PESTANAS = ["Apostar", "Mis boletos", "Liga"] as const;
type Pestana = (typeof PESTANAS)[number];

function BotonCuota({
  texto,
  c,
  elegida,
  bloqueada,
  onClick,
  compacto,
}: {
  texto: string;
  c: number | null;
  elegida: boolean;
  bloqueada: boolean;
  onClick: () => void;
  compacto?: boolean;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.93 }}
      disabled={bloqueada && !elegida}
      aria-pressed={elegida}
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-center transition-colors disabled:opacity-25 ${
        compacto ? "min-h-14 py-2" : "min-h-16 py-2.5"
      } ${
        elegida
          ? "bg-gradient-to-b from-[#ef1b2a] to-sevilla text-white shadow-lg shadow-sevilla/30"
          : "bg-superficie-2 active:bg-superficie-3"
      }`}
    >
      <span className={`text-[11px] leading-tight font-semibold ${elegida ? "text-white/90" : "text-texto-3"}`}>
        {texto}
      </span>
      <span className="text-base font-black tabular-nums">{c === null ? "—" : textoCuota(c)}</span>
      {elegida && (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-white text-[11px] font-black text-sevilla shadow"
        >
          ✓
        </motion.span>
      )}
    </motion.button>
  );
}

// Elegir cuántos puntos se apuestan
function Puntos({ valor, max, onCambio }: { valor: number; max: number; onCambio: (n: number) => void }) {
  const rapidos = [...new Set([1, 2, 5, max])].filter((n) => n <= max);
  return (
    <div>
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          aria-label="Un punto menos"
          onClick={() => onCambio(Math.max(1, valor - 1))}
          disabled={valor <= 1}
          className="flex size-12 items-center justify-center rounded-full bg-superficie-2 text-2xl font-bold transition-transform active:scale-90 disabled:opacity-30"
        >
          −
        </button>
        <div className="w-24 text-center">
          <motion.p
            key={valor}
            initial={{ scale: 1.25, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
            className="text-5xl leading-none font-black tabular-nums"
          >
            {valor}
          </motion.p>
          <p className="mt-1 text-xs text-texto-4">{valor === 1 ? "punto" : "puntos"}</p>
        </div>
        <button
          type="button"
          aria-label="Un punto más"
          onClick={() => onCambio(Math.min(max, valor + 1))}
          disabled={valor >= max}
          className="flex size-12 items-center justify-center rounded-full bg-superficie-2 text-2xl font-bold transition-transform active:scale-90 disabled:opacity-30"
        >
          +
        </button>
      </div>
      <div className="mt-3 flex justify-center gap-2">
        {rapidos.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onCambio(n)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              valor === n ? "bg-texto text-fondo" : "bg-superficie-2 text-texto-3"
            }`}
          >
            {n === max ? `Todo (${n})` : n}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function BoletoPorra({
  partido,
  modelo,
  mio,
  usuarioId,
  ahora,
  abierta,
  liga,
  onGuardado,
}: {
  partido: PartidoPorra;
  modelo: Modelo;
  mio?: MisBoletos;
  usuarioId: string;
  ahora: number;
  abierta: boolean;
  liga: React.ReactNode;
  onGuardado: () => void;
}) {
  const [elegida, setPestana] = useState<Pestana>(abierta ? "Apostar" : "Mis boletos");
  // Al cerrarse la porra ya no se apuesta: a ver tus boletos
  const pestana: Pestana = !abierta && elegida === "Apostar" ? "Mis boletos" : elegida;
  // Los boletos ya apostados (fijos) y el que se está montando
  const [boletos, setBoletos] = useState<BoletoConResultado[]>(mio?.boletos ?? []);
  const [boleto, setBoleto] = useState<Seleccion[]>([]);

  // Durante el partido los boletos se van actualizando (verde lo que ya ha
  // salido, tachado lo que no): se miran cada 30 s mientras quede alguno sin resolver
  const sinResolver = !abierta && boletos.some((b) => b.ganado === null || b.ganado === undefined);
  useEffect(() => {
    if (!sinResolver) return;
    let cancelado = false;
    const mirar = async () => {
      if (document.hidden) return;
      const { data } = await supabase
        .from("porras")
        .select("boletos(selecciones, apuesta, cuota, ganado, aciertos, directo, creado_en)")
        .eq("usuario_id", usuarioId)
        .eq("partido_id", partido.id)
        .maybeSingle();
      const lista = (data?.boletos ?? []) as (BoletoConResultado & { creado_en: string })[];
      if (cancelado || lista.length === 0) return;
      setBoletos(
        [...lista].sort((x, y) => x.creado_en.localeCompare(y.creado_en)).map((x) => ({ ...x, cuota: Number(x.cuota) })),
      );
    };
    mirar();
    const cada = setInterval(mirar, 30_000);
    document.addEventListener("visibilitychange", mirar);
    return () => {
      cancelado = true;
      clearInterval(cada);
      document.removeEventListener("visibilitychange", mirar);
    };
  }, [sinResolver, usuarioId, partido.id]);
  const [apuesta, setApuesta] = useState(PUNTOS_POR_PARTIDO);
  // Comodín ya activado en el servidor (no se puede quitar) o elegido para la próxima apuesta
  const [comodinFijo, setComodinFijo] = useState(mio?.comodin ?? false);
  const [comodinNuevo, setComodinNuevo] = useState(false);
  const comodin = comodinFijo || comodinNuevo;
  const [hoja, setHoja] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [confirmarComodin, setConfirmarComodin] = useState(false);
  const [grupo, setGrupo] = useState("Principales");
  // En Jugadores: qué apuesta se mira (marca, tira a puerta...)
  const [tipoJugador, setTipoJugador] = useState("goleador");
  const [jugadores, setJugadores] = useState<{ id: string; nombre: string }[]>([]);
  const [gastado, setGastado] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);

  const rival = nombreCorto(partido.rival);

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
    const ms = mercados(rival, jugadores, modelo);
    // Jugadores de más a menos probable en cada apuesta
    for (const m of ms) {
      if (!esDeJugador(m.clave)) continue;
      const p = new Map(m.opciones.map((o) => [o.valor, probabilidad([{ mercado: m.clave, opcion: o.valor }], modelo)]));
      m.opciones.sort((a, b) => p.get(b.valor)! - p.get(a.valor)!);
    }
    return ms;
  }, [rival, jugadores, modelo]);

  // Cuota suelta de cada opción, y si se puede añadir a lo que ya lleva el boleto
  const precios = useMemo(() => {
    const r = new Map<string, { sola: number | null; cabe: boolean }>();
    for (const m of lista) {
      if (m.grupo !== grupo || m.clave === "exacto") continue; // el exacto calcula su cuota él solo
      if (m.grupo === "Jugadores" && m.clave !== tipoJugador) continue;
      for (const o of m.opciones) {
        const sel = { mercado: m.clave, opcion: o.valor };
        const resto = boleto.filter((x) => claveSeleccion(x) !== claveSeleccion(sel));
        r.set(`${m.clave}|${o.valor}`, {
          sola: cuota([sel], modelo),
          cabe: resto.length === 0 || cuota([...resto, sel], modelo) !== null,
        });
      }
    }
    return r;
  }, [lista, grupo, tipoJugador, boleto, modelo]);

  const total = boleto.length ? cuota(boleto, modelo) : null;
  const apostado = boletos.reduce((s, b) => s + b.apuesta, 0);
  const quedan = PUNTOS_POR_PARTIDO - apostado;
  const enJuego = Math.max(1, Math.min(apuesta, quedan));
  const maximo = boletos.reduce((s, b) => s + ganancia(b.apuesta, cuotaFinal(b)), 0) * (comodin ? 2 : 1);
  const nombres = useMemo(() => new Map(jugadores.map((j) => [j.id, j.nombre])), [jugadores]);
  const puedeApostar = abierta && quedan > 0 && boletos.length < MAX_BOLETOS;

  const texto = (s: Seleccion) => {
    if (s.mercado === "exacto") {
      const [gs, gr] = s.opcion.split("-");
      return partido.es_local ? `Sevilla ${gs}-${gr} ${rival}` : `${rival} ${gr}-${gs} Sevilla`;
    }
    return textoSeleccion(s, rival, nombres);
  };

  function elegir(mercado: string, opcion: string) {
    setError(null);
    setConfirmar(false);
    const clave = claveSeleccion({ mercado, opcion });
    setBoleto((b) => {
      const ya = b.find((x) => claveSeleccion(x) === clave);
      if (ya?.opcion === opcion) return b.filter((x) => claveSeleccion(x) !== clave);
      const sin = b.filter((x) => claveSeleccion(x) !== clave);
      if (sin.length >= MAX_SELECCIONES) return b;
      return [...sin, { mercado, opcion }];
    });
  }

  // Apuesta el boleto que se está montando (o solo activa el comodín). No hay vuelta atrás.
  async function apostar(soloComodin: boolean) {
    if (!soloComodin && (!total || quedan < 1)) return;
    setGuardando(true);
    setError(null);
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/boleto", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
      body: JSON.stringify({
        partido: partido.id,
        // Con la cuota que se ve: si el servidor tiene otra (las cuotas se han
        // actualizado), no apuesta y avisa
        boletos: soloComodin ? [] : [{ selecciones: boleto, apuesta: enJuego, cuota: total }],
        comodin: soloComodin || comodin,
      }),
    }).catch(() => null);
    setGuardando(false);
    setConfirmar(false);
    setConfirmarComodin(false);
    if (!r?.ok) {
      const e = await r?.json().catch(() => null);
      setError(e?.error ?? "No se pudo hacer la apuesta.");
      // Cuotas nuevas: se recargan y el boleto se queda montado con ellas
      if (e?.cambiadas) onGuardado();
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
      setHoja(false);
    }
    setHecho(soloComodin ? "¡Comodín activado! 🃏" : "¡Apuesta hecha! La tienes en Mis boletos");
    setTimeout(() => setHecho(null), 2600);
    onGuardado();
    revisarLogros();
  }

  const comodinUI = (
    <div>
      <Comodin
        activo={comodin}
        gastadoContra={comodin ? null : gastado}
        onCambio={(v) => {
          if (comodinFijo || !abierta) return; // ya activado: no se quita
          if (!v) return setComodinNuevo(false);
          // Sin boletos aún, se activa con la primera apuesta; con boletos, se confirma ahora
          if (boletos.length === 0) setComodinNuevo(true);
          else setConfirmarComodin(true);
        }}
      />
      {comodinFijo && <p className="mt-1 text-center text-[11px] text-texto-4">Comodín activado en este partido 🔒</p>}
      {comodinNuevo && boletos.length === 0 && (
        <p className="mt-1 text-center text-[11px] text-texto-4">Se activará con tu primera apuesta.</p>
      )}
      {confirmarComodin && (
        <div className="mt-2 rounded-2xl bg-amber-500/10 p-3 text-center">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
            Duplica lo que ganes en este partido y solo tienes uno cada 5 partidos. Una vez activado, no se puede quitar.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmarComodin(false)}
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
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraPartido partido={partido} ahora={ahora} abierta={abierta} apostado={apostado} comodin={comodin} />

      {/* Pestañas */}
      <div
        data-tutorial="porra-pestanas"
        className="sticky top-[calc(env(safe-area-inset-top)+4.5rem)] z-20 -mx-1 flex gap-1 rounded-full bg-superficie-2/90 p-1 backdrop-blur">
        {PESTANAS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPestana(p)}
            className={`relative flex-1 rounded-full py-2.5 text-sm font-bold transition-colors ${
              pestana === p ? "text-fondo" : "text-texto-3"
            }`}
          >
            {pestana === p && (
              <motion.span
                layoutId="pestana-porra"
                className="absolute inset-0 rounded-full bg-texto shadow"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">
              {p}
              {p === "Mis boletos" && boletos.length > 0 && (
                <span
                  className={`ml-1 rounded-full px-1.5 text-[11px] ${pestana === p ? "bg-sevilla text-white" : "bg-superficie-3"}`}
                >
                  {boletos.length}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>

      <AnimatePresence>
        {hecho && (
          <motion.p
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-2xl bg-emerald-700 px-4 py-3 text-center text-sm font-bold text-white shadow-lg shadow-emerald-500/30"
          >
            {hecho}
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={pestana}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
        >
          {pestana === "Apostar" && (
            <div className={boleto.length ? "pb-24" : ""}>
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-sm text-texto-3">
                  {!abierta
                    ? "La porra está cerrada."
                    : quedan > 0
                      ? "Toca una cuota para empezar un boleto."
                      : "Ya has apostado tus 10 puntos. ¡Suerte!"}
                </p>
                <ComoFunciona />
              </div>

              {/* Grupos de mercados */}
              <div data-tutorial="porra-mercados" className="carrusel -mx-4 mt-3 gap-2 px-4">
                {GRUPOS.filter(([g]) => lista.some((m) => m.grupo === g)).map(([g, emoji]) => {
                  const n = boleto.filter((s) => lista.find((m) => m.clave === s.mercado)?.grupo === g).length;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGrupo(g)}
                      className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                        grupo === g ? "bg-sevilla text-white shadow-md shadow-sevilla/30" : "bg-superficie-2 text-texto-3"
                      }`}
                    >
                      <span aria-hidden>{emoji}</span> {g}
                      {n > 0 && (
                        <span
                          className={`ml-1.5 rounded-full px-1.5 text-[11px] ${grupo === g ? "bg-white text-sevilla" : "bg-sevilla text-white"}`}
                        >
                          {n}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Jugadores: qué apuesta */}
              {grupo === "Jugadores" && (
                <div className="carrusel -mx-4 mt-3 gap-1.5 px-4">
                  {lista
                    .filter((m) => m.grupo === "Jugadores")
                    .map((m) => {
                      const n = boleto.filter((s) => s.mercado === m.clave).length;
                      return (
                        <button
                          key={m.clave}
                          type="button"
                          onClick={() => setTipoJugador(m.clave)}
                          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                            tipoJugador === m.clave ? "bg-texto text-fondo" : "bg-superficie-2 text-texto-3"
                          }`}
                        >
                          {m.corto}
                          {n > 0 && <span className="ml-1 rounded-full bg-sevilla px-1.5 text-white">{n}</span>}
                        </button>
                      );
                    })}
                </div>
              )}

              <div className="mt-4 flex flex-col gap-3">
                {lista
                  .filter((m) => m.grupo === grupo && (m.grupo !== "Jugadores" || m.clave === tipoJugador))
                  .map((m) =>
                    m.clave === "exacto" ? (
                      <ResultadoExacto
                        key={m.clave}
                        partido={partido}
                        modelo={modelo}
                        boleto={boleto}
                        abierta={abierta}
                        onCambio={(o) => {
                          setError(null);
                          setConfirmar(false);
                          setBoleto((b) => {
                            const sin = b.filter((x) => x.mercado !== "exacto");
                            if (o === null) return sin;
                            if (sin.length >= MAX_SELECCIONES) return b;
                            return [...sin, { mercado: "exacto", opcion: o }];
                          });
                        }}
                      />
                    ) : (
                    <section key={m.clave} className="tarjeta p-4">
                      <p className="text-sm font-bold">{m.titulo}</p>
                      <div
                        className={`mt-3 grid gap-2 ${
                          m.opciones.length % 3 === 0 && !m.opciones[0]?.valor.startsWith("mas_") && m.grupo !== "Jugadores"
                            ? "grid-cols-3"
                            : "grid-cols-2"
                        }`}
                      >
                        {m.opciones.map((o) => {
                          const p = precios.get(`${m.clave}|${o.valor}`);
                          return (
                            <BotonCuota
                              key={o.valor}
                              texto={o.texto}
                              c={p?.sola ?? null}
                              elegida={boleto.some((s) => s.mercado === m.clave && s.opcion === o.valor)}
                              bloqueada={!abierta || !p?.cabe || p?.sola === null}
                              onClick={() => elegir(m.clave, o.valor)}
                            />
                          );
                        })}
                      </div>
                    </section>
                    ),
                  )}
                <p className="px-2 text-center text-[11px] text-texto-4">
                  Todo cuenta a los 90 minutos. Lo que no casa con tu boleto sale apagado.
                </p>
              </div>
            </div>
          )}

          {pestana === "Mis boletos" && (
            <div>
              {boletos.length === 0 ? (
                <div className="tarjeta flex flex-col items-center gap-2 p-8 text-center">
                  <span className="text-5xl">🎟️</span>
                  <p className="font-bold">{abierta ? "Aún no has apostado" : "No apostaste en este partido"}</p>
                  {abierta && (
                    <>
                      <p className="text-sm text-texto-3">Tienes {quedan} puntos para repartir como quieras.</p>
                      <button
                        type="button"
                        onClick={() => setPestana("Apostar")}
                        className="mt-2 rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla px-6 py-3 text-sm font-bold text-white shadow-lg shadow-sevilla/30"
                      >
                        Ir a apostar
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <div className="tarjeta flex items-center justify-between gap-3 p-4">
                    <div>
                      <p className="text-xs text-texto-3">Si salen todos</p>
                      <p className="text-3xl font-black text-exito tabular-nums">+{maximo}</p>
                    </div>
                    <div className="text-right text-xs text-texto-3">
                      <p>
                        <b className="text-texto">{boletos.length}</b> {boletos.length === 1 ? "boleto" : "boletos"}
                      </p>
                      <p>
                        <b className="text-texto">{apostado}</b>/{PUNTOS_POR_PARTIDO} puntos apostados
                      </p>
                    </div>
                  </div>
                  <ul className="mt-3 flex flex-col gap-2.5">
                    {boletos.map((b, i) => (
                      <Ticket key={i} b={b} texto={texto} indice={i} />
                    ))}
                  </ul>
                  {abierta && quedan > 0 && (
                    <button
                      type="button"
                      onClick={() => setPestana("Apostar")}
                      className="mt-3 w-full rounded-2xl border-2 border-dashed border-borde py-4 text-sm font-bold text-texto-3 transition-colors active:bg-superficie-2"
                    >
                      ＋ Apostar los {quedan} puntos que te quedan
                    </button>
                  )}
                </>
              )}
              {(abierta || comodinFijo) && boletos.length > 0 && <div className="mt-4">{comodinUI}</div>}
              {error && !hoja && <p className="mt-3 text-center text-sm text-acento">{error}</p>}
              <BoletosAnteriores usuarioId={usuarioId} partidoActual={partido.id} />
            </div>
          )}

          {pestana === "Liga" && liga}
        </motion.div>
      </AnimatePresence>

      {/* Barra del boleto que se está montando */}
      <AnimatePresence>
        {pestana === "Apostar" && boleto.length > 0 && !hoja && (
          <motion.div
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),12px)+5.25rem)] z-40 flex justify-center px-4"
          >
            <div className="flex w-full max-w-md items-center gap-2 rounded-full bg-texto p-1.5 pl-2 text-fondo shadow-2xl shadow-black/30">
              <button
                type="button"
                aria-label="Vaciar el boleto"
                onClick={() => setBoleto([])}
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-fondo/10 text-sm"
              >
                ✕
              </button>
              <button type="button" onClick={() => setHoja(true)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sevilla text-xs font-black text-white">
                  {boleto.length}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">
                    {boleto.length === 1 ? texto(boleto[0]) : `Combinada de ${boleto.length}`}
                  </span>
                  <span className="block text-[11px] opacity-70">Toca para apostar</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setHoja(true)}
                className="shrink-0 rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla px-4 py-2.5 text-sm font-black text-white tabular-nums"
              >
                {total ? textoCuota(total) : "—"} ›
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hoja para apostar */}
      <Hoja
        abierta={hoja}
        onCerrar={() => {
          setHoja(false);
          setConfirmar(false);
          setError(null);
        }}
        titulo={boleto.length > 1 ? `Combinada de ${boleto.length}` : "Tu apuesta"}
      >
        <ul className="flex flex-col gap-2">
          {boleto.map((s) => (
            <li key={claveSeleccion(s)} className="flex items-center gap-3 rounded-2xl bg-superficie-2 px-3.5 py-2.5">
              <span className="min-w-0 flex-1 text-sm font-semibold">{texto(s)}</span>
              <span className="text-sm font-black tabular-nums text-texto-3">
                {textoCuota(cuota([s], modelo) ?? 0)}
              </span>
              <button
                type="button"
                aria-label="Quitar del boleto"
                onClick={() => {
                  elegir(s.mercado, s.opcion);
                  if (boleto.length === 1) setHoja(false);
                }}
                className="flex size-7 items-center justify-center rounded-full text-texto-4 active:bg-superficie-3"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        {boleto.length > 1 && (
          <p className="mt-2 text-center text-[11px] text-texto-4">
            Combinada: tienen que salir todas. La cuota tiene en cuenta que unas dependen de otras.
          </p>
        )}

        <div className="mt-4 flex items-baseline justify-between px-1">
          <p className="text-sm text-texto-3">Cuota</p>
          <p className="text-2xl font-black tabular-nums">{total ? textoCuota(total) : "—"}</p>
        </div>

        {puedeApostar ? (
          <>
            <div className="mt-4 rounded-2xl bg-superficie-2/60 p-4">
              <p className="mb-3 text-center text-xs font-semibold text-texto-3">
                ¿Cuántos puntos le metes? Te quedan {quedan}
              </p>
              <Puntos valor={enJuego} max={quedan} onCambio={setApuesta} />
            </div>

            <div className="mt-4 flex items-end justify-between rounded-2xl bg-emerald-500/10 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Si sale, ganas</p>
                {total !== null && total >= CUOTA_PREMIO && (
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    y +{BILARDINES_PREMIO} Bilardines 🪙
                  </p>
                )}
              </div>
              <p className="text-3xl font-black text-exito tabular-nums">
                +{total ? ganancia(enJuego, total) * (comodin ? 2 : 1) : 0}
                {comodin && <span className="ml-1 text-sm">🃏</span>}
              </p>
            </div>

            {!comodinFijo && gastado === null && boletos.length === 0 && <div className="mt-3">{comodinUI}</div>}

            {error && <p className="mt-3 text-center text-sm text-acento">{error}</p>}

            {confirmar ? (
              <div className="mt-4 rounded-2xl bg-amber-500/10 p-3 text-center">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Vas a apostar {enJuego} {enJuego === 1 ? "punto" : "puntos"} a {total ? textoCuota(total) : "—"}. Una
                  vez hecha, la apuesta no se puede retirar ni cambiar.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmar(false)}
                    disabled={guardando}
                    className="flex-1 rounded-full bg-superficie-2 py-3.5 text-sm font-bold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => apostar(false)}
                    disabled={guardando}
                    className="flex-1 rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla py-3.5 text-sm font-bold text-white shadow-lg shadow-sevilla/30"
                  >
                    {guardando ? "Apostando…" : "Sí, apostar"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmar(true)}
                disabled={!total}
                className="mt-4 w-full rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla py-4 text-base font-black text-white shadow-lg shadow-sevilla/30 transition-transform active:scale-[0.97] disabled:opacity-40"
              >
                Apostar {enJuego} {enJuego === 1 ? "punto" : "puntos"}
              </button>
            )}
          </>
        ) : (
          <p className="mt-4 rounded-2xl bg-superficie-2 p-4 text-center text-sm text-texto-3">
            {abierta ? "Ya has apostado tus 10 puntos en este partido." : "La porra de este partido ya está cerrada."}
          </p>
        )}
      </Hoja>
    </div>
  );
}
