"use client";

import Acceso from "@/components/Acceso";
import { useUsuario } from "@/lib/useUsuario";

// En la portada, para quien aún no ha entrado: qué es esto y cómo empezar
export default function AccesoInicio() {
  if (useUsuario() !== null) return null;
  return (
    <section className="tarjeta flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-xl font-black tracking-tight">Juega con PÍSALO</h2>
        <p className="mt-1 text-sm text-texto-3">
          Haz la porra del Sevilla, compite en ligas con tus amigos y colecciona cartas. Es gratis.
        </p>
      </div>
      <Acceso />
    </section>
  );
}
