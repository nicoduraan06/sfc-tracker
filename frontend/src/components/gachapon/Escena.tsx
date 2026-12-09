"use client";

import {
  Billboard,
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  Sparkles,
  SpotLight,
  useTexture,
} from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export type FaseSala = "sala" | "acercando" | "girando" | "soltando" | "revelado";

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

// Radio del cuerpo a una altura dada (para pegar cosas a su superficie)
const radioEn = (y: number) =>
  CUERPO.abajo + (CUERPO.arriba - CUERPO.abajo) * ((y - CUERPO_Y0) / CUERPO.alto);
const INCLINACION = Math.atan((CUERPO.abajo - CUERPO.arriba) / CUERPO.alto);

// Cámara: lejos (la máquina pequeña bajo el foco) y cerca (manivela y ventanilla)
const CAMARA = {
  lejos: { pos: new THREE.Vector3(0, 2.5, 16.5), mira: new THREE.Vector3(0, 2.35, 0) },
  cerca: { pos: new THREE.Vector3(0.7, 1.3, 4.3), mira: new THREE.Vector3(0.18, 0.95, 0) },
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
    g.drawImage(escudo, x - 34, 128 - 38, 68, 76);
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

function Escudo({ textura, ancho }: { textura: THREE.Texture; ancho: number }) {
  return (
    <mesh>
      <planeGeometry args={[ancho, ancho * 1.11]} />
      <meshStandardMaterial map={textura} transparent roughness={0.35} metalness={0.3} />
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
          castShadow
        >
          <sphereGeometry args={[BOLA_R, 32, 20]} />
        </mesh>
      ))}
    </group>
  );
}

// La bola premiada: sale por la ventanilla, cae al suelo, bota y rueda hacia ti
function BolaPremiada({ activa, escudo }: { activa: boolean; escudo: HTMLImageElement }) {
  const ref = useRef<THREE.Mesh>(null);
  const inicio = useRef<number | null>(null);
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        roughness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        map: texturaBola("#b80f1c", escudo),
      }),
    [escudo],
  );
  const zVentana = radioEn(VENTANA_Y);

  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (!activa) {
      inicio.current = null;
      m.visible = false;
      return;
    }
    if (inicio.current === null) inicio.current = clock.elapsedTime;
    const t = clock.elapsedTime - inicio.current;
    m.visible = true;
    const r = 0.14;
    let y: number;
    let z: number;
    if (t < 0.3) {
      // Asoma por la ventanilla
      const k = t / 0.3;
      y = VENTANA_Y - 0.05;
      z = zVentana - 0.1 + k * 0.3;
    } else if (t < 0.65) {
      // Cae al suelo
      const k = (t - 0.3) / 0.35;
      y = VENTANA_Y - 0.05 + (r - (VENTANA_Y - 0.05)) * k * k;
      z = zVentana + 0.2 + k * 0.35;
    } else if (t < 1) {
      // Bote
      const k = (t - 0.65) / 0.35;
      y = r + Math.sin(k * Math.PI) * 0.22;
      z = zVentana + 0.55 + k * 0.3;
    } else {
      // Rueda hacia la cámara y se para
      const k = Math.min(1, (t - 1) / 0.6);
      y = r + Math.sin(Math.min(1, k * 2) * Math.PI) * 0.04;
      z = zVentana + 0.85 + (1 - (1 - k) * (1 - k)) * 0.5;
    }
    m.position.set(0.02, y, z);
    m.rotation.x = z / r;
  });

  return (
    <mesh ref={ref} visible={false} material={material} castShadow>
      <sphereGeometry args={[0.14, 32, 20]} />
    </mesh>
  );
}

