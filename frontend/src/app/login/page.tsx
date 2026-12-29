"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Captcha, { CLAVE_CAPTCHA, type CaptchaRef } from "@/components/Captcha";
import { supabase } from "@/lib/supabase";
import { useUsuario } from "@/lib/useUsuario";

type Modo = "entrar" | "registro";

function traducirError(mensaje: string, modo: Modo) {
  const m = mensaje.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "Email o contraseña incorrectos.";
  if (m.includes("already registered"))
    return "Ese email ya tiene cuenta. Prueba a entrar.";
  if (m.includes("password should be at least"))
    return "La contraseña debe tener al menos 6 caracteres.";
  if (m.includes("captcha"))
    return "No hemos podido comprobar que no eres un robot. Vuelve a intentarlo.";
  if (m.includes("rate limit"))
    return "Demasiados intentos. Espera un rato y vuelve a probar.";
  return modo === "entrar"
    ? "No se pudo iniciar sesión."
    : "No se pudo crear la cuenta.";
}

// Página a la que volver tras entrar (?siguiente=/unirse/ABC123). Solo rutas
// internas, para que nadie pueda usar el enlace para mandar a otra web.
function destino() {
  const siguiente = new URLSearchParams(window.location.search).get("siguiente");
  return siguiente?.startsWith("/") && !siguiente.startsWith("//") ? siguiente : "/";
}

function Campo({
  etiqueta,
  valor,
  onCambio,
  tipo = "text",
  autoComplete,
  minLength,
  maxLength,
}: {
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  tipo?: string;
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-texto-2">
      {etiqueta}
      <input
        type={tipo}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        required
        minLength={minLength}
        maxLength={maxLength}
        autoComplete={autoComplete}
        className="rounded-2xl border border-borde bg-superficie-2 px-4 py-3 text-base text-texto outline-none focus:border-sevilla"
      />
    </label>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const usuario = useUsuario();
  const [modo, setModo] = useState<Modo>("entrar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaRef = useRef<CaptchaRef>(null);

  // Mientras se crea la cuenta no se redirige solo (lo hace enviar())
  const registrando = useRef(false);

  // Si ya hay sesión, no tiene sentido estar aquí: vuelve a donde iba
  useEffect(() => {
    if (usuario && !registrando.current) router.replace(destino());
  }, [usuario, router]);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (CLAVE_CAPTCHA && !captcha) {
      setError("Un segundo, estamos comprobando que no eres un robot…");
      return;
    }
    setError(null);
    setCargando(true);
    registrando.current = modo === "registro";

    const { data, error: fallo } =
      modo === "entrar"
        ? await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captcha ?? undefined } })
        : await supabase.auth.signUp({
            email,
            password,
            options: { data: { nombre: nombre.trim() }, captchaToken: captcha ?? undefined },
          });

    setCargando(false);
    captchaRef.current?.reiniciar(); // el token ya se ha gastado

    if (fallo) {
      registrando.current = false;
      console.warn(fallo);
      setError(traducirError(fallo.message, modo));
      return;
    }
    if (!data.session) {
      setError(
        "Cuenta creada, pero hay que confirmar el correo. Revisa tu bandeja de entrada.",
      );
      return;
    }
    router.push(destino());
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <section className="tarjeta p-6">
        <h1 className="text-2xl font-black tracking-tight">
          {modo === "entrar" ? "Entrar" : "Crear cuenta"}
        </h1>

        <form onSubmit={enviar} className="mt-6 flex flex-col gap-4">
          {modo === "registro" && (
            <Campo
              etiqueta="Nombre (el que verán tus amigos)"
              valor={nombre}
              onCambio={setNombre}
              autoComplete="nickname"
              minLength={2}
              maxLength={20}
            />
          )}
          <Campo
            etiqueta="Email"
            tipo="email"
            valor={email}
            onCambio={setEmail}
            autoComplete="email"
          />
          <Campo
            etiqueta="Contraseña"
            tipo="password"
            valor={password}
            onCambio={setPassword}
            autoComplete={modo === "entrar" ? "current-password" : "new-password"}
            minLength={6}
          />

          <Captcha ref={captchaRef} onToken={setCaptcha} />

          {error && <p className="text-sm text-acento-2">{error}</p>}

          <button
            type="submit"
            disabled={cargando}
            className="rounded-full bg-gradient-to-b from-[#ef1b2a] to-sevilla px-4 py-3.5 font-bold text-white shadow-lg shadow-sevilla/30 transition-transform active:scale-[0.97] disabled:opacity-60"
          >
            {cargando
              ? "Un momento…"
              : modo === "entrar"
                ? "Entrar"
                : "Crear cuenta"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-texto-3">
          {modo === "entrar" ? "¿Primera vez?" : "¿Ya tienes cuenta?"}{" "}
          <button
            type="button"
            onClick={() => {
              setModo(modo === "entrar" ? "registro" : "entrar");
              setError(null);
            }}
            className="toque font-semibold text-acento-2 hover:underline"
          >
            {modo === "entrar" ? "Crea tu cuenta" : "Entra"}
          </button>
        </p>
      </section>
    </main>
  );
}