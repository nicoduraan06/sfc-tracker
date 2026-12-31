"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { APP_ANDROID, ENLACE_ACTUALIZAR, seActualizaSola, type Sitio } from "@/lib/instalar";
import { versionApp } from "@/lib/onesignal";

// Guía para instalar a mano, con los mismos iconos y botones que se ven en el
// móvil. Va arriba y deja libre la parte de abajo: el menú de Safari sale ahí y
// así se siguen leyendo los pasos mientras se usa.

const trazo = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: "size-5 shrink-0",
  "aria-hidden": true,
};

const Compartir = () => (
  <svg {...trazo}>
    <path d="M12 15V3.5M8 7l4-4 4 4M7.5 10.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-1.5" />
  </svg>
);
const Pagina = () => (
  <svg {...trazo}>
    <path d="M4 7h16M4 12h16M4 17h10" />
  </svg>
);
const Puntos = ({ vertical = false }: { vertical?: boolean }) => (
  <svg {...trazo} fill="currentColor" stroke="none">
    {[5, 12, 19].map((n) => (
      <circle key={n} cx={vertical ? 12 : n} cy={vertical ? n : 12} r="1.9" />
    ))}
  </svg>
);
const Anadir = () => (
  <svg {...trazo}>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8.5v7M8.5 12h7" />
  </svg>
);

// Botón redondo como los de la barra de Safari
const Redondo = ({ children }: { children: React.ReactNode }) => (
  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-superficie-3">{children}</span>
);

// Fila como las del menú del móvil
const Fila = ({ icono, children }: { icono: React.ReactNode; children: React.ReactNode }) => (
  <span className="mt-2 flex items-center gap-3 rounded-xl bg-superficie-3 px-3.5 py-2.5 font-semibold">
    {icono}
    {children}
  </span>
);

function Paso({ n, titulo, children }: { n: number; titulo: React.ReactNode; children?: React.ReactNode }) {
  return (
    <motion.li
      className="flex gap-3"
      initial={{ opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.15 + n * 0.12 }}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sevilla text-sm font-black text-white">
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="font-semibold">{titulo}</p>
        {children}
      </div>
    </motion.li>
  );
}

const Nota = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-1.5 text-xs leading-snug text-texto-3">{children}</p>
);

function PasosApple({ sitio }: { sitio: Sitio }) {
  const safari = sitio === "iphone-safari";
  return (
    <ol className="flex flex-col gap-4">
      {safari ? (
        <>
          <Paso n={1} titulo="En la barra de abajo, toca el que te salga:">
            <span className="mt-2 flex items-center gap-2 text-xs text-texto-3">
              <Redondo>
                <Pagina />
              </Redondo>
              o
              <Redondo>
                <Puntos />
              </Redondo>
              o
              <Redondo>
                <Compartir />
              </Redondo>
            </span>
          </Paso>
          <Paso n={2} titulo="Toca Compartir">
            <Fila icono={<Compartir />}>Compartir</Fila>
            <Nota>Si en el paso 1 ya has tocado la flecha, sáltate este.</Nota>
          </Paso>
        </>
      ) : (
        <Paso n={1} titulo="Arriba, junto a la dirección, toca Compartir">
          <Fila icono={<Compartir />}>Compartir</Fila>
        </Paso>
      )}
      <Paso n={safari ? 3 : 2} titulo="Baja y elige">
        <Fila icono={<Anadir />}>Añadir a pantalla de inicio</Fila>
        <Nota>
          ¿No sale? Toca <strong>Ver más</strong> y sigue bajando.
        </Nota>
      </Paso>
      <Paso
        n={safari ? 4 : 3}
        titulo={
          <span className="flex items-center justify-between gap-2">
            Arriba a la derecha, toca
            <span className="rounded-full bg-[#3d8bff] px-4 py-1.5 font-semibold text-white">Añadir</span>
          </span>
        }
      >
        <span className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-superficie-3 px-3.5 py-2 font-semibold">
          Abrir como app web
          <span aria-hidden className="flex h-6 w-11 shrink-0 items-center justify-end rounded-full bg-[#34c759] p-0.5">
            <span className="h-5 w-6 rounded-full bg-white" />
          </span>
        </span>
        <Nota>Si te sale esto, déjalo en verde.</Nota>
      </Paso>
    </ol>
  );
}

