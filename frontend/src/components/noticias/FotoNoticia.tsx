"use client";

import { useState } from "react";

// Foto de una noticia. Si el medio no la sirve (caída, borrada o aún sin
// publicar) se quita y se ve lo que hay detrás (el degradado de su categoría)
// en vez del icono de imagen rota.
export default function FotoNoticia({ src, className }: { src: string; className: string }) {
  const [fallo, setFallo] = useState(false);
  if (fallo) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFallo(true)}
      className={className}
    />
  );
}
