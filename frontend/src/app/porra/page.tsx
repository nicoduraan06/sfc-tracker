"use client";

import { useEffect, useState } from "react";
import { nombreCorto } from "@/lib/equipos";
import MiLiga from "@/components/MiLiga";
import BoletoPorra, { type MisBoletos } from "@/components/porra/BoletoPorra";
import TarjetaPorra, { type MiPorra, type PartidoPorra } from "@/components/TarjetaPorra";
import { BotonEnlace } from "@/components/ui/Boton";
import Seccion from "@/components/ui/Seccion";
import { BILARDINES_PREMIO, CUOTA_PREMIO, PUNTOS_POR_PARTIDO, ganancia, type BoletoApostado, type Modelo } from "@/lib/cuotas";
import { supabase } from "@/lib/supabase";
import { PUNTOS } from "@/lib/porraExtra";
import { useUsuario } from "@/lib/useUsuario";

// La porra es siempre del siguiente partido oficial (los amistosos no tienen) y
// el siguiente no se abre hasta que ese termina. Los que llevan más de 6 h sin
// terminar (aplazados con la fecha antigua) se ignoran, igual que en Supabase.
async function cargarPorra(usuarioId: string) {
  const desde = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("partidos")
    .select("id, rival, rival_escudo, fecha, competicion, es_local, modelo")
    .neq("estado", "finalizado")
    .neq("competicion", "Amistoso")
    .gt("fecha", desde)
    .order("fecha", { ascending: true })
    .limit(1);
  if (error) throw error;

  const fila = ((data ?? [])[0] ?? null) as (PartidoPorra & { modelo: Modelo | null }) | null;
  if (!fila) return { partido: null, modelo: null, mia: undefined, boletos: undefined };
  const { modelo, ...partido } = fila;

  const { data: porra } = await supabase
    .from("porras")
    .select("partido_id, goles_local, goles_visitante, goleador_id, respuestas, comodin, boletos(selecciones, apuesta, cuota)")
    .eq("usuario_id", usuarioId)
    .eq("partido_id", partido.id)
    .maybeSingle();
  // Con modelo, el partido se juega con boletos y cuotas
  const lista = ((porra?.boletos ?? []) as BoletoApostado[]).map((b) => ({ ...b, cuota: Number(b.cuota) }));
  const boletos: MisBoletos | undefined = lista.length ? { boletos: lista, comodin: porra!.comodin } : undefined;
  const mia = porra && porra.goles_local !== null ? (porra as unknown as MiPorra) : undefined;
  return { partido, modelo, mia, boletos };
}

