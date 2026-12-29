"use client";

import Creditos from "@/components/Creditos";
import Acceso from "@/components/Acceso";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import BorrarCuenta from "@/components/BorrarCuenta";
import BotonInstalar from "@/components/BotonInstalar";
import BotonNotificaciones from "@/components/BotonNotificaciones";
import EditorFoto from "@/components/EditorFoto";
import ResumenLogros from "@/components/logros/ResumenLogros";
import PreferenciasAvisos from "@/components/PreferenciasAvisos";
import Avatar from "@/components/ui/Avatar";
import { Boton } from "@/components/ui/Boton";
import Aparecer from "@/components/ui/Aparecer";
import { nombreCorto } from "@/lib/equipos";
import { quitarFoto } from "@/lib/fotos";
import { getClasificacionLiga, getMisLigas } from "@/lib/ligas";
import { supabase } from "@/lib/supabase";
import { iniciarTutorial } from "@/lib/tutorial";
import { useUsuario } from "@/lib/useUsuario";

type PorraHistorial = {
  partido_id: string;
  goles_local: number | null;
  goles_visitante: number | null;
  boletos: { id: string }[];
  puntos_obtenidos: number | null;
  exacto: boolean;
  partidos: {
    rival: string;
    fecha: string;
    es_local: boolean;
    estado: string;
    goles_sevilla: number | null;
    goles_rival: number | null;
  } | null;
};

type LigaConPuesto = { id: string; nombre: string; posicion: number | null; miembros: number };

const formatoMes = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" });
const formatoDia = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });

async function cargarPerfil(usuarioId: string) {
  const [{ data: porras, error }, ligas] = await Promise.all([
    supabase
      .from("porras")
      .select(
        "partido_id, goles_local, goles_visitante, boletos(id), puntos_obtenidos, exacto, partidos(rival, fecha, es_local, estado, goles_sevilla, goles_rival)",
      )
      .eq("usuario_id", usuarioId),
    getMisLigas(),
  ]);
  if (error) throw error;

  const conPuesto: LigaConPuesto[] = await Promise.all(
    ligas.map(async (l) => {
      const ranking = await getClasificacionLiga(l.id).catch(() => []);
      return {
        id: l.id,
        nombre: l.nombre,
        miembros: l.miembros,
        posicion: ranking.find((m) => m.id === usuarioId)?.posicion ?? null,
      };
    }),
  );

  const lista = ((porras ?? []) as unknown as PorraHistorial[])
    .filter((p) => p.partidos)
    .sort((a, b) => new Date(b.partidos!.fecha).getTime() - new Date(a.partidos!.fecha).getTime());
  return { porras: lista, ligas: conPuesto };
}

function Cifra({ valor, etiqueta }: { valor: string | number; etiqueta: string }) {
  return (
    <div className="rounded-2xl bg-superficie-2 p-3 text-center">
      <p className="text-2xl font-black tabular-nums">{valor}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-texto-4">{etiqueta}</p>
    </div>
  );
}

