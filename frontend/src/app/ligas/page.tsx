"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import Hoja from "@/components/ui/Hoja";
import { crearLiga, getClasificacionLiga, getMisLigas, unirseLiga, type Liga, type Miembro } from "@/lib/ligas";
import { useUsuario } from "@/lib/useUsuario";

function FormCrear({ onHecho }: { onHecho: (id: string) => void }) {
  const [nombre, setNombre] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    try {
      const liga = await crearLiga(nombre);
      onHecho(liga.id);
    } catch {
      setError("No se pudo crear la liga. Prueba otra vez.");
      setCargando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <p className="text-sm text-texto-3">
        Ponle un nombre. Luego te daremos un código para invitar a tus amigos.
      </p>
      <input
        autoFocus
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        placeholder="Ej.: Los de la peña"
        minLength={2}
        maxLength={40}
        required
        className="rounded-2xl border border-borde bg-superficie-2 px-4 py-3.5 text-base outline-none focus:border-sevilla"
      />
      {error && <p className="text-sm text-acento">{error}</p>}
      <Boton type="submit" disabled={cargando || nombre.trim().length < 2}>
        {cargando ? "Creando…" : "Crear liga"}
      </Boton>
    </form>
  );
}

function FormUnirse({ onHecho }: { onHecho: (id: string) => void }) {
  const [codigo, setCodigo] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    try {
      const liga = await unirseLiga(codigo);
      onHecho(liga.id);
    } catch (fallo) {
      setError((fallo as Error).message);
      setCargando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <p className="text-sm text-texto-3">
        Pide a tu amigo el código de 6 caracteres de su liga.
      </p>
      <input
        autoFocus
        value={codigo}
        onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
        placeholder="ABC123"
        maxLength={6}
        required
        autoCapitalize="characters"
        autoComplete="off"
        className="rounded-2xl border border-borde bg-superficie-2 px-4 py-4 text-center font-mono text-3xl font-bold tracking-[0.4em] outline-none placeholder:text-texto-4/50 focus:border-sevilla"
      />
      {error && <p className="text-sm text-acento">{error}</p>}
      <Boton type="submit" disabled={cargando || codigo.length !== 6}>
        {cargando ? "Entrando…" : "Unirme"}
      </Boton>
    </form>
  );
}

export default function LigasPage() {
  const usuario = useUsuario();
  const router = useRouter();
  const [ligas, setLigas] = useState<Liga[] | null>(null);
  // Tu puesto en cada liga
  const [puestos, setPuestos] = useState<Map<string, Miembro & { de: number }> | null>(null);
  const [error, setError] = useState(false);
  const [hoja, setHoja] = useState<"crear" | "unirse" | null>(null);
  const cerrar = useCallback(() => setHoja(null), []);

  useEffect(() => {
    if (!usuario) return;
    let cancelado = false;
    getMisLigas()
      .then(async (l) => {
        if (cancelado) return;
        setLigas(l);
        // Desde la porra se puede llegar con la hoja ya abierta (?nueva=crear|unirse)
        const nueva = new URLSearchParams(window.location.search).get("nueva");
        if (nueva === "crear" || nueva === "unirse") setHoja(nueva);
        const rs = await Promise.all(l.map((x) => getClasificacionLiga(x.id).catch(() => [] as Miembro[])));
        if (cancelado) return;
        const m = new Map<string, Miembro & { de: number }>();
        l.forEach((x, i) => {
          const yo = rs[i].find((r) => r.id === usuario.id);
          if (yo) m.set(x.id, { ...yo, de: rs[i].length });
        });
        setPuestos(m);
      })
      .catch(() => !cancelado && setError(true));
    return () => {
      cancelado = true;
    };
  }, [usuario]);

  const irALiga = (id: string) => {
    setHoja(null);
    router.push(`/ligas/${id}`);
  };

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6">
      <div className="px-1">
        <Link href="/porra" className="toque text-sm font-medium text-acento">
          ← La porra
        </Link>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Tus ligas</h1>
        <p className="mt-1 text-sm text-texto-3">
          Compite en la porra con tu gente. Puedes estar en varias: tus puntos de cada partido cuentan en todas.
        </p>
      </div>

      {usuario && (
        <div data-tutorial="ligas" className="grid grid-cols-2 gap-3">
          <Boton onClick={() => setHoja("crear")}>＋ Crear liga</Boton>
          <Boton variante="secundario" onClick={() => setHoja("unirse")}>
            Tengo un código
          </Boton>
        </div>
      )}

      {usuario === null && (
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <span className="text-5xl">🏆</span>
          <h1 className="font-medium">Entra con tu cuenta para ver tus ligas.</h1>
          <BotonEnlace href="/login?siguiente=/ligas">Entrar o crear cuenta</BotonEnlace>
        </div>
      )}

      {error && <p className="text-acento">No se pudieron cargar tus ligas.</p>}

      {usuario && ligas !== null && (
        <>
          {ligas.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="tarjeta flex flex-col items-center gap-2 p-8 text-center"
            >
              <motion.span
                className="text-6xl"
                animate={{ rotate: [0, -8, 8, -4, 0] }}
                transition={{ duration: 1.2, delay: 0.3 }}
              >
                🏆
              </motion.span>
              <p className="mt-2 text-lg font-bold">Aún no estás en ninguna liga</p>
              <p className="text-sm text-texto-3">
                Crea una e invita a tus amigos, o únete a la de alguien con su código.
              </p>
            </motion.div>
          ) : (
            <ul className="flex flex-col gap-3">
              {ligas.map((l, i) => (
                <motion.li
                  key={l.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Link
                    href={`/ligas/${l.id}`}
                    className="tarjeta flex items-center gap-4 p-4 transition-transform active:scale-[0.98]"
                  >
                    <Avatar nombre={l.nombre} tamano={52} className="rounded-2xl" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-lg font-bold">{l.nombre}</p>
                      <p className="text-sm text-texto-3">
                        {l.miembros} {l.miembros === 1 ? "miembro" : "miembros"}
                        {l.creador_id === usuario.id && " · la creaste tú"}
                      </p>
                    </div>
                    {puestos?.get(l.id) ? (
                      <div className="flex flex-col items-center rounded-2xl bg-superficie-2 px-3 py-1.5">
                        <span className="text-lg leading-tight font-black tabular-nums">
                          {["🥇", "🥈", "🥉"][puestos!.get(l.id)!.posicion - 1] ?? `${puestos!.get(l.id)!.posicion}º`}
                        </span>
                        <span className="text-[11px] font-semibold text-texto-3 tabular-nums">
                          {puestos!.get(l.id)!.puntos} pts
                        </span>
                      </div>
                    ) : (
                      puestos === null && <span className="h-12 w-14 animate-pulse rounded-2xl bg-superficie-2" />
                    )}
                    <span aria-hidden className="text-2xl text-texto-4">›</span>
                  </Link>
                </motion.li>
              ))}
            </ul>
          )}

        </>
      )}

      <Hoja abierta={hoja === "crear"} onCerrar={cerrar} titulo="Nueva liga">
        <FormCrear onHecho={irALiga} />
      </Hoja>
      <Hoja abierta={hoja === "unirse"} onCerrar={cerrar} titulo="Unirme a una liga">
        <FormUnirse onHecho={irALiga} />
      </Hoja>
    </main>
  );
}
