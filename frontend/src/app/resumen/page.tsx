"use client";

// Resumen de temporada tipo Wrapped: historias a pantalla completa. Tocas a la
// derecha para avanzar, a la izquierda para volver; pasan solas cada 8 s y se
// paran mientras mantienes el dedo.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BotonEnlace } from "@/components/ui/Boton";
import { RAREZAS, imagenCarta } from "@/lib/cartas";
import { textoCuota, textoSeleccion } from "@/lib/cuotas";
import { nombreCorto } from "@/lib/equipos";
import { getResumen, tituloDe, type Resumen } from "@/lib/resumen";
import { supabase } from "@/lib/supabase";
import { useUsuario } from "@/lib/useUsuario";

const DURACION = 8000;

type Historia = { fondo: string; contenido: ReactNode };

export default function ResumenPage() {
  const usuario = useUsuario();
  const id = usuario?.id;
  const router = useRouter();
  const [resumen, setResumen] = useState<Resumen | null | undefined>(undefined);
  const [fallo, setFallo] = useState(false);
  const [nombres, setNombres] = useState(new Map<string, string>());
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  // Mantener el dedo pausa; al soltarlo tras una pausa larga no se cambia de pantalla
  const pulsado = useRef(0);
  const largo = useRef(false);

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    const temporada =
      new URLSearchParams(window.location.search).get("temporada") ?? undefined;
    Promise.all([
      getResumen(temporada),
      supabase.from("jugadores").select("id, nombre"),
    ])
      .then(([r, { data }]) => {
        if (!vivo) return;
        setNombres(
          new Map(
            (data ?? []).map((j) => [j.id as string, j.nombre as string]),
          ),
        );
        setResumen(r);
      })
      .catch(() => {
        if (!vivo) return;
        setFallo(true);
        setResumen(null);
      });
    return () => {
      vivo = false;
    };
  }, [id]);

  const historias = useMemo(
    () => (resumen ? construir(resumen, nombres) : []),
    [resumen, nombres],
  );
  const total = historias.length;

  // Avance automático
  useEffect(() => {
    if (!total || pausa || i >= total - 1) return;
    const t = setTimeout(
      () => setI((x) => Math.min(x + 1, total - 1)),
      DURACION,
    );
    return () => clearTimeout(t);
  }, [i, pausa, total]);

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <span className="text-5xl">🎁</span>
          <h1 className="font-medium">
            Entra con tu cuenta para ver tu resumen de temporada.
          </h1>
          <BotonEnlace href="/login?siguiente=/resumen">
            Entrar o crear cuenta
          </BotonEnlace>
        </div>
      </main>
    );
  }

  if (resumen === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
        <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center">
          <span className="text-5xl">{fallo ? "📡" : "⏳"}</span>
          <h1 className="font-medium">
            {fallo
              ? "No se ha podido cargar tu resumen. Revisa la conexión y vuelve a entrar."
              : "Tu resumen de temporada saldrá cuando se juegue la última jornada de LaLiga."}
          </h1>
          <Link href="/" className="toque text-sm font-bold text-acento">
            Volver al inicio
          </Link>
        </div>
      </main>
    );
  }

  const h = historias[i];
  const mover = (d: number) =>
    setI((x) => Math.max(0, Math.min(total - 1, x + d)));
  const tocar = (d: number) => {
    if (largo.current) largo.current = false;
    else mover(d);
  };

  return (
    <main
      className="fixed inset-0 z-[75] flex flex-col overflow-hidden text-white select-none"
      style={{ background: h?.fondo ?? "#0b0b0b" }}
    >
      {/* Barras de progreso */}
      <div className="relative z-10 flex gap-1 px-3 pt-[max(env(safe-area-inset-top),12px)]">
        {historias.map((_, n) => (
          <div
            key={n}
            className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
          >
            <div
              key={n === i ? `a${i}` : n}
              className="h-full bg-white"
              style={
                n < i
                  ? { width: "100%" }
                  : n === i
                    ? {
                        width: "100%",
                        animation:
                          i < total - 1
                            ? `progreso-resumen ${DURACION}ms linear forwards`
                            : undefined,
                        animationPlayState: pausa ? "paused" : "running",
                      }
                    : { width: 0 }
              }
            />
          </div>
        ))}
      </div>
      <div className="relative z-10 flex items-center justify-between px-4 pt-3">
        <p className="text-xs font-black tracking-widest uppercase opacity-80">
          PÍSALO · {resumen?.temporada ?? ""}
        </p>
        <button
          type="button"
          aria-label="Cerrar"
          onClick={() => router.push("/")}
          className="grid h-9 w-9 place-items-center rounded-full bg-black/25 text-lg font-bold"
        >
          ✕
        </button>
      </div>

      {/* Zonas para tocar: izquierda vuelve, derecha avanza */}
      <div
        className="absolute inset-0 flex"
        onPointerDown={() => {
          pulsado.current = Date.now();
          setPausa(true);
        }}
        onPointerUp={() => {
          largo.current = Date.now() - pulsado.current > 350;
          setPausa(false);
        }}
        onPointerLeave={() => setPausa(false)}
      >
        <button
          type="button"
          aria-label="Anterior"
          className="h-full w-1/3"
          onClick={() => tocar(-1)}
        />
        <button
          type="button"
          aria-label="Siguiente"
          className="h-full w-2/3"
          onClick={() => tocar(1)}
        />
      </div>

      <div
        key={i}
        className="animar-resumen pointer-events-none relative flex flex-1 flex-col justify-center px-7 pb-16"
      >
        {h ? (
          h.contenido
        ) : (
          <div className="mx-auto h-40 w-40 animate-pulse rounded-full bg-white/10" />
        )}
      </div>

      {i === total - 1 && total > 0 && (
        <div className="relative z-10 flex justify-center gap-3 px-6 pb-[max(env(safe-area-inset-bottom),24px)]">
          <button
            type="button"
            onClick={() => setI(0)}
            className="rounded-full bg-white/20 px-5 py-3 text-sm font-bold"
          >
            Ver otra vez
          </button>
          <Link
            href="/"
            className="rounded-full bg-white px-5 py-3 text-sm font-black text-sevilla"
          >
            Cerrar
          </Link>
        </div>
      )}
    </main>
  );
}

