"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import PresentacionBilardin from "@/components/PresentacionBilardin";
import Avatar from "@/components/ui/Avatar";
import Moneda from "@/components/ui/Moneda";
import { useSaldo } from "@/lib/bilardines";
import { useUsuario } from "@/lib/useUsuario";

const muelle = { type: "spring", stiffness: 500, damping: 38 } as const;

// Iconos de la barra inferior (trazo de 1.8 px, estilo iOS)
const ICONOS = {
  inicio: (
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
  ),
  plantilla: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M17 14.5c2.2 0 3.9 1.4 4.5 4" />
    </>
  ),
  porra: (
    <>
      <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
      <path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8 21h8M9 17h6v4H9z" />
    </>
  ),
  cartas: (
    <>
      <rect
        x="8.5"
        y="3"
        width="11"
        height="15.5"
        rx="2"
        transform="rotate(10 14 10.75)"
      />
      <rect x="4" y="5.5" width="11" height="15.5" rx="2" />
      <path d="m9.5 10.5.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" />
    </>
  ),
  noticias: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M7 9h10M7 13h10M7 17h6" />
    </>
  ),
};

const ENLACES = [
  { href: "/", texto: "Inicio", icono: ICONOS.inicio },
  { href: "/porra", texto: "Porra", icono: ICONOS.porra },
  { href: "/cartas", texto: "Cartas", icono: ICONOS.cartas },
  { href: "/noticias", texto: "Noticias", icono: ICONOS.noticias },
];