const VERDE = "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
const AZUL = "bg-sky-500/15 text-sky-700 dark:text-sky-300";
const REGLAS_BOLETO: [string, string][] = [
  [`🎟️ ${PUNTOS_POR_PARTIDO} puntos por partido para repartir en boletos`, VERDE],
  ["✓ Boleto ganado · puntos apostados × cuota", AZUL],
  ["✕ Boleto perdido · no suma", AZUL],
  [`🪙 Boleto de cuota ${CUOTA_PREMIO} o más · +${BILARDINES_PREMIO} Bilardines`, "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
  ["🃏 Comodín · ×2", "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
];
const REGLAS: [string, string][] = [
  [`🎯 Resultado exacto · +${PUNTOS.exacto}`, VERDE],
  [`📏 Diferencia de goles · +${PUNTOS.diferencia}`, VERDE],
  [`✓ Quién gana · +${PUNTOS.ganador}`, AZUL],
  [`⚽ Goleador · +${PUNTOS.goleador}`, AZUL],
  [`❓ Cada pregunta · +${PUNTOS.pregunta}`, AZUL],
  ["🃏 Comodín · ×2", "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
];

// Mientras se juega el partido: tu porra a la vista y aviso de cuándo se abre la siguiente
function PorraEnJuego({ partido, mia, boletos }: { partido: PartidoPorra; mia?: MiPorra; boletos?: MisBoletos }) {
  const local = nombreCorto(partido.es_local ? "Sevilla FC" : partido.rival);
  const visitante = nombreCorto(partido.es_local ? partido.rival : "Sevilla FC");
  return (
    <div className="tarjeta p-6 text-center">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sevilla/10 px-3 py-1 text-xs font-bold text-acento">
        <span className="size-2 rounded-full bg-sevilla" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
        Porra cerrada · partido en juego
      </span>
      <p className="mt-4 text-lg font-bold">
        {local} - {visitante}
      </p>
      {boletos ? (
        <p className="mt-2 text-sm text-texto-3">
          {boletos.boletos.length} {boletos.boletos.length === 1 ? "boleto" : "boletos"} en juego · si salen
          todos,{" "}
          <span className="text-2xl font-black text-texto">
            +{boletos.boletos.reduce((s, b) => s + ganancia(b.apuesta, b.cuota), 0) * (boletos.comodin ? 2 : 1)}
          </span>
          {boletos.comodin && <span className="ml-2 text-sm font-bold text-amber-600">🃏 ×2</span>}
        </p>
      ) : mia ? (
        <p className="mt-2 text-sm text-texto-3">
          Tu porra:{" "}
          <span className="font-mono text-2xl font-black text-texto">
            {mia.goles_local}-{mia.goles_visitante}
          </span>
          {mia.comodin && <span className="ml-2 text-sm font-bold text-amber-600">🃏 ×2</span>}
        </p>
      ) : (
        <p className="mt-2 text-sm text-texto-3">No hiciste porra en este partido.</p>
      )}
      <p className="mt-4 text-xs text-texto-4">
        La porra del siguiente partido se abrirá cuando termine este.
      </p>
    </div>
  );
}

export default function PorraPage() {
  const usuario = useUsuario();
  const usuarioId = usuario?.id;
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof cargarPorra>> | null>(null);
  const [error, setError] = useState(false);
  // Sube cada vez que se guarda una porra, para recargar lo que depende de ella
  const [version, setVersion] = useState(0);
  const [ahora, setAhora] = useState<number | null>(null);

  useEffect(() => {
    const actualizar = () => setAhora(Date.now());
    const primero = setTimeout(actualizar, 0);
    const id = setInterval(actualizar, 30_000);
    return () => {
      clearTimeout(primero);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!usuarioId) return;
    let cancelado = false;
    cargarPorra(usuarioId)
      .then((d) => !cancelado && setDatos(d))
      .catch(() => !cancelado && setError(true));
    return () => {
      cancelado = true;
    };
  }, [usuarioId, version]);

  const partido = datos?.partido ?? null;
  const abierta = partido !== null && ahora !== null && new Date(partido.fecha).getTime() > ahora;
  const modelo = datos?.modelo ?? null;
  const reglas = modelo ? REGLAS_BOLETO : REGLAS;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-6">
      <div className="px-1">
        <h1 className="text-3xl font-black tracking-tight">La porra</h1>
        <p className="mt-1 text-sm text-texto-3">
          {modelo
            ? `Reparte tus ${PUNTOS_POR_PARTIDO} puntos en los boletos que quieras antes de que empiece: cuanto más difícil, más paga.`
            : "Pronostica el resultado, el goleador y las preguntas antes de que empiece el partido."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          {reglas.map(([texto, color]) => (
            <span key={texto} className={`rounded-full px-3 py-1.5 ${color}`}>
              {texto}
            </span>
          ))}
        </div>
      </div>

      {usuario === null && (
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <span className="text-5xl">⚽</span>
          <p className="font-medium">Para jugar a la porra necesitas una cuenta.</p>
          <BotonEnlace href="/login?siguiente=/porra">Entrar o crear cuenta</BotonEnlace>
        </div>
      )}

      {usuarioId && (
        <>
          <MiLiga usuarioId={usuarioId} version={version} />

          <Seccion
            titulo={modelo ? (datos?.boletos ? "Tus boletos" : "Haz tus boletos") : datos?.mia ? "Tu porra" : "Haz tu porra"}
          >
            <div data-tutorial="porra" className="flex flex-col gap-4">
              {error && <p className="text-acento">No se pudo cargar el partido.</p>}
              {(datos === null || ahora === null) && !error && (
                <div className="tarjeta h-80 animate-pulse" />
              )}
              {datos && ahora !== null && !partido && (
                <p className="tarjeta p-6 text-center text-texto-3">
                  No hay partidos próximos con porra.
                </p>
              )}
              {partido && abierta && modelo && (
                <BoletoPorra
                  key={partido.id}
                  partido={partido}
                  modelo={modelo}
                  mio={datos?.boletos}
                  usuarioId={usuarioId}
                  onGuardado={() => setVersion((v) => v + 1)}
                />
              )}
              {partido && abierta && !modelo && (
                <TarjetaPorra
                  key={partido.id}
                  partido={partido}
                  mia={datos?.mia}
                  usuarioId={usuarioId}
                  ahora={ahora}
                  onGuardada={() => setVersion((v) => v + 1)}
                />
              )}
              {partido && ahora !== null && !abierta && (
                <PorraEnJuego partido={partido} mia={datos?.mia} boletos={datos?.boletos} />
              )}
              <p className="px-2 text-center text-xs text-texto-4">
                {modelo
                  ? "Solo se juega la porra del siguiente partido. Puedes apostar hasta que empiece; lo apostado ya no se retira."
                  : "Solo se juega la porra del siguiente partido. Puedes cambiarla hasta que empiece."}
              </p>
            </div>
          </Seccion>

        </>
      )}
    </main>
  );
}
