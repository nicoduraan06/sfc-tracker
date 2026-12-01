"use client";

import { useEffect, useState } from "react";
import BotonNotificaciones from "@/components/BotonNotificaciones";
import MiLiga from "@/components/MiLiga";
import TarjetaPorra, { type MiPorra, type PartidoPorra } from "@/components/TarjetaPorra";
import { BotonEnlace } from "@/components/ui/Boton";
import Seccion from "@/components/ui/Seccion";
import { supabase } from "@/lib/supabase";
import { useUsuario } from "@/lib/useUsuario";

// Próximos partidos con porra abierta (los amistosos no tienen) y las porras
// que el usuario ya ha hecho en ellos
async function cargarPartidos(usuarioId: string) {
  const { data, error } = await supabase
    .from("partidos")
    .select("id, rival, rival_escudo, fecha, competicion, es_local")
    .eq("estado", "programado")
    .neq("competicion", "Amistoso")
    .gt("fecha", new Date().toISOString())
    .order("fecha", { ascending: true })
    .limit(5);
  if (error) throw error;

  const partidos = (data ?? []) as PartidoPorra[];
  const { data: porras } = await supabase
    .from("porras")
    .select("partido_id, goles_local, goles_visitante")
    .eq("usuario_id", usuarioId)
    .in("partido_id", partidos.map((p) => p.id));

  const mias = Object.fromEntries(((porras ?? []) as MiPorra[]).map((p) => [p.partido_id, p]));
  return { partidos, mias };
}

export default function PorraPage() {
  const usuario = useUsuario();
  const usuarioId = usuario?.id;
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof cargarPartidos>> | null>(null);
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
    cargarPartidos(usuarioId)
      .then((d) => !cancelado && setDatos(d))
      .catch(() => !cancelado && setError(true));
    return () => {
      cancelado = true;
    };
  }, [usuarioId, version]);

  const pendientes = datos?.partidos.filter((p) => !datos.mias[p.id]).length ?? 0;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-6">
      <div className="px-1">
        <h1 className="text-3xl font-black tracking-tight">La porra</h1>
        <p className="mt-1 text-sm text-texto-3">
          Pronostica el resultado antes de que empiece el partido.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">
            🎯 Resultado exacto · +3
          </span>
          <span className="rounded-full bg-sky-500/15 px-3 py-1.5 text-sky-700 dark:text-sky-300">
            ✓ Aciertas quién gana · +1
          </span>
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

          <Seccion titulo={pendientes > 0 ? `Te faltan ${pendientes}` : "Próximos partidos"}>
            <div className="flex flex-col gap-4">
              {error && <p className="text-acento">No se pudieron cargar los partidos.</p>}
              {datos === null &&
                !error &&
                [0, 1].map((i) => <div key={i} className="tarjeta h-80 animate-pulse" />)}
              {datos?.partidos.length === 0 && (
                <p className="tarjeta p-6 text-center text-texto-3">
                  No hay partidos abiertos ahora mismo.
                </p>
              )}
              {datos?.partidos.map((p) => (
                <TarjetaPorra
                  key={p.id}
                  partido={p}
                  mia={datos.mias[p.id]}
                  usuarioId={usuarioId}
                  ahora={ahora}
                  onGuardada={() => setVersion((v) => v + 1)}
                />
              ))}
            </div>
          </Seccion>

          <BotonNotificaciones />
        </>
      )}
    </main>
  );
}
