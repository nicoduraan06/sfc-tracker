"use client";

import { MotionConfig } from "motion/react";
import { useEffect } from "react";

// Si el usuario tiene activado "reducir movimiento" en el móvil, las
// animaciones se simplifican solas.
export default function Proveedores({ children }: { children: React.ReactNode }) {
  // En el iPhone Safari se salta el "sin zoom" de la página: se corta el gesto
  // de pellizcar a mano
  useEffect(() => {
    const parar = (e: Event) => e.preventDefault();
    // Ni arrastrar enlaces e imágenes, ni el menú de mantener pulsado (salvo en
    // los campos de texto, para poder pegar)
    const sinMenu = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, [contenteditable='true']")) return;
      e.preventDefault();
    };
    document.addEventListener("gesturestart", parar);
    document.addEventListener("gesturechange", parar);
    document.addEventListener("dragstart", sinMenu);
    document.addEventListener("contextmenu", sinMenu);
    return () => {
      document.removeEventListener("gesturestart", parar);
      document.removeEventListener("gesturechange", parar);
      document.removeEventListener("dragstart", sinMenu);
      document.removeEventListener("contextmenu", sinMenu);
    };
  }, []);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
