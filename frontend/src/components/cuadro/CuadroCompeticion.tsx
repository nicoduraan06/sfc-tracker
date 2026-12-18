"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Competicion from "@/components/Competicion";
import Escudo from "@/components/Escudo";
import { rondasDe, SEVILLA_ESPN, type Cruce, type Cuadro, type EquipoCuadro, type FilaLiga } from "@/lib/cuadros";

// Medidas del cuadro (px)
const ANCHO = 156; // columna
const HUECO = 30; // entre columnas (ahí van las líneas)
const ALTO_CRUCE = 64;
const MINIMO_HUECO = 84; // alto mínimo del hueco de cada cruce en la primera columna
const CABECERA = 26; // fila con los nombres de las rondas
const LIBRE = 190; // alto de pantalla que ocupan la barra de arriba y la de abajo

const formatoDia = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

const conHora = (f: string | null) => {
  if (!f) return null;
  const d = new Date(f);
  return d.getUTCHours() === 0 && d.getUTCMinutes() === 0 ? null : formatoDia.format(d);
};

// Marcador de un equipo en el cruce: el del partido o, en ida y vuelta, el global
function marcadorDe(c: Cruce, id: string) {
  const jugados = c.partidos.filter((p) => p.estado !== "programado");
  if (jugados.length === 0) return null;
  const goles = c.global ? c.global[id] : jugados[0].goles[id];
  const pen = jugados.at(-1)?.penaltis?.[id];
  return { goles, pen: pen ?? null };
}

function Fila({ c, e }: { c: Cruce; e: EquipoCuadro }) {
  const m = marcadorDe(c, e.id);
  const pierde = c.ganador !== null && c.ganador !== e.id;
  const sevilla = e.id === SEVILLA_ESPN;
  return (
    <div
      className={`flex h-7 items-center gap-1.5 px-2 ${sevilla ? "bg-sevilla/15" : ""} ${pierde ? "opacity-40" : ""}`}
    >
      <Escudo equipo={e.nombre} url={e.escudo} tamano={18} />
      <span
        className={`min-w-0 flex-1 truncate text-xs ${c.ganador === e.id ? "font-black" : "font-semibold"} ${
          sevilla ? "text-sevilla" : ""
        }`}
      >
        {e.corto}
      </span>
      {m && (
        <span className="text-xs font-black tabular-nums">
          {m.goles ?? "-"}
          {m.pen !== null && <span className="ml-0.5 text-[9px] font-bold text-texto-3">({m.pen})</span>}
        </span>
      )}
    </div>
  );
}

function CajaCruce({ c, activo, onClick }: { c: Cruce; activo: boolean; onClick: () => void }) {
  const sevilla = c.a.id === SEVILLA_ESPN || c.b.id === SEVILLA_ESPN;
  const enJuego = c.partidos.some((p) => p.estado === "en_directo");
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ width: ANCHO, height: ALTO_CRUCE }}
      className={`relative flex flex-col justify-center overflow-hidden rounded-xl bg-superficie text-left shadow-sm ring-1 transition-transform active:scale-[0.97] ${
        activo ? "ring-2 ring-acento" : sevilla ? "ring-2 ring-sevilla" : "ring-borde"
      }`}
    >
      {enJuego && (
        <span className="absolute top-1 right-1 size-1.5 rounded-full bg-sevilla" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
      )}
      <Fila c={c} e={c.a} />
      <Fila c={c} e={c.b} />
    </button>
  );
}

function Detalle({ c, fichas, onCerrar }: { c: Cruce; fichas: Record<string, string>; onCerrar: () => void }) {
  const nombre = (id: string) => (id === c.a.id ? c.a.corto : c.b.corto);
  const otro = (id: string) => (id === c.a.id ? c.b.id : c.a.id);
  const ganador = c.ganador ? (c.ganador === c.a.id ? c.a : c.b) : null;
  return (
    <div className="tarjeta flex flex-col gap-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold">
          {c.a.corto} – {c.b.corto}
        </p>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="px-2 text-lg text-texto-3">
          ✕
        </button>
      </div>
      {c.partidos.map((p, i) => {
        const visitante = otro(p.local);
        const jugado = p.estado !== "programado";
        const contenido = (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-superficie-2 px-3 py-2 text-sm">
            <span className="min-w-0">
              {c.partidos.length > 1 && (
                <span className="block text-[10px] font-bold uppercase text-texto-4">{i === 0 ? "Ida" : "Vuelta"}</span>
              )}
              <span className="block truncate font-semibold">
                {nombre(p.local)} {jugado ? `${p.goles[p.local] ?? 0}-${p.goles[visitante] ?? 0}` : "–"} {nombre(visitante)}
              </span>
              {p.penaltis && (
                <span className="block text-xs text-texto-3">
                  Penaltis {p.penaltis[p.local]}-{p.penaltis[visitante]}
                </span>
              )}
            </span>
            <span className="shrink-0 text-right text-xs text-texto-3">
              {p.estado === "en_directo" ? (
                <span className="font-black text-sevilla">EN DIRECTO</span>
              ) : jugado ? (
                "Final"
              ) : (
                (conHora(p.fecha) ?? "Por confirmar")
              )}
            </span>
          </div>
        );
        return fichas[p.id] ? (
          <Link key={p.id} href={`/partido/${fichas[p.id]}`} className="active:opacity-70">
            {contenido}
          </Link>
        ) : (
          <div key={p.id}>{contenido}</div>
        );
      })}
      {c.global && (
        <p className="text-xs text-texto-3">
          Global: {c.a.corto} {c.global[c.a.id]}-{c.global[c.b.id]} {c.b.corto}
        </p>
      )}
      {ganador && (
        <p className={`text-sm font-bold ${ganador.id === SEVILLA_ESPN ? "text-exito" : ""}`}>Pasa {ganador.corto}</p>
      )}
    </div>
  );
}

