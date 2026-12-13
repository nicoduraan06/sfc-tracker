"use client";

// La porra de temporada en la pantalla de la porra: invitación mientras está
// abierta, tu apuesta después y, en mayo, si la has acertado.

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  cuandoCierra,
  getPorraTemporada,
  type EstadoTemporada,
  type MiPorraTemporada,
} from "@/lib/porraTemporada";

export default function TarjetaTemporada({ usuarioId }: { usuarioId: string }) {
  const [datos, setDatos] = useState<{
    estado: EstadoTemporada;
    mia: MiPorraTemporada | null;
  } | null>(null);
  const [nombres, setNombres] = useState(new Map<string, string>());
  // Hecha: se queda en una barra fina para no estorbar toda la temporada
  const [desplegada, setDesplegada] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const d = await getPorraTemporada(usuarioId);
      if (!vivo || !d) return;
      const ids = [
        d.mia?.goleador_id,
        d.mia?.asistidor_id,
        ...(d.estado.resultado?.goleadores ?? []),
        ...(d.estado.resultado?.asistidores ?? []),
      ].filter((x): x is string => Boolean(x));
      const { data: js } = ids.length
        ? await supabase.from("jugadores").select("id, nombre").in("id", ids)
        : { data: [] };
      if (!vivo) return;
      setNombres(
        new Map((js ?? []).map((j) => [j.id as string, j.nombre as string])),
      );
      setDatos(d);
    })();
    return () => {
      vivo = false;
    };
  }, [usuarioId]);

  if (!datos) return null;
  const { estado, mia } = datos;
  const r = estado.resultado;
  // Sin apuesta y ya cerrada: nada que enseñar
  if (!mia && !estado.abierta) return null;

  const nombre = (id: string) => nombres.get(id) ?? "—";
  const lista = (ids: string[]) => ids.map(nombre).join(" / ");
  const premio = estado.premio.toLocaleString("es-ES");
  const apellido = (id: string) => nombre(id).split(" ").at(-1);

  if (mia && !desplegada) {
    const estadoCorto = r
      ? mia.acierto
        ? "✓ ¡Acertada!"
        : "✕ No salió"
      : `${mia.puesto}º · ${apellido(mia.goleador_id)} · ${apellido(mia.asistidor_id)}`;
    return (
      <button
        type="button"
        onClick={() => setDesplegada(true)}
        data-tutorial="porra-temporada"
        aria-expanded={false}
        className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-left text-white shadow-sm transition-transform active:scale-[0.98]"
      >
        <span aria-hidden>🏆</span>
        <span className="min-w-0 flex-1 truncate text-sm">
          <b>Temporada</b> <span className="opacity-90">· {estadoCorto}</span>
        </span>
        <span aria-hidden className="text-xs opacity-90">
          ▾
        </span>
      </button>
    );
  }

  return (
    <section
      data-tutorial="porra-temporada" className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-600 p-5 text-white shadow-lg">
      <span
        aria-hidden
        className="pointer-events-none absolute -top-6 -right-4 text-8xl opacity-20"
      >
        🏆
      </span>
      <p className="text-xs font-black tracking-widest uppercase opacity-90">
        Porra de temporada · {estado.nombre}
      </p>

      {!mia && (
        <>
          <p className="mt-2 text-xl leading-tight font-black">
            Acierta el puesto del Sevilla, su máximo goleador y su máximo
            asistidor
          </p>
          <p className="mt-1 text-sm opacity-90">
            Solo si aciertas las tres: <b>+{premio} Bilardines</b> 🪙
          </p>
        </>
      )}

      {mia && (
        <ul className="mt-3 flex flex-col gap-1.5 text-sm">
          <Fila
            etiqueta="Puesto"
            tuyo={`${mia.puesto}º`}
            real={r ? `${r.puesto}º` : null}
            ok={r ? mia.puesto === r.puesto : null}
          />
          <Fila
            etiqueta="Máximo goleador"
            tuyo={nombre(mia.goleador_id)}
            real={r ? lista(r.goleadores) : null}
            ok={r ? r.goleadores.includes(mia.goleador_id) : null}
          />
          <Fila
            etiqueta="Máximo asistidor"
            tuyo={nombre(mia.asistidor_id)}
            real={r ? lista(r.asistidores) : null}
            ok={r ? r.asistidores.includes(mia.asistidor_id) : null}
          />
        </ul>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs font-bold opacity-90">
          {r
            ? mia?.acierto
              ? `¡La has clavado! +${premio} Bilardines`
              : `${r.ganadores} ${r.ganadores === 1 ? "sevillista la acertó" : "sevillistas la acertaron"}`
            : estado.abierta
              ? cuandoCierra(estado.cierre)
              : "Se resuelve al acabar la temporada"}
        </p>
        <div className="flex shrink-0 gap-2">
          {mia && (
            <button
              type="button"
              onClick={() => setDesplegada(false)}
              className="shrink-0 rounded-full bg-white/20 px-3 py-2 text-sm font-bold"
            >
              Ocultar ▴
            </button>
          )}
          {estado.abierta && (
            <Link
              href="/porra/temporada"
              className="shrink-0 rounded-full bg-white px-4 py-2 text-sm font-black text-orange-600 transition-transform active:scale-95"
            >
              {mia ? "Cambiar" : "Hacerla"}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function Fila({
  etiqueta,
  tuyo,
  real,
  ok,
}: {
  etiqueta: string;
  tuyo: string;
  real: string | null;
  ok: boolean | null;
}) {
  return (
    <li className="flex items-baseline justify-between gap-3 rounded-xl bg-white/15 px-3 py-2">
      <span className="text-xs opacity-90">{etiqueta}</span>
      <span className="text-right font-bold">
        {ok !== null && <span className="mr-1">{ok ? "✓" : "✕"}</span>}
        {tuyo}
        {real && !ok && (
          <span className="block text-[11px] font-medium opacity-90">
            Fue: {real}
          </span>
        )}
      </span>
    </li>
  );
}