export default function PerfilPage() {
  const usuario = useUsuario();
  const router = useRouter();
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof cargarPerfil>> | null>(null);
  const [fallo, setFallo] = useState(false);
  const [editando, setEditando] = useState(false);
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [quitando, setQuitando] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [errorNombre, setErrorNombre] = useState<string | null>(null);

  useEffect(() => {
    if (!usuario) return;
    let cancelado = false;
    cargarPerfil(usuario.id)
      .then((d) => !cancelado && setDatos(d))
      .catch(() => !cancelado && setFallo(true));
    return () => {
      cancelado = true;
    };
  }, [usuario]);

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <h1 className="font-medium">Crea tu cuenta o inicia sesión para ver tu perfil.</h1>
          <Acceso siguiente="/perfil" />
        </div>
      </main>
    );
  }
  if (!usuario) return null;

  const nombre = (usuario.user_metadata?.nombre as string | undefined) ?? usuario.email?.split("@")[0] ?? "";

  const foto = usuario.user_metadata?.foto as string | null | undefined;

  async function guardarNombre(e: React.FormEvent) {
    e.preventDefault();
    setErrorNombre(null);
    const { error } = await supabase.rpc("cambiar_nombre", { p_nombre: nombreNuevo });
    if (error) {
      setErrorNombre("El nombre debe tener entre 2 y 20 caracteres.");
      return;
    }
    await supabase.auth.refreshSession(); // para que la cabecera muestre el nombre nuevo
    setEditando(false);
  }

  async function quitar() {
    setQuitando(true);
    setErrorFoto(null);
    await quitarFoto().catch(() => setErrorFoto("No se ha podido quitar la foto."));
    setQuitando(false);
  }

  async function salir() {
    await supabase.auth.signOut();
    router.push("/");
  }

  const porras = datos?.porras ?? [];
  const puntuadas = porras.filter((p) => p.puntos_obtenidos !== null);
  const puntos = puntuadas.reduce((t, p) => t + (p.puntos_obtenidos ?? 0), 0);
  const exactos = puntuadas.filter((p) => p.exacto).length;
  const acertadas = puntuadas.filter((p) => (p.puntos_obtenidos ?? 0) > 0).length;
  const acierto = puntuadas.length ? Math.round((acertadas / puntuadas.length) * 100) : 0;
  // Mejor racha seguida sumando puntos
  let racha = 0;
  let mejorRacha = 0;
  for (const p of [...puntuadas].reverse()) {
    racha = (p.puntos_obtenidos ?? 0) > 0 ? racha + 1 : 0;
    mejorRacha = Math.max(mejorRacha, racha);
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6">
      {/* Cabecera */}
      <motion.section
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-6 text-white shadow-2xl shadow-sevilla/30"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)" }}
        />
        <div className="relative flex items-center gap-4">
          {/* Se toca la foto para elegir otra de la galería */}
          <label className="relative shrink-0 cursor-pointer rounded-full transition-transform active:scale-95">
            <Avatar nombre={nombre} foto={foto} tamano={84} className="ring-4 ring-white/80" />
            <span
              aria-hidden
              className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full bg-white text-sevilla shadow-lg"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4.5">
                <path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
                <circle cx="12" cy="13.3" r="3.4" />
              </svg>
            </span>
            <input
              type="file"
              accept="image/*"
              aria-label="Cambiar la foto de perfil"
              className="sr-only"
              onChange={(e) => {
                const elegido = e.target.files?.[0];
                e.target.value = ""; // para poder elegir la misma otra vez
                if (elegido) setArchivo(elegido);
              }}
            />
          </label>
          <div className="min-w-0 flex-1">
            {editando ? (
              <form onSubmit={guardarNombre} className="flex flex-col gap-2">
                <input
                  autoFocus
                  value={nombreNuevo}
                  onChange={(e) => setNombreNuevo(e.target.value)}
                  maxLength={20}
                  className="w-full rounded-xl bg-white/20 px-3 py-2 text-lg font-bold text-white outline-none placeholder:text-white/60"
                />
                <div className="flex gap-2 text-sm">
                  <button type="submit" className="rounded-full bg-white px-4 py-1.5 font-bold text-sevilla">
                    Guardar
                  </button>
                  <button type="button" onClick={() => setEditando(false)} className="px-2 font-medium text-white/80">
                    Cancelar
                  </button>
                </div>
                {errorNombre && <p className="text-xs text-white">{errorNombre}</p>}
              </form>
            ) : (
              <>
                <h1 className="truncate text-2xl font-black tracking-tight">{nombre}</h1>
                <p className="truncate text-sm text-white/80">{usuario.email}</p>
                <p className="mt-1 text-xs text-white/65 first-letter:uppercase">
                  Sevillista en PÍSALO desde {formatoMes.format(new Date(usuario.created_at))}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNombreNuevo(nombre);
                      setEditando(true);
                    }}
                    className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25"
                  >
                    ✏️ Cambiar nombre
                  </button>
                  {foto && (
                    <button
                      type="button"
                      disabled={quitando}
                      onClick={quitar}
                      className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25 disabled:opacity-60"
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
                {errorFoto && <p className="mt-1 text-xs">{errorFoto}</p>}
              </>
            )}
          </div>
        </div>
      </motion.section>
      {archivo && <EditorFoto archivo={archivo} onCerrar={() => setArchivo(null)} />}

      {/* Estadísticas */}
      <Aparecer>
        <section className="tarjeta p-5">
          <p className="etiqueta">Tu porra esta temporada</p>
          {fallo && <p className="mt-2 text-sm text-acento">No se han podido cargar tus datos. Inténtalo en un rato.</p>}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Cifra valor={datos ? porras.length : "–"} etiqueta="Porras" />
            <Cifra valor={datos ? puntos : "–"} etiqueta="Puntos" />
            <Cifra valor={datos ? exactos : "–"} etiqueta="Exactos" />
            <Cifra valor={datos ? `${acierto}%` : "–"} etiqueta="Acierto" />
            <Cifra valor={datos ? mejorRacha : "–"} etiqueta="Mejor racha" />
            <Cifra valor={datos?.ligas.length ?? "–"} etiqueta="Ligas" />
          </div>
        </section>
      </Aparecer>

      <ResumenLogros usuarioId={usuario.id} />

      {/* Ligas */}
      <Aparecer>
        <section className="tarjeta p-5">
          <div className="flex items-baseline justify-between">
            <p className="etiqueta">Tus ligas</p>
            <Link href="/ligas" className="toque text-sm font-medium text-acento">
              Ver todas
            </Link>
          </div>
          {datos && datos.ligas.length === 0 && (
            <p className="mt-3 text-sm text-texto-3">Aún no estás en ninguna liga.</p>
          )}
          <ul className="mt-3 flex flex-col gap-2">
            {datos?.ligas.map((l) => (
              <li key={l.id}>
                <Link
                  href={`/ligas/${l.id}`}
                  className="flex items-center gap-3 rounded-2xl bg-superficie-2 p-3 active:scale-[0.98]"
                >
                  <Avatar nombre={l.nombre} tamano={36} className="rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{l.nombre}</span>
                    <span className="text-xs text-texto-4">{l.miembros} {l.miembros === 1 ? "miembro" : "miembros"}</span>
                  </span>
                  {l.posicion && <span className="text-xl font-black text-acento">{l.posicion}º</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </Aparecer>

      {/* Historial */}
      {porras.length > 0 && (
        <Aparecer>
          <section className="tarjeta p-5">
            <div className="flex items-center justify-between">
              <p className="etiqueta">Tus últimas porras</p>
              <Link href="/apuestas" className="toque text-sm font-medium text-acento">
                Ver mis apuestas →
              </Link>
            </div>
            <ul className="mt-3 flex flex-col divide-y divide-borde-suave">
              {porras.slice(0, 10).map((p) => {
                const pa = p.partidos!;
                const local = nombreCorto(pa.es_local ? "Sevilla FC" : pa.rival);
                const visitante = nombreCorto(pa.es_local ? pa.rival : "Sevilla FC");
                const real =
                  pa.goles_sevilla !== null && pa.goles_rival !== null
                    ? pa.es_local
                      ? `${pa.goles_sevilla}-${pa.goles_rival}`
                      : `${pa.goles_rival}-${pa.goles_sevilla}`
                    : null;
                return (
                  <li key={p.partido_id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {local} - {visitante}
                      </p>
                      <p className="text-xs text-texto-4">
                        {formatoDia.format(new Date(pa.fecha))}
                        {real && ` · Resultado ${real}`}
                      </p>
                    </div>
                    <span className="font-mono text-lg font-black">
                      {p.boletos?.length ? `🎟️ ${p.boletos.length}` : `${p.goles_local}-${p.goles_visitante}`}
                    </span>
                    <span
                      className={`w-11 rounded-full py-1 text-center text-xs font-bold ${
                        p.puntos_obtenidos === null
                          ? "bg-superficie-2 text-texto-4"
                          : p.puntos_obtenidos > 0
                            ? "bg-emerald-500/15 text-exito"
                            : "bg-superficie-2 text-texto-3"
                      }`}
                    >
                      {p.puntos_obtenidos === null ? "—" : `+${p.puntos_obtenidos}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </Aparecer>
      )}

      {/* Avisos */}
      <Aparecer>
        <section className="flex flex-col gap-3">
          <h2 className="px-1 text-xl font-bold tracking-tight">Avisos</h2>
          <BotonNotificaciones conPreferencias={false} />
          <div className="tarjeta px-4 pb-1">
            <p className="etiqueta pt-4">Qué quieres recibir</p>
            <PreferenciasAvisos />
          </div>
        </section>
      </Aparecer>

      <BotonInstalar />

      {/* Volver a ver el tutorial */}
      <Aparecer>
        <button
          type="button"
          onClick={iniciarTutorial}
          className="tarjeta flex w-full items-center gap-3 px-5 py-4 text-left transition-transform active:scale-[0.98]"
        >
          <span className="text-3xl">📋</span>
          <span className="flex-1">
            <span className="block font-bold">Ver el tutorial otra vez</span>
            <span className="block text-xs text-texto-3">La charla técnica: cómo funciona PÍSALO</span>
          </span>
          <span className="text-xl text-texto-4">→</span>
        </button>
      </Aparecer>

      <div className="flex flex-col items-center gap-4 pb-4">
        <Boton variante="secundario" onClick={salir}>
          Cerrar sesión
        </Boton>
        <Link href="/privacidad" className="toque text-sm text-texto-3 underline">
          Privacidad
        </Link>
        <BorrarCuenta />
      </div>

      <Creditos />
    </main>
  );
}
