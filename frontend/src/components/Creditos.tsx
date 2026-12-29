import Link from "next/link";

// Pie de Inicio y de Perfil: quién ha hecho la app
export default function Creditos() {
  return (
    <footer className="flex flex-col items-center gap-1 pb-2 text-center text-xs text-texto-3">
      <p>Hecha por Nicolás Durán</p>
      <p>
        © 2026 PÍSALO ·{" "}
        <Link href="/privacidad" className="toque">
          Privacidad
        </Link>
      </p>
    </footer>
  );
}