// ---------- Las pantallas ----------

const FONDOS = {
  rojo: "radial-gradient(120% 80% at 20% 0%, #ff3b47 0%, #d70f1d 45%, #5c050c 100%)",
  noche:
    "radial-gradient(120% 80% at 80% 0%, #3a3a3a 0%, #141414 55%, #050505 100%)",
  oro: "radial-gradient(120% 80% at 20% 0%, #ffd34d 0%, #f59e0b 45%, #9a3412 100%)",
  verde:
    "radial-gradient(120% 80% at 80% 0%, #34d399 0%, #059669 50%, #064e3b 100%)",
  morado:
    "radial-gradient(120% 80% at 20% 0%, #c084fc 0%, #7c3aed 50%, #2e1065 100%)",
  azul: "radial-gradient(120% 80% at 80% 0%, #60a5fa 0%, #2563eb 50%, #172554 100%)",
  gris: "radial-gradient(120% 80% at 20% 0%, #737373 0%, #3f3f46 50%, #111 100%)",
};

const Pre = ({ children }: { children: ReactNode }) => (
  <p className="text-lg font-bold opacity-90">{children}</p>
);
const Grande = ({ children }: { children: ReactNode }) => (
  <p className="my-2 text-7xl leading-none font-black tracking-tight tabular-nums">
    {children}
  </p>
);
const Dato = ({ children }: { children: ReactNode }) => (
  <p className="mt-2 text-base leading-snug font-semibold opacity-95">
    {children}
  </p>
);
const plural = (n: number, uno: string, varios: string) =>
  `${n.toLocaleString("es-ES")} ${n === 1 ? uno : varios}`;
const marcador = (m: {
  goles_sevilla: number;
  goles_rival: number;
  es_local: boolean;
}) =>
  m.es_local
    ? `${m.goles_sevilla}-${m.goles_rival}`
    : `${m.goles_rival}-${m.goles_sevilla}`;

function Foto({ src, alt }: { src: string | null; alt: string }) {
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className="mb-4 h-40 w-32 rounded-3xl bg-white/15 object-cover object-top shadow-2xl"
    />
  );
}

