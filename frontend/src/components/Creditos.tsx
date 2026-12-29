import Link from "next/link";

// Pie de Inicio y de Perfil: quién ha hecho la app
export default function Creditos() {
  return (
    <footer className="flex flex-col items-center gap-2 px-4 pt-2 pb-4 text-center text-xs text-texto-3">
      <p className="text-sm">
        Hecha con ❤️ en Sevilla por{" "}
        <a
          href="https://github.com/nicoduraan06"
          target="_blank"
          rel="noopener noreferrer"
          className="toque font-bold whitespace-nowrap text-texto"
        >
          Nicolás Durán
        </a>
      </p>
      <p>Proyecto de aficionado, sin relación con el Sevilla FC</p>
      <Link href="/privacidad" className="toque mt-1 underline">
        Privacidad
      </Link>
    </footer>
  );
}