function PasosAndroid() {
  return (
    <ol className="flex flex-col gap-4">
      <Paso n={1} titulo="Abre el menú del navegador">
        <span className="mt-2 flex items-center gap-2 text-xs text-texto-3">
          <Redondo>
            <Puntos vertical />
          </Redondo>
          arriba a la derecha (en Samsung, las tres rayas de abajo)
        </span>
      </Paso>
      <Paso n={2} titulo="Elige una de estas">
        <Fila icono={<Anadir />}>Instalar aplicación</Fila>
        <Fila icono={<Anadir />}>Añadir a pantalla de inicio</Fila>
      </Paso>
    </ol>
  );
}

const BOTON_APP =
  "mb-5 block w-full rounded-full bg-sevilla py-3.5 text-center text-base font-bold text-white transition-transform active:scale-95";

// La primera vez se descarga y se instala a mano: Android no deja hacerlo sola
function PasosAppAndroid({ actualizar }: { actualizar: boolean }) {
  // Los pasos salen al tocar Descargar: el mensaje de Chrome dura unos segundos
  const [descargada, setDescargada] = useState(false);
  if (actualizar && seActualizaSola())
    return (
      <>
        <a href={ENLACE_ACTUALIZAR} className={BOTON_APP}>
          Actualizar ahora
        </a>
        <ol className="flex flex-col gap-4">
          <Paso n={1} titulo="Toca Actualizar en la ventana que sale">
            <Nota>La primera vez, el móvil te pedirá permiso: actívalo y vuelve atrás.</Nota>
          </Paso>
          <Paso n={2} titulo="Cuando termine, toca Abrir" />
        </ol>
        <Nota>
          ¿No se abre nada?{" "}
          <a href={APP_ANDROID.url} className="font-semibold underline">
            Descárgala a mano
          </a>
        </Nota>
      </>
    );
  if (!descargada)
    return (
      <>
        <a href={APP_ANDROID.url} onClick={() => setDescargada(true)} className={BOTON_APP}>
          {actualizar ? "Descargar la versión nueva" : "Descargar PÍSALO"}
        </a>
        <p className="-mt-2 text-center text-xs text-texto-3">Después te decimos qué tocar</p>
      </>
    );
  return (
    <>
      <ol className="flex flex-col gap-4">
        <Paso n={1} titulo="Cuando termine de descargarse, toca Abrir">
          <span className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-superficie-3 px-3.5 py-2.5 font-semibold">
            PISALO.apk
            <span className="text-[#3d8bff]">Abrir</span>
          </span>
          <div className="mt-2 rounded-xl p-3 ring-1 ring-borde">
            <p className="font-semibold">¿Ya no sale el mensaje?</p>
            <p className="mt-1 text-xs leading-snug text-texto-2">
              Baja las notificaciones del móvil y toca <strong>PISALO.apk</strong>.
            </p>
            <p className="mt-1 text-xs leading-snug text-texto-2">
              O en el menú <strong>⋮</strong> de Chrome, entra en <strong>Descargas</strong> y tócala ahí.
            </p>
          </div>
        </Paso>
        <Paso n={2} titulo="Si te pide permiso, actívalo y vuelve atrás">
          <Nota>Es normal: sale porque la app no viene de Play Store.</Nota>
        </Paso>
        <Paso n={3} titulo={actualizar ? "Toca Actualizar" : "Toca Instalar"}>
          <Nota>
            Si Play Protect quiere analizarla, dale a <strong>Analizar app</strong>.
          </Nota>
        </Paso>
        {!actualizar && <Paso n={4} titulo="Ábrela y permite los avisos" />}
      </ol>
      <p className="mt-4 text-center text-xs text-texto-3">
        ¿No se ha descargado?{" "}
        <a href={APP_ANDROID.url} className="font-semibold underline">
          Descargar otra vez
        </a>
      </p>
    </>
  );
}

