"use client";

import { useState } from "react";
import { fotoNoticia } from "@/lib/fotoNoticia";

// Foto de una noticia, pedida al tamaño al que se ve. Si el medio no tiene ese
// tamaño se pide la original y, si tampoco la sirve (caída o borrada), se quita
// y se ve lo que hay detrás (el degradado de su categoría).
export default function FotoNoticia({
  src,
  className,
  grande = false,
  primera = false,
}: {
  src: string;
  className: string;
  grande?: boolean;
  /** La de arriba del todo: se pide ya, sin esperar a que llegue el scroll */
  primera?: boolean;
}) {
  const [fallos, setFallos] = useState(0);
  const justa = fotoNoticia(src, grande);
  const url = [...new Set([justa, src])][fallos];
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={url}
      src={url}
      alt=""
      loading={primera ? "eager" : "lazy"}
      fetchPriority={primera ? "high" : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFallos((n) => n + 1)}
      className={className}
    />
  );
}
