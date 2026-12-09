"use client";

import { Environment, Lightformer, useTexture } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

// El Bilardín en 3D de verdad: cara con Bilardo, canto dorado estriado y cruz
// con el valor. El giro lo deciden los mismos valores que la versión ligera
// (arrastrar con el dedo, inercia y vaivén), así que se comporta igual.

const R = 1;
const GROSOR = 0.14;
const MARGEN = 1.25;

export type GiroMoneda = { giro: MotionValue<number>; inclinacion: MotionValue<number> };

// La cruz: oro con "BILARDÍN · 1 · SEVILLA 1992" en relieve
function texturaCruz() {
  const T = 512;
  const c = document.createElement("canvas");
  c.width = c.height = T;
  const g = c.getContext("2d")!;
  const fondo = g.createRadialGradient(T * 0.35, T * 0.3, 10, T / 2, T / 2, T / 2);
  fondo.addColorStop(0, "#fff3b0");
  fondo.addColorStop(0.4, "#e8b923");
  fondo.addColorStop(1, "#a87000");
  g.fillStyle = fondo;
  g.fillRect(0, 0, T, T);
  g.strokeStyle = "#c98f0a";
  g.lineWidth = 14;
  g.beginPath();
  g.arc(T / 2, T / 2, T / 2 - 12, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "#fff1a8";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(T / 2, T / 2, T / 2 - 24, 0, Math.PI * 2);
  g.stroke();
  g.textAlign = "center";
  g.textBaseline = "middle";
  const texto = (t: string, y: number, fuente: string) => {
    g.font = fuente;
    g.fillStyle = "rgba(255,248,200,.7)";
    g.fillText(t, T / 2 - 2, y - 2);
    g.fillStyle = "#6e4500";
    g.fillText(t, T / 2, y);
  };
  texto("BILARDÍN", T * 0.3, "italic 900 58px system-ui, sans-serif");
  texto("1", T * 0.53, "900 160px system-ui, sans-serif");
  texto("SEVILLA · 1992", T * 0.75, "700 30px system-ui, sans-serif");
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Estrías del canto (como una moneda de verdad)
function texturaEstrias() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 4;
  const g = c.getContext("2d")!;
  for (let x = 0; x < 256; x++) {
    const v = 128 + Math.sin((x / 256) * Math.PI * 2 * 90) * 110;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, 0, 1, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function Moneda({ control }: { control: GiroMoneda }) {
  const grupo = useRef<THREE.Group>(null);
  const cara = useTexture("/bilardin.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  });
  const cruz = useMemo(() => texturaCruz(), []);
  const estrias = useMemo(() => texturaEstrias(), []);
  useEffect(
    () => () => {
      cruz.dispose();
      estrias.dispose();
    },
    [cruz, estrias],
  );

  useFrame(() => {
    const g = grupo.current;
    if (!g) return;
    g.rotation.y = THREE.MathUtils.degToRad(control.giro.get());
    g.rotation.x = -THREE.MathUtils.degToRad(control.inclinacion.get());
  });

  const brillo = { metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, emissive: "#ffffff", envMapIntensity: 1.2 };
  return (
    <group ref={grupo}>
      {/* Canto */}
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[R, R, GROSOR, 96, 1, true]} />
        <meshStandardMaterial color="#f0bf45" emissive="#7a5200" metalness={0.8} roughness={0.3} bumpMap={estrias} bumpScale={1.5} />
      </mesh>
      {/* Cara */}
      <mesh position-z={GROSOR / 2}>
        <circleGeometry args={[R, 96]} />
        <meshPhysicalMaterial map={cara} emissiveMap={cara} emissiveIntensity={0.55} {...brillo} />
      </mesh>
      {/* Cruz */}
      <mesh position-z={-GROSOR / 2} rotation-y={Math.PI}>
        <circleGeometry args={[R, 96]} />
        <meshPhysicalMaterial map={cruz} emissiveMap={cruz} emissiveIntensity={0.45} {...brillo} metalness={0.8} />
      </mesh>
    </group>
  );
}

export default function MonedaWebGL({
  tamano,
  control,
  onListo,
}: {
  tamano: number;
  control: GiroMoneda;
  onListo?: () => void;
}) {
  const fov = 30;
  const dist = (2 * R * MARGEN) / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const lado = tamano * MARGEN;
  return (
    <div
      className="pointer-events-none absolute"
      style={{ width: lado, height: lado, left: -(lado - tamano) / 2, top: -(lado - tamano) / 2 }}
    >
      <Canvas
        dpr={[1, 2]}
        resize={{ offsetSize: true }}
        flat
        camera={{ fov, position: [0, 0, dist] }}
        gl={{ alpha: true, antialias: true }}
        style={{ background: "transparent" }}
      >
        <Environment resolution={64} frames={1}>
          <Lightformer form="rect" intensity={4} color="#fff6dc" position={[0, 3, 2]} scale={[5, 1, 1]} rotation-x={Math.PI / 3} />
          <Lightformer form="rect" intensity={2.5} color="#ffd27a" position={[-3, 0, 2]} scale={[1, 5, 1]} rotation-y={Math.PI / 3} />
          <Lightformer form="rect" intensity={2} color="#ffffff" position={[3, -1, 2]} scale={[1, 5, 1]} rotation-y={-Math.PI / 3} />
        </Environment>
        <ambientLight intensity={0.4} />
        <directionalLight position={[1, 2, 3]} intensity={1.2} />
        <Suspense fallback={null}>
          <Moneda control={control} />
          <Listo onListo={onListo} />
        </Suspense>
      </Canvas>
    </div>
  );
}

function Listo({ onListo }: { onListo?: () => void }) {
  useEffect(() => {
    onListo?.();
  }, [onListo]);
  return null;
}
