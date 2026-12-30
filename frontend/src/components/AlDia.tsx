"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const VIEJA = 5 * 60_000;

// Al recuperar una pestaña de hace días, el móvil enseña la portada que guardó
// entonces, con un partido ya jugado. Si la página es vieja, se pide la de ahora.
export default function AlDia({ hecha }: { hecha: number }) {
  const router = useRouter();
  useEffect(() => {
    let otra: ReturnType<typeof setTimeout>;
    const mirar = () => {
      clearTimeout(otra);
      if (document.visibilityState !== "visible" || Date.now() - hecha < VIEJA) return;
      router.refresh();
      // Si nadie había entrado en un rato, el servidor la está rehaciendo: tarda un momento
      otra = setTimeout(() => router.refresh(), 4000);
    };
    mirar();
    document.addEventListener("visibilitychange", mirar);
    return () => {
      clearTimeout(otra);
      document.removeEventListener("visibilitychange", mirar);
    };
  }, [hecha, router]);
  return null;
}
