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
    document.addEventListener("gesturestart", parar);
    document.addEventListener("gesturechange", parar);
    return () => {
      document.removeEventListener("gesturestart", parar);
      document.removeEventListener("gesturechange", parar);
    };
  }, []);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
