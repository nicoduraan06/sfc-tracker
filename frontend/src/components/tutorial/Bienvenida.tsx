"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { estaInstalada } from "@/lib/instalar";
import { activarAvisos as darDeAlta, avisosPorApp, getOneSignal } from "@/lib/onesignal";
import { cobrarMision, getPretemporada, marcarTutorial } from "@/lib/pretemporada";
import { EVENTO_TUTORIAL, iniciarTutorial, TUTORIAL_LISTO, tutorialEnCurso } from "@/lib/tutorial";
import { useUsuario } from "@/lib/useUsuario";

// Lo primero que ve alguien al entrar por primera vez (y los que ya estaban
// registrados, una vez): si quiere avisos y si quiere el tutorial. En una
// pizarra de entrenador.

type Paso = "avisos" | "tutorial";

// Páginas donde no se interrumpe (entrar, aceptar una invitación...)
const SIN_BIENVENIDA = ["/login", "/unirse", "/bienvenida"];

// Los avisos se ofrecen una vez en cada móvil (en Android, Chrome y la app instalada
// cuentan como el mismo; en el ordenador, solo con el tutorial). En iPhone y iPad solo se pueden
// activar con la app instalada, y ahí mucha gente ya ha visto el tutorial en
// Safari: al abrirla se le preguntan igualmente, sin tener que ir al perfil.
const CLAVE_OFRECIDOS = "pisalo:avisos-ofrecidos";
const yaOfrecidos = () => {
  try {
    return localStorage.getItem(CLAVE_OFRECIDOS) === "1";
  } catch {
    return true;
  }
};

// ¿Se pueden pedir los avisos aquí y aún no se han pedido?
async function puedePedirAvisos(): Promise<boolean> {
  if (avisosPorApp() || typeof Notification === "undefined" || Notification.permission !== "default") return false;
  const os = await getOneSignal();
  return Boolean(os?.Notifications.isPushSupported());
}

function Pizarra({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="pizarra relative w-full max-w-sm rounded-[1.6rem] px-6 pt-7 pb-6"
      initial={{ y: 60, opacity: 0, rotate: -2 }}
      animate={{ y: 0, opacity: 1, rotate: 0 }}
      exit={{ y: 40, opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
    >
      {/* La tiza y el borrador en la repisa */}
      <div aria-hidden className="absolute -bottom-[6px] left-8 h-2 w-10 rounded-sm bg-[#f3f1e8]/90" />
      <div aria-hidden className="absolute -bottom-[7px] right-10 h-2.5 w-14 rounded-sm bg-[#3b2a1c]" />
      {children}
    </motion.div>
  );
}

// Subrayado de tiza que se dibuja solo
function Subrayado({ retraso = 0.3 }: { retraso?: number }) {
  return (
    <svg viewBox="0 0 200 12" className="mt-0.5 h-3 w-40" aria-hidden>
      <motion.path
        d="M3 8 C 50 3, 110 11, 197 5"
        fill="none"
        stroke="#e8443a"
        strokeWidth="3.5"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: retraso, duration: 0.6, ease: "easeOut" }}
      />
    </svg>
  );
}

function BotonTiza({ children, onClick, principal }: { children: React.ReactNode; onClick: () => void; principal?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        principal
          ? "tiza rounded-full border-2 border-[#f3f1e8] bg-[#f3f1e8]/10 px-5 py-2.5 text-2xl font-bold transition-transform active:scale-95"
          : "tiza px-4 py-2.5 text-xl opacity-75 transition-opacity active:opacity-50"
      }
    >
      {children}
    </button>
  );
}

