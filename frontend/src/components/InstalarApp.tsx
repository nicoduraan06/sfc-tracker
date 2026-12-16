"use client";

import { AnimatePresence } from "motion/react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import GuiaInstalar from "@/components/GuiaInstalar";
import {
  EVENTO_INSTALABLE,
  EVENTO_INSTALAR,
  avisoDeChrome,
  dondeEstoy,
  estaInstalada,
  gastarAviso,
  type Sitio,
} from "@/lib/instalar";

const CLAVE = "sfc-instalar-descartado";
// Aquí no se ofrece: la sala va a pantalla completa
const SIN_AVISO = ["/gachapon"];

// Tarjeta "Instala PÍSALO" con un solo botón: en Android instala de verdad y en
// el iPhone abre la guía. También atiende a los botones de otras pantallas.
export default function InstalarApp() {
  const ruta = usePathname();
  const [visible, setVisible] = useState(false);
  const [guia, setGuia] = useState<Sitio | null>(null);
  // Chrome tarda unos segundos en dejar instalarla con el botón
  const [conBoton, setConBoton] = useState(false);
  // Tras aceptar, Chrome la instala en segundo plano y puede tardar un rato
  const [instalando, setInstalando] = useState(false);

  const cerrar = useCallback(() => {
    try {
      localStorage.setItem(CLAVE, "1");
    } catch {
      /* sin almacenamiento disponible */
    }
    setVisible(false);
  }, []);

  const instalar = useCallback(async () => {
    const aviso = avisoDeChrome();
    if (!aviso) {
      setGuia(dondeEstoy());
      return;
    }
    gastarAviso();
    setConBoton(false);
    setGuia(null);
    await aviso.prompt();
    if ((await aviso.userChoice).outcome === "accepted") {
      cerrar();
      setInstalando(true);
      setTimeout(() => setInstalando(false), 12_000);
    }
  }, [cerrar]);

  useEffect(() => {
    if (estaInstalada()) return;

    let descartado = false;
    try {
      descartado = Boolean(localStorage.getItem(CLAVE));
    } catch {
      /* sin almacenamiento disponible: seguimos igualmente */
    }
    // En el ordenador solo se ofrece si el navegador deja instalarla con el botón
    const mirar = () => {
      setConBoton(avisoDeChrome() !== null);
      if (!descartado && (dondeEstoy() !== "ordenador" || avisoDeChrome())) setVisible(true);
    };
    const t = setTimeout(mirar, 0);
    const alInstalar = () => {
      cerrar();
      setGuia(null);
    };

    window.addEventListener(EVENTO_INSTALABLE, mirar);
    window.addEventListener(EVENTO_INSTALAR, instalar);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      clearTimeout(t);
      window.removeEventListener(EVENTO_INSTALABLE, mirar);
      window.removeEventListener(EVENTO_INSTALAR, instalar);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, [instalar, cerrar]);

  return (
    <>
      {visible && !SIN_AVISO.some((r) => ruta.startsWith(r)) && (
        <div className="mx-auto mt-4 w-full max-w-2xl px-4">
          <div className="tarjeta flex items-center gap-3 p-3.5">
            <Image src="/icons/icon-192.png" alt="" width={44} height={44} className="rounded-xl" />
            <div className="min-w-0 flex-1">
              <p className="leading-tight font-bold">Instala PÍSALO</p>
              <p className="text-xs text-texto-3">Con avisos de goles y alineación</p>
            </div>
            <button
              type="button"
              onClick={instalar}
              className="shrink-0 rounded-full bg-sevilla px-4 py-2 text-sm font-bold text-white transition-transform active:scale-95"
            >
              Instalar
            </button>
            <button type="button" onClick={cerrar} aria-label="Cerrar aviso" className="-mr-1 p-1.5 text-texto-3">
              ✕
            </button>
          </div>
        </div>
      )}
      {instalando && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-50 mx-auto w-fit max-w-[90%]">
          <div className="tarjeta px-4 py-3 text-center text-sm">
            <p className="font-bold">Instalando PÍSALO…</p>
            <p className="text-xs text-texto-3">
              Puede tardar un minuto. Aparecerá en la pantalla de inicio; si no, vuelve a intentarlo
              desde el menú ⋮ de Chrome → Instalar aplicación.
            </p>
          </div>
        </div>
      )}
      <AnimatePresence>
        {guia && (
          <GuiaInstalar
            key="guia"
            sitio={guia}
            conBoton={conBoton}
            onInstalar={instalar}
            onCerrar={() => setGuia(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