function ListaBoleto({
  b,
  nombres,
  casi = false,
}: {
  b: NonNullable<Resumen["boleto"]>;
  nombres: Map<string, string>;
  casi?: boolean;
}) {
  const rival = nombreCorto(b.rival);
  return (
    <ul className="mt-4 flex flex-col gap-1.5">
      {b.selecciones.map((s, n) => {
        const a = b.aciertos?.[n];
        const fallo = a === false;
        return (
          <li
            key={n}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${
              casi && fallo ? "bg-black/40 ring-2 ring-white" : "bg-black/20"
            }`}
          >
            <span className="w-4 text-center">
              {a === true ? "✓" : fallo ? "✕" : "–"}
            </span>
            <span className={a === null ? "line-through opacity-60" : ""}>
              {s.mercado === "exacto"
                ? `Resultado ${s.opcion}`
                : textoSeleccion(s, rival, nombres)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function construir(r: Resumen, nombres: Map<string, string>): Historia[] {
  const hs: Historia[] = [];
  const p = r.porra;
  const nombre = r.nombre?.split(" ")[0] ?? "";

  hs.push({
    fondo: FONDOS.rojo,
    contenido: (
      <>
        <p className="text-6xl">🎁</p>
        <p className="mt-6 text-lg font-bold opacity-90">
          {nombre ? `${nombre}, esta` : "Esta"} ha sido
        </p>
        <p className="mt-1 text-5xl leading-[0.95] font-black tracking-tight">
          tu temporada {r.temporada.replace("/", "-")}
        </p>
        <Dato>Partido a partido, porra a porra. Vamos a verla.</Dato>
      </>
    ),
  });

  hs.push({
    fondo: FONDOS.noche,
    contenido: (
      <>
        <Pre>En la porra sumaste</Pre>
        <Grande>{p.puntos.toLocaleString("es-ES")}</Grande>
        <p className="text-2xl font-black">puntos</p>
        <Dato>
          Jugaste {p.jugadas} de {plural(p.posibles, "partido", "partidos")}
          {p.exactos > 0 && (
            <>
              {" "}
              y clavaste{" "}
              {plural(p.exactos, "resultado exacto", "resultados exactos")} 🎯
            </>
          )}
          .
        </Dato>
        {p.racha >= 2 && (
          <Dato>Tu mejor racha: {p.racha} partidos seguidos puntuando 🔥</Dato>
        )}
        {p.mejor && (
          <Dato>
            Tu mejor día: {nombreCorto(p.mejor.rival)} ({marcador(p.mejor)}), +
            {p.mejor.puntos}.
          </Dato>
        )}
      </>
    ),
  });

  if (r.liga && r.liga.miembros >= 2) {
    const l = r.liga;
    const rv = l.rival;
    hs.push({
      fondo: l.puesto === 1 ? FONDOS.oro : FONDOS.azul,
      contenido: (
        <>
          <Pre>En {l.nombre} acabaste</Pre>
          <Grande>{l.puesto}º</Grande>
          <p className="text-2xl font-black">de {l.miembros}</p>
          {rv && (
            <Dato>
              {rv.diferencia > 0
                ? `Te quedaste a ${plural(rv.diferencia, "punto", "puntos")} de ${rv.nombre}.`
                : rv.diferencia < 0
                  ? `Le sacaste ${plural(-rv.diferencia, "punto", "puntos")} a ${rv.nombre}.`
                  : `Empatado a puntos con ${rv.nombre}.`}
            </Dato>
          )}
          {l.rondas_ganadas > 0 && (
            <Dato>
              Ganaste {plural(l.rondas_ganadas, "ronda", "rondas")} 🏆
            </Dato>
          )}
        </>
      ),
    });
  }

  if (r.boleto) {
    const b = r.boleto;
    hs.push({
      fondo: FONDOS.verde,
      contenido: (
        <>
          <Pre>Tu mejor boleto, contra {nombreCorto(b.rival)}</Pre>
          <Grande>×{textoCuota(b.cuota)}</Grande>
          <Dato>
            {b.apuesta} puntos que se convirtieron en <b>{b.ganado}</b>.
          </Dato>
          <ListaBoleto b={b} nombres={nombres} />
        </>
      ),
    });
  }

  if (r.casi) {
    const b = r.casi;
    hs.push({
      fondo: FONDOS.gris,
      contenido: (
        <>
          <Pre>Y la que se te escapó por una…</Pre>
          <Grande>×{textoCuota(b.cuota)}</Grande>
          <Dato>
            Contra {nombreCorto(b.rival)}. Todo salió menos una. Duele.
          </Dato>
          <ListaBoleto b={b} nombres={nombres} casi />
        </>
      ),
    });
  }

  if (r.fetiche && r.fetiche.veces >= 2) {
    const f = r.fetiche;
    hs.push({
      fondo: FONDOS.rojo,
      contenido: (
        <>
          <Pre>Tu jugador fetiche</Pre>
          <Foto src={f.foto} alt={f.nombre} />
          <p className="text-4xl leading-tight font-black">{f.nombre}</p>
          <Dato>
            Lo elegiste como goleador {plural(f.veces, "vez", "veces")}
            {f.marco > 0
              ? ` y te respondió en ${f.marco}.`
              : "… y no marcó ninguna. Fe ciega."}
          </Dato>
        </>
      ),
    });
  }

  if (r.mvp) {
    const m = r.mvp;
    hs.push({
      fondo: FONDOS.morado,
      contenido: (
        <>
          <Pre>Votaste al MVP</Pre>
          <Grande>{m.votos}</Grande>
          <p className="text-2xl font-black">
            {m.votos === 1 ? "vez" : "veces"}
          </p>
          <Dato>
            Coincidiste con la mayoría en {m.coincidencias}
            {m.coincidencias / m.votos >= 0.7
              ? ". Buen ojo 🔎"
              : m.coincidencias / m.votos <= 0.3
                ? ". Tú a tu aire."
                : "."}
          </Dato>
          {m.favorito && m.favorito.veces >= 2 && (
            <Dato>
              Tu favorito: {m.favorito.nombre} (
              {plural(m.favorito.veces, "voto", "votos")}).
            </Dato>
          )}
        </>
      ),
    });
  }

  const bi = r.bilardines;
  if (bi.ganados > 0 || bi.tiradas > 0) {
    const c = bi.mejor_carta;
    const pct = bi.album_total
      ? Math.round((bi.album / bi.album_total) * 100)
      : 0;
    hs.push({
      fondo: FONDOS.oro,
      contenido: (
        <>
          <Pre>Ganaste</Pre>
          <Grande>{bi.ganados.toLocaleString("es-ES")}</Grande>
          <p className="text-2xl font-black">Bilardines 🪙</p>
          <Dato>
            Tiraste {plural(bi.tiradas, "vez", "veces")} del gachapón y tienes
            el {pct}% del álbum ({bi.album} de {bi.album_total}).
          </Dato>
          {c && (
            <div className="mt-5 flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imagenCarta(c.id)}
                alt={c.nombre}
                className="h-[126px] w-[90px] rounded-xl object-cover shadow-2xl"
                style={{
                  boxShadow: `0 0 28px ${RAREZAS[c.rareza]?.brillo ?? "transparent"}`,
                }}
              />
              <div>
                <p className="text-xs font-black tracking-widest uppercase opacity-80">
                  Tu mejor carta
                </p>
                <p className="text-xl leading-tight font-black">{c.nombre}</p>
                <p className="text-sm font-bold">
                  {RAREZAS[c.rareza]?.nombre ?? c.rareza}
                </p>
              </div>
            </div>
          )}
        </>
      ),
    });
  }

  const s = r.sevilla;
  hs.push({
    fondo: FONDOS.rojo,
    contenido: (
      <>
        <Pre>Y el Sevilla…</Pre>
        {s.puesto ? (
          <>
            <Grande>{s.puesto}º</Grande>
            <p className="text-2xl font-black">en LaLiga</p>
          </>
        ) : null}
        <Dato>
          {s.ganados} victorias, {s.empatados} empates y {s.perdidos} derrotas
          en toda la temporada.
        </Dato>
        {s.goleador && (
          <Dato>
            Máximo goleador: {s.goleador.nombre}, con{" "}
            {plural(s.goleador.goles, "gol", "goles")} ⚽
          </Dato>
        )}
        {s.mejor_partido && (
          <Dato>
            El partido del año:{" "}
            {s.mejor_partido.es_local
              ? "Sevilla"
              : nombreCorto(s.mejor_partido.rival)}{" "}
            {marcador(s.mejor_partido)}{" "}
            {s.mejor_partido.es_local
              ? nombreCorto(s.mejor_partido.rival)
              : "Sevilla"}
            .
          </Dato>
        )}
      </>
    ),
  });

  const t = tituloDe(r);
  hs.push({
    fondo: FONDOS.noche,
    contenido: (
      <div className="flex flex-col items-center text-center">
        <Pre>Esta temporada has sido</Pre>
        <p className="mt-6 text-8xl">{t.emoji}</p>
        <p className="mt-4 text-5xl leading-[0.95] font-black tracking-tight text-[#ff3b47]">
          {t.nombre}
        </p>
        <Dato>{t.texto}</Dato>
        <p className="mt-8 text-sm font-bold opacity-70">
          ¡Nos vemos la próxima temporada! ⚪🔴
        </p>
      </div>
    ),
  });

  return hs;
}
