"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Casilla from "@/components/cartas/Casilla";
import Moneda from "@/components/ui/Moneda";
import VistaCarta from "@/components/cartas/VistaCarta";
import { PAGINAS, RAREZAS, getAlbum, tinta, type CartaAlbum, type Rareza } from "@/lib/cartas";
import { useUsuario } from "@/lib/useUsuario";

type Filtro = "todas" | "tengo" | "faltan";

// Anillo de progreso del álbum completo
function Anillo({ hechas, total }: { hechas: number; total: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const parte = total ? hechas / total : 0;
  return (
    <div className="relative size-24 shrink-0">
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className="stroke-white/20" />
        <motion.circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          stroke="url(#anillo)"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - parte) }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        />
        <defs>
          <linearGradient id="anillo" x1="0" x2="1">
            <stop offset="0" stopColor="#d70f1d" />
            <stop offset="1" stopColor="#f5b301" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-2xl font-black tabular-nums">{hechas}</span>
        <span className="text-[11px] font-semibold text-white/65">de {total}</span>
      </div>
    </div>
  );
}

export default function CartasPage() {
  const usuario = useUsuario();
  const [album, setAlbum] = useState<CartaAlbum[] | null>(null);
  const [error, setError] = useState(false);
  const [pagina, setPagina] = useState(0);
  const [direccion, setDireccion] = useState(1);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [abierta, setAbierta] = useState<CartaAlbum | null>(null);
  const [aviso, setAviso] = useState<number | null>(null);

  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    getAlbum()
      .then((a) => vivo && setAlbum(a))
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [usuario]);

  const porPagina = useMemo(
    () => PAGINAS.map((p) => (album ?? []).filter((c) => c.pagina === p.id)),
    [album],
  );
  const total = album?.length ?? 0;
  const hechas = album?.filter((c) => c.id).length ?? 0;
  const porRareza = useMemo(() => {
    const cuenta = {} as Record<Rareza, [number, number]>;
    for (const c of album ?? []) {
      const [h, t] = cuenta[c.rareza] ?? [0, 0];
      cuenta[c.rareza] = [h + (c.id ? 1 : 0), t + 1];
    }
    return cuenta;
  }, [album]);

  function irA(i: number) {
    if (i === pagina || i < 0 || i >= PAGINAS.length) return;
    setDireccion(i > pagina ? 1 : -1);
    setPagina(i);
  }

  function abrir(c: CartaAlbum) {
    if (c.id) return setAbierta(c);
    setAviso(c.numero);
    setTimeout(() => setAviso((a) => (a === c.numero ? null : a)), 2200);
  }

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
      <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center">
        <span className="text-5xl">🃏</span>
        <h1 className="text-2xl font-black">Tu álbum de cartas</h1>
        <p className="text-texto-3">Entra con tu cuenta para coleccionar las cartas del Sevilla.</p>
        <Link href="/login?siguiente=/cartas" className="rounded-full bg-sevilla px-6 py-3 font-bold text-white">
          Entrar
        </Link>
      </div>
      </main>
    );
  }

  const meta = PAGINAS[pagina];
  const cartas = (porPagina[pagina] ?? []).filter((c) =>
    filtro === "todas" ? true : filtro === "tengo" ? c.id : !c.id,
  );
  const hechasPagina = porPagina[pagina]?.filter((c) => c.id).length ?? 0;
  const totalPagina = porPagina[pagina]?.length ?? 0;
  const completa = totalPagina > 0 && hechasPagina === totalPagina;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 pt-6 pb-4">
      {/* Cabecera: progreso del álbum */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#1f1f1f] to-black p-5 text-white shadow-2xl">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)" }}
        />
        <div className="relative flex items-center gap-4">
          <Anillo hechas={hechas} total={total} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-black tracking-tight">Mi álbum</h1>
            <p className="text-sm text-white/70">
              {error ? "No se ha podido cargar" : total === 0 ? "Cargando tu colección…" : `${Math.round((hechas / total) * 100)} % completado`}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {(Object.keys(RAREZAS) as Rareza[]).map((r) =>
                porRareza[r] ? (
                  <span
                    key={r}
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums"
                    style={{ background: `${RAREZAS[r].color}26`, color: RAREZAS[r].color }}
                  >
                    {RAREZAS[r].nombre} {porRareza[r][0]}/{porRareza[r][1]}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Índice de páginas */}
      <div data-tutorial="album" className="carrusel -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {PAGINAS.map((p, i) => {
          const hechasP = porPagina[i]?.filter((c) => c.id).length ?? 0;
          const totalP = porPagina[i]?.length ?? 0;
          const activa = i === pagina;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => irA(i)}
              aria-pressed={activa}
              className={`relative shrink-0 overflow-hidden rounded-2xl px-3.5 py-2 text-left transition-transform active:scale-95 ${
                activa ? "text-white shadow-lg" : "bg-superficie-2 text-texto-2"
              }`}
              style={activa ? { background: `linear-gradient(135deg, ${p.color}, #000)` } : undefined}
            >
              <span className="block text-sm font-bold whitespace-nowrap">{p.titulo}</span>
              <span className={`block text-[11px] tabular-nums ${activa ? "text-white/75" : "text-texto-4"}`}>
                {hechasP}/{totalP}
              </span>
              {totalP > 0 && hechasP === totalP && (
                <span className="absolute top-1 right-1.5 text-xs" aria-label="Completa">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Página del álbum: pasa en 3D como la hoja de un libro */}
      <div className="[perspective:1600px]">
        <AnimatePresence mode="wait" custom={direccion} initial={false}>
          <motion.section
            key={meta.id}
            custom={direccion}
            variants={{
              entra: (d: number) => ({ rotateY: d * 75, opacity: 0, x: d * 40 }),
              quieta: { rotateY: 0, opacity: 1, x: 0 },
              sale: (d: number) => ({ rotateY: d * -75, opacity: 0, x: d * -40 }),
            }}
            initial="entra"
            animate="quieta"
            exit="sale"
            transition={{ type: "spring", stiffness: 140, damping: 20 }}
            // will-change: la hoja se pinta una vez y luego solo se gira (sin repintar cada carta)
            style={{ transformOrigin: direccion > 0 ? "left center" : "right center", willChange: "transform, opacity" }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.25}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80 || info.velocity.x < -500) irA(pagina + 1);
              else if (info.offset.x > 80 || info.velocity.x > 500) irA(pagina - 1);
            }}
            className="relative overflow-hidden rounded-[2rem] bg-superficie p-4 shadow-xl ring-1 ring-borde"
          >
            {/* Lomo del álbum */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/15 to-transparent"
            />
            <header className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color: tinta(meta.color) }}>
                  {meta.epoca}
                </p>
                <h2 className="text-2xl font-black tracking-tight">{meta.titulo}</h2>
              </div>
              <div className="w-28 text-right">
                <p className="text-sm font-bold tabular-nums">
                  {hechasPagina}/{totalPagina}
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-superficie-3">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: meta.color }}
                    initial={{ width: 0 }}
                    animate={{ width: totalPagina ? `${(hechasPagina / totalPagina) * 100}%` : 0 }}
                    transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                  />
                </div>
              </div>
            </header>

            {/* Premio por completar la página */}
            <div
              className={`mb-4 flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-bold ${
                completa ? "bg-exito/15 text-exito" : "bg-superficie-2 text-texto-2"
              }`}
            >
              <span className="text-base">{completa ? "✅" : "🎁"}</span>
              <span className="flex-1">
                {completa ? "Página completa · premio cobrado" : "Complétala y gana"}
              </span>
              <span className="flex items-center gap-1 tabular-nums">
                +{meta.premio} <Moneda tamano={16} />
              </span>
            </div>

            <div className="mb-4 flex gap-1 rounded-full bg-superficie-2 p-1 text-xs font-bold">
              {(
                [
                  ["todas", "Todas"],
                  ["tengo", "Las tengo"],
                  ["faltan", "Me faltan"],
                ] as const
              ).map(([f, texto]) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFiltro(f)}
                  className={`relative flex-1 rounded-full py-1.5 transition-colors ${
                    filtro === f ? "text-texto" : "text-texto-3"
                  }`}
                >
                  {filtro === f && (
                    <motion.span layoutId="filtro-album" className="absolute inset-0 rounded-full bg-superficie shadow" />
                  )}
                  <span className="relative">{texto}</span>
                </button>
              ))}
            </div>

            {error ? (
              <p className="py-10 text-center text-texto-3">No se ha podido cargar el álbum. Inténtalo en un rato.</p>
            ) : !album ? (
              <div className="grid grid-cols-3 gap-3">
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="aspect-[2/3] animate-pulse rounded-[7%] bg-superficie-2" />
                ))}
              </div>
            ) : cartas.length === 0 ? (
              <p className="py-10 text-center text-texto-3">
                {filtro === "tengo" ? "Aún no tienes cartas de esta página." : "¡Página completa! 🎉"}
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {cartas.map((c, i) => (
                  <div key={c.numero} className="relative">
                    <Casilla carta={c} indice={i} onAbrir={abrir} />
                    <AnimatePresence>
                      {aviso === c.numero && (
                        <motion.span
                          className="absolute inset-x-0 -bottom-2 z-10 mx-auto w-max max-w-[140%] rounded-full bg-black/85 px-2.5 py-1 text-center text-[10px] font-semibold text-white"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                        >
                          Aún no la tienes
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            )}

            <p className="mt-4 text-center text-[11px] text-texto-4">Desliza para pasar de página</p>
          </motion.section>
        </AnimatePresence>
      </div>

      <VistaCarta carta={abierta} onCerrar={() => setAbierta(null)} />
    </main>
  );
}
