import Image from "next/image";

// El Bilardín: la moneda de PÍSALO
export default function Moneda({ tamano = 20, className = "" }: { tamano?: number; className?: string }) {
  return (
    <Image
      src="/bilardin.webp"
      alt="Bilardines"
      width={tamano}
      height={tamano}
      className={`shrink-0 rounded-full drop-shadow ${className}`}
    />
  );
}
