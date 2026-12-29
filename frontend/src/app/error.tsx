"use client";

import { Boton, BotonEnlace } from "@/components/ui/Boton";

// Si una página falla, en vez de la pantalla de Next (en inglés)
export default function ErrorPagina({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto max-w-md px-4 pt-10">
      <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center">
        <span className="text-5xl">🤕</span>
        <h1 className="text-xl font-black tracking-tight">Algo ha fallado</h1>
        <p className="text-sm text-texto-3">No es cosa tuya. Prueba otra vez y, si sigue igual, vuelve en un rato.</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Boton onClick={() => retry()}>Reintentar</Boton>
          <BotonEnlace href="/" variante="secundario">
            Volver al inicio
          </BotonEnlace>
        </div>
      </div>
    </main>
  );
}
