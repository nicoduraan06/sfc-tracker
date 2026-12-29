import Link from "next/link";

// Dirección que no existe (un enlace viejo, un partido o jugador borrado...)
export default function NoEncontrada() {
  return (
    <main className="mx-auto max-w-md px-4 pt-10">
      <div className="tarjeta flex flex-col items-center gap-3 p-8 text-center">
        <span className="text-5xl">🧭</span>
        <h1 className="font-medium">Esta página no existe o ya no está disponible.</h1>
        <Link href="/" className="toque text-sm font-bold text-acento">
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
