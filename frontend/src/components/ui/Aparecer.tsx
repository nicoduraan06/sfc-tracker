"use client";

import { motion } from "motion/react";

// Hace que su contenido entre suavemente (desde abajo y desenfocado) la
// primera vez que aparece en pantalla al hacer scroll.
export default function Aparecer({
  children,
  retraso = 0,
  className,
}: {
  children: React.ReactNode;
  retraso?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={`aparecer ${className ?? ""}`}
      initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -40px 0px" }}
      transition={{ duration: 0.6, delay: retraso, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
