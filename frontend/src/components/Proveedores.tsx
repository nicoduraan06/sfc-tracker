"use client";

import { MotionConfig } from "motion/react";

// Si el usuario tiene activado "reducir movimiento" en el móvil, las
// animaciones se simplifican solas.
export default function Proveedores({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
