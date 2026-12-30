"use client";

import { useSyncExternalStore } from "react";
import Aparecer from "@/components/ui/Aparecer";
import { dondeEstoy, estaInstalada, ofrecerApp, pedirInstalar } from "@/lib/instalar";

const nunca = () => () => {};

// En el perfil, por si cerró la tarjeta de instalar y luego cambia de idea
export default function BotonInstalar() {
  const ofrecer = useSyncExternalStore(
    nunca,
    () => ofrecerApp() || (!estaInstalada() && dondeEstoy() !== "ordenador"),
    () => false,
  );
  if (!ofrecer) return null;
  return (
    <Aparecer>
      <button
        type="button"
        onClick={pedirInstalar}
        className="tarjeta flex w-full items-center gap-3 px-5 py-4 text-left transition-transform active:scale-[0.98]"
      >
        <span className="text-3xl">📲</span>
        <span className="flex-1">
          <span className="block font-bold">Instalar PÍSALO en el móvil</span>
          <span className="block text-xs text-texto-3">A pantalla completa y con avisos de partido</span>
        </span>
        <span className="text-xl text-texto-4">→</span>
      </button>
    </Aparecer>
  );
}