function FueraDeAqui() {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiado(true);
    } catch {
      // sin permiso para copiar: la dirección está escrita debajo
    }
  }
  return (
    <div>
      <p className="text-texto-2">
        Estás dentro de otra app y desde aquí no se puede instalar. Copia el enlace y ábrelo en el navegador de tu
        móvil (Safari en iPhone, Chrome en Android).
      </p>
      <button
        type="button"
        onClick={copiar}
        className="mt-4 w-full rounded-full bg-sevilla py-3 font-bold text-white transition-transform active:scale-95"
      >
        {copiado ? "Copiado ✓" : "Copiar enlace"}
      </button>
      <p className="mt-2 text-center text-xs text-texto-3 select-text">{window.location.host}</p>
    </div>
  );
}

export default function GuiaInstalar({
  sitio,
  conBoton,
  onInstalar,
  onCerrar,
}: {
  sitio: Sitio;
  conBoton: boolean; // el navegador ya deja instalarla con un botón (Android)
  onInstalar: () => void;
  onCerrar: () => void;
}) {
  const actualizar = sitio === "app-android" && versionApp() > 0;
  const deApple = sitio === "iphone-safari" || sitio === "iphone-otro" || sitio === "ipad";
  return (
    <motion.div
      className="fixed inset-0 z-[85] flex flex-col items-center bg-black/75 px-4 pt-[max(env(safe-area-inset-top),14px)] backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onCerrar}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={actualizar ? "Actualizar PÍSALO" : "Instalar PÍSALO"}
        className="max-h-[calc(100%-5rem)] w-full max-w-md overflow-y-auto rounded-[1.8rem] bg-superficie p-5 text-sm text-texto shadow-2xl ring-1 ring-borde"
        initial={{ y: -40, scale: 0.96 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: -30 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/apple-touch-icon.png" alt="" className="size-12 rounded-xl" />
          <div className="flex-1">
            <h2 className="text-lg leading-tight font-black">{actualizar ? "Actualiza PÍSALO" : "Instala PÍSALO"}</h2>
            <p className="text-xs text-texto-3">
              {actualizar ? "Se instala encima, sin perder nada" : "Solo se hace una vez"}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="flex size-9 items-center justify-center rounded-full bg-superficie-2 text-texto-3"
          >
            ✕
          </button>
        </div>

        {conBoton && sitio !== "app-android" ? (
          <button
            type="button"
            onClick={onInstalar}
            className="w-full rounded-full bg-sevilla py-3.5 text-base font-bold text-white transition-transform active:scale-95"
          >
            Instalar ahora
          </button>
        ) : sitio === "app-android" ? (
          <PasosAppAndroid actualizar={actualizar} />
        ) : sitio === "dentro-de-app" ? (
          <FueraDeAqui />
        ) : deApple ? (
          <PasosApple sitio={sitio} />
        ) : (
          <PasosAndroid />
        )}

        {/* En el iPhone la app instalada no comparte la sesión con Safari */}
        {deApple && (
          <p className="mt-5 rounded-2xl bg-superficie-2 p-3 text-xs text-texto-2">
            Después entra siempre desde el icono nuevo. La primera vez tendrás que iniciar sesión otra vez.
          </p>
        )}
      </motion.div>

      {/* Señala la barra de Safari, que está justo debajo de la página */}
      {sitio === "iphone-safari" && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute bottom-3 flex flex-col items-center font-black text-white"
          animate={{ y: [0, 8, 0] }}
          transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
        >
          Empieza aquí abajo
          <svg {...trazo} strokeWidth={3} className="size-7">
            <path d="M12 4v15M5.5 13l6.5 6.5 6.5-6.5" />
          </svg>
        </motion.div>
      )}
    </motion.div>
  );
}
