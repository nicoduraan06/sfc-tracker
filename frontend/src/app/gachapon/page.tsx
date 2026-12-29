"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import Revelado from "@/components/cartas/Revelado";
import type { ColorBola, FaseSala } from "@/components/gachapon/Escena";
import Hoja from "@/components/ui/Hoja";
import Moneda from "@/components/ui/Moneda";
import { Barrera3D } from "@/components/ui/Barrera3D";
import { revisarLogros } from "@/lib/avisoLogro";
import { avisarCambioSaldo } from "@/lib/bilardines";
import {
  PROBABILIDADES,
  RAREZAS,
  avisarLigaDeCarta,
  dorsoCarta,
  getEstadoGachapon,
  imagenCarta,
  tirar,
  type EstadoGachapon,
  type ModoTirada,
  type Tirada,
} from "@/lib/cartas";
import { useUsuario } from "@/lib/useUsuario";

type Modo = ModoTirada;
// Las fases están explicadas en FaseSala (components/gachapon/Escena)
type Fase = FaseSala;

// La escena 3D solo se carga en el navegador (Three.js no funciona en el servidor)
const cargarEscena = () => import("@/components/gachapon/Escena");
const Escena = dynamic(cargarEscena, { ssr: false });
// Si se entra directamente, se pide ya, sin esperar a que arranque la página. Se
// mira la dirección porque precargar el enlace del menú también ejecuta esto
if (typeof window !== "undefined" && location.pathname.startsWith("/gachapon")) void cargarEscena().catch(() => {});

// Veces que se vuelve a montar la sala 3D antes de seguir sin ella
const REINTENTOS = 2;
const TOPE_MONEDA = 5000; // la moneda tarda 1,2 s en entrar
const TOPE_CARGA = 12_000; // si se tira antes de que la sala 3D esté lista
const TOPE_TIRADA = 20_000;

// Si a este móvil ya se le ha caído el 3D alguna vez, la sala empieza en ligera
const CLAVE_LIGERA = "gachapon-ligera";
const esLigera = () => {
  try {
    return localStorage.getItem(CLAVE_LIGERA) === "1";
  } catch {
    return false;
  }
};

