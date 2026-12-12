"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useRef } from "react";

// Los móviles (sobre todo el iPhone) le quitan la gráfica a una web cuando van
// justos de memoria: el lienzo 3D se queda en blanco y no vuelve solo. Estas dos
// piezas lo detectan para que cada pantalla pueda seguir sin el 3D.

const LATIDO_MS = 500;
const LATIDOS_PERDIDOS = 8; // unos 4 segundos sin pintar nada

// Dentro del <Canvas>: avisa (una vez) si se pierde la gráfica o deja de pintar
export function Vigia3D({ activo = true, onPerdida }: { activo?: boolean; onPerdida: () => void }) {
  const { gl } = useThree();
  const pintados = useRef(0);
  const avisado = useRef(false);
  const avisar = useRef(onPerdida);
  useEffect(() => {
    avisar.current = onPerdida;
  }, [onPerdida]);

  useFrame(() => {
    pintados.current++;
  });

  useEffect(() => {
    const lienzo = gl.domElement;
    const perdida = () => {
      if (avisado.current) return;
      avisado.current = true;
      avisar.current();
    };
    lienzo.addEventListener("webglcontextlost", perdida);
    // Se cuentan vueltas del reloj y no segundos: si el móvil se atasca
    // preparando la escena, ese rato cuenta como una sola vuelta
    let antes = -1;
    let quieto = 0;
    const id = setInterval(() => {
      if (!activo || document.visibilityState !== "visible" || pintados.current !== antes) quieto = 0;
      else if (++quieto >= LATIDOS_PERDIDOS) perdida();
      antes = pintados.current;
    }, LATIDO_MS);
    return () => {
      clearInterval(id);
      lienzo.removeEventListener("webglcontextlost", perdida);
    };
  }, [gl, activo]);

  return null;
}

// Alrededor del <Canvas>: si el 3D no llega ni a arrancar, no tumba la página
export class Barrera3D extends Component<{ onFallo: () => void; children: React.ReactNode }, { roto: boolean }> {
  state = { roto: false };
  static getDerivedStateFromError() {
    return { roto: true };
  }
  componentDidCatch() {
    this.props.onFallo();
  }
  render() {
    return this.state.roto ? null : this.props.children;
  }
}