function Maquina({
  fase,
  onGirar,
}: {
  fase: FaseSala;
  onGirar: () => void;
}) {
  const m = useMateriales();
  const escudoTex = useTexture("/escudo-gachapon.png", (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  });
  const escudoImg = escudoTex.image as HTMLImageElement;
  const rotulo = useMemo(() => texturaRotulo(), []);

  const rCuello = 0.62;

  return (
    <group>
      {/* Peana */}
      <mesh position-y={BASE_H / 2} material={m.rojo} castShadow receiveShadow>
        <cylinderGeometry args={[0.98, 1.02, BASE_H, 64]} />
      </mesh>
      <mesh position-y={0.012} rotation-x={Math.PI / 2} material={m.oro}>
        <torusGeometry args={[1.02, 0.022, 12, 96]} />
      </mesh>
      <mesh position-y={BASE_H} rotation-x={Math.PI / 2} material={m.oro}>
        <torusGeometry args={[0.97, 0.026, 12, 96]} />
      </mesh>

      {/* Cuerpo rojo con paneles blancos y filos dorados */}
      <mesh position-y={CUERPO_Y0 + CUERPO.alto / 2} material={m.rojo} castShadow receiveShadow>
        <cylinderGeometry args={[CUERPO.arriba, CUERPO.abajo, CUERPO.alto, 96]} />
      </mesh>
      {[0.36, -1.26, Math.PI + 0.36, Math.PI - 1.26].map((inicio) => (
        <mesh key={inicio} position-y={CUERPO_Y0 + CUERPO.alto / 2} material={m.blanco}>
          <cylinderGeometry
            args={[CUERPO.arriba + 0.006, CUERPO.abajo + 0.006, CUERPO.alto - 0.16, 48, 1, true, inicio, 0.9]}
          />
        </mesh>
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
      <EnCuerpo angulo={-0.82} y={1.02}>
        <Escudo textura={escudoTex} ancho={0.36} />
      </EnCuerpo>
      <EnCuerpo angulo={0.82} y={0.62}>
        <Escudo textura={escudoTex} ancho={0.3} />
      </EnCuerpo>

      {/* Placa dorada del monedero */}
      <EnCuerpo y={1.28} angulo={0} separacion={0.02}>
        <mesh material={m.oro}>
          <boxGeometry args={[0.34, 0.3, 0.04]} />
        </mesh>
        <mesh position-z={0.022} material={m.negro}>
          <boxGeometry args={[0.025, 0.13, 0.01]} />
        </mesh>
        <mesh position-z={0.021} rotation-x={Math.PI / 2} material={m.oro}>
          <torusGeometry args={[0.07, 0.008, 8, 32]} />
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

      <Manivela activa={fase === "acercando"} onGirar={onGirar} vuelta={0} />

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
          <mesh position-z={-0.02} material={m.oro}>
            <boxGeometry args={[0.06, 0.42, 0.04]} />
          </mesh>
          <Escudo textura={escudoTex} ancho={0.62} />
        </group>
      </group>

      <BolaPremiada activa={fase === "soltando" || fase === "revelado"} escudo={escudoImg} />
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

// Mueve la cámara con suavidad entre la vista lejana y la cercana. La distancia
// se calcula para que quepa lo importante a lo ancho, también en móviles estrechos
// (ancho visible deseado: 4,6 m de lejos; 2,1 m de cerca)
function Camara({ cerca }: { cerca: boolean }) {
  const mira = useRef(CAMARA.lejos.mira.clone());
  const { camera, size } = useThree();
  useFrame((_, dt) => {
    const destino = cerca ? CAMARA.cerca : CAMARA.lejos;
    const cam = camera as THREE.PerspectiveCamera;
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * (size.width / size.height);
    const base = destino.pos.distanceTo(destino.mira);
    const ancho = cerca ? 2.1 : 4.6;
    const dist = Math.max(base, ancho / 2 / tanH);
    const pos = destino.pos.clone().sub(destino.mira).normalize().multiplyScalar(dist).add(destino.mira);
    const k = Math.min(1, dt * 1.6);
    camera.position.lerp(pos, k);
    mira.current.lerp(destino.mira, k);
    camera.lookAt(mira.current);
  });
  return null;
}

export default function Escena({ fase, onGirar }: { fase: FaseSala; onGirar: () => void }) {
  const cerca = fase !== "sala";
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ fov: 30, position: CAMARA.lejos.pos.toArray(), near: 0.1, far: 60 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.25 }}
    >
      <color attach="background" args={["#020203"]} />
      <fog attach="fog" args={["#020203", 10, 30]} />

      {/* Reflejos para el cristal y el oro (generados aquí, sin descargar nada) */}
      <Environment resolution={256} frames={1}>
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
        castShadow
        shadow-mapSize={[1024, 1024]}
        opacity={0.55}
      />
      {/* Luz de relleno suave por delante y un contraluz rojo */}
      <pointLight position={[0, 2.2, 5]} intensity={18} distance={14} color="#ffe2c2" />
      <pointLight position={[0, 3, -3]} intensity={20} distance={9} color="#ff2a2a" />

      <Sparkles count={90} scale={[2.4, 8, 2.4]} position={[0, 4.6, 0]} size={2.2} speed={0.22} opacity={0.75} color="#ffe9c4" />

      <Suspense fallback={null}>
        <Maquina fase={fase} onGirar={onGirar} />
      </Suspense>
      <Humo />

      {/* Suelo mojado que refleja la máquina */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <MeshReflectorMaterial
          blur={[240, 60]}
          resolution={512}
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
      </mesh>

      <Camara cerca={cerca} />
    </Canvas>
  );
}
