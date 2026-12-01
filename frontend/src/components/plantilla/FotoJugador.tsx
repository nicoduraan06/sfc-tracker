// Cara del jugador recortada en círculo. Las fotos de Transfermarkt son
// retratos verticales, así que se encuadran por arriba para que salga la cara.
export default function FotoJugador({
  nombre,
  url,
  tamano = 48,
  className = "",
}: {
  nombre: string;
  url: string | null;
  tamano?: number;
  className?: string;
}) {
  const estilo = { width: tamano, height: tamano };

  if (!url) {
    const iniciales = nombre
      .split(" ")
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase();
    return (
      <span
        style={{ ...estilo, fontSize: tamano * 0.36 }}
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-superficie-3 font-bold text-texto-2 ${className}`}
      >
        {iniciales}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={nombre}
      loading="lazy"
      style={estilo}
      className={`shrink-0 rounded-full bg-superficie-2 object-cover object-top ${className}`}
    />
  );
}