export default function SalaGachapon() {
  const usuario = useUsuario();
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoGachapon | null>(null);
  const [modo, setModo] = useState<Modo | null>(null);
  const [fase, setFase] = useState<Fase>("sala");
  const [tirada, setTirada] = useState<Tirada | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState(false);
  const [listo, setListo] = useState(false); // la escena 3D ya está pintada
  // Sale una bola roja o blanca al azar, como las que hay dentro de la máquina
  const [colorBola, setColorBola] = useState<ColorBola>("roja");

  // El móvil puede quedarse sin gráfica para el 3D: en la sala se vuelve a montar
  // y, si no hay manera o pasa en plena tirada, se sigue con la bola normal
  const [intento, setIntento] = useState(0);
  const [sin3D, setSin3D] = useState(false);
  const porRemontar = useRef(false);
  const girando = useRef(false);

  function remontar() {
    if (intento >= REINTENTOS) return setSin3D(true);
    setListo(false);
    setIntento(intento + 1);
  }

  function perdida() {
    try {
      localStorage.setItem(CLAVE_LIGERA, "1");
    } catch {}
    if (fase === "sala") remontar();
    else if (fase === "revelado") porRemontar.current = true; // ya se ve la carta: luego
    else setSin3D(true);
  }

  const cargar = useCallback(() => {
    getEstadoGachapon()
      .then((e) => {
        setEstado(e);
        setModo((m) => {
          if (m === "gratis" && e.gratis) return m;
          if (m === "pago" && e.saldo >= e.precio) return m;
          if (m === "mejorada" && (e.mejoradas ?? 0) > 0) return m;
          return e.gratis ? "gratis" : e.saldo >= e.precio ? "pago" : null;
        });
      })
      .catch(() => setError("No se ha podido conectar con la máquina."));
  }, []);

  useEffect(() => {
    if (usuario) cargar();
  }, [usuario, cargar]);

  const cerca = fase !== "sala";

  // Mientras se tira, fuera lo que flota por encima (la ventana de misiones)
  useEffect(() => {
    if (!cerca) return;
    document.body.dataset.tirando = "1";
    // Con la carta ya vista pueden salir los logros (ver CartelLogro); antes no,
    // que "Consigue una legendaria" chafaría la sorpresa
    const t = fase === "revelado" ? setTimeout(() => (document.body.dataset.tirando = "carta"), 3500) : undefined;
    return () => {
      clearTimeout(t);
      delete document.body.dataset.tirando;
    };
  }, [cerca, fase]);

  // Por si la moneda no llega a entrar (el 3D no pinta o no ha cargado)
  useEffect(() => {
    if (fase !== "moneda" || sin3D) return;
    const t = setTimeout(() => setSin3D(true), listo ? TOPE_MONEDA : TOPE_CARGA);
    return () => clearTimeout(t);
  }, [fase, sin3D, listo]);

  // Sin 3D no hay moneda ni manivela que esperar: se tira directamente
  useEffect(() => {
    if (!sin3D || (fase !== "moneda" && fase !== "acercando")) return;
    const t = setTimeout(girar, 600);
    return () => clearTimeout(t);
  });

  function empezar() {
    if (!modo) return;
    setError(null);
    navigator.vibrate?.(15);
    void import("@/components/cartas/CartaWebGL").catch(() => {}); // para cuando salga la carta
    setFase("moneda"); // primero entra el Bilardín; luego ya se puede girar
  }

  async function girar() {
    if (!modo || girando.current || (fase !== "acercando" && !sin3D)) return;
    girando.current = true;
    setFase("girando");
    // La mejorada saca la bola dorada; las demás, roja o blanca al azar
    setColorBola(modo === "mejorada" ? "dorada" : Math.random() < 0.5 ? "roja" : "blanca");
    const espera = new Promise((r) => setTimeout(r, 800));
    try {
      const tope = new Promise<never>((_, no) =>
        setTimeout(() => no(new Error("La conexión va lenta. Si la carta ha salido, está en tu álbum.")), TOPE_TIRADA),
      );
      const [t] = await Promise.all([Promise.race([tirar(modo), tope]), espera]);
      avisarCambioSaldo();
      avisarLigaDeCarta(t.rareza);
      // La carta se va descargando mientras sale la bola
      new Image().src = imagenCarta(t.id);
      new Image().src = dorsoCarta(t);
      setTirada(t);
      setFase("soltando");
      navigator.vibrate?.([20, 60, 30]);
      await new Promise((r) => setTimeout(r, 1150));
      setFase("bola");
      revisarLogros();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "La máquina se ha atascado. Inténtalo otra vez.",
      );
      setFase("sala");
      cargar();
    } finally {
      girando.current = false;
    }
  }

  function otra() {
    setTirada(null);
    if (porRemontar.current) {
      porRemontar.current = false;
      remontar();
    }
    setFase("sala");
    cargar();
  }

  const puedePagar = !!estado && estado.saldo >= estado.precio;
  const mejoradas = estado?.mejoradas ?? 0;

  return (
    <main className="fixed inset-0 z-[60] overflow-hidden bg-[#040405] text-white select-none">
      {/* ── La sala en 3D: la máquina bajo el rayo de luz ── */}
      <div className="absolute inset-0 [container-type:size]">
        {/* Una foto de la sala, encuadrada igual que la cámara: se ve al instante
            mientras el 3D se prepara detrás */}
        {!sin3D && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/gachapon-sala.webp"
            alt=""
            fetchPriority="high"
            className="absolute top-1/2 left-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
            style={{ width: "min(160cqw, 81.78cqh)", aspectRatio: "768 / 1127", maskImage: "linear-gradient(90deg, transparent, #000 15%, #000 85%, transparent)" }}
          />
        )}
        <motion.div
          className="relative size-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: listo ? 1 : 0 }}
          transition={{ duration: 0.4 }}
        >
          {!sin3D && (
            <Barrera3D key={intento} onFallo={perdida}>
              <Escena
                ligera={intento > 0 || esLigera()}
                onPerdida={perdida}
                fase={listo ? fase : "sala"}
                rareza={tirada?.rareza ?? null}
                colorBola={colorBola}
                onListo={() => setListo(true)}
                onGirar={girar}
                onMonedaDentro={() => setFase((f) => (f === "moneda" ? "acercando" : f))}
                onAbrir={() => setFase((f) => (f === "bola" ? "abriendo" : f))}
                onAbierta={() => setFase((f) => (f === "abriendo" ? "revelado" : f))}
              />
            </Barrera3D>
          )}
        </motion.div>
        {/* Sin 3D: la bola del gachapón, para que la sala no se quede a oscuras */}
        {sin3D && (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ background: "radial-gradient(ellipse 60% 45% at 50% 45%, rgba(255,205,130,.22), transparent 70%)" }}
          >
            <motion.div
              className="flex size-44 items-center justify-center rounded-full"
              style={{
                background:
                  "radial-gradient(circle at 32% 26%, rgba(255,255,255,.85) 0 6%, rgba(255,255,255,.2) 16%, transparent 32%), radial-gradient(circle at 50% 55%, #d0141f 0%, #9e0b15 60%, #4a0408 100%)",
                boxShadow: "inset -12px -16px 32px rgba(0,0,0,.45), 0 0 70px rgba(245,180,80,.25)",
              }}
              animate={cerca ? { rotate: [0, -16, 14, -10, 0] } : { y: [0, -8, 0] }}
              transition={{ duration: cerca ? 0.7 : 3, repeat: Infinity, ease: "easeInOut" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/escudo-gachapon.webp" alt="" className="w-[42%] drop-shadow-md" />
            </motion.div>
          </div>
        )}
      </div>

      {/* Viñeta suave en los bordes */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse 80% 70% at 50% 45%, transparent 55%, rgba(0,0,0,.7) 100%)" }}
      />

      {/* ── Arriba: salir, título y saldo ── */}
      <motion.div
        className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),14px)]"
        animate={{ opacity: cerca ? 0 : 1, y: cerca ? -20 : 0 }}
        style={{ pointerEvents: cerca ? "none" : "auto" }}
      >
        <button
          type="button"
          onClick={() =>
            window.history.length > 1 ? router.back() : router.push("/")
          }
          aria-label="Salir de la sala"
          className="flex size-10 items-center justify-center rounded-full bg-white/10 text-xl ring-1 ring-white/15 backdrop-blur active:scale-90"
        >
          ←
        </button>
        <div className="flex items-center gap-2">
          {estado && (
            <span
              data-tutorial="monedas"
              className="flex items-center gap-1.5 rounded-full bg-white/10 py-1 pr-3 pl-1 text-sm font-bold tabular-nums ring-1 ring-white/15 backdrop-blur"
            >
              <Moneda tamano={24} /> {estado.saldo}
            </span>
          )}
          <button
            type="button"
            onClick={() => setInfo(true)}
            aria-label="Probabilidades y reglas"
            className="flex size-10 items-center justify-center rounded-full bg-white/10 font-serif text-lg font-bold italic ring-1 ring-white/15 backdrop-blur active:scale-90"
          >
            i
          </button>
        </div>
      </motion.div>

      <motion.h1
        className="absolute inset-x-0 top-[max(calc(env(safe-area-inset-top)+64px),74px)] text-center text-[34px] leading-none font-black tracking-[0.18em] uppercase italic"
        style={{
          background:
            "linear-gradient(180deg, #fff6dd 0%, #f5c76b 55%, #a8741e 100%)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
          filter: "drop-shadow(0 0 18px rgba(245,180,80,.35))",
        }}
        animate={{ opacity: cerca ? 0 : 1, y: cerca ? -30 : 0 }}
      >
        Gachapón
      </motion.h1>

      {/* Indicación para girar la manivela */}
      <AnimatePresence>
        {fase === "acercando" && !sin3D && (
          <motion.div
            className="pointer-events-none absolute inset-x-0 bottom-[12%] flex flex-col items-center gap-2 text-center"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 1 } }}
            exit={{ opacity: 0 }}
          >
            <motion.span
              className="text-4xl"
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }}
            >
              ↻
            </motion.span>
            <p className="text-lg font-black tracking-wide">Gira la manivela</p>
            <p className="text-xs text-white/60">
              Arrastra en círculo o tócala
            </p>
          </motion.div>
        )}
        {fase === "moneda" && (
          <motion.p
            key="moneda"
            className="pointer-events-none absolute inset-x-0 bottom-[14%] text-center text-lg font-black tracking-wide"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
          >
            Metiendo el Bilardín…
          </motion.p>
        )}
        {fase === "bola" && !sin3D && (
          <motion.p
            key="bola"
            className="pointer-events-none absolute inset-x-0 bottom-[12%] text-center text-lg font-black tracking-wide"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.5, 1, 0.5], transition: { duration: 1.6, repeat: Infinity, delay: 1 } }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
          >
            Toca la bola para abrirla
          </motion.p>
        )}
        {fase === "girando" && (
          <motion.p
            className="pointer-events-none absolute inset-x-0 bottom-[14%] text-center text-lg font-black tracking-wide"
            initial={{ opacity: 0 }}
            animate={{
              opacity: [0.4, 1, 0.4],
              transition: { duration: 1, repeat: Infinity },
            }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
          >
            Mezclando bolas…
          </motion.p>
        )}
      </AnimatePresence>

      {/* Volver atrás antes de girar */}
      <AnimatePresence>
        {fase === "acercando" && (
          <motion.button
            type="button"
            onClick={() => setFase("sala")}
            aria-label="Cancelar"
            className="absolute top-[max(env(safe-area-inset-top),14px)] left-4 flex size-10 items-center justify-center rounded-full bg-white/10 text-lg ring-1 ring-white/15 backdrop-blur active:scale-90"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.8 } }}
            exit={{ opacity: 0 }}
          >
            ✕
          </motion.button>
        )}
      </AnimatePresence>

      {/* ── Panel de abajo: elegir tirada y tirar ── */}
      <motion.div
        className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-5 pb-[max(env(safe-area-inset-bottom),18px)]"
        animate={{ opacity: cerca ? 0 : 1, y: cerca ? 60 : 0 }}
        transition={{ duration: 0.5 }}
        style={{ pointerEvents: cerca ? "none" : "auto" }}
      >
        {usuario === null ? (
          <Link
            href="/login?siguiente=/gachapon"
            className="w-full max-w-sm rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 py-4 text-center font-black text-amber-950"
          >
            Entra para tirar
          </Link>
        ) : (
          <>
            <AnimatePresence>
              {error && (
                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-full bg-red-500/20 px-4 py-1.5 text-center text-sm font-semibold text-red-200 ring-1 ring-red-400/30"
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            <div data-tutorial="gachapon" className="flex w-full max-w-sm gap-2">
              {mejoradas > 0 && (
                <Opcion
                  activa={modo === "mejorada"}
                  deshabilitada={false}
                  dorada
                  onClick={() => setModo("mejorada")}
                  titulo="✨ Mejorada"
                  detalle={mejoradas > 1 ? `×${mejoradas} · épica o más` : "Épica o más"}
                />
              )}
              <Opcion
                activa={modo === "gratis"}
                deshabilitada={!estado?.gratis}
                onClick={() => setModo("gratis")}
                titulo="🎁 Gratis"
                detalle={
                  estado?.gratis ? (mejoradas > 0 ? "Hasta muy rara" : "1 al día · hasta muy rara") : "Vuelve mañana"
                }
              />
              <Opcion
                activa={modo === "pago"}
                deshabilitada={!puedePagar}
                onClick={() => setModo("pago")}
                titulo={
                  <span className="flex items-center gap-1">
                    <Moneda tamano={16} /> {estado?.precio ?? 50}
                  </span>
                }
                detalle={
                  puedePagar ? "Todas las rarezas" : "Te faltan Bilardines"
                }
              />
            </div>

            <motion.button
              type="button"
              onClick={empezar}
              disabled={!modo}
              whileTap={{ scale: 0.96 }}
              className="relative w-full max-w-sm overflow-hidden rounded-full bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 py-4 text-lg font-black tracking-[0.2em] text-amber-950 uppercase shadow-[0_0_30px_rgba(245,180,60,.35)] disabled:opacity-40"
            >
              <motion.span
                aria-hidden
                className="absolute inset-y-0 w-1/4 -skew-x-12 bg-white/50"
                initial={{ x: "-200%" }}
                animate={{ x: "500%" }}
                transition={{
                  duration: 1.6,
                  repeat: Infinity,
                  repeatDelay: 2.2,
                }}
              />
              <span className="relative">{modo === "mejorada" ? "Tirar mejorada" : "Tirar"}</span>
            </motion.button>

            {estado && (
              <p className="text-center text-xs text-white/50">
                {estado.seguro === 1
                  ? "Tu próxima tirada te da una mejorada"
                  : `Tirada mejorada en ${estado.seguro} tiradas (las gratis cuentan)`}
              </p>
            )}
          </>
        )}
      </motion.div>

      {/* Probabilidades y reglas */}
      <Hoja
        abierta={info}
        onCerrar={() => setInfo(false)}
        titulo="Cómo funciona"
      >
        <ul className="flex flex-col gap-1.5">
          {PROBABILIDADES.map(([r, p]) => (
            <li key={r} className="flex items-center gap-2 text-sm">
              <span
                className="size-2.5 rounded-full"
                style={{ background: RAREZAS[r].color }}
              />
              <span className="flex-1 font-semibold">{RAREZAS[r].nombre}</span>
              <span className="tabular-nums text-texto-3">
                {p.toLocaleString("es-ES")} %
              </span>
            </li>
          ))}
        </ul>
        {estado && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold">Próxima tirada mejorada</span>
              <span className="text-texto-3">
                {estado.seguro === 1
                  ? "¡en la próxima!"
                  : `en ${estado.seguro} tiradas`}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-superficie-3">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${((20 - estado.seguro) / 20) * 100}%`,
                  background: `linear-gradient(90deg, ${RAREZAS["épica"].color}, ${RAREZAS.legendaria.color})`,
                }}
              />
            </div>
          </div>
        )}
        <ul className="mt-5 flex flex-col gap-2 text-sm text-texto-2">
          <li>🎁 Una tirada gratis al día (común, rara o muy rara).</li>
          <li>
            🪙 Cada tirada de pago cuesta 50 Bilardines y puede dar cualquier
            rareza.
          </li>
          <li>
            ♻️ Las repetidas se convierten en Bilardines: de 5 (común) a 50
            (mítica).
          </li>
          <li>
            ✨ Cada 20 tiradas, gratis o de pago, ganas una mejorada: la guardas,
            la usas cuando quieras y da épica, legendaria o mítica (70/25/5 %).
          </li>
          <li>📖 Completar una página del álbum tiene premio.</li>
        </ul>
      </Hoja>

      <AnimatePresence>
        {tirada && (sin3D || fase === "revelado") && (
          <Revelado
            directo={!sin3D}
            tirada={tirada}
            onOtra={otra}
            onAlbum={() => router.push("/cartas")}
            puedeOtra
          />
        )}
      </AnimatePresence>
    </main>
  );
}

function Opcion({
  activa,
  deshabilitada,
  onClick,
  titulo,
  detalle,
  dorada = false,
}: {
  dorada?: boolean;
  activa: boolean;
  deshabilitada: boolean;
  onClick: () => void;
  titulo: React.ReactNode;
  detalle: string;
}) {
  return (
    <button
      type="button"
      disabled={deshabilitada}
      onClick={onClick}
      className={`flex-1 rounded-2xl p-3 text-left ring-1 backdrop-blur transition-all active:scale-95 disabled:opacity-35 ${
        dorada
          ? activa
            ? "bg-gradient-to-br from-amber-300/45 to-yellow-600/30 ring-2 ring-amber-200 shadow-[0_0_26px_rgba(250,204,21,.45)]"
            : "bg-gradient-to-br from-amber-300/20 to-yellow-700/10 ring-amber-300/50"
          : activa
            ? "bg-amber-400/20 ring-amber-300/70 shadow-[0_0_20px_rgba(245,180,60,.25)]"
            : "bg-white/5 ring-white/10"
      }`}
    >
      <span className="block text-sm font-black whitespace-nowrap">{titulo}</span>
      <span className="block text-[11px] text-white/60">{detalle}</span>
    </button>
  );
}
