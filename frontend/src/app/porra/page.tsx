"use client";

import { useEffect, useState } from "react";
import MiLiga from "@/components/MiLiga";
import BoletoPorra, { type MisBoletos } from "@/components/porra/BoletoPorra";
import ComoFunciona from "@/components/porra/ComoFunciona";
import type { PartidoPorra } from "@/components/porra/Marcador";
import { BotonEnlace } from "@/components/ui/Boton";
import { type BoletoApostado, type Modelo } from "@/lib/cuotas";
import { supabase } from "@/lib/supabase";
import TarjetaTemporada from "@/components/porra/TarjetaTemporada";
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
  if (!fila) return { partido: null, modelo: null, boletos: undefined };
  const { modelo, ...partido } = fila;

  const { data: porra, error: fallo } = await supabase
    .from("porras")
    .select("comodin, boletos(selecciones, apuesta, cuota, ganado, aciertos, directo, creado_en)")
    .eq("usuario_id", usuarioId)
    .eq("partido_id", partido.id)
    .maybeSingle();
  // Sin esto parecería que aún no has apostado
  if (fallo) throw fallo;
  // Con modelo, el partido se juega con boletos y cuotas
  const lista = ((porra?.boletos ?? []) as (BoletoApostado & { creado_en: string })[])
    .sort((a, b) => a.creado_en.localeCompare(b.creado_en))
    .map((b) => ({ ...b, cuota: Number(b.cuota) }));
  const boletos: MisBoletos | undefined = lista.length ? { boletos: lista, comodin: porra!.comodin } : undefined;
  return { partido, modelo, boletos };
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
      .then((d) => {
        if (cancelado) return;
        setDatos(d);
        setError(false);
      })
      .catch(() => !cancelado && setError(true));
    return () => {
      cancelado = true;
    };
  }, [usuarioId, version]);

  // Al volver a la app se mira de nuevo: puede haber acabado el partido o tener ya cuotas
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && setVersion((v) => v + 1);
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, []);

  const partido = datos?.partido ?? null;
  const abierta = partido !== null && ahora !== null && new Date(partido.fecha).getTime() > ahora;
  const modelo = datos?.modelo ?? null;

  // Partido con cuotas: pantalla de apuestas (cabecera + Apostar · Mis boletos · Liga)
  if (usuarioId && partido && modelo && ahora !== null) {
    return (
      <main data-tutorial="porra" className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6">
        <h1 className="px-1 text-3xl font-black tracking-tight">La porra</h1>
        <TarjetaTemporada usuarioId={usuarioId} />
        <BoletoPorra
          key={partido.id}
          partido={partido}
          modelo={modelo}
          mio={datos?.boletos}
          usuarioId={usuarioId}
          ahora={ahora}
          abierta={abierta}
          liga={<MiLiga usuarioId={usuarioId} version={version} />}
          onGuardado={() => setVersion((v) => v + 1)}
        />
      </main>
    );
  }

  return (
    <main data-tutorial="porra" className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6">
      <h1 className="px-1 text-3xl font-black tracking-tight">La porra</h1>

      {usuario === null && (
        <>
          <p className="px-1 text-texto-3">
            Cada partido del Sevilla tienes 10 puntos para apostar. Si sale, ganas lo apostado × la cuota, y con esos
            puntos compites en tus ligas.
          </p>
          <div className="self-start">
            <ComoFunciona />
          </div>
          <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
            <span className="text-5xl">🎟️</span>
            <p className="font-medium">Para jugar a la porra necesitas una cuenta.</p>
            <BotonEnlace href="/login?siguiente=/porra">Entrar o crear cuenta</BotonEnlace>
          </div>
        </>
      )}

      {usuarioId && (
        <>
          {error ? (
            <p className="tarjeta p-6 text-center text-texto-3">No se pudo cargar el partido. Inténtalo en un rato.</p>
          ) : datos === null || ahora === null ? (
            <div className="tarjeta h-80 animate-pulse" />
          ) : (
            <p className="tarjeta p-6 text-center text-texto-3">
              {partido
                ? "Estamos calculando las cuotas del próximo partido. Salen en unos minutos."
                : "No hay partidos próximos con porra."}
            </p>
          )}
          <TarjetaTemporada usuarioId={usuarioId} />
          {(datos || error) && <MiLiga usuarioId={usuarioId} version={version} />}
        </>
      )}
    </main>
  );
}
