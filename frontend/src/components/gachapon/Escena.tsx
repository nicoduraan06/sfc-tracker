"use client";

import {
  Billboard,
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  PerformanceMonitor,
  Sparkles,
  SpotLight,
  useTexture,
} from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Vigia3D } from "@/components/ui/Vigia3D";
import { RAREZAS, type Rareza } from "@/lib/cartas";

// sala: vista de lejos · moneda: entra el Bilardín · acercando: espera a que gires
// girando: se mezclan las bolas · soltando: sale la bola · bola: espera a que la
// toques · abriendo: se agita y se abre · revelado: la carta (fuera de la escena)
// Color de la bola que sale: roja o blanca (como las de dentro) o dorada en la tirada mejorada
export type ColorBola = "roja" | "blanca" | "dorada";
const COLOR_BOLA: Record<ColorBola, string> = { roja: "#b80f1c", blanca: "#f3eee6", dorada: "#d9a52c" };

export type FaseSala = "sala" | "moneda" | "acercando" | "girando" | "soltando" | "bola" | "abriendo" | "revelado";

// ── Medidas de la máquina (en metros de la escena) ──────────────────────────
const BASE_H = 0.18;
const CUERPO = { abajo: 0.9, arriba: 0.68, alto: 1.5 }; // tronco de cono
const CUERPO_Y0 = BASE_H;
const CUERPO_Y1 = BASE_H + CUERPO.alto;
const GLOBO_R = 1;
const GLOBO_Y = CUERPO_Y1 + 0.95;
const BOLA_R = 0.165;
const MANIVELA = { angulo: 0.6, y: 1.28 };
const VENTANA_Y = 0.6;
const MONEDERO_Y = 1.28;
// Altura de los paneles blancos (deja una franja roja arriba y abajo)
const PANEL = { abajo: BASE_H + 0.08, arriba: BASE_H + 1.5 - 0.08 };

// Radio del cuerpo a una altura dada (para pegar cosas a su superficie)
const radioEn = (y: number) =>
  CUERPO.abajo + (CUERPO.arriba - CUERPO.abajo) * ((y - CUERPO_Y0) / CUERPO.alto);
const INCLINACION = Math.atan((CUERPO.abajo - CUERPO.arriba) / CUERPO.alto);

// Encuadres de la cámara: punto al que mira, dirección desde la que mira y qué
// tiene que caber (ancho y alto en metros). La distancia se calcula según la pantalla.
const CAMARA = {
  lejos: { mira: new THREE.Vector3(0, 2.35, 0), desde: new THREE.Vector3(0, 0.01, 1), ancho: 4.6, alto: 9 },
  maquina: { mira: new THREE.Vector3(0, 2.25, 0), desde: new THREE.Vector3(0, 0.02, 1), ancho: 2.7, alto: 5.2 },
  ranura: { mira: new THREE.Vector3(0, MONEDERO_Y, 0.5), desde: new THREE.Vector3(0.15, 0.1, 1), ancho: 1.5, alto: 1.7 },
};

// ── Materiales ──────────────────────────────────────────────────────────────
function useMateriales() {
  return useMemo(
    () => ({
      rojo: new THREE.MeshPhysicalMaterial({
        color: "#c0101d",
        roughness: 0.16,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      }),
      blanco: new THREE.MeshPhysicalMaterial({
        color: "#f4efe6",
        roughness: 0.28,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
        sheen: 0.4,
      }),
      oro: new THREE.MeshStandardMaterial({ color: "#e3b04e", metalness: 1, roughness: 0.18, envMapIntensity: 1.6 }),
      negro: new THREE.MeshStandardMaterial({ color: "#060606", roughness: 0.7 }),
      cristal: new THREE.MeshPhysicalMaterial({
        color: "#ffffff",
        roughness: 0.02,
        metalness: 0,
        transparent: true,
        opacity: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0,
        envMapIntensity: 2.5,
        depthWrite: false,
      }),
    }),
    [],
  );
}

// ── Texturas hechas con canvas (sin descargar nada) ─────────────────────────

