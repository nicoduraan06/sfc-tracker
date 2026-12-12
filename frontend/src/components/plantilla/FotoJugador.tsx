"use client";

import { useEffect, useRef, useState } from "react";

// Cara del jugador recortada en círculo. Hay dos tipos de foto en Transfermarkt:
//  - retratos de estudio (300x390, fondo blanco, la cara ocupa todo el ancho):
//    si llenan el círculo se cortan la barbilla y las orejas, así que van algo
//    más estrechos y centrados en la cabeza, sobre blanco (en modo claro el
//    blanco se tiñe de gris para que el círculo se vea en las tarjetas blancas);
//  - fotos de partido (fondo del estadio): esas llenan el círculo entero, porque
//    sobre blanco se notaría el corte.
// Al cargar se miran las esquinas de la foto para saber de qué tipo es.
//
// Las fotos de partido de la plantilla actual tienen una copia en
// public/jugadores/<id de Transfermarkt>.jpg con el fondo quitado y puesto en
// blanco, para que se vean igual que los retratos de estudio.

// El tipo de cada foto se guarda en el móvil: analizarla cuesta (hay que leer
// sus píxeles) y así solo se hace la primera vez que se ve
const CLAVE_TIPOS = "tipos-foto-jugador";
const tipos = new Map<string, "estudio" | "partido">();

function leerTipos(): Record<string, "estudio" | "partido"> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_TIPOS) ?? "{}");
  } catch {
    return {};
  }
}

function guardarTipo(url: string, t: "estudio" | "partido") {
  tipos.set(url, t);
  try {
    localStorage.setItem(CLAVE_TIPOS, JSON.stringify({ ...leerTipos(), [url]: t }));
  } catch {
    // sin espacio o en modo privado: no pasa nada, se vuelve a analizar
  }
}

const SIN_FONDO = new Set(["155025", "385105", "569598", "655012", "783373"]);

function fotoLimpia(url: string): string | null {
  const id = /\/portrait\/\w+\/(\d+)-/.exec(url)?.[1];
  return id && SIN_FONDO.has(id) ? `/jugadores/${id}.jpg` : null;
}

function tipoDeFoto(img: HTMLImageElement): "estudio" | "partido" {
  try {
    const lienzo = document.createElement("canvas");
    lienzo.width = 30;
    lienzo.height = 39;
    const ctx = lienzo.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "estudio";
    ctx.drawImage(img, 0, 0, 30, 39);
    // Solo las esquinas de arriba: más abajo, en los retratos, ya hay orejas o
    // piel. El blanco de estudio es casi puro; el fondo claro de algunas fotos
    // de partido se queda por debajo
    const muestras = [
      [1, 1],
      [28, 1],
      [3, 3],
      [26, 3],
    ].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data);
    return muestras.every(([r, g, b]) => r > 242 && g > 242 && b > 242) ? "estudio" : "partido";
  } catch {
    return "estudio";
  }
}

export default function FotoJugador({
  nombre,
  url: original,
  tamano = 48,
  className = "",
}: {
  nombre: string;
  url: string | null;
  tamano?: number;
  className?: string;
}) {
  const limpia = original ? fotoLimpia(original) : null;
  const url = limpia ?? original;
  if (limpia) tipos.set(limpia, "estudio");
  const [tipo, setTipo] = useState(() => (url ? tipos.get(url) : undefined) ?? "estudio");
  const estilo = { width: tamano, height: tamano };
  const foto = useRef<HTMLImageElement>(null);

  const analizar = (img: HTMLImageElement) => {
    if (!url) return;
    const conocido = tipos.get(url) ?? leerTipos()[url];
    const t = conocido ?? tipoDeFoto(img);
    if (!conocido) guardarTipo(url, t);
    else tipos.set(url, t);
    setTipo(t);
  };

  // Si la foto ya había cargado antes de que React se enganchara (venía del
  // servidor), onLoad no salta: se mira aquí
  useEffect(() => {
    const img = foto.current;
    if (!img || !img.complete || !img.naturalWidth) return;
    const t = setTimeout(() => analizar(img), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar
  }, []);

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
    <span style={estilo} className={`relative block shrink-0 isolate overflow-hidden rounded-full bg-[#e6e7ec] dark:bg-white ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={nombre}
        loading="lazy"
        decoding="async"
        ref={foto}
        crossOrigin="anonymous"
        onLoad={(e) => analizar(e.currentTarget)}
        className={
          tipo === "estudio"
            ? "absolute top-[-2%] left-[7.5%] h-auto w-[85%] max-w-none mix-blend-multiply dark:mix-blend-normal"
            : "absolute inset-0 size-full object-cover object-[50%_25%]"
        }
      />
    </span>
  );
}
