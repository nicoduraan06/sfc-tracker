"use client";

// Hacer (o cambiar) la porra de temporada: puesto final del Sevilla en LaLiga,
// máximo goleador y máximo asistidor. Se puede cambiar hasta que cierre.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BotonEnlace } from "@/components/ui/Boton";
import {
  cuandoCierra,
  getPorraTemporada,
  guardarPorraTemporada,
  type EstadoTemporada,
} from "@/lib/porraTemporada";
import { supabase } from "@/lib/supabase";
import { useUsuario } from "@/lib/useUsuario";

type Jugador = { id: string; nombre: string; dorsal: number | null; posicion: string | null };

// Delanteros primero: son los candidatos más claros
const ORDEN: Record<string, number> = { Offence: 0, Midfield: 1, Defence: 2 };

export default function PorraTemporadaPage() {
  const usuario = useUsuario();
  const id = usuario?.id;
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoTemporada | null | undefined>(undefined);
  const [jugadores, setJugadores] = useState<Jugador[]>([]);
  const [puesto, setPuesto] = useState<number | null>(null);
  const [goleador, setGoleador] = useState<string | null>(null);
  const [asistidor, setAsistidor] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    (async () => {
      const [d, { data: js }] = await Promise.all([
        getPorraTemporada(id),
        supabase.from("jugadores").select("id, nombre, dorsal, posicion").eq("activo", true),
      ]);
      if (!vivo) return;
      setEstado(d?.estado ?? null);
      if (d?.mia) {
        setPuesto(d.mia.puesto);
        setGoleador(d.mia.goleador_id);
        setAsistidor(d.mia.asistidor_id);
      }
      setJugadores(
        ((js ?? []) as Jugador[])
          .filter((j) => j.posicion !== "Goalkeeper")
          .sort((a, b) => (ORDEN[a.posicion ?? ""] ?? 3) - (ORDEN[b.posicion ?? ""] ?? 3) || a.nombre.localeCompare(b.nombre)),
      );
    })();
    return () => {
      vivo = false;
    };
  }, [id]);

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <span className="text-5xl">🏆</span>
          <h1 className="font-medium">Entra con tu cuenta para hacer la porra de temporada.</h1>
          <BotonEnlace href="/login?siguiente=/porra/temporada">Entrar o crear cuenta</BotonEnlace>
        </div>
      </main>
    );
  }

  const listo = puesto !== null && goleador !== null && asistidor !== null;

  async function guardar() {
    if (!listo) return;
    setGuardando(true);
    setError(null);
    const e = await guardarPorraTemporada(puesto!, goleador!, asistidor!);
    setGuardando(false);
    if (e) setError(e);
    else router.push("/porra");
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-6 pb-32">
      <div className="px-1">
        <Link href="/porra" className="toque text-sm font-medium text-acento">
          ← Porra
        </Link>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Porra de temporada</h1>
        {estado && (
          <p className="text-texto-3">
            Acierta las tres y te llevas <b className="text-texto">+{estado.premio.toLocaleString("es-ES")} Bilardines</b>. Si
            fallas una, no hay premio. {cuandoCierra(estado.cierre) && `${cuandoCierra(estado.cierre)}; hasta entonces puedes cambiarla.`}
          </p>
        )}
      </div>

      {estado === undefined && <div className="tarjeta h-64 animate-pulse" />}
      {estado !== undefined && !estado?.abierta && (
        <p className="tarjeta p-6 text-center text-texto-3">La porra de temporada no está abierta ahora.</p>
      )}

      {estado?.abierta && (
        <>
          <section className="tarjeta p-5">
            <p className="etiqueta">1 · ¿En qué puesto acaba el Sevilla en LaLiga?</p>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPuesto(n)}
                  className={`rounded-xl py-2.5 text-lg font-black tabular-nums transition-colors ${
                    puesto === n ? "bg-acento text-white" : "bg-superficie-2 text-texto-2"
                  }`}
                >
                  {n}º
                </button>
              ))}
            </div>
          </section>

          <ElegirJugador
            titulo="2 · Máximo goleador del Sevilla"
            nota="Goles en todas las competiciones. Si acaban empatados, vale cualquiera."
            jugadores={jugadores}
            elegido={goleador}
            onElegir={setGoleador}
          />
          <ElegirJugador
            titulo="3 · Máximo asistidor del Sevilla"
            nota="Asistencias en todas las competiciones. Si acaban empatados, vale cualquiera."
            jugadores={jugadores}
            elegido={asistidor}
            onElegir={setAsistidor}
          />

          <div className="fixed inset-x-0 bottom-24 z-30 mx-auto max-w-2xl px-4">
            {error && <p className="mb-2 rounded-xl bg-superficie p-2 text-center text-sm text-acento">{error}</p>}
            <button
              type="button"
              disabled={!listo || guardando}
              onClick={guardar}
              className={`w-full rounded-2xl py-4 text-base font-black shadow-lg transition-transform active:scale-[0.98] ${
                listo ? "bg-acento text-white" : "bg-superficie-3 text-texto-3"
              }`}
            >
              {guardando ? "Guardando…" : listo ? "Guardar mi porra de temporada" : "Responde las tres"}
            </button>
          </div>
        </>
      )}
    </main>
  );
}

function ElegirJugador({
  titulo,
  nota,
  jugadores,
  elegido,
  onElegir,
}: {
  titulo: string;
  nota: string;
  jugadores: Jugador[];
  elegido: string | null;
  onElegir: (id: string) => void;
}) {
  return (
    <section className="tarjeta p-5">
      <p className="etiqueta">{titulo}</p>
      <p className="mt-1 text-xs text-texto-4">{nota}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {jugadores.map((j) => (
          <button
            key={j.id}
            type="button"
            onClick={() => onElegir(j.id)}
            className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
              elegido === j.id ? "bg-acento text-white" : "bg-superficie-2 text-texto-2"
            }`}
          >
            <span className="w-6 shrink-0 text-xs font-black tabular-nums opacity-70">{j.dorsal ?? ""}</span>
            <span className="truncate">{j.nombre}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