// Bola: mitad del color con el escudo en el ecuador (mapa equirectangular)
function texturaBola(color: string, escudo: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.fillRect(0, 0, 512, 256);
  // El escudo dos veces (delante y detrás), un poco ancho para compensar la esfera
  for (const x of [128, 384]) {
    g.drawImage(escudo, x - 33, 128 - 40, 66, 80);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Banda de arriba con "PÍSALO" en dorado sobre rojo
function texturaRotulo() {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 256;
  const g = c.getContext("2d")!;
  const fondo = g.createLinearGradient(0, 0, 0, 256);
  fondo.addColorStop(0, "#7d0912");
  fondo.addColorStop(0.5, "#c3121f");
  fondo.addColorStop(1, "#6a0710");
  g.fillStyle = fondo;
  g.fillRect(0, 0, 2048, 256);
  const oro = g.createLinearGradient(0, 40, 0, 220);
  oro.addColorStop(0, "#fff1c4");
  oro.addColorStop(0.5, "#e2b458");
  oro.addColorStop(1, "#9c6b1d");
  g.fillStyle = oro;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "700 150px Georgia, 'Times New Roman', serif";
  // Delante (centro del canvas) y detrás (bordes)
  for (const x of [1024, 0, 2048]) {
    g.fillText("PÍSALO", x, 136);
    g.font = "700 90px Georgia, serif";
    g.fillText("❦", x - 330, 132);
    g.fillText("❦", x + 330, 132);
    g.font = "700 150px Georgia, 'Times New Roman', serif";
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Humo: mancha blanca difuminada
function texturaHumo() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,0.9)");
  r.addColorStop(0.4, "rgba(255,255,255,0.35)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Posiciones de las bolas dentro del globo, sin solaparse (siempre las mismas)
function colocarBolas(n: number) {
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const pos: THREE.Vector3[] = [];
  const max = GLOBO_R - BOLA_R - 0.04;
  for (let intento = 0; intento < 6000 && pos.length < n; intento++) {
    const p = new THREE.Vector3(azar() * 2 - 1, azar() * 1.35 - 1, azar() * 2 - 1).multiplyScalar(max);
    if (p.length() > max || p.y > 0.3) continue;
    if (pos.some((q) => q.distanceTo(p) < BOLA_R * 2.02)) continue;
    pos.push(p);
  }
  return pos;
}

// ── Piezas de la máquina ────────────────────────────────────────────────────

// Algo pegado a la superficie del cuerpo, a un ángulo y altura dados
function EnCuerpo({
  angulo,
  y,
  separacion = 0.012,
  children,
}: {
  angulo: number;
  y: number;
  separacion?: number;
  children: React.ReactNode;
}) {
  return (
    <group rotation-y={angulo}>
      <group position={[0, y, radioEn(y) + separacion]} rotation-x={-INCLINACION}>
        {children}
      </group>
    </group>
  );
}

// Escudo pegado a la curva del cuerpo (un trozo de cono, no un plano: así no
// se le meten los bordes dentro de la máquina)
function EscudoCurvo({
  textura,
  angulo,
  y,
  ancho,
}: {
  textura: THREE.Texture;
  angulo: number;
  y: number;
  ancho: number;
}) {
  const alto = ancho * 1.21;
  const rArriba = radioEn(y + alto / 2) + 0.012;
  const rAbajo = radioEn(y - alto / 2) + 0.012;
  const arco = ancho / ((rArriba + rAbajo) / 2);
  return (
    <mesh position-y={y}>
      <cylinderGeometry args={[rArriba, rAbajo, alto, 24, 1, true, angulo - arco / 2, arco]} />
      <meshStandardMaterial map={textura} transparent alphaTest={0.4} roughness={0.35} metalness={0.2} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

function Manivela({
  activa,
  onGirar,
  vuelta,
}: {
  activa: boolean;
  onGirar: () => void;
  vuelta: number; // cambia cuando la página pide que gire sola (no se usa ahora)
}) {
  const giro = useRef(0); // radianes girados (positivo = sentido horario visto de frente)
  const objetivo = useRef<number | null>(null);
  const brazo = useRef<THREE.Group>(null);
  const centro = useRef<THREE.Group>(null);
  const lanzada = useRef(false);
  const arrastre = useRef<{ ultimo: number; acumulado: number } | null>(null);
  const { camera, gl } = useThree();
  const oro = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e0b45a", metalness: 1, roughness: 0.16 }), []);

  useEffect(() => {
    if (activa) lanzada.current = false;
  }, [activa, vuelta]);

  useFrame((_, dt) => {
    if (objetivo.current !== null) {
      giro.current += (objetivo.current - giro.current) * Math.min(1, dt * 7);
      if (Math.abs(objetivo.current - giro.current) < 0.01) objetivo.current = null;
    }
    if (brazo.current) brazo.current.rotation.z = -giro.current;
  });

  // Ángulo del dedo respecto al eje de la manivela, en la pantalla
  function anguloPantalla(x: number, y: number) {
    const p = new THREE.Vector3();
    centro.current!.getWorldPosition(p);
    p.project(camera);
    const r = gl.domElement.getBoundingClientRect();
    const cx = r.left + ((p.x + 1) / 2) * r.width;
    const cy = r.top + ((1 - p.y) / 2) * r.height;
    return Math.atan2(y - cy, x - cx);
  }

  function completar() {
    if (lanzada.current) return;
    lanzada.current = true;
    navigator.vibrate?.(30);
    objetivo.current = Math.ceil(giro.current / (Math.PI * 2)) * Math.PI * 2 + Math.PI * 2;
    onGirar();
  }

  function alPulsar(e: ThreeEvent<PointerEvent>) {
    if (!activa) return;
    e.stopPropagation();
    arrastre.current = { ultimo: anguloPantalla(e.clientX, e.clientY), acumulado: 0 };
    const mover = (ev: PointerEvent) => {
      const a = arrastre.current;
      if (!a) return;
      const nuevo = anguloPantalla(ev.clientX, ev.clientY);
      let d = nuevo - a.ultimo;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      a.ultimo = nuevo;
      if (d > 0) {
        a.acumulado += d;
        giro.current += d;
      }
      if (a.acumulado > Math.PI * 1.6) completar();
    };
    const soltar = () => {
      // Un toque sin girar: la manivela da la vuelta sola
      if (arrastre.current && arrastre.current.acumulado < 0.3) completar();
      arrastre.current = null;
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  }

  return (
    <EnCuerpo angulo={MANIVELA.angulo} y={MANIVELA.y} separacion={0.02}>
      <group
        ref={centro}
        onPointerDown={alPulsar}
        onPointerOver={() => activa && (document.body.style.cursor = "grab")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        {/* Zona invisible más grande para que sea fácil cogerla con el dedo */}
        <mesh visible={false}>
          <circleGeometry args={[0.42, 16]} />
          <meshBasicMaterial />
        </mesh>
        {/* Roseta */}
        <mesh rotation-x={Math.PI / 2} material={oro}>
          <cylinderGeometry args={[0.13, 0.15, 0.05, 32]} />
        </mesh>
        <group ref={brazo} position-z={0.04}>
          <mesh rotation-x={Math.PI / 2} material={oro}>
            <cylinderGeometry args={[0.07, 0.07, 0.07, 24]} />
          </mesh>
          {/* Brazo */}
          <mesh position={[0.15, -0.12, 0.04]} rotation-z={0.9} material={oro}>
            <boxGeometry args={[0.07, 0.36, 0.045]} />
          </mesh>
          {/* Pomo */}
          <mesh position={[0.29, -0.23, 0.11]} rotation-x={Math.PI / 2} material={oro}>
            <cylinderGeometry args={[0.025, 0.025, 0.12, 12]} />
          </mesh>
          <mesh position={[0.29, -0.23, 0.18]} material={oro}>
            <sphereGeometry args={[0.065, 24, 16]} />
          </mesh>
        </group>
      </group>
    </EnCuerpo>
  );
}

// Bolas dentro del globo; se agitan mientras se gira
function Bolas({ agitando, escudo }: { agitando: boolean; escudo: HTMLImageElement }) {
  const posiciones = useMemo(() => colocarBolas(42), []);
  const materiales = useMemo(() => {
    const base = { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 };
    return [
      new THREE.MeshPhysicalMaterial({ ...base, map: texturaBola("#b80f1c", escudo) }),
      new THREE.MeshPhysicalMaterial({ ...base, map: texturaBola("#f3eee6", escudo) }),
    ];
  }, [escudo]);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const giros = useMemo(
    () => posiciones.map((_, i) => new THREE.Euler(i * 0.7, i * 1.9 + 0.4, i * 0.3)),
    [posiciones],
  );
  const fuerza = useRef(0);

  useFrame(({ clock }, dt) => {
    fuerza.current += ((agitando ? 1 : 0) - fuerza.current) * Math.min(1, dt * 5);
    const t = clock.elapsedTime;
    refs.current.forEach((m, i) => {
      if (!m) return;
      const p = posiciones[i];
      const f = fuerza.current;
      m.position.set(
        p.x + Math.sin(t * 13 + i * 1.7) * 0.07 * f,
        p.y + Math.abs(Math.sin(t * 11 + i * 2.3)) * 0.16 * f + Math.sin(t * 0.8 + i) * 0.004,
        p.z + Math.cos(t * 12 + i * 1.1) * 0.07 * f,
      );
      m.rotation.set(giros[i].x + t * 6 * f, giros[i].y + t * 4 * f, giros[i].z);
    });
  });

  return (
    <group position-y={GLOBO_Y}>
      {posiciones.map((p, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          position={p}
          rotation={giros[i]}
          material={materiales[i % 2]}
        >
          <sphereGeometry args={[BOLA_R, 24, 16]} />
        </mesh>
      ))}
    </group>
  );
}

// Cuántas veces se agita la bola antes de abrirse (más suspense cuanto más rara)
const SACUDIDAS: Record<Rareza, number> = { común: 1, rara: 1, "muy rara": 2, épica: 2, legendaria: 3, mítica: 3 };
const DUR_SACUDIDA = 0.85;
const DUR_APERTURA = 1.1;

// La bola premiada: sale por la ventanilla, rueda por el suelo, sube hasta
// ponerse delante de ti y, al tocarla, se agita y se abre en dos mitades con un
// estallido del color de la rareza.
function BolaPremiada({
  fase,
  rareza,
  colorBola,
  escudo,
  onAbrir,
  onAbierta,
}: {
  fase: FaseSala;
  rareza: Rareza | null;
  colorBola: ColorBola;
  escudo: HTMLImageElement;
  onAbrir: () => void;
  onAbierta: () => void;
}) {
  const grupo = useRef<THREE.Group>(null);
  const entera = useRef<THREE.Mesh>(null);
  const arriba = useRef<THREE.Group>(null);
  const abajo = useRef<THREE.Group>(null);
  const luz = useRef<THREE.PointLight>(null);
  const chispas = useRef<THREE.Points>(null);
  const inicioFase = useRef<{ fase: FaseSala; t: number } | null>(null);
  const suelo = useRef(new THREE.Vector3());
  const avisada = useRef(false);
  const { camera, gl, scene } = useThree();

  const color = new THREE.Color(rareza ? RAREZAS[rareza].color : "#ffffff");
  // Los tres colores de bola se preparan al entrar (no al tirar): crear el
  // material y su textura en plena tirada daba un tirón al aparecer la bola
  const materiales = useMemo(() => {
    const crear = (c: ColorBola) =>
      new THREE.MeshPhysicalMaterial({
        roughness: c === "dorada" ? 0.25 : 0.15,
        metalness: c === "dorada" ? 0.85 : 0,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        map: texturaBola(COLOR_BOLA[c], escudo),
        emissive: new THREE.Color("#000000"),
        side: THREE.DoubleSide,
        transparent: true,
      });
    return { roja: crear("roja"), blanca: crear("blanca"), dorada: crear("dorada") };
  }, [escudo]);
  const material = materiales[colorBola];

  // Texturas subidas a la gráfica y sombreadores compilados con cada color
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const g = grupo.current;
      const m = entera.current;
      if (!g || !m) return;
      const antes = { visible: g.visible, material: m.material };
      g.visible = true;
      for (const mat of Object.values(materiales)) {
        if (mat.map) gl.initTexture(mat.map);
        m.material = mat;
        gl.compile(scene, camera);
      }
      m.material = antes.material;
      g.visible = antes.visible;
    });
    return () => cancelAnimationFrame(id);
  }, [materiales, gl, scene, camera]);
  const interior = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#f4efe6", roughness: 0.5, side: THREE.BackSide, transparent: true }),
    [],
  );
  // Chispas del estallido: direcciones al azar (siempre las mismas)
  const N = 70;
  const direcciones = useMemo(() => direccionesChispas(N), []);
  const posChispas = useMemo(() => new Float32Array(N * 3), []);
  // Se animan cada fotograma: se guardan en una ref para poder cambiarlos
  const mats = useRef({ material, interior });
  useEffect(() => {
    mats.current = { material, interior };
  }, [material, interior]);

  const zVentana = radioEn(VENTANA_Y);
  const R = 0.14;

  useFrame(({ clock }) => {
    const g = grupo.current;
    if (!g) return;
    const { material: mat, interior: inte } = mats.current;
    const visible = fase === "soltando" || fase === "bola" || fase === "abriendo";
    g.visible = visible;
    if (!visible) {
      inicioFase.current = null;
      avisada.current = false;
      return;
    }
    if (inicioFase.current?.fase !== fase) inicioFase.current = { fase, t: clock.elapsedTime };
    const t = clock.elapsedTime - inicioFase.current.t;

    // Delante de la cámara (donde la bola espera a que la toques)
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const delante = camera.position.clone().add(dir.multiplyScalar(2.6)).add(new THREE.Vector3(0, -0.05, 0));

    entera.current!.visible = fase !== "abriendo" || t < SACUDIDAS[rareza ?? "común"] * DUR_SACUDIDA;
    arriba.current!.visible = abajo.current!.visible = !entera.current!.visible;

    if (fase === "soltando") {
      let y: number;
      let z: number;
      if (t < 0.22) {
        y = VENTANA_Y - 0.05;
        z = zVentana - 0.1 + (t / 0.22) * 0.3;
      } else if (t < 0.5) {
        const k = (t - 0.22) / 0.28;
        y = VENTANA_Y - 0.05 + (R - (VENTANA_Y - 0.05)) * k * k;
        z = zVentana + 0.2 + k * 0.35;
      } else if (t < 0.8) {
        const k = (t - 0.5) / 0.3;
        y = R + Math.sin(k * Math.PI) * 0.22;
        z = zVentana + 0.55 + k * 0.3;
      } else {
        const k = Math.min(1, (t - 0.8) / 0.45);
        y = R + Math.sin(Math.min(1, k * 2) * Math.PI) * 0.04;
        z = zVentana + 0.85 + (1 - (1 - k) * (1 - k)) * 0.5;
      }
      g.position.set(0.02, y, z);
      g.rotation.set(z / R, 0, 0);
      g.scale.setScalar(1);
      suelo.current.copy(g.position);
      mat.emissive.set("#000000");
    } else if (fase === "bola") {
      // Sube desde el suelo hasta ponerse delante, girando para enseñar el escudo
      // Arranca y frena suave (antes salía disparada de golpe hacia la cámara)
      const k = Math.min(1, t / 1.1);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      g.position.lerpVectors(suelo.current, delante, e);
      g.position.y += Math.sin(e * Math.PI) * 0.4 + (k === 1 ? Math.sin(t * 2) * 0.03 : 0);
      g.rotation.set((1 - e) * 4, (1 - e) * Math.PI * 2 + (k === 1 ? Math.sin(t * 1.3) * 0.15 : 0), 0);
      g.scale.setScalar(1 + e * 0.9);
    } else if (fase === "abriendo") {
      const r = rareza ?? "común";
      const n = SACUDIDAS[r];
      const finSacudidas = n * DUR_SACUDIDA;
      g.position.copy(delante);
      g.scale.setScalar(1.9);
      const gorda = r === "épica" || r === "legendaria" || r === "mítica";
      if (t < finSacudidas) {
        // Sacudidas, cada vez más fuertes; las raras empiezan a brillar
        const i = Math.floor(t / DUR_SACUDIDA);
        const k = (t % DUR_SACUDIDA) / DUR_SACUDIDA;
        const fuerza = k < 0.6 ? Math.sin((k / 0.6) * Math.PI * 4) * (0.25 + i * 0.12) : 0;
        g.rotation.set(0, 0, fuerza);
        g.position.x += fuerza * 0.12;
        if (k < 0.05) navigator.vibrate?.(gorda ? 50 : 20);
        const brillo = gorda ? (t / finSacudidas) * 0.9 : 0;
        mat.emissive.copy(color).multiplyScalar(brillo);
        if (luz.current) {
          luz.current.color.copy(color);
          luz.current.intensity = (gorda ? 6 : 2) * (t / finSacudidas);
        }
      } else {
        // Se abre: las mitades salen volando y estallan las chispas
        const k = Math.min(1, (t - finSacudidas) / DUR_APERTURA);
        const e = 1 - Math.pow(1 - k, 3);
        g.rotation.set(0, 0, 0);
        arriba.current!.position.set(-0.25 * e, 0.6 * e, 0.1 * e);
        arriba.current!.rotation.set(-0.6 * e, 0, 0.9 * e);
        abajo.current!.position.set(0.25 * e, -0.55 * e, 0.1 * e);
        abajo.current!.rotation.set(0.5 * e, 0, -0.7 * e);
        mat.opacity = inte.opacity = 1 - Math.max(0, (k - 0.5) / 0.5);
        if (luz.current) luz.current.intensity = (gorda ? 14 : 5) * (1 - k);
        const p = posChispas;
        direcciones.forEach((d, j) => {
          p[j * 3] = d.x * e * 0.9;
          p[j * 3 + 1] = d.y * e * 0.9 - k * k * 0.2;
          p[j * 3 + 2] = d.z * e * 0.5;
        });
        if (chispas.current) {
          chispas.current.geometry.attributes.position.needsUpdate = true;
          (chispas.current.material as THREE.PointsMaterial).opacity = 1 - k;
          (chispas.current.material as THREE.PointsMaterial).color.copy(color);
        }
        if (k > 0.35 && !avisada.current) {
          avisada.current = true;
          navigator.vibrate?.(gorda ? [80, 40, 120] : 40);
          onAbierta();
        }
      }
    }
    if (fase !== "abriendo") {
      mat.opacity = inte.opacity = 1;
      if (luz.current) luz.current.intensity = 0;
      arriba.current!.position.set(0, 0, 0);
      abajo.current!.position.set(0, 0, 0);
      arriba.current!.rotation.set(0, 0, 0);
      abajo.current!.rotation.set(0, 0, 0);
      posChispas.fill(0);
    }
  });

  return (
    <group ref={grupo} visible={false}>
      <mesh
        ref={entera}
        material={material}
        onClick={(e) => {
          if (fase !== "bola") return;
          e.stopPropagation();
          onAbrir();
        }}
        onPointerOver={() => fase === "bola" && (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <sphereGeometry args={[R, 40, 24]} />
      </mesh>
      {/* Las dos mitades (se ven al abrirse) */}
      <group ref={arriba} visible={false}>
        <mesh material={material}>
          <sphereGeometry args={[R, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <mesh material={interior}>
          <sphereGeometry args={[R * 0.97, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      </group>
      <group ref={abajo} visible={false}>
        <mesh material={material}>
          <sphereGeometry args={[R, 40, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        </mesh>
        <mesh material={interior}>
          <sphereGeometry args={[R * 0.97, 40, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        </mesh>
      </group>
      <pointLight ref={luz} intensity={0} distance={4} />
      <points ref={chispas} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[posChispas, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.035} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
      </points>
    </group>
  );
}

// Direcciones al azar (siempre las mismas) para las chispas del estallido
function direccionesChispas(n: number) {
  let semilla = 11;
  const azar = () => {
    semilla = (semilla * 16807) % 2147483647;
    return semilla / 2147483647;
  };
  return Array.from({ length: n }, () =>
    new THREE.Vector3(azar() * 2 - 1, azar() * 2 - 1, azar() * 2 - 1).normalize().multiplyScalar(0.6 + azar() * 1.4),
  );
}

// El Bilardín: aparece delante, vuela hasta la ranura y entra de canto
function Moneda({ activa, onDentro }: { activa: boolean; onDentro: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const inicio = useRef<{ t: number; desde: THREE.Vector3 } | null>(null);
  const avisada = useRef(false);
  const { camera } = useThree();
  const cara = useTexture("/bilardin.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  });
  const materiales = useMemo(() => {
    const canto = new THREE.MeshStandardMaterial({ color: "#c9952f", metalness: 1, roughness: 0.25 });
    const frente = new THREE.MeshStandardMaterial({ map: cara, metalness: 0.6, roughness: 0.3, transparent: true });
    return [canto, frente, frente];
  }, [cara]);
  const RM = 0.085;
  const ranura = new THREE.Vector3(0, MONEDERO_Y, radioEn(MONEDERO_Y) + 0.07);

  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    if (!activa) {
      g.visible = false;
      inicio.current = null;
      avisada.current = false;
      return;
    }
    if (!inicio.current) {
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      inicio.current = {
        t: clock.elapsedTime,
        desde: camera.position.clone().add(dir.multiplyScalar(1.2)).add(new THREE.Vector3(0.1, -0.35, 0)),
      };
    }
    const t = clock.elapsedTime - inicio.current.t;
    g.visible = t < 1.75;
    const delante = ranura.clone().add(new THREE.Vector3(0, 0, 0.35));
    if (t < 1.05) {
      // Vuela girando sobre sí misma hasta quedar delante de la ranura
      const k = Math.min(1, t / 1.05);
      const e = 1 - Math.pow(1 - k, 3);
      g.position.lerpVectors(inicio.current.desde, delante, e);
      g.position.y += Math.sin(k * Math.PI) * 0.25;
      g.rotation.set(Math.PI / 2 + (1 - e) * Math.PI * 6, 0, 0);
    } else if (t < 1.35) {
      // Se pone de canto
      const k = (t - 1.05) / 0.3;
      g.position.copy(delante);
      g.rotation.set(Math.PI / 2, 0, k * (Math.PI / 2));
    } else {
      // Entra por la ranura
      const k = Math.min(1, (t - 1.35) / 0.35);
      g.position.lerpVectors(delante, ranura.clone().add(new THREE.Vector3(0, 0, -0.12)), k * k);
      g.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    }
    if (t > 1.8 && !avisada.current) {
      avisada.current = true;
      navigator.vibrate?.([15, 40, 25]);
      onDentro();
    }
  });

  return (
    <group ref={ref} visible={false}>
      <mesh material={materiales}>
        <cylinderGeometry args={[RM, RM, 0.014, 48]} />
      </mesh>
    </group>
  );
}

type Avisos = {
  onGirar: () => void;
  onMonedaDentro: () => void;
  onAbrir: () => void;
  onAbierta: () => void;
};

function Maquina({
  fase,
  rareza,
  colorBola,
  ...avisos
}: { fase: FaseSala; rareza: Rareza | null; colorBola: ColorBola } & Avisos) {
  const m = useMateriales();
  const escudoTex = useTexture("/escudo-gachapon.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  });
  // Escudo de remate, todo dorado y con relieve
  const escudoOro = useTexture("/escudo-oro.webp", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  });
  const escudoImg = escudoTex.image as HTMLImageElement;
  const rotulo = useMemo(() => texturaRotulo(), []);

  const rCuello = 0.62;

  return (
    <group>
      {/* Peana */}
      <mesh position-y={BASE_H / 2} material={m.rojo}>
        <cylinderGeometry args={[0.98, 1.02, BASE_H, 64]} />
      </mesh>
      <mesh position-y={0.012} rotation-x={Math.PI / 2} material={m.oro}>
        <torusGeometry args={[1.02, 0.022, 12, 96]} />
      </mesh>
      <mesh position-y={BASE_H} rotation-x={Math.PI / 2} material={m.oro}>
        <torusGeometry args={[0.97, 0.026, 12, 96]} />
      </mesh>

      {/* Cuerpo rojo con paneles blancos y filos dorados */}
      <mesh position-y={CUERPO_Y0 + CUERPO.alto / 2} material={m.rojo}>
        <cylinderGeometry args={[CUERPO.arriba, CUERPO.abajo, CUERPO.alto, 96]} />
      </mesh>
      {/* Paneles blancos: misma inclinación que el cuerpo (el radio se calcula en
          su borde de arriba y de abajo), para que el rojo no asome por encima */}
      {[0.36, -1.26, Math.PI + 0.36, Math.PI - 1.26].map((inicio) => (
        <group key={inicio}>
          <mesh position-y={CUERPO_Y0 + CUERPO.alto / 2} material={m.blanco}>
            <cylinderGeometry
              args={[radioEn(PANEL.arriba) + 0.01, radioEn(PANEL.abajo) + 0.01, PANEL.arriba - PANEL.abajo, 64, 1, true, inicio, 0.9]}
            />
          </mesh>
          {/* Filos dorados arriba y abajo: la unión con el rojo es una línea limpia */}
          {[PANEL.arriba, PANEL.abajo].map((y) => (
            <mesh key={y} position-y={y} material={m.oro}>
              <cylinderGeometry args={[radioEn(y) + 0.016, radioEn(y) + 0.016, 0.018, 64, 1, true, inicio, 0.9]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Filos dorados de los paneles */}
      {[0.36, 1.26, -0.36, -1.26].map((a) => (
        <group key={a} rotation-y={a}>
          <mesh
            position={[0, CUERPO_Y0 + CUERPO.alto / 2, (CUERPO.abajo + CUERPO.arriba) / 2 + 0.01]}
            rotation-x={-INCLINACION}
            material={m.oro}
          >
            <boxGeometry args={[0.022, CUERPO.alto - 0.14, 0.018]} />
          </mesh>
        </group>
      ))}
      <mesh position-y={CUERPO_Y1} rotation-x={Math.PI / 2} material={m.oro}>
        <torusGeometry args={[CUERPO.arriba + 0.01, 0.028, 12, 96]} />
      </mesh>

      {/* Escudos de los paneles */}
      {/* Los dos a la misma altura y en el centro de su panel */}
      <EscudoCurvo textura={escudoTex} angulo={-0.81} y={0.78} ancho={0.32} />
      <EscudoCurvo textura={escudoTex} angulo={0.81} y={0.78} ancho={0.32} />

      {/* Placa dorada del monedero */}
      <EnCuerpo y={MONEDERO_Y} angulo={0} separacion={0.02}>
        <mesh>
          <boxGeometry args={[0.36, 0.36, 0.04]} />
          {/* Oro cepillado: más mate para que no la queme el foco de frente */}
          <meshStandardMaterial color="#b9852a" metalness={1} roughness={0.5} envMapIntensity={0.9} />
        </mesh>
        <mesh position-z={0.022} material={m.negro}>
          <boxGeometry args={[0.03, 0.2, 0.01]} />
        </mesh>
        <mesh position-z={0.021} rotation-x={Math.PI / 2} material={m.oro}>
          <torusGeometry args={[0.11, 0.009, 8, 40]} />
        </mesh>
      </EnCuerpo>

      {/* Ventanilla por la que sale la bola */}
      <EnCuerpo y={VENTANA_Y} angulo={0} separacion={0}>
        <mesh position-z={-0.03} material={m.negro}>
          <boxGeometry args={[0.32, 0.34, 0.1]} />
        </mesh>
        {[
          [0, 0.18, 0.38, 0.035],
          [0, -0.18, 0.38, 0.035],
          [-0.175, 0, 0.035, 0.38],
          [0.175, 0, 0.035, 0.38],
        ].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0.02]} material={m.oro}>
            <boxGeometry args={[w, h, 0.03]} />
          </mesh>
        ))}
      </EnCuerpo>

      <Manivela activa={fase === "acercando"} onGirar={avisos.onGirar} vuelta={0} />

      {/* Cuello entre el cuerpo y el globo */}
      <mesh position-y={CUERPO_Y1 + 0.07} material={m.rojo}>
        <cylinderGeometry args={[rCuello, CUERPO.arriba, 0.14, 64]} />
      </mesh>
      <mesh position-y={CUERPO_Y1 + 0.14} rotation-x={Math.PI / 2} material={m.oro}>
        <torusGeometry args={[rCuello + 0.005, 0.022, 12, 96]} />
      </mesh>

      {/* Globo de cristal con las bolas */}
      <Bolas agitando={fase === "girando"} escudo={escudoImg} />
      <mesh position-y={GLOBO_Y} material={m.cristal} renderOrder={2}>
        <sphereGeometry args={[GLOBO_R, 64, 48]} />
      </mesh>

      {/* Tapa con el rótulo PÍSALO */}
      <group position-y={GLOBO_Y + GLOBO_R * 0.82}>
        <mesh rotation-x={Math.PI / 2} material={m.oro}>
          <torusGeometry args={[0.6, 0.026, 12, 96]} />
        </mesh>
        <mesh position-y={0.15}>
          <cylinderGeometry args={[0.64, 0.6, 0.3, 96, 1, true, -Math.PI, Math.PI * 2]} />
          <meshPhysicalMaterial map={rotulo} roughness={0.25} clearcoat={1} metalness={0.1} side={THREE.DoubleSide} />
        </mesh>
        <mesh position-y={0.3} rotation-x={Math.PI / 2} material={m.oro}>
          <torusGeometry args={[0.645, 0.024, 12, 96]} />
        </mesh>
        <mesh position-y={0.31} material={m.rojo}>
          <cylinderGeometry args={[0.5, 0.64, 0.05, 64]} />
        </mesh>
        {/* Escudo de remate */}
        <group position={[0, 0.72, 0]}>
          <mesh position={[0, -0.12, -0.05]} material={m.oro}>
            <boxGeometry args={[0.06, 0.42, 0.04]} />
          </mesh>
          <mesh>
            <planeGeometry args={[0.62, 0.62 * 1.21]} />
            <meshStandardMaterial
              map={escudoOro}
              bumpMap={escudoOro}
              bumpScale={2.5}
              transparent
              alphaTest={0.4}
              metalness={0.85}
              roughness={0.28}
              envMapIntensity={1.8}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      </group>

      <Moneda activa={fase === "moneda"} onDentro={avisos.onMonedaDentro} />
      <BolaPremiada
        fase={fase}
        rareza={rareza}
        colorBola={colorBola}
        escudo={escudoImg}
        onAbrir={avisos.onAbrir}
        onAbierta={avisos.onAbierta}
      />
    </group>
  );
}

// Humo que se arrastra por el suelo alrededor de la máquina
function Humo() {
  const textura = useMemo(() => texturaHumo(), []);
  const nubes = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        const d = 1.6 + (i % 4) * 0.9;
        return { x: Math.cos(a) * d, z: Math.sin(a) * d - 0.5, s: 2.4 + (i % 3) * 1.1, v: 0.05 + (i % 5) * 0.02, f: i };
      }),
    [],
  );
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    refs.current.forEach((g, i) => {
      if (!g) return;
      const n = nubes[i];
      g.position.x = n.x + Math.sin(t * n.v + n.f) * 0.6;
      g.position.z = n.z + Math.cos(t * n.v * 0.8 + n.f) * 0.4;
    });
  });
  return (
    <>
      {nubes.map((n, i) => (
        <group
          key={i}
          ref={(g) => {
            refs.current[i] = g;
          }}
          position={[n.x, 0.35, n.z]}
        >
          <Billboard>
            <mesh scale={[n.s * 1.6, n.s * 0.55, 1]}>
              <planeGeometry />
              <meshBasicMaterial map={textura} transparent opacity={0.2} depthWrite={false} color="#e6ddd2" />
            </mesh>
          </Billboard>
        </group>
      ))}
    </>
  );
}

// Órbita libre: en la sala se puede girar alrededor de la máquina con el dedo
type Orbita = { az: number; el: number; velAz: number; arrastrando: boolean };

// Mueve la cámara con suavidad entre encuadres. La distancia se calcula para que
// quepa el ancho y el alto pedidos en cualquier pantalla (móvil o escritorio).
// Al tirar, la cámara vuelve sola al frente de la máquina.
function Camara({ fase, orbita }: { fase: FaseSala; orbita: React.RefObject<Orbita> }) {
  const mira = useRef(CAMARA.lejos.mira.clone());
  // El mismo objeto que mueve el dedo (se guarda en una ref propia para animarlo)
  const estado = useRef(orbita.current);
  const dist = useRef(0);
  const desde = useRef(CAMARA.lejos.desde.clone().normalize());
  const { camera, size } = useThree();
  useFrame((_, dt) => {
    const o = estado.current;
    const enSala = fase === "sala";
    if (enSala) {
      // Inercia al soltar el dedo
      if (!o.arrastrando) {
        o.az += o.velAz * dt;
        o.velAz *= Math.exp(-dt * 2.5);
      }
    } else {
      // De vuelta al frente por el camino más corto
      o.az = Math.atan2(Math.sin(o.az), Math.cos(o.az));
      o.velAz = 0;
      const k = Math.min(1, dt * 3);
      o.az += (0 - o.az) * k;
      o.el += (0 - o.el) * k;
    }
    const d = enSala ? CAMARA.lejos : fase === "moneda" ? CAMARA.ranura : CAMARA.maquina;
    const cam = camera as THREE.PerspectiveCamera;
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const tanH = tanV * (size.width / size.height);
    const objetivo = Math.max(d.ancho / 2 / tanH, d.alto / 2 / tanV);
    // Se suavizan por separado la distancia, la dirección y el punto al que mira,
    // y la posición se calcula sobre la órbita (nunca atraviesa la máquina)
    const k = Math.min(1, dt * 1.8);
    dist.current = dist.current === 0 ? objetivo * 1.25 : dist.current + (objetivo - dist.current) * k;
    desde.current.lerp(d.desde.clone().normalize(), k).normalize();
    mira.current.lerp(d.mira, k);
    const dir = desde.current
      .clone()
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), -o.el)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), o.az);
    camera.position.copy(dir.multiplyScalar(dist.current).add(mira.current));
    camera.lookAt(mira.current);
  });
  return null;
}

// Compila de antemano todos los materiales (también los de la moneda y la bola,
// que al principio están ocultos) para que no haya tirones cuando aparecen
function Precompilar() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const ocultos: THREE.Object3D[] = [];
      scene.traverse((o) => {
        if (!o.visible) {
          ocultos.push(o);
          o.visible = true;
        }
      });
      gl.compile(scene, camera);
      for (const o of ocultos) o.visible = false;
    });
    return () => cancelAnimationFrame(id);
  }, [gl, scene, camera]);
  return null;
}

// Sombra suave fija bajo la máquina (mucho más ligera que una sombra en tiempo real)
function SombraSuelo() {
  const textura = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,.85)");
    gr.addColorStop(0.55, "rgba(0,0,0,.45)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.004} renderOrder={1}>
      <planeGeometry args={[3, 3]} />
      <meshBasicMaterial map={textura} transparent depthWrite={false} />
    </mesh>
  );
}

