"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Coleccionistas from "@/components/cartas/Coleccionistas";
import RondaProgreso from "@/components/RondaProgreso";
import Avatar from "@/components/ui/Avatar";
import { Boton } from "@/components/ui/Boton";
import { getColeccionLiga, getJoyasLiga, type Coleccionista, type Joya } from "@/lib/cartas";
import { nombreCorto } from "@/lib/equipos";
import {
  compartirLiga,
  getClasificacionLiga,
  getLiga,
  getRondaActual,
  salirDeLiga,
  type Liga,
  type Miembro,
  type Ronda,
} from "@/lib/ligas";
import { textoCuota, textoSeleccion, type Seleccion } from "@/lib/cuotas";
import { textoDetalle, type Detalle } from "@/lib/porraExtra";
import { supabase } from "@/lib/supabase";
import { useUsuario } from "@/lib/useUsuario";

type PorraMiembro = {
  nombre: string;
  local: number | null;
  visitante: number | null;
  // Boletos con cuota: lo que eligió, lo que apostó y lo que ganó (null si no se ha resuelto)
  boletos: { texto: string; apuesta: number; cuota: number; ganado: number | null }[];
  puntos: number | null;
  goleador: string | null;
  comodin: boolean;
  detalle: Detalle | null;
};

type PartidoJugado = {
  id: string;
  rival: string;
  es_local: boolean;
  estado: string;
  goles_sevilla: number | null;
  goles_rival: number | null;
  porras: PorraMiembro[];
};

const MEDALLAS = ["🥇", "🥈", "🥉"];

// Los tres primeros en un podio; el primero en el centro y más alto
function Podio({ top, yo }: { top: Miembro[]; yo?: string }) {
  const orden = [top[1], top[0], top[2]];
  const alturas = ["h-20", "h-28", "h-14"];

  return (
    <div className="flex items-end justify-center gap-3 px-2 pt-4">
      {orden.map((m, i) =>
        m ? (
          <motion.div
            key={m.id}
            className="flex w-1/3 flex-col items-center"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 200, damping: 20, delay: [0.25, 0.1, 0.4][i] }}
          >
            <span className="text-2xl">{MEDALLAS[m.posicion - 1] ?? ""}</span>
            <Avatar
              nombre={m.nombre}
              foto={m.foto}
              tamano={i === 1 ? 64 : 52}
              className={m.id === yo ? "ring-4 ring-sevilla/50" : ""}
            />
            <p className="mt-2 w-full truncate text-center text-sm font-bold">{m.nombre}</p>
            <p className="text-xs font-semibold text-texto-3 tabular-nums">{m.puntos} pts</p>
            <div
              className={`mt-2 w-full rounded-t-2xl ${alturas[i]} ${
                i === 1
                  ? "bg-gradient-to-b from-[#ef1b2a] to-sevilla-oscuro"
                  : "bg-superficie-2"
              } flex items-start justify-center pt-2 text-lg font-black ${i === 1 ? "text-white" : "text-texto-3"}`}
            >
              {m.posicion}
            </div>
          </motion.div>
        ) : (
          <div key={i} className="w-1/3" />
        ),
      )}
    </div>
  );
}

function titulo(p: PartidoJugado) {
  const local = nombreCorto(p.es_local ? "Sevilla FC" : p.rival);
  const visitante = nombreCorto(p.es_local ? p.rival : "Sevilla FC");
  if (p.estado === "finalizado" && p.goles_sevilla !== null && p.goles_rival !== null) {
    const gl = p.es_local ? p.goles_sevilla : p.goles_rival;
    const gv = p.es_local ? p.goles_rival : p.goles_sevilla;
    return `${local} ${gl}-${gv} ${visitante}`;
  }
  return `${local} - ${visitante}`;
}

