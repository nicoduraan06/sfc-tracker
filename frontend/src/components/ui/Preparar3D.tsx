"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

// Prepara en segundo plano todos los materiales de la escena (también los de lo
// que aún está oculto) y avisa al terminar. El <Canvas> tiene que estar parado
// (frameloop="never") hasta entonces: pintar antes obliga al móvil a prepararlos
// de golpe y lo deja congelado. Va dentro del Suspense, con las imágenes ya cargadas.
export function Preparar3D({ onLista }: { onLista: () => void }) {
  const { gl, scene, camera } = useThree();
  const avisar = useRef(onLista);
  useEffect(() => {
    let vivo = true;
    const id = requestAnimationFrame(() => {
      gl.compileAsync(scene, camera).then(() => {
        if (vivo) avisar.current();
      });
    });
    return () => {
      vivo = false;
      cancelAnimationFrame(id);
    };
  }, [gl, scene, camera]);
  return null;
}
