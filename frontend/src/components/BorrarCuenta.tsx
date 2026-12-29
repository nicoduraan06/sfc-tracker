"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { supabase } from "@/lib/supabase";

// Al final del perfil: borrar la cuenta, con una segunda pregunta antes
export default function BorrarCuenta() {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState(false);

  async function borrar() {
    setBorrando(true);
    setError(false);
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/cuenta", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    }).catch(() => null);
    if (!r?.ok) {
      setBorrando(false);
      setError(true);
      return;
    }
    await supabase.auth.signOut({ scope: "local" }); // en el servidor ya no hay cuenta que cerrar
    router.push("/");
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="toque text-sm text-texto-3 underline">
        Borrar mi cuenta
      </button>
    );
  }

  return (
    <section className="tarjeta w-full p-5 text-center">
      <h2 className="font-bold">¿Borrar tu cuenta para siempre?</h2>
      <p className="mt-1 text-sm text-texto-3">
        Se borran tu porra, tus cartas, tus Bilardines y tus logros. No se puede deshacer.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-acento-2">
          No se ha podido borrar. Inténtalo otra vez en un rato.
        </p>
      )}
      <div className="mt-4 flex flex-col gap-2">
        <Boton variante="secundario" disabled={borrando} onClick={() => setAbierto(false)}>
          No, me quedo
        </Boton>
        <button
          type="button"
          disabled={borrando}
          onClick={borrar}
          className="py-3 text-sm font-bold text-acento-2 disabled:opacity-60"
        >
          {borrando ? "Borrando…" : "Sí, borrar mi cuenta"}
        </button>
      </div>
    </section>
  );
}