// Acceso a la plantilla, arriba junto a la moneda (a la vista en todas las pantallas)
function BotonPlantilla({ activo }: { activo: boolean }) {
  return (
    <Link
      href="/plantilla"
      aria-label="Plantilla"
      className={`flex size-9 items-center justify-center rounded-full transition-transform active:scale-95 ${
        activo ? "bg-sevilla text-white shadow-lg shadow-sevilla/30" : "bg-superficie-2 text-texto-2"
      }`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M17 14.5c2.2 0 3.9 1.4 4.5 4" />
      </svg>
    </Link>
  );
}

function Sesion() {
  const usuario = useUsuario();
  const pathname = usePathname();
  const saldo = useSaldo(!!usuario);
  const [presentar, setPresentar] = useState(false);

  // La primera vez que tiene Bilardines, se le presenta la moneda
  const claveVisto = usuario ? `bilardin-visto:${usuario.id}` : null;
  useEffect(() => {
    if (!claveVisto || !saldo || localStorage.getItem(claveVisto)) return;
    const t = setTimeout(() => setPresentar(true), 800);
    return () => clearTimeout(t);
  }, [claveVisto, saldo]);

  // Mientras se comprueba la sesión reservamos el hueco para que nada salte
  if (usuario === undefined) return <span className="size-9" />;

  if (usuario === null) {
    return (
      <Link
        href="/login"
        className="rounded-full bg-sevilla px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sevilla/30 transition-transform active:scale-95"
      >
        Entrar
      </Link>
    );
  }

  const nombre =
    (usuario.user_metadata?.nombre as string | undefined) ||
    usuario.email?.split("@")[0] ||
    "?";

  // La moneda lleva al monedero; el icono, al perfil (datos, avisos y cerrar sesión)
  return (
    <div className="flex items-center gap-2">
      <PresentacionBilardin
        abierta={presentar}
        saldo={saldo ?? 0}
        onCerrar={() => {
          if (claveVisto) localStorage.setItem(claveVisto, "1");
          setPresentar(false);
        }}
      />
      <Link
        href="/monedero"
        data-tutorial="monedas"
        aria-label={`Tienes ${saldo ?? 0} Bilardines`}
        className={`flex h-9 items-center gap-1.5 rounded-full bg-superficie-2 pr-3 pl-1 text-sm font-bold tabular-nums transition-transform active:scale-95 ${
          pathname === "/monedero" ? "ring-2 ring-amber-400" : ""
        }`}
      >
        <Moneda tamano={28} />
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={saldo ?? "cargando"}
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={muelle}
          >
            {saldo ?? "·"}
          </motion.span>
        </AnimatePresence>
      </Link>
      <Link
        href="/perfil"
        data-tutorial="perfil"
        aria-label="Tu perfil"
        className={`rounded-full transition-transform active:scale-90 ${
          pathname === "/perfil"
            ? "ring-2 ring-sevilla ring-offset-2 ring-offset-fondo"
            : ""
        }`}
      >
        <Avatar nombre={nombre} foto={usuario.user_metadata?.foto as string | undefined} tamano={36} />
      </Link>
    </div>
  );
}

// Botón central dorado que lleva a la sala del gachapón
function BotonGachapon({ activo }: { activo: boolean }) {
  return (
    <li className="relative flex w-16 shrink-0 justify-center self-stretch">
      <Link
        href="/gachapon"
        aria-label="Gachapón"
        aria-current={activo ? "page" : undefined}
        className="absolute inset-x-0 -top-8 bottom-0 flex flex-col items-center justify-between pb-2 active:scale-90"
      >
        <span className="relative flex size-[62px] items-center justify-center">
          {/* Resplandor que late (se anima la opacidad, que el móvil mueve sin repintar) */}
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full bg-amber-400/60 blur-md"
            animate={{ opacity: [0.15, 0.7, 0.15] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icono-gachapon.webp"
            alt=""
            width={62}
            height={62}
            className="relative size-[62px] drop-shadow-[0_4px_10px_rgba(0,0,0,.5)]"
            draggable={false}
          />
        </span>
        <span
          className={`text-[10px] font-semibold ${activo ? "text-amber-400" : "text-texto-3"}`}
        >
          Gachapón
        </span>
      </Link>
    </li>
  );
}

function BarraInferior() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),12px)]"
    >
      <ul data-tutorial="barra" className="cristal flex w-full max-w-md items-center justify-between rounded-full p-1.5 shadow-2xl shadow-black/20">
        {ENLACES.flatMap((e, i) => {
          // Las ligas y las invitaciones forman parte de la sección de la porra
          // (la plantilla tiene su propio botón arriba)
          const ruta = /^\/(ligas|unirse)/.test(pathname) ? "/porra" : pathname;
          const activo =
            e.href === "/" ? ruta === "/" : ruta.startsWith(e.href);
          const centro =
            i === 2
              ? [
                  <BotonGachapon
                    key="gachapon"
                    activo={pathname.startsWith("/gachapon")}
                  />,
                ]
              : [];
          return [
            ...centro,
            <li key={e.href} className="flex-1">
              <Link
                href={e.href}
                aria-current={activo ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-semibold transition-colors active:scale-95 ${
                  activo ? "text-white" : "text-texto-3"
                }`}
              >
                {activo && (
                  <motion.span
                    layoutId="pestana-activa"
                    transition={muelle}
                    className="absolute inset-0 rounded-full bg-gradient-to-b from-sevilla to-sevilla-oscuro shadow-lg shadow-sevilla/40"
                  />
                )}
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="relative size-[22px]"
                  aria-hidden
                >
                  {e.icono}
                </svg>
                <span className="relative">{e.texto}</span>
              </Link>
            </li>,
          ];
        })}
      </ul>
    </nav>
  );
}

// Descarga la sala 3D del gachapón en segundo plano cuando el móvil está
// libre, para que al entrar ya esté lista (salvo con ahorro de datos o 2G)
function precargarGachapon() {
  const red = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (red?.saveData || /2g/.test(red?.effectiveType ?? "")) return;
  const cargar = () => void import("@/components/gachapon/Escena").catch(() => {});
  if ("requestIdleCallback" in window) window.requestIdleCallback(cargar, { timeout: 6000 });
  else setTimeout(cargar, 3000);
}

export default function Navegacion() {
  const pathname = usePathname();
  useEffect(() => {
    precargarGachapon();
  }, []);
  // La sala del gachapón va a pantalla completa, sin barras
  if (pathname.startsWith("/gachapon")) return null;

  return (
    <>
      <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
        <div className="cristal relative mx-auto flex max-w-2xl items-center justify-between border-x-0 border-t-0 px-4 py-2 sm:mt-2 sm:rounded-full sm:border">
          {/* Brillo rojo detrás del nombre */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
            <div className="absolute top-1/2 -left-10 size-40 -translate-y-1/2 rounded-full bg-sevilla/20 blur-2xl dark:bg-sevilla/35" />
          </div>
          <Link href="/" className="relative flex items-center gap-2.5 active:scale-95">
            <Image
              src="/icons/icon-192.png"
              alt=""
              width={42}
              height={42}
              className="rounded-[11px] shadow-lg shadow-black/30"
              priority
            />
            <span className="relative">
              <span className="block bg-gradient-to-b from-[#ef1b2a] to-sevilla-oscuro bg-clip-text pr-1 text-2xl leading-none font-black tracking-tight text-transparent italic dark:from-white dark:via-white dark:to-[#ff9aa2]">
                PÍSALO
              </span>
              <span
                aria-hidden
                className="absolute -bottom-1.5 left-0 h-[3px] w-full -skew-x-[30deg] bg-gradient-to-r from-sevilla to-transparent"
              />
            </span>
          </Link>
          <div className="relative flex items-center gap-2">
            <BotonPlantilla activo={pathname.startsWith("/plantilla")} />
            <Sesion />
          </div>
        </div>
      </header>
      <BarraInferior />
    </>
  );
}
