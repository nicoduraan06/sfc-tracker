"use client";

import { Environment, Lightformer, Sparkles, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Preparar3D } from "@/components/ui/Preparar3D";
import { Vigia3D } from "@/components/ui/Vigia3D";
import { RAREZAS, dorsoCarta, imagenCarta, numeroCarta, type CartaAlbum, type Rareza } from "@/lib/cartas";

// Carta en 3D de verdad (Three.js): cara y dorso con sus imágenes, canto metálico
// del color de la rareza y un brillo holográfico que cambia con el ángulo.
// Se mueve con el dedo y da la vuelta al tocarla.

const ANCHO = 1;
const ALTO = 1.5;
const GROSOR = 0.018;
const MARGEN = 1.3; // el lienzo es algo mayor que la carta para que no se corte al girar

// Cuánto brillo holográfico (iridiscencia) tiene cada rareza
const HOLO: Record<Rareza, number> = { común: 0, rara: 0.35, "muy rara": 0.55, épica: 0.75, legendaria: 0.9, mítica: 1 };

const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" });

type CartaVista = CartaAlbum & { id: string };

export type Control = {
  objetivo: { x: number; y: number }; // inclinación pedida por el dedo
  girada: boolean;
  tocando: boolean;
};

// El canto: varias láminas con la silueta exacta de la carta (se recorta con la
// transparencia de su imagen) pintadas del color metálico de la rareza
const CAPAS = 8;
function materialCanto(cara: THREE.Texture, color: string) {
  return new THREE.ShaderMaterial({
    uniforms: { mapa: { value: cara }, color: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D mapa; uniform vec3 color; varying vec2 vUv;
      void main(){
        if (texture2D(mapa, vUv).a < 0.5) discard;
        float brillo = 0.75 + 0.5 * abs(vUv.x - 0.5);
        gl_FragColor = vec4(color * brillo, 1.0);
      }`,
    side: THREE.DoubleSide,
  });
}

// El dorso con los datos de la carta pintados encima (número, rareza, quién la tiene...)
function texturaDorso(dorso: HTMLImageElement, carta: CartaVista) {
  const W = 600;
  const H = 900;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.drawImage(dorso, 0, 0, W, H);
  const rareza = RAREZAS[carta.rareza];
  const lineas: { texto: string; color: string; peso: string; tam: number }[] = [
    { texto: `${numeroCarta(carta.numero)} · ${rareza.nombre.toUpperCase()}`, color: rareza.color, peso: "900", tam: 27 },
    { texto: carta.nombre ?? "", color: "#fff", peso: "700", tam: 27 },
  ];
  if (carta.serie) lineas.push({ texto: `Fuiste el sevillista nº ${carta.serie} en conseguirla`, color: "rgba(255,255,255,.85)", peso: "500", tam: 21 });
  lineas.push({
    texto:
      (carta.poseedores === 1 ? "Solo tú la tienes" : `La tienen ${carta.poseedores} sevillistas`) +
      (carta.veces > 1 ? ` · te ha salido ${carta.veces} veces` : ""),
    color: "rgba(255,255,255,.85)",
    peso: "500",
    tam: 21,
  });
  if (carta.conseguida_en)
    lineas.push({ texto: formatoFecha.format(new Date(carta.conseguida_en)), color: "rgba(255,255,255,.6)", peso: "500", tam: 18 });

  const alto = lineas.reduce((t, l) => t + l.tam * 1.35, 0) + 40;
  const x = W * 0.09;
  const y = H * 0.93 - alto;
  g.fillStyle = "rgba(0,0,0,.72)";
  g.beginPath();
  g.roundRect(x, y, W - 2 * x, alto, 28);
  g.fill();
  g.textAlign = "center";
  g.textBaseline = "top";
  let yy = y + 20;
  for (const l of lineas) {
    g.font = `${l.peso} ${l.tam}px system-ui, -apple-system, sans-serif`;
    g.fillStyle = l.color;
    g.fillText(l.texto, W / 2, yy, W - 2 * x - 30);
    yy += l.tam * 1.35;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function Carta({ carta, control, flotar }: { carta: CartaVista; control: React.RefObject<Control>; flotar: boolean }) {
  const grupo = useRef<THREE.Group>(null);
  const vuelta = useRef(0);
  const rareza = RAREZAS[carta.rareza];
  const [cara, dorso] = useTexture([imagenCarta(carta.id), dorsoCarta(carta)], (ts) => {
    for (const t of ts) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
    }
  });
  const texDorso = useMemo(() => texturaDorso(dorso.image as HTMLImageElement, carta), [dorso, carta]);
  useEffect(() => () => texDorso.dispose(), [texDorso]);

  const canto = useMemo(() => materialCanto(cara, rareza.color), [cara, rareza.color]);
  useEffect(() => () => canto.dispose(), [canto]);

  const holo = HOLO[carta.rareza];

  useFrame(({ clock }, dt) => {
    const g = grupo.current;
    const c = control.current;
    if (!g || !c) return;
    const t = clock.elapsedTime;
    // Vaivén suave cuando nadie la toca
    const vaivenX = flotar && !c.tocando ? Math.sin(t * 0.7) * 0.08 : 0;
    const vaivenY = flotar && !c.tocando ? Math.sin(t * 0.55) * 0.14 : 0;
    const k = Math.min(1, dt * 7);
    g.rotation.x += (c.objetivo.y * 0.45 + vaivenX - g.rotation.x) * k;
    vuelta.current += ((c.girada ? Math.PI : 0) - vuelta.current) * Math.min(1, dt * 5);
    g.rotation.y += (c.objetivo.x * 0.6 + vaivenY + vuelta.current - g.rotation.y) * k;
    g.position.y = flotar ? Math.sin(t * 1.1) * 0.025 : 0;
  });

  // Cara y dorso: la imagen se ve con su color real (emisiva) y encima lleva
  // barniz y brillo holográfico, que reflejan la luz al inclinar la carta
  const caraProps = {
    transparent: true,
    alphaTest: 0.5,
    roughness: 0.32,
    metalness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    iridescence: holo,
    iridescenceIOR: 1.6,
    iridescenceThicknessRange: [120, 900] as [number, number],
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 0.78,
    envMapIntensity: 0.9,
  };

  return (
    <group ref={grupo}>
      {Array.from({ length: CAPAS }, (_, i) => (
        <mesh key={i} material={canto} position-z={-GROSOR / 2 + (GROSOR * i) / (CAPAS - 1)}>
          <planeGeometry args={[ANCHO, ALTO]} />
        </mesh>
      ))}
      <mesh position-z={GROSOR / 2 + 0.001}>
        <planeGeometry args={[ANCHO, ALTO]} />
        <meshPhysicalMaterial map={cara} emissiveMap={cara} {...caraProps} />
      </mesh>
      <mesh position-z={-GROSOR / 2 - 0.001} rotation-y={Math.PI}>
        <planeGeometry args={[ANCHO, ALTO]} />
        <meshPhysicalMaterial map={texDorso} emissiveMap={texDorso} {...caraProps} iridescence={0} />
      </mesh>
    </group>
  );
}

export default function CartaWebGL({
  carta,
  ancho,
  control,
  flotar = true,
  onListo,
  onPerdida,
}: {
  carta: CartaVista;
  ancho: number;
  control: React.RefObject<Control>;
  flotar?: boolean;
  onListo?: () => void;
  onPerdida: () => void; // el móvil ha dejado el lienzo sin gráfica
}) {
  const [preparada, setPreparada] = useState(false);
  const alto = ancho * 1.5;
  const fov = 30;
  const dist = (ALTO * MARGEN) / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const rareza = RAREZAS[carta.rareza];
  const brilla = carta.rareza === "legendaria" || carta.rareza === "mítica";
  return (
    <div
      className="pointer-events-none absolute"
      style={{ width: ancho * MARGEN, height: alto * MARGEN, left: -(ancho * (MARGEN - 1)) / 2, top: -(alto * (MARGEN - 1)) / 2 }}
    >
      <Canvas
        dpr={[1, 2]}
        frameloop={preparada ? "always" : "never"}
        // Medir sin contar las animaciones de entrada (que la escalan)
        resize={{ offsetSize: true }}
        flat
        camera={{ fov, position: [0, 0, dist] }}
        gl={{ alpha: true, antialias: true }}
        style={{ background: "transparent" }}
      >
        <Vigia3D activo={preparada} onPerdida={onPerdida} />
        <Environment resolution={64} frames={1}>
          <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 3, 2]} scale={[4, 1, 1]} rotation-x={Math.PI / 3} />
          <Lightformer form="rect" intensity={2} color={rareza.color} position={[-3, 0, 2]} scale={[1, 4, 1]} rotation-y={Math.PI / 3} />
          <Lightformer form="rect" intensity={2} color="#ffe3a3" position={[3, -1, 2]} scale={[1, 4, 1]} rotation-y={-Math.PI / 3} />
        </Environment>
        <ambientLight intensity={0.4} />
        <directionalLight position={[1, 2, 3]} intensity={1.2} />
        <Suspense fallback={null}>
          <Carta carta={carta} control={control} flotar={flotar} />
          <Preparar3D onLista={() => setPreparada(true)} />
          <Listo onListo={onListo} ancho={ancho * MARGEN} />
        </Suspense>
        {brilla && (
          <Sparkles
            count={40}
            scale={[ANCHO * 1.5, ALTO * 1.3, 0.6]}
            size={3}
            speed={0.4}
            color={carta.rareza === "mítica" ? "#ff7ab0" : "#fde68a"}
          />
        )}
      </Canvas>
    </div>
  );
}

// Avisa cuando la carta ya se ha pintado bien: imágenes cargadas (está dentro
// del Suspense), subidas a la GPU y el lienzo con su tamaño final. En el iPhone
// los primeros fotogramas salen con la textura aún gris o con el lienzo a otro
// tamaño (la carta pequeña en una esquina), así que se esperan unos cuantos.
function Listo({ onListo, ancho }: { onListo?: () => void; ancho: number }) {
  const { gl, scene } = useThree();
  const buenos = useRef(0);
  const avisado = useRef(false);
  useEffect(() => {
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      for (const t of [m?.map, m?.emissiveMap, m?.bumpMap]) if (t) gl.initTexture(t);
    });
  }, [gl, scene]);
  useFrame(({ size }) => {
    if (avisado.current) return;
    // Solo cuentan los fotogramas con el lienzo ya a su tamaño de verdad
    buenos.current = Math.abs(size.width - ancho) < 2 ? buenos.current + 1 : 0;
    if (buenos.current >= 4) {
      avisado.current = true;
      onListo?.();
    }
  });
  return null;
}
