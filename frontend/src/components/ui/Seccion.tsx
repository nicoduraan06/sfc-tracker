import Link from "next/link";
import Aparecer from "./Aparecer";

// Bloque de la portada: título pequeño, enlace opcional y contenido que entra
// con animación al hacer scroll.
export default function Seccion({
  titulo,
  enlace,
  children,
}: {
  titulo: string;
  enlace?: { href: string; texto: string };
  children: React.ReactNode;
}) {
  return (
    <Aparecer>
      <section>
        <div className="mb-3 flex items-baseline justify-between px-1">
          <h2 className="text-xl font-bold tracking-tight">{titulo}</h2>
          {enlace && (
            <Link
              href={enlace.href}
              className="toque text-sm font-medium text-acento active:opacity-60"
            >
              {enlace.texto}
            </Link>
          )}
        </div>
        {children}
      </section>
    </Aparecer>
  );
}
