"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Medalla, { NOMBRE_NIVEL } from "@/components/logros/Medalla";
import Aparecer from "@/components/ui/Aparecer";
import { BotonEnlace } from "@/components/ui/Boton";
import Hoja from "@/components/ui/Hoja";
import { getLogros, logrosNuevos, marcarVistos, type Logro } from "@/lib/logros";
import { useUsuario } from "@/lib/useUsuario";

export default function LogrosPage() {
  const usuario = useUsuario();
  const [logros, setLogros] = useState<Logro[] | null>(null);
  const [nuevos, setNuevos] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [abierto, setAbierto] = useState<Logro | null>(null);
  const id = usuario?.id;

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    getLogros()
      .then((l) => {
        if (!vivo) return;
        setLogros(l);
        setNuevos(logrosNuevos(id, l));
        marcarVistos(id, l);
      })
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [id]);

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <span className="text-5xl">🏅</span>
          <h1 className="font-medium">Entra con tu cuenta para ver tus logros.</h1>
          <BotonEnlace href="/login?siguiente=/logros">Entrar o crear cuenta</BotonEnlace>
        </div>
      </main>
    );
  }

  const hechos = logros?.filter((l) => l.conseguido).length ?? 0;
  const categorias = [...new Set(logros?.map((l) => l.categoria))];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-6 pb-4">
      <div className="px-1">
        <Link href="/perfil" className="toque text-sm font-medium text-acento">
          ← Perfil
        </Link>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Logros</h1>
        <p className="text-texto-3">
          {logros ? `Tienes ${hechos} de ${logros.length}. Toca una medalla para ver cómo se gana.` : error ? "" : "Cargando…"}
        </p>
      </div>

      {error && <p className="tarjeta p-6 text-center text-texto-3">No se han podido cargar. Inténtalo en un rato.</p>}

      {categorias.map((c) => {
        const suyos = logros!.filter((l) => l.categoria === c);
        return (
          <Aparecer key={c}>
            <section className="tarjeta p-5">
              <div className="flex items-baseline justify-between">
                <h2 className="etiqueta">{c}</h2>
                <span className="text-sm font-bold text-texto-3 tabular-nums">
                  {suyos.filter((l) => l.conseguido).length}/{suyos.length}
                </span>
              </div>
              <ul className="mt-4 grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-4">
                {suyos.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => setAbierto(l)}
                      className="flex w-full flex-col items-center gap-2 text-center transition-transform active:scale-95"
                    >
                      <Medalla logro={l} tamano={72} nuevo={nuevos.includes(l.id)} />
                      <span>
                        <span
                          className={`block text-xs leading-tight font-bold ${l.conseguido ? "" : "text-texto-3"}`}
                        >
                          {l.titulo}
                        </span>
                        {!l.conseguido && l.meta > 1 && (
                          <span className="text-[11px] text-texto-4 tabular-nums">
                            {l.llevo}/{l.meta}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </Aparecer>
        );
      })}

      <Hoja abierta={abierto !== null} onCerrar={() => setAbierto(null)} titulo={abierto?.titulo ?? ""}>
        {abierto && (
          <div className="flex items-center gap-5 pb-2">
            <Medalla logro={abierto} tamano={96} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-wide text-texto-4 uppercase">{NOMBRE_NIVEL[abierto.nivel]}</p>
              <p className="mt-1 font-medium">{abierto.texto}</p>
              {abierto.conseguido ? (
                <p className="mt-2 text-sm font-bold text-exito">✓ Conseguido</p>
              ) : (
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-3">
                    <div
                      className="h-full rounded-full bg-sevilla"
                      style={{ width: `${(abierto.llevo / abierto.meta) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm font-bold tabular-nums">
                    {abierto.llevo}/{abierto.meta}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </Hoja>
    </main>
  );
}
