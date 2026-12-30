"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import PresentacionBilardin from "@/components/PresentacionBilardin";
import Moneda from "@/components/ui/Moneda";
import { avisarCambioSaldo } from "@/lib/bilardines";
import { cobrarRegaloBienvenida, marcarTutorial } from "@/lib/pretemporada";
import { apuntarTutorialEnCurso, EVENTO_TUTORIAL } from "@/lib/tutorial";

// El tutorial: va por las páginas de verdad, oscurece la pantalla salvo lo que
// explica (marcado con data-tutorial="..."), lo rodea con tiza, le pone una
// flecha y lo explica en una pizarra de entrenador.

type Paso = {
  ruta: string;
  /** valor de data-tutorial de lo que se ilumina (sin él, la pizarra va al centro).
   *  Con varios, el primero que esté en pantalla */
  marca?: string | string[];
  titulo: string;
  texto: string;
  regalo?: boolean;
  /** al llegar, se abre la presentación de la moneda */
  moneda?: boolean;
  /** si lo que explica no está ahora en la app (p. ej. la porra de temporada
   *  fuera de plazo), el paso se salta */
  opcional?: boolean;
};

const PASOS: Paso[] = [
  {
    ruta: "/",
    marca: "partido",
    titulo: "El próximo partido",
    texto:
      "La cuenta atrás para el siguiente partido del Sevilla. Desde aquí haces tu porra y lo sigues en directo, con avisos de la convocatoria, la alineación y cada gol.",
  },
  {
    ruta: "/",
    marca: "partido",
    titulo: "Descanso y MVP",
    texto:
      "En el descanso se abre aquí El Descanso: minijuegos y una trivia que dan Bilardines. Y al acabar, vota al MVP del partido.",
  },
  {
    ruta: "/",
    marca: "sevilla",
    titulo: "Cómo va el Sevilla",
    texto:
      "Más abajo, en el inicio: los próximos partidos, la racha, los últimos resultados, la enfermería y la última hora.",
  },
  {
    ruta: "/",
    marca: "eliminatorias",
    opcional: true,
    titulo: "Copa y Europa",
    texto:
      "Mientras el Sevilla siga vivo, aquí tienes el cuadro entero: cruces, resultados y por dónde iría. Y te avisamos en cuanto salga el rival del sorteo y la fecha y hora del partido.",
  },
  {
    ruta: "/",
    marca: "clasificacion",
    titulo: "Clasificación en directo",
    texto:
      "Mientras se juega, la tabla suma los puntos al momento según cómo vaya cada partido, y debajo de cada equipo ves su marcador y el minuto.",
  },
  {
    ruta: "/",
    marca: "plantilla",
    titulo: "La plantilla",
    texto: "Aquí arriba tienes a todos los jugadores, con su ficha, sus números y su trayectoria.",
  },
  {
    ruta: "/",
    marca: "barra",
    titulo: "Tu vestuario",
    texto: "Por aquí te mueves: Inicio, Porra, Gachapón, Cartas y Noticias.",
  },
  {
    ruta: "/porra",
    marca: ["porra-mercados", "porra"],
    titulo: "Tu boleto",
    texto:
      "Cada partido tienes 10 puntos para apostar antes de que empiece. Puedes hacer apuestas simples, de una sola cosa (gana el Sevilla, 2-0…), o combinadas, juntando varias: pagan más, pero tienen que salir todas. Si sale, ganas lo apostado × la cuota, y con cuota 10 o más, +10 Bilardines.",
  },
  {
    ruta: "/porra",
    marca: ["porra-pestanas", "porra"],
    titulo: "Boletos en directo",
    texto:
      "En Mis boletos ves cómo van durante el partido: lo que se cumple se pone en verde. Lo de un jugador solo vale si es titular; si lo cambian, pasa al que entra. Y una vez cada 5 partidos, tu comodín duplica.",
  },
  {
    ruta: "/porra",
    marca: "porra-temporada",
    opcional: true,
    titulo: "Porra de temporada",
    texto:
      "Una vez al año: acierta el puesto del Sevilla, su máximo goleador y su máximo asistidor. Si clavas las tres, +1.000 Bilardines.",
  },
  {
    ruta: "/ligas",
    marca: "ligas",
    titulo: "Ligas con tus amigos",
    texto:
      "Crea una liga y pásales el código, o únete a la suya. Al cerrar cada ronda, el podio de cada liga se lleva Bilardines.",
  },
  {
    ruta: "/gachapon",
    marca: "gachapon",
    titulo: "El gachapón",
    texto:
      "Cada día tienes una tirada gratis. Las demás cuestan 50 Bilardines, y cada 20 tiradas (las gratis cuentan) te llevas una mejorada (épica o más).",
    regalo: true,
  },
  {
    ruta: "/gachapon",
    marca: "monedas",
    moneda: true,
    titulo: "Tus Bilardines",
    texto:
      "Aquí ves los que tienes. Se ganan en las ligas, con boletos de cuota alta, en El Descanso, completando páginas del álbum y con misiones.",
  },
  {
    ruta: "/cartas",
    marca: "album",
    titulo: "Tu álbum",
    texto: "Colecciona las leyendas del Sevilla. Cada página que completes tiene premio.",
  },
  {
    ruta: "/noticias",
    marca: "noticias",
    titulo: "Noticias",
    texto: "Toda la actualidad del Sevilla: oficiales, rumores, lesiones, cantera… y te avisamos de lo importante.",
  },
  {
    ruta: "/noticias",
    marca: "perfil",
    titulo: "Tu perfil",
    texto:
      "Tu nombre y tu foto, los avisos, tus logros y todas tus apuestas. Al acabar la temporada, aquí te espera tu resumen. Y puedes volver a ver este tutorial.",
  },
  {
    ruta: "/",
    marca: "pretemporada",
    titulo: "¡Al campo!",
    texto:
      "Tus misiones de Pretemporada te esperan en esta esquina, en todas las páginas: complétalas y gana más Bilardines. Lo primero, tu porra del próximo partido. Y luego, ¡a estrenar tus Bilardines en el gachapón!",
  },
];

