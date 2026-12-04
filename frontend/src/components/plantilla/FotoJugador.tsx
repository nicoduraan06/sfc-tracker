// Cara del jugador recortada en círculo. Las fotos de Transfermarkt son
// retratos verticales (300x390) con fondo blanco en los que la cara ocupa todo
// el ancho: si llenan el círculo se cortan la barbilla y las orejas. Por eso la
// foto va algo más estrecha que el círculo y centrada en la cabeza, sobre
// blanco para que no se note el borde.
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
    <span style={estilo} className={`relative block shrink-0 overflow-hidden rounded-full bg-white ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={nombre}
        loading="lazy"
        className="absolute top-[-2%] left-[7.5%] h-auto w-[85%] max-w-none"
      />
    </span>
  );
}
