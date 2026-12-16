"use client";

import Tanda from "@/components/partido/Tanda";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Competicion from "@/components/Competicion";
import Escudo from "@/components/Escudo";
import { nombreCorto } from "@/lib/equipos";
import { useDirecto } from "@/lib/useDirecto";
import RelojDirecto from "@/components/partido/RelojDirecto";

export type Partido = {
  id: string;
  rival: string;
  rival_escudo?: string | null;
  fecha: string;
  competicion: string;
  es_local: boolean;
  estado: "programado" | "en_directo" | "finalizado";
  ronda?: string | null;
};

const dosDigitos = (n: number) => String(n).padStart(2, "0");

// Un dígito que, al cambiar, cae y deja paso al nuevo como un marcador
function Digito({ valor }: { valor: string }) {
  return (
    <span className="relative inline-flex h-[1.1em] w-[0.62em] justify-center overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={valor}
          initial={{ y: "-100%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "100%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="absolute"
        >
          {valor}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Equipo({ nombre, escudo }: { nombre: string; escudo?: string | null }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-3 text-center">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.15 }}
        className="flex size-20 items-center justify-center rounded-[1.6rem] bg-white shadow-xl shadow-black/25"
      >
        <Escudo equipo={nombre} url={escudo} tamano={52} />
      </motion.div>
      <span className="text-base leading-tight font-bold">{nombreCorto(nombre)}</span>
    </div>
  );
}

export default function ProximoPartido({ partido }: { partido: Partido }) {
  // Hasta que el componente está en el navegador no hay "ahora" (null): así el
  // servidor y el navegador pintan exactamente lo mismo al hidratar.
  const [ahora, setAhora] = useState<number | null>(null);

  useEffect(() => {
    const actualizar = () => setAhora(Date.now());
    const primero = setTimeout(actualizar, 0);
    const id = setInterval(actualizar, 1000);
    return () => {
      clearTimeout(primero);
      clearInterval(id);
    };
  }, []);

  const fecha = new Date(partido.fecha);
  const ms = ahora === null ? null : fecha.getTime() - ahora;
  const empezado = ms !== null && ms <= 0;
  // Desde 2 h antes se consulta ESPN para tener marcador y minuto al momento
  const directo = useDirecto(partido.fecha, ms !== null && ms < 2 * 3600 * 1000);
  const enDirecto =
    directo?.estado === "en_juego" ||
    directo?.estado === "descanso" ||
    directo?.estado === "pausa" ||
    directo?.estado === "penaltis" ||
    (!directo && partido.estado === "en_directo");
  const marcador =
    directo && directo.estado !== "previa" && directo.local.goles !== null
      ? `${directo.local.goles}-${directo.visitante.goles}`
      : null;
  const alineacionLista = (directo?.alineaciones.length ?? 0) > 0;

  // La API manda 00:00 UTC cuando la liga aún no ha fijado la hora
  const horaPorConfirmar =
    fecha.getUTCHours() === 0 && fecha.getUTCMinutes() === 0;

  const dia = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Madrid",
  }).format(fecha);

  const hora = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  }).format(fecha);

  const local = partido.es_local ? "Sevilla FC" : partido.rival;
  const visitante = partido.es_local ? partido.rival : "Sevilla FC";

  const segundos = ms === null ? null : Math.max(0, Math.floor(ms / 1000));
  const unidades = [
    { etiqueta: "días", valor: segundos === null ? null : Math.floor(segundos / 86400) },
    { etiqueta: "horas", valor: segundos === null ? null : Math.floor((segundos % 86400) / 3600) },
    { etiqueta: "min", valor: segundos === null ? null : Math.floor((segundos % 3600) / 60) },
    { etiqueta: "seg", valor: segundos === null ? null : segundos % 60 },
  ];

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-6 text-white shadow-2xl shadow-sevilla/30"
    >
      {/* Rayas diagonales muy suaves, guiño a la camiseta */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)",
        }}
      />
      {/* Destello de luz que cruza la tarjeta de vez en cuando */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-y-0 w-full bg-gradient-to-r from-transparent via-white/15 to-transparent"
          style={{ animation: "brillo 6s var(--ease-suave) infinite 1.5s" }}
        />
      </div>
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-white/10 blur-3xl" />

      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <Competicion competicion={partido.competicion} ronda={partido.ronda} />
          {enDirecto ? (
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-sevilla">
              <span
                className="size-2 rounded-full bg-sevilla"
                style={{ animation: "latido 1.2s ease-in-out infinite" }}
              />
              {directo?.estado === "descanso"
                ? "DESCANSO"
                : directo?.estado === "penaltis" || directo?.pausa === "penaltis"
                  ? "PENALTIS"
                  : directo?.estado === "pausa"
                    ? "PRÓRROGA"
                    : "EN DIRECTO"}
            </span>
          ) : (
            <span className="text-xs font-medium text-white/75">Próximo partido</span>
          )}
        </div>

        <div className="mt-6 flex items-start justify-between gap-2">
          <Equipo nombre={local} escudo={partido.es_local ? null : partido.rival_escudo} />
          <div className="flex flex-col items-center pt-5">
            {marcador ? (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={marcador}
                  initial={{ scale: 1.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 18 }}
                  className="text-4xl font-black tabular-nums"
                >
                  {marcador}
                </motion.span>
              </AnimatePresence>
            ) : (
              <span className="text-2xl font-black tabular-nums">
                {horaPorConfirmar ? "VS" : hora}
              </span>
            )}
            <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-white/70">
              {directo?.estado === "final" ? "Final" : partido.es_local ? "En casa" : "Fuera"}
            </span>
          </div>
          <Equipo nombre={visitante} escudo={partido.es_local ? partido.rival_escudo : null} />
        </div>

        {enDirecto && (
          <RelojDirecto
            reloj={directo?.reloj}
            minuto={directo?.minuto}
            descanso={directo?.estado === "descanso"}
            pausa={directo?.pausa}
            penaltis={directo?.estado === "penaltis"}
          />
        )}

        {directo?.tanda && <Tanda tanda={directo.tanda} local={local} visitante={visitante} />}

        <p className="mt-5 text-center text-sm font-medium text-white/85 first-letter:uppercase">
          {dia}
          {horaPorConfirmar && " · hora por confirmar"}
        </p>

        {!horaPorConfirmar && !empezado && (
          <div className="mt-5 grid grid-cols-4 gap-2">
            {unidades.map((u) => (
              <div
                key={u.etiqueta}
                className="rounded-2xl bg-black/20 py-3 text-center ring-1 ring-white/10 backdrop-blur-sm"
              >
                <p className="flex justify-center text-3xl font-black tabular-nums leading-none">
                  {u.valor === null ? (
                    "--"
                  ) : (
                    dosDigitos(u.valor)
                      .split("")
                      .map((d, i) => <Digito key={i} valor={d} />)
                  )}
                </p>
                <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/65">
                  {u.etiqueta}
                </p>
              </div>
            ))}
          </div>
        )}

        {empezado && !marcador && (
          <p className="mt-5 text-center text-lg font-bold">
            {enDirecto ? "¡Se está jugando!" : "Ya ha comenzado"}
          </p>
        )}

        {directo?.estado === "descanso" && (
          <Link
            href="/descanso"
            className="mt-5 flex items-center justify-center gap-2 rounded-full bg-gradient-to-b from-amber-200 to-amber-500 py-3.5 text-sm font-black text-amber-950 shadow-lg transition-transform active:scale-[0.97]"
          >
            ☕ El Descanso: juega y gana Bilardines
          </Link>
        )}

        <div className="mt-5 flex gap-2">
          {!empezado && partido.competicion !== "Amistoso" && (
            <Link
              href="/porra"
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-bold text-sevilla shadow-lg transition-transform active:scale-[0.97]"
            >
              Haz tu porra
              <span aria-hidden>→</span>
            </Link>
          )}
          <Link
            href={`/partido/${partido.id}`}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold shadow-lg transition-transform active:scale-[0.97] ${
              empezado ? "bg-white text-sevilla" : "bg-white/15 text-white ring-1 ring-white/25"
            }`}
          >
            {enDirecto ? "Ver en directo" : alineacionLista ? "Ver alineación" : "Ver partido"}
          </Link>
        </div>
      </div>
    </motion.section>
  );
}