type Caja = { x: number; y: number; w: number; h: number };

const HOLGURA = 8;

function buscar(marca: string | string[]): HTMLElement | null {
  for (const m of Array.isArray(marca) ? marca : [marca]) {
    // Si hay varias (p. ej. en distintas capas), la que se ve
    const todas = [...document.querySelectorAll<HTMLElement>(`[data-tutorial="${m}"]`)];
    const vista = todas.find((e) => e.getClientRects().length > 0);
    if (vista) return vista;
  }
  return null;
}

// Rectángulo redondeado "a mano" para rodear lo que se explica
function contorno({ x, y, w, h }: Caja, r: number, desvio: number) {
  const d = desvio;
  return `M ${x + r} ${y - d} L ${x + w - r} ${y + d} Q ${x + w + d} ${y} ${x + w} ${y + r}
    L ${x + w - d} ${y + h - r} Q ${x + w} ${y + h + d} ${x + w - r} ${y + h}
    L ${x + r} ${y + h - d} Q ${x - d} ${y + h} ${x} ${y + h - r}
    L ${x + d} ${y + r} Q ${x} ${y - d} ${x + r + 6} ${y - d * 2}`;
}

export default function Tutorial() {
  const router = useRouter();
  const ruta = usePathname();
  const [indice, setIndice] = useState<number | null>(null);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [ventana, setVentana] = useState({ w: 0, h: 0 });
  const [regalo, setRegalo] = useState<"nada" | "dado" | "ya">("nada");
  const pizarraRef = useRef<HTMLDivElement>(null);
  const [altoPizarra, setAltoPizarra] = useState(230);
  // La presentación de la moneda sale una vez por tutorial
  const [moneda, setMoneda] = useState<"pendiente" | "abierta" | "vista">(
    "pendiente",
  );

  const paso = indice !== null ? PASOS[indice] : null;
  // Hacia dónde se va (para saltar los pasos opcionales en el mismo sentido)
  const sentidoRef = useRef(1);
  const ir = useCallback((n: number) => {
    setIndice((i) => {
      if (i === null) return i;
      sentidoRef.current = n >= i ? 1 : -1;
      return Math.max(0, Math.min(PASOS.length - 1, n));
    });
  }, []);

  // Arrancar (desde la bienvenida o el perfil)
  useEffect(() => {
    const empezar = () => {
      setRegalo("nada");
      setMoneda("pendiente");
      sentidoRef.current = 1;
      setIndice(0);
    };
    window.addEventListener(EVENTO_TUTORIAL, empezar);
    return () => window.removeEventListener(EVENTO_TUTORIAL, empezar);
  }, []);

  // Que la bienvenida sepa que el tutorial está abierto (y no salga encima)
  useEffect(() => {
    apuntarTutorialEnCurso(indice !== null);
  }, [indice]);

  // Ir a la página del paso
  useEffect(() => {
    if (paso && ruta !== paso.ruta) router.push(paso.ruta);
  }, [paso, ruta, router]);

  // Buscar lo que hay que iluminar y seguirlo (por si la página se mueve)
  useEffect(() => {
    if (!paso || ruta !== paso.ruta) return;
    let vivo = true;
    let marco = 0;
    let colocado: HTMLElement | null = null;
    let mirado = 0;
    const inicio = performance.now();
    const t0 = setTimeout(() => {
      if (vivo) {
        setCaja(null);
        setBuscando(true);
      }
    }, 0);

    const seguir = () => {
      if (!vivo) return;
      setVentana((v) =>
        v.w === window.innerWidth && v.h === window.innerHeight
          ? v
          : { w: window.innerWidth, h: window.innerHeight },
      );
      const alto = pizarraRef.current?.offsetHeight;
      if (alto) setAltoPizarra((a) => (Math.abs(a - alto) < 1 ? a : alto));
      const el = paso.marca ? buscar(paso.marca) : null;
      if (el) {
        // Se vuelve a colocar si aparece otra cosa que explicar mejor o si, al
        // terminar de cargar la página, se ha quedado fuera de la pantalla
        const ra = el.getBoundingClientRect();
        const fuera = ra.bottom < 60 || ra.top > window.innerHeight - 40;
        if (colocado !== el || (fuera && performance.now() - mirado > 900)) {
          colocado = el;
          mirado = performance.now();
          // Lo explicado arriba (bajo la cabecera) y la pizarra debajo; si no
          // cabe todo, que al menos se vea entero
          const fijo =
            getComputedStyle(el).position === "fixed" ||
            el.closest("nav, header") !== null;
          if (!fijo)
            window.scrollTo({
              // En la porra, por debajo de las pestañas, que se quedan fijas arriba
              top: window.scrollY + ra.top - (el.dataset.tutorial === "porra-mercados" ? 150 : 76),
              behavior: "smooth",
            });
        }
        const r = el.getBoundingClientRect();
        const nueva = {
          x: r.left - HOLGURA,
          y: r.top - HOLGURA,
          w: r.width + HOLGURA * 2,
          h: r.height + HOLGURA * 2,
        };
        setCaja((c) =>
          c &&
          Math.abs(c.x - nueva.x) < 0.5 &&
          Math.abs(c.y - nueva.y) < 0.5 &&
          Math.abs(c.w - nueva.w) < 0.5 &&
          Math.abs(c.h - nueva.h) < 0.5
            ? c
            : nueva,
        );
        setBuscando(false);
      } else if (paso.opcional && performance.now() - inicio > 1500) {
        // No está ahora en la app: al siguiente (o al anterior, si se iba atrás)
        vivo = false;
        setIndice((i) => (i === null ? i : Math.max(0, Math.min(PASOS.length - 1, i + sentidoRef.current))));
        return;
      } else if (!paso.marca || performance.now() - inicio > 2500) {
        // No está en esta página (o tarda demasiado): la pizarra sola
        setCaja(null);
        setBuscando(false);
      }
      marco = requestAnimationFrame(seguir);
    };
    marco = requestAnimationFrame(seguir);
    return () => {
      vivo = false;
      clearTimeout(t0);
      cancelAnimationFrame(marco);
    };
  }, [paso, ruta]);

  // El regalo de bienvenida, al llegar al gachapón
  useEffect(() => {
    if (!paso?.regalo || regalo !== "nada") return;
    let vivo = true;
    (async () => {
      const dado = await cobrarRegaloBienvenida();
      if (!vivo) return;
      setRegalo(dado ? "dado" : "ya");
      if (dado) avisarCambioSaldo();
    })();
    return () => {
      vivo = false;
    };
  }, [paso, regalo]);

  // Al llegar a la jugada de los Bilardines, la presentación de la moneda
  useEffect(() => {
    if (!paso?.moneda || moneda !== "pendiente" || ruta !== paso.ruta) return;
    const t = setTimeout(() => setMoneda("abierta"), 400);
    return () => clearTimeout(t);
  }, [paso, moneda, ruta]);

  const terminar = useCallback(
    (visto: boolean, destino?: string) => {
      setIndice(null);
      setCaja(null);
      marcarTutorial(visto ? "visto" : "saltado");
      if (destino) router.push(destino);
    },
    [router],
  );

  if (!paso || indice === null) return null;
  const ultimo = indice === PASOS.length - 1;
  const listo = ruta === paso.ruta && !buscando;

  // La pizarra va al hueco libre más grande (encima o debajo de lo iluminado)
  const libreArriba = caja ? caja.y : 0;
  const libreAbajo = caja ? ventana.h - (caja.y + caja.h) : 0;
  const pizarraArriba = caja ? libreArriba > libreAbajo : false;
  const anchoPizarra = Math.min(ventana.w - 24, 380);
  const xPizarra = (ventana.w - anchoPizarra) / 2;
  // Siempre entera en la pantalla: si no, no se podría seguir ni saltar
  const dentro = (y: number) => Math.max(8, Math.min(y, ventana.h - altoPizarra - 16));
  const topPizarra = !caja
    ? Math.max(60, (ventana.h - altoPizarra) / 2)
    : pizarraArriba
      ? dentro(Math.max(56, caja.y - 22 - altoPizarra))
      : dentro(caja.y + caja.h + 22);

  // Flecha de tiza desde la pizarra hasta lo iluminado
  const origen = caja
    ? {
        x: ventana.w / 2 + (caja.x + caja.w / 2 > ventana.w / 2 ? 50 : -50),
        y: pizarraArriba ? topPizarra + altoPizarra + 4 : topPizarra - 4,
      }
    : null;
  const destinoFlecha = caja
    ? {
        x: caja.x + caja.w / 2,
        y: pizarraArriba ? caja.y - 8 : caja.y + caja.h + 8,
      }
    : null;
  const hayFlecha =
    origen && destinoFlecha && Math.abs(destinoFlecha.y - origen.y) > 36;
  const curva =
    origen && destinoFlecha
      ? `M ${origen.x} ${origen.y} Q ${(origen.x + destinoFlecha.x) / 2 + 40} ${(origen.y + destinoFlecha.y) / 2} ${destinoFlecha.x} ${destinoFlecha.y}`
      : "";
  // Punta de la flecha, según hacia dónde llega
  const sentido = pizarraArriba ? 1 : -1;
  const punta = destinoFlecha
    ? `M ${destinoFlecha.x - 11} ${destinoFlecha.y - 12 * sentido} L ${destinoFlecha.x} ${destinoFlecha.y} L ${destinoFlecha.x + 12} ${destinoFlecha.y - 10 * sentido}`
    : "";

  return (
    <>
      <PresentacionBilardin
        abierta={moneda === "abierta"}
        saldo={regalo === "dado" ? 50 : 0}
        encima
        onCerrar={() => setMoneda("vista")}
      />
      <div
        className="fixed inset-0 z-[70]"
        role="dialog"
        aria-modal="true"
        aria-label={`Tutorial: ${paso.titulo}`}
      >
        {/* Fondo oscuro con el hueco de lo que se explica */}
        <svg className="absolute inset-0 size-full" aria-hidden>
          <defs>
            <mask id="tutorial-hueco">
              <rect width="100%" height="100%" fill="white" />
              {caja && listo && (
                <rect
                  x={caja.x}
                  y={caja.y}
                  width={caja.w}
                  height={caja.h}
                  rx={18}
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="rgb(8 18 12 / 0.8)"
            mask="url(#tutorial-hueco)"
          />
          {caja && listo && (
            <g
              key={`${indice}`}
              fill="none"
              stroke="#f3f1e8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <motion.path
                d={contorno(caja, 18, 3)}
                strokeWidth={3}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.7, ease: "easeInOut" }}
              />
              <motion.path
                d={contorno(
                  {
                    x: caja.x - 3,
                    y: caja.y + 2,
                    w: caja.w + 5,
                    h: caja.h - 3,
                  },
                  20,
                  -2,
                )}
                strokeWidth={1.5}
                opacity={0.45}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.7, delay: 0.15, ease: "easeInOut" }}
              />
              {hayFlecha && (
                <>
                  <motion.path
                    d={curva}
                    strokeWidth={3}
                    strokeDasharray="1 0"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.6, delay: 0.55, ease: "easeOut" }}
                  />
                  <motion.path
                    d={punta}
                    strokeWidth={3}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.1 }}
                  />
                </>
              )}
            </g>
          )}
        </svg>

        {/* La pizarra */}
        <AnimatePresence mode="wait">
          {listo && (
            <motion.div
              key={indice}
              ref={pizarraRef}
              className="pizarra absolute rounded-[1.4rem] px-5 pt-4 pb-4"
              style={{
                width: anchoPizarra,
                left: xPizarra,
                top: topPizarra,
              }}
              initial={{
                opacity: 0,
                y: pizarraArriba ? -20 : 20,
                rotate: -1.5,
              }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 26 }}
            >
              <div className="flex items-baseline justify-between">
                <p className="tiza text-lg opacity-70">
                  Jugada {indice + 1} de {PASOS.length}
                </p>
                {!ultimo && (
                  <button
                    type="button"
                    onClick={() => terminar(false)}
                    className="tiza text-lg opacity-70"
                  >
                    Saltar ✕
                  </button>
                )}
              </div>
              <h2 className="tiza text-3xl leading-none font-bold">
                {paso.titulo}
              </h2>
              <svg viewBox="0 0 200 10" className="h-2.5 w-32" aria-hidden>
                <motion.path
                  d="M3 6 C 50 2, 110 9, 197 4"
                  fill="none"
                  stroke="#e8443a"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 0.2, duration: 0.5 }}
                />
              </svg>
              <p className="tiza mt-2 text-[1.35rem] leading-tight">
                {paso.texto}
              </p>

              {paso.regalo && (
                <div className="mt-3 flex items-center gap-3 rounded-2xl bg-black/20 p-3">
                  <motion.div
                    className="shrink-0"
                    initial={{ y: -80, rotate: -200, opacity: 0 }}
                    animate={
                      regalo === "nada" ? {} : { y: 0, rotate: 0, opacity: 1 }
                    }
                    transition={{ type: "spring", stiffness: 180, damping: 12 }}
                  >
                    <Moneda tamano={44} />
                  </motion.div>
                  <p className="tiza text-2xl leading-tight text-[#ffd76a]">
                    {regalo === "nada"
                      ? "Preparando tu regalo…"
                      : regalo === "dado"
                        ? "¡+50 Bilardines de regalo para tu primera tirada!"
                        : "Tu regalo de 50 Bilardines ya lo tenías."}
                  </p>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between">
                {indice > 0 ? (
                  <button
                    type="button"
                    onClick={() => ir(indice - 1)}
                    className="tiza px-2 py-2 text-xl opacity-75"
                  >
                    ← Atrás
                  </button>
                ) : (
                  <span />
                )}
                {ultimo ? (
                  <button
                    type="button"
                    onClick={() => terminar(true, "/porra")}
                    className="tiza rounded-full border-2 border-[#f3f1e8] bg-[#f3f1e8]/10 px-5 py-2 text-2xl font-bold active:scale-95"
                  >
                    Hacer mi porra ⚽
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => ir(indice + 1)}
                    className="tiza rounded-full border-2 border-[#f3f1e8] bg-[#f3f1e8]/10 px-5 py-2 text-2xl font-bold active:scale-95"
                  >
                    Siguiente →
                  </button>
                )}
              </div>
              {ultimo && (
                <div className="mt-2 flex justify-between">
                  <button type="button" onClick={() => terminar(true)} className="tiza px-2 py-1 text-lg opacity-75">
                    Quedarme aquí
                  </button>
                  <button
                    type="button"
                    onClick={() => terminar(true, "/gachapon")}
                    className="tiza px-2 py-1 text-xl font-bold text-[#ffd76a]"
                  >
                    ¡A tirar! 🎰
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
