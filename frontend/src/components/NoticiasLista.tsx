"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NoticiaDestacada, NoticiaFila } from "@/components/noticias/TarjetaNoticia";
import Hoja from "@/components/ui/Hoja";
import type { Noticia } from "@/lib/datos";
import {
  encabezadoDia,
  esCaraJugador,
  ORDEN_TIPOS,
  quitarTildes,
  TIPOS,
  type TipoNoticia,
} from "@/lib/noticias";

const POR_PAGINA = 20;

type Filtro = TipoNoticia | "todas";

// Lee y guarda los filtros en la dirección (?tipo=rumor&medio=Marca&q=...) para
// que se puedan compartir y no se pierdan al volver atrás
function leerUrl() {
  const p = new URLSearchParams(window.location.search);
  const tipo = p.get("tipo");
  return {
    tipo: (tipo && tipo in TIPOS ? tipo : "todas") as Filtro,
    medio: p.get("medio"),
    q: p.get("q") ?? "",
  };
}

function guardarUrl(tipo: Filtro, medio: string | null, q: string) {
  const p = new URLSearchParams();
  if (tipo !== "todas") p.set("tipo", tipo);
  if (medio) p.set("medio", medio);
  if (q.trim()) p.set("q", q.trim());
  const query = p.toString();
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
}

