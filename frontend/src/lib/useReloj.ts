"use client";

import { useEffect, useState } from "react";
import type { RelojEspn } from "@/lib/directo";

// Fin de cada parte en segundos (1ª, 2ª y las dos de la prórroga)
const FIN_PARTE = [0, 45 * 60, 90 * 60, 105 * 60, 120 * 60];

const dos = (n: number) => String(n).padStart(2, "0");

// "34:12", o en el descuento "45:00 +02:13"
export function formatoReloj(segundos: number, periodo: number) {
  const fin = FIN_PARTE[periodo] ?? FIN_PARTE[2];
  const s = Math.floor(segundos);
  if (s > fin) {
    const extra = s - fin;
    return `${fin / 60}:00 +${dos(Math.floor(extra / 60))}:${dos(extra % 60)}`;
  }
  return `${dos(Math.floor(s / 60))}:${dos(s % 60)}`;
}

// Reloj del partido corriendo segundo a segundo. ESPN solo avanza el reloj de
// minuto en minuto, así que los segundos se cuentan aquí desde que ESPN cambia
// de minuto, y se vuelven a cuadrar con cada cambio. Nunca pasa del segundo 59
// de ese minuto, para no adelantarse a ESPN ni dar saltos hacia atrás.
export function useReloj(reloj: RelojEspn | null | undefined) {
  const [texto, setTexto] = useState<string | null>(null);
  const segundos = reloj?.segundos;
  const periodo = reloj?.periodo;

  useEffect(() => {
    if (segundos === undefined || periodo === undefined) return;
    const desde = Date.now();
    const tick = () =>
      setTexto(formatoReloj(segundos + Math.min(59, (Date.now() - desde) / 1000), periodo));
    const primero = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(primero);
      clearInterval(id);
    };
  }, [segundos, periodo]);

  if (!reloj) return null;
  return texto ?? formatoReloj(reloj.segundos, reloj.periodo);
}
