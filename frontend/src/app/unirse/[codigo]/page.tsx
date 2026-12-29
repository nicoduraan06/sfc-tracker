"use client";

import { motion } from "motion/react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { unirseLiga, verInvitacion } from "@/lib/ligas";
import { useUsuario } from "@/lib/useUsuario";

// Página a la que lleva el enlace de invitación de una liga
export default function UnirsePage() {
  const { codigo } = useParams<{ codigo: string }>();
  const usuario = useUsuario();
  const router = useRouter();
  const [info, setInfo] = useState<{ nombre: string; miembros: number } | null | undefined>(
    undefined,
  );
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    verInvitacion(codigo).then(setInfo);
  }, [codigo]);

  async function unirme() {
    setCargando(true);
    setError(null);
    try {
      const liga = await unirseLiga(codigo);
      router.replace(`/ligas/${liga.id}`);
    } catch (fallo) {
      setError((fallo as Error).message);
      setCargando(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-4 pt-10">
      {info === null && (
        <div className="tarjeta p-8 text-center">
          <p className="text-4xl">🤔</p>
          <h1 className="mt-3 font-bold">Esta invitación no es válida</h1>
          <p className="mt-1 text-sm text-texto-3">Pide a tu amigo que te la vuelva a mandar.</p>
        </div>
      )}

      {info && (
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 22 }}
          className="tarjeta flex flex-col items-center gap-2 p-8 text-center"
        >
          <p className="etiqueta">Te han invitado a</p>
          <Avatar nombre={info.nombre} tamano={84} className="mt-3 rounded-[1.6rem]" />
          <h1 className="mt-3 text-2xl font-black tracking-tight">{info.nombre}</h1>
          <p className="text-sm text-texto-3">
            {info.miembros} {info.miembros === 1 ? "miembro" : "miembros"} · Porra del Sevilla
          </p>

          <div className="mt-5 w-full">
            {usuario === null && (
              <>
                <BotonEnlace href={`/login?siguiente=/unirse/${codigo}`} className="w-full">
                  Entrar o crear cuenta para unirme
                </BotonEnlace>
                <p className="mt-3 text-xs text-texto-4">
                  Al entrar volverás aquí para confirmar.
                </p>
              </>
            )}
            {usuario && (
              <Boton onClick={unirme} disabled={cargando} className="w-full">
                {cargando ? "Entrando…" : "Unirme a la liga"}
              </Boton>
            )}
            {error && <p className="mt-3 text-sm text-acento">{error}</p>}
          </div>
        </motion.div>
      )}
    </main>
  );
}