export default function Escena({
  fase,
  rareza,
  colorBola,
  onListo,
  onPerdida,
  ligera = false,
  ...avisos
}: {
  fase: FaseSala;
  rareza: Rareza | null;
  colorBola: ColorBola;
  onListo?: () => void;
  onPerdida: () => void; // el móvil ha dejado la escena sin gráfica
  ligera?: boolean; // empezar ya en calidad baja
} & Avisos) {
  const orbita = useRef<Orbita>({ az: 0, el: 0, velAz: 0, arrastrando: false });
  const dedo = useRef<{ x: number; y: number; t: number } | null>(null);
  // Calidad automática: si el móvil no llega a ir fluido, se baja (sin suelo espejo,
  // menos resolución y menos partículas)
  const [baja, setBaja] = useState(ligera);
  const [dpr, setDpr] = useState(ligera ? 1 : 1.5);
  const enSala = fase === "sala";
  // Bajar la calidad cambia el suelo, las partículas y la resolución: eso da un
  // tirón. En mitad de una tirada (justo cuando la bola se acerca, que es lo más
  // pesado) no se hace: se espera a volver a la sala.
  const [bajaPendiente, setBajaPendiente] = useState(false);
  const pedirBaja = () => {
    if (enSala) {
      setDpr(1);
      setBaja(true);
    } else setBajaPendiente(true);
  };
  useEffect(() => {
    if (!enSala || !bajaPendiente) return;
    const t = setTimeout(() => {
      setDpr(1);
      setBaja(true);
      setBajaPendiente(false);
    }, 600);
    return () => clearTimeout(t);
  }, [enSala, bajaPendiente]);

  // Con la carta ya delante, la sala se para: así el móvil no mueve dos escenas
  // 3D a la vez (se espera a que el fondo la tape)
  const [parada, setParada] = useState(false);
  const revelado = fase === "revelado";
  useEffect(() => {
    const t = setTimeout(() => setParada(revelado), revelado ? 900 : 0);
    return () => clearTimeout(t);
  }, [revelado]);

  return (
    <div
      className="size-full touch-none"
      onPointerDown={(e) => {
        if (!enSala) return;
        dedo.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        orbita.current.arrastrando = true;
        orbita.current.velAz = 0;
      }}
      onPointerMove={(e) => {
        const d = dedo.current;
        if (!d || !enSala) return;
        const o = orbita.current;
        const ahora = performance.now();
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        const giro = -dx * 0.009;
        o.az += giro;
        o.el = Math.max(-0.12, Math.min(0.45, o.el + dy * 0.004));
        o.velAz = giro / Math.max(0.008, (ahora - d.t) / 1000);
        dedo.current = { x: e.clientX, y: e.clientY, t: ahora };
      }}
      onPointerUp={() => {
        dedo.current = null;
        orbita.current.arrastrando = false;
      }}
      onPointerCancel={() => {
        dedo.current = null;
        orbita.current.arrastrando = false;
      }}
    >
    <Canvas
      dpr={dpr}
      frameloop={parada ? "never" : "always"}
      camera={{ fov: 30, position: [0, 2.4, 20], near: 0.1, far: 60 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.25, powerPreference: "high-performance" }}
      onCreated={() => onListo?.()}
    >
      <Vigia3D activo={!parada} onPerdida={onPerdida} />
      <PerformanceMonitor
        onDecline={pedirBaja}
        flipflops={2}
        onFallback={pedirBaja}
      />
      <color attach="background" args={["#020203"]} />
      <fog attach="fog" args={["#020203", 10, 30]} />

      {/* Reflejos para el cristal y el oro (generados aquí, sin descargar nada) */}
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={10} color="#fff1d6" position={[0, 6, 1]} rotation-x={Math.PI / 2} scale={[3, 3, 1]} />
        <Lightformer form="rect" intensity={4} color="#ffd9a0" position={[-4, 2, 2]} rotation-y={Math.PI / 2} scale={[1.2, 5, 1]} />
        <Lightformer form="rect" intensity={4} color="#ffd9a0" position={[4, 2, 2]} rotation-y={-Math.PI / 2} scale={[1.2, 5, 1]} />
        <Lightformer form="rect" intensity={2} color="#ff4646" position={[0, 1.5, -4]} scale={[4, 3, 1]} />
        <Lightformer form="ring" intensity={4} color="#ffffff" position={[0, 2.5, 6]} scale={1.2} />
      </Environment>

      <ambientLight intensity={0.05} />
      {/* El rayo de luz celestial que cae sobre la máquina (con cono visible) */}
      <SpotLight
        position={[0, 9.5, 0.4]}
        angle={0.3}
        penumbra={0.6}
        distance={14}
        attenuation={13}
        anglePower={5}
        intensity={520}
        color="#ffdca3"
        opacity={0.55}
      />
      {/* Luz de relleno suave por delante y un contraluz rojo */}
      <pointLight position={[0, 2.2, 5]} intensity={18} distance={14} color="#ffe2c2" />
      <pointLight position={[0, 3, -3]} intensity={20} distance={9} color="#ff2a2a" />

      <Sparkles count={baja ? 40 : 90} scale={[2.4, 8, 2.4]} position={[0, 4.6, 0]} size={2.2} speed={0.22} opacity={0.75} color="#ffe9c4" />

      <Suspense fallback={null}>
        <Maquina fase={fase} rareza={rareza} colorBola={colorBola} {...avisos} />
        <Precompilar />
      </Suspense>
      <SombraSuelo />
      <Humo />

      {/* Suelo mojado que refleja la máquina (en calidad baja, suelo brillante sin espejo) */}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[60, 60]} />
        {baja ? (
          <meshStandardMaterial color="#0c0a0b" metalness={0.7} roughness={0.35} />
        ) : (
          <MeshReflectorMaterial
            blur={[240, 60]}
            resolution={256}
            mixBlur={0.9}
            mixStrength={9}
            roughness={0.55}
            depthScale={1.1}
            minDepthThreshold={0.35}
            maxDepthThreshold={1.4}
            color="#0a0a0c"
            metalness={0.6}
            mirror={0.75}
          />
        )}
      </mesh>

      <Camara fase={fase} orbita={orbita} />
    </Canvas>
    </div>
  );
}

// Las imágenes de la escena se piden en cuanto se descarga este código (así,
// si se precarga desde la barra de navegación, al entrar en la sala ya están)
useTexture.preload("/escudo-gachapon.webp");
useTexture.preload("/escudo-oro.webp");
useTexture.preload("/bilardin.webp");
