"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Prefs = { directo: boolean; porra: boolean; club: boolean; gachapon: boolean };

const GRUPOS: { clave: keyof Prefs; titulo: string; detalle: string; icono: string }[] = [
  {
    clave: "directo",
    titulo: "Partido en directo",
    detalle: "Alineación, inicio, goles, expulsiones y final",
    icono: "⚽",
  },
  {
    clave: "porra",
    titulo: "Porra y ligas",
    detalle: "Porra abierta, última llamada, puntos, rivales nuevos y fin de ronda",
    icono: "🏆",
  },
  {
    clave: "club",
    titulo: "Noticias del club",
    detalle: "Convocatorias, traspasos oficiales, lesiones y vueltas",
    icono: "📰",
  },
  {
    clave: "gachapon",
    titulo: "Tirada gratis",
    detalle: "Cada mañana, si aún no la has usado",
    icono: "🎁",
  },
];

function Interruptor({ nombre, activo, onCambio }: { nombre: string; activo: boolean; onCambio: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={nombre}
      onClick={onCambio}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        activo ? "bg-emerald-500" : "bg-superficie-3"
      }`}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 600, damping: 35 }}
        className={`absolute top-0.5 size-6 rounded-full bg-white shadow ${activo ? "right-0.5" : "left-0.5"}`}
      />
    </button>
  );
}

// Qué grupos de avisos quiere recibir el usuario (se guarda en Supabase)
export default function PreferenciasAvisos() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  useEffect(() => {
    let cancelado = false;
    supabase.rpc("mis_avisos").then(({ data }) => {
      const fila = (data as Prefs[] | null)?.[0];
      if (!cancelado) setPrefs(fila ?? { directo: true, porra: true, club: true, gachapon: true });
    });
    return () => {
      cancelado = true;
    };
  }, []);

  async function cambiar(clave: keyof Prefs) {
    if (!prefs) return;
    const nuevas = { ...prefs, [clave]: !prefs[clave] };
    setPrefs(nuevas);
    const { error } = await supabase.rpc("guardar_avisos", {
      p_directo: nuevas.directo,
      p_porra: nuevas.porra,
      p_club: nuevas.club,
      p_gachapon: nuevas.gachapon,
    });
    if (error) setPrefs(prefs); // si falla, se deshace
  }

  if (!prefs) return null;

  return (
    <ul className="mt-3 flex flex-col divide-y divide-borde-suave">
      {GRUPOS.map((g) => (
        <li key={g.clave} className="flex items-center gap-3 py-3">
          <span className="text-xl">{g.icono}</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{g.titulo}</p>
            <p className="text-xs text-texto-3">{g.detalle}</p>
          </div>
          <Interruptor nombre={g.titulo} activo={prefs[g.clave]} onCambio={() => cambiar(g.clave)} />
        </li>
      ))}
    </ul>
  );
}
