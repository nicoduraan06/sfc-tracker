"use client";

import "./globals.css";

// Último recurso: falla lo común a todas las páginas (la cabecera, la barra...)
export default function ErrorGeneral() {
  return (
    <html lang="es">
      <body className="flex min-h-screen items-center justify-center bg-fondo px-6 text-center font-sans text-texto">
        <title>PÍSALO</title>
        <main>
          <p className="text-5xl">🤕</p>
          <h1 className="mt-3 text-xl font-black">PÍSALO no ha podido abrirse</h1>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-full bg-sevilla px-6 py-3.5 text-sm font-bold text-white"
          >
            Volver a cargar
          </button>
        </main>
      </body>
    </html>
  );
}