function Liga({ filas }: { filas: FilaLiga[] }) {
  return (
    <div className="tarjeta overflow-hidden">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2 text-[10px] font-bold uppercase text-texto-4">
        <span className="w-6 text-center">#</span>
        <span className="flex-1">Equipo</span>
        <span className="w-6 text-center">PJ</span>
        <span className="w-8 text-center">DG</span>
        <span className="w-8 text-center">Pts</span>
      </div>
      {filas.map((f) => {
        const zona = f.posicion <= 8 ? "bg-exito" : f.posicion <= 24 ? "bg-amber-400" : "bg-transparent";
        const sevilla = f.id === SEVILLA_ESPN;
        return (
          <div
            key={f.id}
            className={`flex items-center gap-2 border-t border-borde px-3 py-1.5 text-sm ${sevilla ? "bg-sevilla/15 font-bold text-sevilla" : ""}`}
          >
            <span className="flex w-6 items-center justify-center gap-1 tabular-nums">
              <span className={`h-4 w-0.5 rounded-full ${zona}`} />
              {f.posicion}
            </span>
            <Escudo equipo={f.nombre} url={f.escudo} tamano={20} />
            <span className="min-w-0 flex-1 truncate">{f.corto}</span>
            <span className="w-6 text-center tabular-nums text-texto-3">{f.pj}</span>
            <span className="w-8 text-center tabular-nums text-texto-3">{f.dg > 0 ? `+${f.dg}` : f.dg}</span>
            <span className="w-8 text-center font-bold tabular-nums">{f.puntos}</span>
          </div>
        );
      })}
      <p className="flex flex-wrap gap-x-4 gap-y-1 px-3 py-3 text-[11px] text-texto-3">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 rounded-full bg-exito" /> Octavos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 rounded-full bg-amber-400" /> Play-off
        </span>
      </p>
    </div>
  );
}

