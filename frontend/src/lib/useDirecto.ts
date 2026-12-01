"use client";

import { useEffect, useState } from "react";
import { buscarPartidoEspn, getDirecto, type Directo } from "@/lib/directo";

// Cada cuánto se refresca: muy a menudo con el balón rodando, menos en la previa
// y nada cuando ya ha terminado
function intervalo(d: Directo | null, fecha: string) {
  if (!d) return 60_000;
  if (d.estado === "en_juego" || d.estado === "descanso") return 15_000;
  if (d.estado === "final") return null;
  const faltan = new Date(fecha).getTime() - Date.now();
  return faltan < 2 * 3600 * 1000 ? 30_000 : null;
}

// Directo de un partido: undefined = buscando, null = ESPN no lo tiene
export function useDirecto(fecha: string, activo = true) {
  const [directo, setDirecto] = useState<Directo | null | undefined>(undefined);

  useEffect(() => {
    if (!activo) return;
    let cancelado = false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;

    async function arrancar() {
      const evento = await buscarPartidoEspn(fecha).catch(() => null);
      if (cancelado) return;
      if (!evento) {
        setDirecto(null);
        return;
      }

      const refrescar = async () => {
        const d = await getDirecto(evento.id, evento.liga).catch(() => null);
        if (cancelado) return;
        if (d) setDirecto(d);
        const espera = intervalo(d, fecha);
        if (espera) temporizador = setTimeout(refrescar, espera);
      };
      refrescar();
    }

    arrancar();
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [fecha, activo]);

  return directo;
}
