import Link from "next/link";

const ESTILOS = {
  principal:
    "bg-gradient-to-b from-[#ef1b2a] to-sevilla text-white shadow-lg shadow-sevilla/30",
  secundario: "bg-superficie-2 text-texto",
};

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-bold transition-transform active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100";

type Props = {
  variante?: keyof typeof ESTILOS;
  className?: string;
  children: React.ReactNode;
};

export function Boton({
  variante = "principal",
  className = "",
  ...resto
}: Props & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`${BASE} ${ESTILOS[variante]} ${className}`}
      {...resto}
    />
  );
}

export function BotonEnlace({
  variante = "principal",
  className = "",
  href,
  children,
}: Props & { href: string }) {
  return (
    <Link href={href} className={`${BASE} ${ESTILOS[variante]} ${className}`}>
      {children}
    </Link>
  );
}
