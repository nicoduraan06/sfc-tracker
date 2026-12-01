"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import BotonNotificaciones from "@/components/BotonNotificaciones";
import { useUsuario } from "@/lib/useUsuario";

// A dónde ir al terminar (p. ej. la invitación a una liga con la que llegó)
function destino() {
  const s = new URLSearchParams(window.location.search).get("siguiente");
  return s?.startsWith("/") && !s.startsWith("//") ? s : "/";
}

const entrada = (retraso: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: retraso, duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
});

// Pantalla que se ve nada más crear la cuenta: lo primero, activar los avisos
export default function BienvenidaPage() {
  const usuario = useUsuario();
  const [siguiente, setSiguiente] = useState("/");
  useEffect(() => {
    const t = setTimeout(() => setSiguiente(destino()), 0);
    return () => clearTimeout(t);
  }, []);

  const nombre = (usuario?.user_metadata?.nombre as string | undefined) ?? "";
  const vieneDeInvitacion = siguiente.startsWith("/unirse/");

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 pt-8">
      <motion.div {...entrada(0)} className="flex flex-col items-center text-center">
        <motion.div
          initial={{ scale: 0.4, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
        >
          <Image
            src="/icons/icon-192.png"
            alt=""
            width={88}
            height={88}
            className="rounded-[1.6rem] shadow-2xl shadow-sevilla/40"
            priority
          />
        </motion.div>
        <h1 className="mt-5 text-3xl font-black tracking-tight">
          ¡Bienvenido{nombre && <span className="text-acento">, {nombre}</span>}!
        </h1>
        <p className="mt-2 text-texto-3">
          Ya eres de PÍSALO. Un último paso para no perderte nada del Sevilla.
        </p>
      </motion.div>

      <motion.section {...entrada(0.15)} className="tarjeta p-5">
        <p className="etiqueta">Paso 1</p>
        <h2 className="mt-1 text-xl font-bold">Activa los avisos</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm text-texto-2">
          <li>⚽ Goles y alineación al momento</li>
          <li>📅 Cuándo se abre la porra y la última llamada</li>
          <li>🏆 Tus puntos y cómo vas en tus ligas</li>
        </ul>
        <p className="mt-3 text-xs text-texto-4">
          Cuando pulses el botón, el móvil te preguntará si permites las notificaciones: dale a{" "}
          <strong>Permitir</strong>. Luego puedes elegir qué avisos quieres en tu perfil.
        </p>
      </motion.section>

      <motion.div {...entrada(0.25)}>{usuario && <BotonNotificaciones />}</motion.div>

      <motion.section {...entrada(0.35)} className="tarjeta p-5">
        <p className="etiqueta">Paso 2</p>
        <h2 className="mt-1 text-xl font-bold">
          {vieneDeInvitacion ? "Entra en la liga de tu amigo" : "Juega contra tus amigos"}
        </h2>
        <p className="mt-1 text-sm text-texto-3">
          {vieneDeInvitacion
            ? "Te estaban esperando: confirma y empieza a hacer porras."
            : "Crea una liga o únete a la de alguien con su código."}
        </p>
      </motion.section>

      <motion.div {...entrada(0.45)} className="flex flex-col gap-2 pb-4">
        <Link
          href={vieneDeInvitacion ? siguiente : "/ligas"}
          className="flex items-center justify-center rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla py-3.5 text-sm font-bold text-white shadow-lg shadow-sevilla/30 transition-transform active:scale-[0.97]"
        >
          {vieneDeInvitacion ? "Ir a la invitación" : "Crear o unirme a una liga"}
        </Link>
        {!vieneDeInvitacion && (
          <Link href={siguiente} className="py-2 text-center text-sm font-medium text-texto-3">
            Ahora no, ir al inicio
          </Link>
        )}
      </motion.div>
    </main>
  );
}