// Cuadro de una competición: columnas por ronda (las que faltan, por sortear),
// líneas de cada cruce al de la ronda siguiente y el camino del Sevilla en rojo
export default function CuadroCompeticion({ cuadro, fichas }: { cuadro: Cuadro; fichas: Record<string, string> }) {
  const { rondas: datos, liga, sevilla } = cuadro.datos;
  const [vista, setVista] = useState<"cuadro" | "liga">(
    sevilla.estado === "liga" || (liga && datos.length === 0) ? "liga" : "cuadro",
  );
  const [elegido, setElegido] = useState<Cruce | null>(null);
  const scroll = useRef<HTMLDivElement>(null);

  // Columnas: las rondas de la competición, con sus cruces o por sortear
  const nombres = rondasDe(cuadro.slug);
  const primera = datos.find((r) => r.nombre === nombres[0]);
  const base = Math.max(primera?.cruces.length ?? 0, 2 ** (nombres.length - 1));
  const columnas = nombres.map((nombre, i) => {
    const r = datos.find((x) => x.nombre === nombre);
    const esperados = Math.max(1, Math.round(base / 2 ** i));
    return { nombre, cruces: r?.cruces ?? [], huecos: Math.max(r?.cruces.length ?? 0, esperados) };
  });
  const alto = Math.max(columnas[0].huecos * MINIMO_HUECO, 240);
  const centro = (huecos: number, k: number) => ((k + 0.5) * alto) / huecos;

  // Líneas: de cada cruce al de la ronda siguiente donde está su ganador (o, si
  // aún no se ha jugado, alguno de los dos)
  const lineas: { d: string; sevilla: boolean }[] = [];
  columnas.forEach((col, i) => {
    const sig = columnas[i + 1];
    if (!sig) return;
    col.cruces.forEach((c, k) => {
      const j = sig.cruces.findIndex((x) =>
        [x.a.id, x.b.id].some((id) => id === c.ganador || (!c.ganador && (id === c.a.id || id === c.b.id))),
      );
      if (j < 0) return;
      const x1 = i * (ANCHO + HUECO) + ANCHO;
      const x2 = (i + 1) * (ANCHO + HUECO);
      const y1 = centro(col.huecos, k);
      const y2 = centro(sig.huecos, j);
      const xm = (x1 + x2) / 2;
      lineas.push({ d: `M${x1} ${y1} H${xm} V${y2} H${x2}`, sevilla: c.ganador === SEVILLA_ESPN });
    });
  });

  // Zoom: al abrir, el cuadro entero cabe en la pantalla (ajuste); con dos
  // dedos o con el botón se amplía hasta su tamaño real (1) para leer nombres
  const anchoTotal = columnas.length * (ANCHO + HUECO) - HUECO;
  const altoTotal = alto + CABECERA;
  const [ajuste, setAjuste] = useState(1);
  const [escala, setEscala] = useState(1);
  const escalaRef = useRef(1);
  useEffect(() => {
    escalaRef.current = escala;
  }, [escala]);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = scroll.current;
    if (!s) return;
    const a = Math.min(1, s.clientWidth / anchoTotal, (window.innerHeight - LIBRE) / altoTotal);
    setAjuste(a);
    setEscala(a);
  }, [vista, anchoTotal, altoTotal]);

  // Cambia la escala dejando quieto el punto (x, y) del recuadro
  const zoomA = (nueva: number, x: number, y: number) => {
    const s = scroll.current;
    if (!s) return;
    const e = escalaRef.current;
    const px = (s.scrollLeft + x) / e;
    const py = (s.scrollTop + y) / e;
    escalaRef.current = nueva;
    setEscala(nueva);
    requestAnimationFrame(() => {
      s.scrollLeft = px * nueva - x;
      s.scrollTop = py * nueva - y;
    });
  };

  // Pellizco con dos dedos (como en una foto)
  useEffect(() => {
    const s = scroll.current;
    if (!s) return;
    let inicio: { d: number; e: number } | null = null;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const empieza = (ev: TouchEvent) => {
      if (ev.touches.length === 2) inicio = { d: dist(ev.touches), e: escalaRef.current };
    };
    const mueve = (ev: TouchEvent) => {
      if (!inicio || ev.touches.length !== 2) return;
      ev.preventDefault();
      const r = s.getBoundingClientRect();
      const x = (ev.touches[0].clientX + ev.touches[1].clientX) / 2 - r.left;
      const y = (ev.touches[0].clientY + ev.touches[1].clientY) / 2 - r.top;
      zoomA(Math.min(1.3, Math.max(ajuste, (inicio.e * dist(ev.touches)) / inicio.d)), x, y);
    };
    const acaba = (ev: TouchEvent) => {
      if (ev.touches.length < 2) inicio = null;
    };
    const gesto = (ev: Event) => ev.preventDefault(); // Safari: que no amplíe la página entera
    s.addEventListener("touchstart", empieza, { passive: true });
    s.addEventListener("touchmove", mueve, { passive: false });
    s.addEventListener("touchend", acaba);
    s.addEventListener("gesturestart", gesto);
    return () => {
      s.removeEventListener("touchstart", empieza);
      s.removeEventListener("touchmove", mueve);
      s.removeEventListener("touchend", acaba);
      s.removeEventListener("gesturestart", gesto);
    };
  }, [ajuste]);

  const ampliado = escala > ajuste + 0.01;
  // El botón: ampliar se centra en el último cruce del Sevilla
  function alternar() {
    const s = scroll.current;
    if (!s) return;
    if (ampliado) {
      setEscala(ajuste);
      return;
    }
    const el = caja.current;
    setEscala(1);
    requestAnimationFrame(() => {
      if (!el) return;
      window.scrollTo({ top: s.getBoundingClientRect().top + window.scrollY - 120 });
      s.scrollLeft = el.offsetLeft - 24;
      s.scrollTop = el.offsetTop + el.offsetHeight / 2 + CABECERA - s.clientHeight / 2;
    });
  }

  const ultimaSevilla = columnas.findLastIndex((c) =>
    c.cruces.some((x) => x.a.id === SEVILLA_ESPN || x.b.id === SEVILLA_ESPN),
  );

  const estado =
    sevilla.estado === "campeon"
      ? "🏆 ¡Campeones!"
      : sevilla.estado === "eliminado"
        ? `Eliminado en ${sevilla.ronda?.toLowerCase()}`
        : sevilla.estado === "sorteo"
          ? `En ${sevilla.ronda?.toLowerCase()} · esperando el sorteo`
          : sevilla.estado === "vivo" && sevilla.rival
            ? `${sevilla.ronda} · contra el ${sevilla.rival.corto}`
            : sevilla.estado === "liga"
              ? `Fase de liga · ${sevilla.posicion}º`
              : "Aún no ha empezado";

  return (
    <div className="flex flex-col gap-4">
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-5 text-white shadow-2xl shadow-sevilla/30">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)" }}
        />
        <div className="relative">
          <Competicion competicion={cuadro.competicion} />
          <p className="mt-4 text-[11px] font-bold uppercase tracking-widest text-white/75">El Sevilla</p>
          <p className="text-2xl font-black">{estado}</p>
        </div>
      </section>

      {liga && (
        <div className="grid grid-cols-2 gap-1 rounded-full bg-superficie-2 p-1 text-sm font-bold">
          {(["cuadro", "liga"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setVista(v)}
              className={`rounded-full py-2 transition-colors ${vista === v ? "bg-superficie text-texto shadow" : "text-texto-3"}`}
            >
              {v === "cuadro" ? "Eliminatorias" : "Fase de liga"}
            </button>
          ))}
        </div>
      )}

      {vista === "liga" && liga ? (
        <Liga filas={liga} />
      ) : (
        <>
          <div className="-mb-2 flex items-center justify-between px-1">
            <p className="text-xs text-texto-3">{ampliado ? "Pellizca para alejar" : "Pellizca para ampliar"}</p>
            {ajuste < 0.99 && (
              <button type="button" onClick={alternar} className="rounded-full bg-superficie-2 px-3 py-1.5 text-xs font-bold active:scale-95">
                {ampliado ? "Ver todo" : "Ampliar"}
              </button>
            )}
          </div>
          <div
            ref={scroll}
            className="-mx-4 overflow-auto overscroll-contain"
            style={{ maxHeight: `calc(100dvh - ${LIBRE}px)` }}
          >
            <div className="mx-auto" style={{ width: anchoTotal * escala + 32, height: altoTotal * escala + 8, padding: "0 16px" }}>
            <div style={{ width: anchoTotal, transform: `scale(${escala})`, transformOrigin: "0 0" }}>
              {/* Nombres de las rondas */}
              <div className="flex" style={{ gap: HUECO, height: CABECERA }}>
                {columnas.map((c) => (
                  <p
                    key={c.nombre}
                    style={{ width: ANCHO }}
                    className={`text-center text-[11px] font-black uppercase tracking-widest ${
                      c.nombre === sevilla.ronda ? "text-sevilla" : "text-texto-3"
                    }`}
                  >
                    {c.nombre}
                  </p>
                ))}
              </div>
              <div className="relative" style={{ height: alto }}>
                <svg className="pointer-events-none absolute inset-0" width="100%" height={alto} aria-hidden>
                  {lineas.map((l, i) => (
                    <path
                      key={i}
                      d={l.d}
                      fill="none"
                      strokeWidth={l.sevilla ? 2.5 : 1.5}
                      className={l.sevilla ? "stroke-sevilla" : "stroke-borde"}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex" style={{ gap: HUECO }}>
                  {columnas.map((col, i) => (
                    <div key={col.nombre} className="flex flex-col" style={{ width: ANCHO }}>
                      {Array.from({ length: col.huecos }, (_, k) => {
                        const c = col.cruces[k];
                        const ultimo = c && i === ultimaSevilla && (c.a.id === SEVILLA_ESPN || c.b.id === SEVILLA_ESPN);
                        return (
                          <div key={k} ref={ultimo ? caja : undefined} className="flex flex-1 items-center">
                            {c ? (
                              <CajaCruce c={c} activo={elegido === c} onClick={() => setElegido(elegido === c ? null : c)} />
                            ) : (
                              <div
                                style={{ width: ANCHO, height: ALTO_CRUCE }}
                                className="flex items-center justify-center rounded-xl border border-dashed border-borde text-[11px] font-semibold text-texto-4"
                              >
                                Por sortear
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </div>
          </div>
          <p className="px-1 text-xs text-texto-3">
            Toca un cruce para ver sus partidos.{" "}
            {cuadro.slug === "esp.copa_del_rey" && "En la Copa cada ronda se sortea aparte: el cuadro se completa ronda a ronda."}
          </p>
          {elegido && (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={() => setElegido(null)}>
              <div
                className="w-full max-w-2xl px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
                style={{ animation: "subir 0.25s ease-out" }}
                onClick={(e) => e.stopPropagation()}
              >
                <Detalle c={elegido} fichas={fichas} onCerrar={() => setElegido(null)} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
