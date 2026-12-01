import escudos from "@/lib/escudos.json";

const MAPA = escudos as Record<string, string>;

const iniciales = (nombre: string) =>
  nombre
    .replace(/\b(FC|CF|CD|UD|RCD|SD|CA|RC|Real|Club|de|del)\b/g, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

// Escudo de un equipo. Si no lo tenemos (rival de otra competición), círculo
// con sus iniciales.
export default function Escudo({
  equipo,
  url: urlExtra,
  tamano = 32,
  className = "",
}: {
  equipo: string;
  /** Escudo alternativo si el equipo no está en escudos.json (p. ej. rival de Copa) */
  url?: string | null;
  tamano?: number;
  className?: string;
}) {
  const url = MAPA[equipo] ?? urlExtra;

  if (!url) {
    return (
      <span
        aria-hidden
        style={{ width: tamano, height: tamano, fontSize: tamano * 0.34 }}
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-superficie-3 font-bold text-texto-2 ${className}`}
      >
        {iniciales(equipo) || "?"}
      </span>
    );
  }

  return (
    // Son imágenes pequeñas de un dominio externo: no merece la pena pasarlas
    // por el optimizador de imágenes de Next.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      width={tamano}
      height={tamano}
      loading="lazy"
      className={`shrink-0 object-contain ${className}`}
      style={{ width: tamano, height: tamano }}
    />
  );
}
