"use client";

import { Component } from "react";

// En su propio archivo a propósito: quien lo importa no arrastra Three.js
// (235 KB), que solo se descarga cuando se va a pintar en 3D.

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
