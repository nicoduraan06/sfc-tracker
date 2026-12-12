"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { guardarFoto } from "@/lib/fotos";

// Encuadrar la foto antes de guardarla: se arrastra con un dedo y se amplía
// con dos (o con la barra). Se guarda solo el recorte, en pequeño y sin los
// datos de la foto original (ubicación, móvil...).

const VISOR = 280; // px en pantalla
const SALIDA = 320; // px de la foto que se guarda
const ZOOM_MAXIMO = 4;

type Encuadre = { x: number; y: number; zoom: number };

export default function EditorFoto({ archivo, onCerrar }: { archivo: File; onCerrar: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [tamano, setTamano] = useState<{ w: number; h: number } | null>(null);
  const [encuadre, setEncuadre] = useState<Encuadre>({ x: 0, y: 0, zoom: 1 });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imagen = useRef<HTMLImageElement>(null);
  const dedos = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const u = URL.createObjectURL(archivo);
    const t = setTimeout(() => setUrl(u), 0);
    return () => {
      clearTimeout(t);
      URL.revokeObjectURL(u);
    };
  }, [archivo]);

  // Tamaño en pantalla: con zoom 1 el lado corto llena justo el visor
  const base = tamano ? VISOR / Math.min(tamano.w, tamano.h) : 1;
  const ancho = (tamano?.w ?? VISOR) * base * encuadre.zoom;
  const alto = (tamano?.h ?? VISOR) * base * encuadre.zoom;

  // Que nunca quede hueco dentro del círculo
  function mover(cambio: (e: Encuadre) => Encuadre) {
    setEncuadre((antes) => {
      const e = cambio(antes);
      const zoom = Math.min(ZOOM_MAXIMO, Math.max(1, e.zoom));
      const mx = ((tamano?.w ?? VISOR) * base * zoom - VISOR) / 2;
      const my = ((tamano?.h ?? VISOR) * base * zoom - VISOR) / 2;
      return { zoom, x: Math.min(mx, Math.max(-mx, e.x)), y: Math.min(my, Math.max(-my, e.y)) };
    });
  }

  const ampliar = (zoom: number) =>
    mover((e) => ({ zoom, x: (e.x * zoom) / e.zoom, y: (e.y * zoom) / e.zoom }));

  function arrastrar(ev: React.PointerEvent) {
    const antes = dedos.current.get(ev.pointerId);
    if (!antes) return;
    const ahora = { x: ev.clientX, y: ev.clientY };
    const otro = [...dedos.current].find(([id]) => id !== ev.pointerId)?.[1];
    dedos.current.set(ev.pointerId, ahora);
    if (otro) {
      const d0 = Math.hypot(antes.x - otro.x, antes.y - otro.y);
      const d1 = Math.hypot(ahora.x - otro.x, ahora.y - otro.y);
      if (d0 > 0) {
        const k = d1 / d0;
        mover((e) => ({ zoom: e.zoom * k, x: e.x * k, y: e.y * k }));
      }
      return;
    }
    mover((e) => ({ ...e, x: e.x + ahora.x - antes.x, y: e.y + ahora.y - antes.y }));
  }
  const soltar = (ev: React.PointerEvent) => dedos.current.delete(ev.pointerId);

  async function guardar() {
    if (!imagen.current || !tamano) return;
    setGuardando(true);
    setError(null);
    try {
      const lienzo = document.createElement("canvas");
      lienzo.width = lienzo.height = SALIDA;
      const ctx = lienzo.getContext("2d")!;
      ctx.fillStyle = "#ffffff"; // por si es un PNG con transparencia
      ctx.fillRect(0, 0, SALIDA, SALIDA);
      ctx.imageSmoothingQuality = "high";
      const k = SALIDA / VISOR;
      ctx.drawImage(
        imagen.current,
        SALIDA / 2 + (encuadre.x - ancho / 2) * k,
        SALIDA / 2 + (encuadre.y - alto / 2) * k,
        ancho * k,
        alto * k,
      );
      const foto = await new Promise<Blob | null>((r) => lienzo.toBlob(r, "image/jpeg", 0.88));
      if (!foto) throw new Error("No se ha podido preparar la foto");
      await guardarFoto(foto);
      onCerrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido guardar la foto");
      setGuardando(false);
    }
  }

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-5"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <motion.div
        role="dialog"
        aria-label="Encuadrar la foto"
        className="tarjeta flex w-full max-w-sm flex-col items-center gap-5 p-6"
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 24 }}
      >
        <div className="text-center">
          <p className="text-lg font-bold">Tu foto</p>
          <p className="text-sm text-texto-3">Muévela y amplíala hasta que quede a tu gusto</p>
        </div>

        <div
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={arrastrar}
          onPointerUp={soltar}
          onPointerCancel={soltar}
          className="relative shrink-0 cursor-grab touch-none overflow-hidden rounded-full bg-superficie-3 ring-4 ring-sevilla"
          style={{ width: VISOR, height: VISOR }}
        >
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              ref={imagen}
              src={url}
              alt=""
              draggable={false}
              onLoad={(e) =>
                setTamano({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
              }
              onError={() => setError("No se puede abrir esa foto. Prueba con otra.")}
              className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
              style={{
                width: ancho,
                height: alto,
                opacity: tamano ? 1 : 0,
                transform: `translate(calc(-50% + ${encuadre.x}px), calc(-50% + ${encuadre.y}px))`,
              }}
            />
          )}
        </div>

        <input
          type="range"
          min={1}
          max={ZOOM_MAXIMO}
          step={0.01}
          value={encuadre.zoom}
          onChange={(e) => ampliar(Number(e.target.value))}
          aria-label="Ampliar"
          className="w-full accent-sevilla"
        />

        {error && <p className="text-center text-sm text-sevilla">{error}</p>}

        <div className="flex w-full gap-2">
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="flex-1 rounded-full bg-superficie-2 py-3 text-sm font-bold active:scale-95"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={guardar}
            disabled={guardando || !tamano}
            className="flex-1 rounded-full bg-sevilla py-3 text-sm font-bold text-white shadow-lg shadow-sevilla/30 active:scale-95 disabled:opacity-60"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
