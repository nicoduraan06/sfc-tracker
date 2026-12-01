"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useUsuario } from "@/lib/useUsuario";

function saludoPorHora(hora: number) {
  if (hora < 6) return "Buenas noches";
  if (hora < 14) return "Buenos días";
  if (hora < 21) return "Buenas tardes";
  return "Buenas noches";
}

const formatoHoy = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

export default function Saludo() {
  const usuario = useUsuario();
  // La hora se calcula ya en el navegador, con la hora local del usuario
  const [ahora, setAhora] = useState<Date | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setAhora(new Date()), 0);
    return () => clearTimeout(t);
  }, []);

  const nombre = usuario?.user_metadata?.nombre as string | undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: ahora ? 1 : 0, y: ahora ? 0 : 8 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="px-1"
    >
      <p className="text-sm font-medium text-texto-3 first-letter:uppercase">
        {ahora ? formatoHoy.format(ahora) : " "}
      </p>
      <h1 className="text-3xl font-black tracking-tight">
        {ahora ? saludoPorHora(ahora.getHours()) : " "}
        {nombre && <span className="text-acento">, {nombre}</span>}
      </h1>
    </motion.div>
  );
}