export default function LigaPage() {
  const { id } = useParams<{ id: string }>();
  const usuario = useUsuario();
  const router = useRouter();
  const [liga, setLiga] = useState<Omit<Liga, "miembros"> | null | undefined>(undefined);
  const [ranking, setRanking] = useState<Miembro[]>([]);
  const [ronda, setRonda] = useState<Ronda | null>(null);
  const [partidos, setPartidos] = useState<PartidoJugado[]>([]);
  const [coleccion, setColeccion] = useState<Coleccionista[]>([]);
  const [joyas, setJoyas] = useState<Joya[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmarSalida, setConfirmarSalida] = useState(false);

  useEffect(() => {
    if (!usuario) return;
    let cancelado = false;

    async function cargar() {
      const [l, r, rd, co, jo] = await Promise.all([
        getLiga(id),
        getClasificacionLiga(id).catch(() => []),
        getRondaActual(),
        getColeccionLiga(id).catch(() => []),
        getJoyasLiga(id).catch(() => []),
      ]);
      if (cancelado) return;
      setColeccion(co);
      setJoyas(jo);
      setLiga(l);
      setRanking(r);
      setRonda(rd);
      if (!l) return;

      // Porras de los miembros en los últimos partidos ya empezados
      const nombres = new Map(r.map((m) => [m.id, m.nombre]));
      const { data: ps } = await supabase
        .from("partidos")
        .select("id, rival, es_local, estado, goles_sevilla, goles_rival")
        .neq("competicion", "Amistoso")
        .lte("fecha", new Date().toISOString())
        .order("fecha", { ascending: false })
        .limit(3);
      const lista = ps ?? [];
      const { data: pr } = await supabase
        .from("porras")
        .select(
          "usuario_id, partido_id, goles_local, goles_visitante, puntos_obtenidos, goleador_id, comodin, detalle, boletos(selecciones, apuesta, cuota, ganado, creado_en)",
        )
        .in("partido_id", lista.map((p) => p.id))
        .in("usuario_id", [...nombres.keys()]);
      const ids = [
        ...new Set(
          (pr ?? []).flatMap((x) => [
            x.goleador_id,
            ...(x.boletos ?? []).flatMap((b) =>
              (b.selecciones as Seleccion[]).filter((s) => s.mercado === "goleador").map((s) => s.opcion),
            ),
          ]),
        ),
      ].filter(Boolean) as string[];
      const { data: js } = ids.length
        ? await supabase.from("jugadores").select("id, nombre").in("id", ids)
        : { data: [] };
      const goleadores = new Map((js ?? []).map((j) => [j.id as string, j.nombre as string]));

      if (cancelado) return;
      setPartidos(
        lista.map((p) => ({
          ...p,
          porras: (pr ?? [])
            .filter((x) => x.partido_id === p.id)
            .map((x) => ({
              nombre: nombres.get(x.usuario_id) ?? "?",
              local: x.goles_local,
              visitante: x.goles_visitante,
              boletos: [...(x.boletos ?? [])]
                .sort((a, b) => a.creado_en.localeCompare(b.creado_en))
                .map((b) => ({
                  texto: (b.selecciones as Seleccion[]).map((s) => textoSeleccion(s, p.rival, goleadores)).join(" + "),
                  apuesta: b.apuesta,
                  cuota: Number(b.cuota),
                  ganado: b.ganado,
                })),
              puntos: x.puntos_obtenidos,
              goleador: x.goleador_id ? (goleadores.get(x.goleador_id) ?? null) : null,
              comodin: x.comodin,
              detalle: x.detalle as Detalle | null,
            }))
            .sort((a, b) => (b.puntos ?? -1) - (a.puntos ?? -1) || a.nombre.localeCompare(b.nombre)),
        })),
      );
    }

    cargar();
    return () => {
      cancelado = true;
    };
  }, [id, usuario]);

  async function compartir() {
    if (!liga) return;
    const r = await compartirLiga(liga.nombre, liga.codigo);
    if (r === "copiado") {
      setAviso("Invitación copiada. Pégala en WhatsApp.");
      setTimeout(() => setAviso(null), 2500);
    }
  }

  async function salir() {
    if (!usuario || !liga) return;
    await salirDeLiga(liga.id, usuario.id);
    router.push("/ligas");
  }

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-2xl px-4 pt-6">
        <Link href="/login" className="text-acento">Entra para ver esta liga →</Link>
      </main>
    );
  }

  if (liga === null) {
    return (
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-6">
        <p className="text-texto-3">Esta liga no existe o no eres miembro.</p>
        <Link href="/ligas" className="text-acento">← Tus ligas</Link>
      </main>
    );
  }

  const top = ranking.slice(0, 3);
  const resto = ranking.slice(3);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6">
      <div className="px-1">
        <Link href="/ligas" className="text-sm font-medium text-acento">
          ← Tus ligas
        </Link>
        <h1 className="mt-2 text-3xl font-black tracking-tight">{liga?.nombre ?? " "}</h1>
        <p className="mt-1 text-sm text-texto-3">
          {ranking.length} {ranking.length === 1 ? "miembro" : "miembros"}
        </p>
      </div>

      {/* Clasificación */}
      <section className="tarjeta overflow-hidden p-4">
        <p className="etiqueta px-1">Clasificación</p>
        {ronda && (
          <div className="mt-3 px-1">
            <RondaProgreso ronda={ronda} />
          </div>
        )}
        {ranking.length > 0 && <Podio top={top} yo={usuario?.id} />}
        {resto.length > 0 && (
          <ol className="mt-4 flex flex-col gap-1.5">
            {resto.map((m, i) => (
              <motion.li
                key={m.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + i * 0.05 }}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                  m.id === usuario?.id ? "bg-sevilla/10 ring-1 ring-sevilla/30" : "bg-superficie-2"
                }`}
              >
                <span className="w-6 text-center font-bold text-texto-3 tabular-nums">{m.posicion}</span>
                <Avatar nombre={m.nombre} foto={m.foto} tamano={32} />
                <span className="flex-1 truncate font-semibold">{m.nombre}</span>
                <span className="font-black tabular-nums">{m.puntos}</span>
                <span className="text-xs text-texto-4">pts</span>
              </motion.li>
            ))}
          </ol>
        )}
        {ranking.length === 1 && (
          <p className="mt-4 text-center text-sm text-texto-3">
            Estás tú solo. ¡Invita a tus amigos para competir!
          </p>
        )}
      </section>

      <p className="-mt-2 px-2 text-xs leading-relaxed text-texto-4">
        Cada ronda dura {ronda?.objetivo ?? 5} partidos oficiales. Al acabar, los
        tres primeros ganan Bilardines y todos vuelven a 0. Quien entra en la
        liga empieza con 0 puntos.
      </p>

      {/* Ranking de coleccionistas de cartas */}
      <Coleccionistas lista={coleccion} joyas={joyas} yo={usuario?.id} />

      {/* Invitación */}
      {liga && (
        <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-5 text-white shadow-xl shadow-sevilla/25">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
            Código de la liga
          </p>
          <p className="mt-1 font-mono text-4xl font-black tracking-[0.3em]">{liga.codigo}</p>
          <p className="mt-2 text-sm text-white/80">
            Compártelo o manda el enlace: quien lo abra podrá unirse.
          </p>
          <button
            type="button"
            onClick={compartir}
            className="mt-4 w-full rounded-full bg-white py-3.5 text-sm font-bold text-sevilla shadow-lg transition-transform active:scale-[0.97]"
          >
            Invitar amigos
          </button>
          <AnimatePresence>
            {aviso && (
              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-3 text-center text-sm font-medium"
              >
                {aviso}
              </motion.p>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Porras de la liga en los últimos partidos */}
      {partidos.some((p) => p.porras.length > 0) && (
        <section className="tarjeta p-4">
          <p className="etiqueta px-1">Porras de la liga</p>
          <p className="mt-1 px-1 text-xs text-texto-4">
            Se destapan cuando empieza el partido.
          </p>
          {partidos
            .filter((p) => p.porras.length > 0)
            .map((p) => (
              <div key={p.id} className="mt-4">
                <p className="px-1 font-bold">{titulo(p)}</p>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {p.porras.map((x) => (
                    <li
                      key={x.nombre}
                      className="flex items-center gap-3 rounded-2xl bg-superficie-2 px-3 py-2 text-sm"
                    >
                      <Avatar
                        nombre={x.nombre}
                        foto={ranking.find((m) => m.nombre === x.nombre)?.foto}
                        tamano={26}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{x.nombre}</span>
                        {x.boletos.map((b, i) => (
                          <span key={i} className="block text-[11px] leading-snug text-texto-4">
                            <span
                              className={
                                b.ganado === null ? "" : b.ganado > 0 ? "font-bold text-exito" : "line-through"
                              }
                            >
                              {b.apuesta} a {textoCuota(b.cuota)}
                            </span>{" "}
                            · {b.texto}
                          </span>
                        ))}
                        {x.boletos.length === 0 && (x.goleador || x.comodin || x.detalle) && (
                          <span className="block truncate text-[11px] text-texto-4">
                            {[
                              x.goleador && `⚽ ${x.goleador}`,
                              x.comodin && "🃏 ×2",
                              x.detalle && textoDetalle(x.detalle),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-bold">
                        {x.boletos.length > 0
                          ? `🎟️ ${x.boletos.length}${x.comodin ? " 🃏" : ""}`
                          : `${x.local}-${x.visitante}`}
                      </span>
                      <span
                        className={`w-12 text-right text-xs font-bold ${
                          x.puntos ? "text-exito" : "text-texto-4"
                        }`}
                      >
                        {x.puntos === null ? "—" : `+${x.puntos}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </section>
      )}

      {liga && (
        <div className="flex justify-center pb-4">
          {confirmarSalida ? (
            <div className="flex flex-col items-center gap-3">
              <p className="text-sm text-texto-3">¿Seguro que quieres salir de {liga.nombre}?</p>
              <div className="flex gap-2">
                <Boton variante="secundario" onClick={() => setConfirmarSalida(false)}>
                  Cancelar
                </Boton>
                <Boton onClick={salir}>Salir</Boton>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmarSalida(true)}
              className="text-sm font-medium text-texto-4"
            >
              Salir de la liga
            </button>
          )}
        </div>
      )}
    </main>
  );
}
