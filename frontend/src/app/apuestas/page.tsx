"use client";

// Todas tus apuestas: arriba tus números y debajo cada boleto, partido a
// partido, con filtro de ganadas y falladas. Solo las ves tú (como en la porra).

import Acceso from "@/components/Acceso";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Ticket, cuotaFinal, estado, type BoletoConResultado } from "@/components/porra/MisBoletos";
import { BotonEnlace } from "@/components/ui/Boton";
import { esDeJugador, textoCuota, textoSeleccion, type Seleccion } from "@/lib/cuotas";
import { nombreCorto } from "@/lib/equipos";
import { supabase } from "@/lib/supabase";
import { useUsuario } from "@/lib/useUsuario";

type Partido = {
  id: string;
  rival: string;
  fecha: string;
  es_local: boolean;
  marcador: string | null;
  puntos: number | null;
  comodin: boolean;
  boletos: BoletoConResultado[];
};

const FILTROS = ["Todas", "Ganadas", "Falladas"] as const;
type Filtro = (typeof FILTROS)[number];

const formatoDia = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

const ganada = (b: BoletoConResultado) => ["ganado", "ya_ganado"].includes(estado(b));
const fallada = (b: BoletoConResultado) => estado(b) === "perdido";

export default function ApuestasPage() {
  const usuario = useUsuario();
  const id = usuario?.id;
  const [partidos, setPartidos] = useState<Partido[] | null>(null);
  const [nombres, setNombres] = useState(new Map<string, string>());
  const [filtro, setFiltro] = useState<Filtro>("Todas");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    (async () => {
      const { data, error } = await supabase
        .from("porras")
        .select(
          "partido_id, puntos_obtenidos, comodin, partidos!inner(rival, fecha, es_local, goles_sevilla, goles_rival), boletos!inner(selecciones, apuesta, cuota, ganado, aciertos, directo, creado_en)",
        )
        .eq("usuario_id", id);
      if (error) {
        if (vivo) setError(true);
        return;
      }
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
      if (!vivo) return;
      setNombres(new Map((js ?? []).map((j) => [j.id as string, j.nombre as string])));
      setPartidos(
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
      vivo = false;
    };
  }, [id]);

  // Tus números: solo con los boletos ya resueltos
  const resumen = useMemo(() => {
    const todos = (partidos ?? []).flatMap((p) => p.boletos);
    const resueltos = todos.filter((b) => b.ganado !== null && b.ganado !== undefined && estado(b) !== "anulado");
    const ganados = resueltos.filter((b) => estado(b) === "ganado");
    const apostado = resueltos.reduce((s, b) => s + b.apuesta, 0);
    const conseguido = resueltos.reduce((s, b) => s + (b.ganado ?? 0), 0);
    const mejor = ganados.reduce<number | null>((m, b) => Math.max(m ?? 0, cuotaFinal(b)), null);
    return {
      boletos: todos.length,
      ganados: ganados.length,
      acierto: resueltos.length ? Math.round((ganados.length * 100) / resueltos.length) : null,
      apostado,
      conseguido,
      mejor,
    };
  }, [partidos]);

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <span className="text-5xl">🎟️</span>
          <h1 className="font-medium">Crea tu cuenta o inicia sesión para ver tus apuestas.</h1>
          <Acceso siguiente="/apuestas" />
        </div>
      </main>
    );
  }

  const visibles = (partidos ?? [])
    .map((p) => ({
      ...p,
      boletos: p.boletos.filter((b) => filtro === "Todas" || (filtro === "Ganadas" ? ganada(b) : fallada(b))),
    }))
    .filter((p) => p.boletos.length > 0);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-6 pb-4">
      <div className="px-1">
        <Link href="/perfil" className="toque text-sm font-medium text-acento">
          ← Perfil
        </Link>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Mis apuestas</h1>
        <p className="text-texto-3">Solo las ves tú.</p>
      </div>

      {error && <p className="px-1 text-acento">No se pudieron cargar tus apuestas.</p>}

      {partidos && partidos.length > 0 && (
        <section className="tarjeta grid grid-cols-3 gap-y-4 p-5 text-center">
          <Cifra valor={resumen.boletos} etiqueta="Boletos" />
          <Cifra valor={resumen.ganados} etiqueta="Ganados" />
          <Cifra valor={resumen.acierto === null ? "—" : `${resumen.acierto}%`} etiqueta="Acierto" />
          <Cifra valor={resumen.apostado} etiqueta="Apostado" />
          <Cifra
            valor={`+${resumen.conseguido}`}
            etiqueta="Conseguido"
            color={resumen.conseguido >= resumen.apostado ? "text-exito" : undefined}
          />
          <Cifra valor={resumen.mejor === null ? "—" : textoCuota(resumen.mejor)} etiqueta="Mejor cuota" />
        </section>
      )}

      {partidos && partidos.length > 0 && (
        <div className="flex gap-2 px-1">
          {FILTROS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFiltro(f)}
              className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                filtro === f ? "bg-texto text-fondo" : "bg-superficie-2 text-texto-3"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      )}

      {partidos === null && !error && <p className="px-1 text-texto-3">Cargando…</p>}

      {partidos?.length === 0 && (
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <span className="text-5xl">🎟️</span>
          <p className="font-medium">Aún no has hecho ninguna apuesta.</p>
          <BotonEnlace href="/porra">Ir a la porra</BotonEnlace>
        </div>
      )}

      {partidos && partidos.length > 0 && visibles.length === 0 && (
        <p className="px-1 text-texto-3">
          {filtro === "Ganadas" ? "Todavía no has ganado ningún boleto." : "No has fallado ningún boleto. ¡Así se hace!"}
        </p>
      )}

      {visibles.map((a) => {
        const local = nombreCorto(a.es_local ? "Sevilla FC" : a.rival);
        const visitante = nombreCorto(a.es_local ? a.rival : "Sevilla FC");
        const texto = (s: Seleccion) => textoSeleccion(s, nombreCorto(a.rival), nombres);
        return (
          <div key={a.id}>
            <div className="flex items-baseline justify-between gap-2 px-1">
              <p className="font-bold">
                {local} {a.marcador ?? "-"} {visitante}
              </p>
              <p className="shrink-0 text-xs text-texto-4">{formatoDia.format(new Date(a.fecha))}</p>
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
    </main>
  );
}

function Cifra({ valor, etiqueta, color }: { valor: string | number; etiqueta: string; color?: string }) {
  return (
    <div>
      <p className={`text-2xl font-black tabular-nums ${color ?? ""}`}>{valor}</p>
      <p className="text-xs text-texto-4">{etiqueta}</p>
    </div>
  );
}
