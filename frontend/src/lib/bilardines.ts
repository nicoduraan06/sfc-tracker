"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type Movimiento = {
  id: number;
  cantidad: number;
  tipo: string;
  descripcion: string;
  creado_en: string;
};

// Evento para avisar a la cabecera de que el saldo ha cambiado (p. ej. tras una tirada)
const EVENTO = "bilardines-cambiados";
export const avisarCambioSaldo = () => window.dispatchEvent(new Event(EVENTO));

export async function getSaldo(): Promise<number> {
  const { data, error } = await supabase.from("monederos").select("saldo").maybeSingle();
  if (error) throw error;
  return data?.saldo ?? 0;
}

export async function getMovimientos(limite = 50): Promise<Movimiento[]> {
  const { data, error } = await supabase
    .from("movimientos")
    .select("id, cantidad, tipo, descripcion, creado_en")
    .order("creado_en", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? []) as Movimiento[];
}

// Saldo del usuario con sesión; se refresca al volver a la app y cuando cambia
export function useSaldo(activo: boolean) {
  const [saldo, setSaldo] = useState<number | null>(null);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    const cargar = () => getSaldo().then((s) => vivo && setSaldo(s)).catch(() => {}); // sin red se queda el que había
    cargar();
    const alVolver = () => document.visibilityState === "visible" && cargar();
    window.addEventListener(EVENTO, cargar);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      window.removeEventListener(EVENTO, cargar);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [activo]);

  return activo ? saldo : null;
}

// Premio de la ronda según el puesto y los jugadores activos (igual que en sql/008)
export function premioRonda(posicion: number, activos: number) {
  const n = Math.min(activos, 15);
  if (activos < 2) return 0;
  if (posicion === 1) return 10 * n;
  if (posicion === 2 && activos >= 3) return 6 * n;
  if (posicion === 3 && activos >= 5) return 3 * n;
  return 0;
}