export default function NoticiasLista({ noticias }: { noticias: Noticia[] }) {
  const [tipo, setTipo] = useState<Filtro>("todas");
  const [medio, setMedio] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [mostradas, setMostradas] = useState(POR_PAGINA);
  const [hojaMedios, setHojaMedios] = useState(false);
  const [ahora, setAhora] = useState<number | null>(null);
  const centinela = useRef<HTMLDivElement>(null);

  // Al cargar: filtros de la dirección y hora actual (para "hace 5 min")
  useEffect(() => {
    const t = setTimeout(() => {
      const u = leerUrl();
      setTipo(u.tipo);
      setMedio(u.medio);
      setBusqueda(u.q);
      setAhora(Date.now());
    }, 0);
    const reloj = setInterval(() => setAhora(Date.now()), 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(reloj);
    };
  }, []);

  function cambiar(nuevoTipo: Filtro, nuevoMedio: string | null, nuevaQ: string) {
    setTipo(nuevoTipo);
    setMedio(nuevoMedio);
    setBusqueda(nuevaQ);
    setMostradas(POR_PAGINA);
    guardarUrl(nuevoTipo, nuevoMedio, nuevaQ);
  }

  // Noticias que pasan el buscador y el medio (sin contar la categoría), para
  // poder enseñar cuántas hay de cada categoría
  const base = useMemo(() => {
    const palabras = quitarTildes(busqueda).split(/\s+/).filter(Boolean);
    return noticias.filter((n) => {
      if (medio && n.fuente !== medio) return false;
      if (!palabras.length) return true;
      const texto = quitarTildes(`${n.titulo} ${n.resumen ?? ""} ${n.fuente ?? ""}`);
      return palabras.every((p) => texto.includes(p));
    });
  }, [noticias, medio, busqueda]);

  const cuenta = useMemo(() => {
    const c: Record<string, number> = { todas: base.length };
    for (const n of base) c[n.tipo] = (c[n.tipo] ?? 0) + 1;
    return c;
  }, [base]);

  const filtradas = tipo === "todas" ? base : base.filter((n) => n.tipo === tipo);
  const visibles = filtradas.slice(0, mostradas);
  const hayFiltros = tipo !== "todas" || medio !== null || busqueda.trim() !== "";

  const medios = useMemo(() => {
    const c = new Map<string, number>();
    for (const n of noticias) if (n.fuente) c.set(n.fuente, (c.get(n.fuente) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [noticias]);

  // Cargar más al llegar al final de la lista
  useEffect(() => {
    const el = centinela.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => e.isIntersecting && setMostradas((m) => m + POR_PAGINA),
      { rootMargin: "400px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [filtradas.length]);

  // Se destaca la más reciente que tenga foto (si hay alguna entre las primeras)
  const primeras = visibles.slice(0, 15);
  const conFotoReal = primeras.findIndex((n) => n.imagen && !esCaraJugador(n.imagen));
  const iDestacada = Math.max(0, conFotoReal >= 0 ? conFotoReal : primeras.findIndex((n) => n.imagen));
  const destacada = visibles[iDestacada];
  const resto = visibles.filter((_, i) => i !== iDestacada);
  // Agrupar por día
  const grupos: { dia: string; items: Noticia[] }[] = [];
  for (const n of resto) {
    const dia = ahora === null ? "" : encabezadoDia(n.fecha, ahora);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === dia) ultimo.items.push(n);
    else grupos.push({ dia, items: [n] });
  }

  const chips: { clave: Filtro; texto: string; icono?: string }[] = [
    { clave: "todas", texto: "Todas" },
    ...ORDEN_TIPOS.map((t) => ({ clave: t, texto: TIPOS[t].plural, icono: TIPOS[t].icono })),
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Buscador y filtros, fijos arriba al hacer scroll */}
      <div className="sticky top-[57px] z-30 -mx-4 bg-fondo/85 px-4 pb-3 pt-2 backdrop-blur-xl">
        <div className="flex gap-2">
          <label className="flex flex-1 items-center gap-2 rounded-2xl bg-superficie-2 px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-sevilla/40">
            <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-texto-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => cambiar(tipo, medio, e.target.value)}
              placeholder="Buscar jugador, rival, tema…"
              className="w-full bg-transparent text-[15px] outline-none placeholder:text-texto-4 [&::-webkit-search-cancel-button]:hidden"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => cambiar(tipo, medio, "")}
                aria-label="Borrar búsqueda"
                className="flex size-5 items-center justify-center rounded-full bg-texto-4 text-[10px] font-bold text-fondo"
              >
                ✕
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => setHojaMedios(true)}
            className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-sm font-semibold transition-colors ${
              medio ? "bg-sevilla text-white" : "bg-superficie-2 text-texto-2"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
            </svg>
            {medio ? "1 medio" : "Medios"}
          </button>
        </div>

        <div className="carrusel -mx-4 mt-3 gap-2 px-4" role="tablist" aria-label="Categorías">
          {chips.map((c) => {
            const activo = tipo === c.clave;
            const n = cuenta[c.clave] ?? 0;
            return (
              <button
                key={c.clave}
                type="button"
                role="tab"
                aria-selected={activo}
                onClick={() => cambiar(c.clave, medio, busqueda)}
                disabled={!activo && n === 0}
                className={`relative flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors disabled:opacity-35 ${
                  activo ? "text-white" : "bg-superficie-2 text-texto-2"
                }`}
              >
                {activo && (
                  <motion.span
                    layoutId="filtro-noticias"
                    className="absolute inset-0 rounded-full bg-sevilla shadow-md shadow-sevilla/30"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                  />
                )}
                {c.icono && <span className="relative">{c.icono}</span>}
                <span className="relative">{c.texto}</span>
                <span className={`relative text-[11px] tabular-nums ${activo ? "text-white/75" : "text-texto-4"}`}>
                  {n}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {hayFiltros && (
        <div className="-mt-2 flex items-center justify-between px-1 text-sm">
          <span className="text-texto-3">
            {filtradas.length} {filtradas.length === 1 ? "noticia" : "noticias"}
            {medio && <> de <strong className="text-texto">{medio}</strong></>}
          </span>
          <button
            type="button"
            onClick={() => cambiar("todas", null, "")}
            className="font-semibold text-acento"
          >
            Quitar filtros
          </button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${tipo}|${medio}|${busqueda}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-6"
        >
          {filtradas.length === 0 && (
            <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center">
              <span className="text-4xl">🔎</span>
              <p className="font-semibold">No hay noticias con estos filtros</p>
              <button
                type="button"
                onClick={() => cambiar("todas", null, "")}
                className="rounded-full bg-superficie-2 px-4 py-2 text-sm font-semibold"
              >
                Quitar filtros
              </button>
            </div>
          )}

          {destacada && <NoticiaDestacada n={destacada} ahora={ahora} />}

          {grupos.map((g, i) => (
            <section key={`${g.dia}-${i}`}>
              {g.dia && (
                <h2 className="mb-2 px-1 text-sm font-bold text-texto-3 first-letter:uppercase">
                  {g.dia}
                </h2>
              )}
              <ul className="tarjeta divide-y divide-borde-suave overflow-hidden">
                {g.items.map((n) => (
                  <li key={n.id}>
                    <NoticiaFila n={n} ahora={ahora} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {visibles.length < filtradas.length && (
            <div ref={centinela} className="flex justify-center py-4">
              <span className="size-6 animate-spin rounded-full border-2 border-superficie-3 border-t-sevilla" />
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <Hoja abierta={hojaMedios} onCerrar={() => setHojaMedios(false)} titulo="Filtrar por medio">
        <ul className="-mx-2 max-h-[55vh] overflow-y-auto">
          {[[null, noticias.length] as [string | null, number], ...medios].map(([m, n]) => {
            const activo = medio === m;
            return (
              <li key={m ?? "todos"}>
                <button
                  type="button"
                  onClick={() => {
                    cambiar(tipo, m, busqueda);
                    setHojaMedios(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-2xl px-3 py-3 text-left transition-colors ${
                    activo ? "bg-sevilla/10 font-bold text-acento" : "active:bg-superficie-2"
                  }`}
                >
                  <span>{m ?? "Todos los medios"}</span>
                  <span className="flex items-center gap-2 text-sm text-texto-4">
                    {n}
                    {activo && <span className="text-acento">✓</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Hoja>
    </div>
  );
}