export default function Bienvenida() {
  const usuario = useUsuario();
  const ruta = usePathname();
  const [pasos, setPasos] = useState<Paso[]>([]);
  const [trabajando, setTrabajando] = useState(false);

  const nombre = (usuario?.user_metadata?.nombre as string | undefined)?.split(" ")[0] ?? "";
  const pausada = SIN_BIENVENIDA.some((r) => ruta.startsWith(r));
  const id = usuario?.id;
  // Una vez que se ha enseñado (o el tutorial ha arrancado), no vuelve a salir
  // hasta que se abra la app de nuevo
  const decidida = useRef(false);

  // Si el tutorial arranca (desde aquí o desde el perfil), la bienvenida se va
  useEffect(() => {
    const cerrar = () => {
      decidida.current = true;
      setPasos([]);
    };
    window.addEventListener(EVENTO_TUTORIAL, cerrar);
    return () => window.removeEventListener(EVENTO_TUTORIAL, cerrar);
  }, []);

  useEffect(() => {
    if (!id || pausada || decidida.current || tutorialEnCurso()) return;
    // En local se puede probar con ?probar-bienvenida aunque no esté activada
    const probar =
      process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).has("probar-bienvenida");
    if (!TUTORIAL_LISTO && !probar) return;
    let vivo = true;
    (async () => {
      const estado = await getPretemporada();
      if (!vivo || decidida.current || tutorialEnCurso()) return;
      if (!probar && !estado) return;
      const soloAvisos = !probar && estado?.tutorial !== null;
      if (soloAvisos && (!(estaInstalada() || /android/i.test(navigator.userAgent)) || yaOfrecidos())) return;
      const conAvisos =
        (await puedePedirAvisos()) ||
        (probar && new URLSearchParams(window.location.search).get("probar-bienvenida") === "avisos");
      const lista: Paso[] = [...(conAvisos ? ["avisos" as const] : []), ...(soloAvisos ? [] : ["tutorial" as const])];
      if (lista.length && vivo && !decidida.current && !tutorialEnCurso()) {
        decidida.current = true;
        setPasos(lista);
        if (conAvisos) {
          try {
            localStorage.setItem(CLAVE_OFRECIDOS, "1");
          } catch {}
        }
      }
    })();
    return () => {
      vivo = false;
    };
  }, [id, pausada]);

  const paso = pasos[0];
  const siguiente = () => setPasos((p) => p.slice(1));

  async function activarAvisos() {
    setTrabajando(true);
    try {
      // La misión de Pretemporada se paga sola (OneSignal tarda un poco en apuntarlo).
      // Si el móvil no consigue darse de alta, el perfil lo explica.
      if ((await darDeAlta()) === "activos") setTimeout(() => cobrarMision("avisos"), 4000);
    } catch (e) {
      console.warn("Avisos", e);
    } finally {
      setTrabajando(false);
      siguiente();
    }
  }

  function empezarTutorial() {
    setPasos([]);
    iniciarTutorial();
  }

  function ahoraNo() {
    setPasos([]);
    marcarTutorial("saltado");
  }

  return (
    <AnimatePresence>
      {paso && (
        <motion.div
          key="fondo"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Bienvenida a PÍSALO"
        >
          <AnimatePresence mode="wait">
            {paso === "avisos" && (
              <Pizarra key="avisos">
                <p className="tiza text-xl opacity-80">Charla técnica</p>
                <h2 className="tiza mt-1 text-4xl leading-none font-bold">
                  ¡Bienvenido{nombre && `, ${nombre}`}!
                </h2>
                <Subrayado />
                <p className="tiza mt-4 text-2xl leading-tight">
                  ¿Quieres que te avise de los goles, la alineación y cuándo se abre la porra?
                </p>
                <p className="mt-3 text-sm text-[#f3f1e8]/70">
                  Ahora el móvil te preguntará si permites las notificaciones. Las puedes quitar o volver a
                  poner cuando quieras en tu perfil.
                </p>
                <div className="mt-6 flex items-center justify-between">
                  <BotonTiza onClick={siguiente}>Ahora no</BotonTiza>
                  <BotonTiza principal onClick={activarAvisos}>
                    {trabajando ? "Un momento…" : "Sí, avísame 🔔"}
                  </BotonTiza>
                </div>
              </Pizarra>
            )}
            {paso === "tutorial" && (
              <Pizarra key="tutorial">
                <p className="tiza text-xl opacity-80">Charla técnica</p>
                <h2 className="tiza mt-1 text-4xl leading-none font-bold">¿Te explico la táctica?</h2>
                <Subrayado />
                {/* Pizarra con jugadas: X, O y una flecha */}
                <svg viewBox="0 0 220 70" className="mt-3 h-16 w-full" aria-hidden>
                  <g fill="none" stroke="#f3f1e8" strokeWidth="3" strokeLinecap="round">
                    <path d="M20 20 l14 14 M34 20 l-14 14" />
                    <circle cx="190" cy="40" r="10" />
                    <motion.path
                      d="M42 30 C 90 0, 130 70, 172 42"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ delay: 0.5, duration: 0.8 }}
                    />
                    <motion.path
                      d="M160 34 l12 8 l-13 6"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 1.25 }}
                    />
                  </g>
                </svg>
                <p className="tiza mt-2 text-2xl leading-tight">
                  En un par de minutos te enseño qué es PÍSALO: la porra, las ligas con tus amigos, el gachapón y los
                  Bilardines.
                </p>
                <p className="tiza mt-2 text-2xl leading-tight text-[#ffd76a]">
                  🎁 Y te llevas 50 Bilardines de regalo.
                </p>
                <div className="mt-6 flex items-center justify-between">
                  <BotonTiza onClick={ahoraNo}>Ahora no</BotonTiza>
                  <BotonTiza principal onClick={empezarTutorial}>
                    Sí, vamos →
                  </BotonTiza>
                </div>
                <p className="mt-3 text-center text-xs text-[#f3f1e8]/55">
                  Siempre podrás verlo desde tu perfil.
                </p>
              </Pizarra>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
