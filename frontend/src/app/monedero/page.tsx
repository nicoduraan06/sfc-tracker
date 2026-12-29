"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Aparecer from "@/components/ui/Aparecer";
import { BotonEnlace } from "@/components/ui/Boton";
import Moneda from "@/components/ui/Moneda";
import Moneda3D from "@/components/ui/Moneda3D";
import PresentacionBilardin from "@/components/PresentacionBilardin";
import { getMovimientos, getSaldo, premioRonda, type Movimiento } from "@/lib/bilardines";
import { useUsuario } from "@/lib/useUsuario";
import { BILARDINES_PREMIO, CUOTA_PREMIO } from "@/lib/cuotas";

const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });

// Tamaños de liga que se enseñan en la tabla de premios
const TAMANOS: [number, number][] = [
  [2, 2],
  [3, 4],
  [5, 6],
  [7, 8],
  [10, 10],
  [15, 15],
];

const ICONO_TIPO: Record<string, string> = { ronda: "🏆", exacta: "🎯", cuota: "🎟️", porra_temporada: "👑", tirada: "🎰", repetida: "♻️", pagina: "📖", descanso: "☕", mision: "📋", regalo: "🎁" };

function rango(posicion: number, [a, b]: [number, number]) {
  const x = premioRonda(posicion, a);
  const y = premioRonda(posicion, b);
  if (!x && !y) return "—";
  return x === y ? `${x}` : `${x}–${y}`;
}

// Cifra que cuenta desde 0 hasta el saldo
function Contador({ valor }: { valor: number }) {
  const mv = useMotionValue(0);
  const texto = useTransform(mv, (v) => Math.round(v).toLocaleString("es-ES"));
  useEffect(() => {
    const c = animate(mv, valor, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [mv, valor]);
  return <motion.span>{texto}</motion.span>;
}

export default function MonederoPage() {
  const usuario = useUsuario();
  const [saldo, setSaldo] = useState<number | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[] | null>(null);
  const [error, setError] = useState(false);
  const [historia, setHistoria] = useState(false);

  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    Promise.all([getSaldo(), getMovimientos()])
      .then(([s, m]) => {
        if (!vivo) return;
        setSaldo(s);
        setMovimientos(m);
      })
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [usuario]);

  if (usuario === null) {
    return (
      <main className="mx-auto max-w-md px-4 pt-10">
        <div className="tarjeta flex flex-col items-center gap-4 p-8 text-center">
          <Moneda tamano={72} />
          <h1 className="font-medium">Entra con tu cuenta para ver tus Bilardines.</h1>
          <BotonEnlace href="/login?siguiente=/monedero">Entrar o crear cuenta</BotonEnlace>
        </div>
      </main>
    );
  }
  if (!usuario) return null;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6">
      <PresentacionBilardin abierta={historia} onCerrar={() => setHistoria(false)} />
      {/* Saldo */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 p-6 text-amber-950 shadow-2xl shadow-amber-600/30">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)" }}
        />
        <div className="relative flex flex-col items-center text-center">
          <Moneda3D real tamano={140} onToque={() => setHistoria(true)} />
          <p className="mt-4 text-6xl font-black tabular-nums tracking-tight">
            {saldo === null ? "·" : <Contador valor={saldo} />}
          </p>
          <h1 className="text-sm font-bold uppercase tracking-widest text-amber-950/80">Bilardines</h1>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              href="/gachapon"
              className="rounded-full bg-amber-950 px-4 py-2.5 text-sm font-bold text-amber-100 active:scale-95"
            >
              🎰 Gastarlos
            </Link>
            <button
              type="button"
              onClick={() => setHistoria(true)}
              className="rounded-full bg-amber-950/15 px-4 py-2.5 text-sm font-bold ring-1 ring-amber-950/20 active:scale-95"
            >
              📜 Conoce el Bilardín
            </button>
          </div>
        </div>
      </section>

      {/* Cómo se ganan */}
      <Aparecer>
        <section className="tarjeta p-5">
          <p className="etiqueta">Cómo se ganan</p>
          <ul className="mt-3 flex flex-col gap-3 text-sm">
            <li className="flex gap-3">
              <span className="text-2xl">🏆</span>
              <span>
                <b>Podio de tu liga.</b> Cada 5 partidos del Sevilla se cierra la ronda: los 3 primeros de
                cada liga cobran y todos vuelven a 0. Si quedas primero en dos ligas, cobras dos veces.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="text-2xl">🎟️</span>
              <span>
                <b>
                  +{BILARDINES_PREMIO} por ganar un boleto de cuota {CUOTA_PREMIO} o más.
                </b>{" "}
                Una vez por partido, estés en las ligas que estés.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="text-2xl">☕</span>
              <span>
                <b>Hasta 10 en El Descanso.</b> Los minijuegos y la trivia del descanso de cada partido.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="text-2xl">📖</span>
              <span>
                <b>De 200 a 1.000 por página del álbum.</b> Y las cartas repetidas te devuelven una parte.
              </span>
            </li>
          </ul>
          <p className="mt-4 text-xs font-semibold text-texto-3">Premio del podio según los jugadores de la liga</p>

          <div className="mt-2 overflow-hidden rounded-2xl bg-superficie-2">
            <table className="w-full text-center text-sm tabular-nums">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-texto-4">
                  <th className="py-2 pl-3 text-left font-semibold">Jugadores</th>
                  <th className="py-2 font-semibold">🥇</th>
                  <th className="py-2 font-semibold">🥈</th>
                  <th className="py-2 pr-3 font-semibold">🥉</th>
                </tr>
              </thead>
              <tbody>
                {TAMANOS.map(([a, b]) => (
                  <tr key={a} className="border-t border-borde-suave">
                    <td className="py-2 pl-3 text-left font-semibold">
                      {a === b ? (a === 15 ? "15 o más" : a) : `${a}–${b}`}
                    </td>
                    <td className="py-2 font-bold">{rango(1, [a, b])}</td>
                    <td className="py-2">{rango(2, [a, b])}</td>
                    <td className="py-2 pr-3">{rango(3, [a, b])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-texto-3">
            Solo cuentan los jugadores activos: los que hacen al menos 3 de las 5 porras de la ronda.
            Si hay empate, los empatados cobran todos el premio de ese puesto.
          </p>
        </section>
      </Aparecer>

      {/* Historial */}
      <Aparecer>
        <section className="tarjeta p-5">
          <p className="etiqueta">Historial</p>
          {error && <p className="mt-3 text-sm text-acento">No se ha podido cargar. Inténtalo en un rato.</p>}
          {movimientos && movimientos.length === 0 && (
            <p className="mt-3 text-sm text-texto-3">
              Aún no has ganado Bilardines. Haz tu porra y sube al podio de tu liga.
            </p>
          )}
          <ul className="mt-2 flex flex-col divide-y divide-borde-suave">
            {movimientos?.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-superficie-2 text-xl">
                  {ICONO_TIPO[m.tipo] ?? "🪙"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{m.descripcion}</span>
                  <span className="text-xs text-texto-4">{formatoFecha.format(new Date(m.creado_en))}</span>
                </span>
                <span
                  className={`flex items-center gap-1 font-black tabular-nums ${
                    m.cantidad > 0 ? "text-exito" : "text-texto-2"
                  }`}
                >
                  {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                  <Moneda tamano={18} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      </Aparecer>
    </main>
  );
}
