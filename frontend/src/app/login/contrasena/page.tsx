"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import Captcha, { CLAVE_CAPTCHA, type CaptchaRef } from "@/components/Captcha";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import { errorAlCambiar, errorAlPedir, tokenDelEnlace } from "@/lib/contrasena";
import { supabase } from "@/lib/supabase";

const alCambiarHash = (f: () => void) => {
  window.addEventListener("hashchange", f);
  return () => window.removeEventListener("hashchange", f);
};

// Contraseña olvidada: sin enlace se pide el correo; con el enlace del correo
// (#token=…) se pone la nueva
export default function ContrasenaPage() {
  const token = useSyncExternalStore(
    alCambiarHash,
    () => tokenDelEnlace(window.location.hash),
    () => null,
  );
  const [caducado, setCaducado] = useState<string | null>(null);

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <section className="tarjeta p-6">
        {token && token !== caducado ? (
          <Nueva key={token} token={token} alCaducar={() => setCaducado(token)} />
        ) : (
          <Pedir caducado={caducado !== null} />
        )}
      </section>
    </main>
  );
}

function Pedir({ caducado }: { caducado: boolean }) {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(caducado ? "Ese enlace ya no vale. Pide otro y usa el del último correo." : null);
  const [cargando, setCargando] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const captchaRef = useRef<CaptchaRef>(null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (CLAVE_CAPTCHA && !captcha) {
      setError("Un segundo, estamos comprobando que no eres un robot…");
      return;
    }
    setError(null);
    setCargando(true);
    const { error: fallo } = await supabase.auth.resetPasswordForEmail(email.trim(), { captchaToken: captcha ?? undefined });
    setCargando(false);
    captchaRef.current?.reiniciar();
    if (fallo) {
      console.warn(fallo);
      setError(errorAlPedir(fallo.message));
      return;
    }
    setEnviado(true);
  }

  if (enviado) {
    return (
      <div role="status">
        <h1 className="text-2xl font-black tracking-tight">Mira tu correo</h1>
        {/* No se dice si el email tiene cuenta, para no chivárselo a nadie */}
        <p className="mt-2 text-texto-2">
          Si <strong className="break-all">{email.trim()}</strong> tiene cuenta en PÍSALO, te llegará un enlace para poner una contraseña nueva.
        </p>
        <p className="mt-2 text-sm text-texto-3">Puede tardar un par de minutos. Si no lo ves, mira en la carpeta de spam.</p>
        <BotonEnlace className="mt-6 w-full" href="/login">
          Volver a iniciar sesión
        </BotonEnlace>
        <button type="button" onClick={() => setEnviado(false)} className="mt-3 w-full py-2 text-sm font-semibold text-acento">
          No me ha llegado, probar otra vez
        </button>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-black tracking-tight">¿Has olvidado tu contraseña?</h1>
      <p className="mt-1 text-sm text-texto-3">Escribe el email de tu cuenta y te mandamos un enlace para poner otra.</p>
      <form onSubmit={enviar} className="mt-6 flex flex-col gap-4">
        <Campo etiqueta="Email" tipo="email" valor={email} onCambio={setEmail} autoComplete="email" />
        <Captcha ref={captchaRef} onToken={setCaptcha} />
        {error && (
          <p role="alert" className="text-sm text-acento-2">
            {error}
          </p>
        )}
        <Boton type="submit" disabled={cargando}>
          {cargando ? "Un momento…" : "Enviarme el enlace"}
        </Boton>
        <Link href="/login" className="py-1 text-center text-sm font-semibold text-texto-2">
          Volver a iniciar sesión
        </Link>
      </form>
    </>
  );
}

function Nueva({ token, alCaducar }: { token: string; alCaducar: () => void }) {
  const [password, setPassword] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [hecha, setHecha] = useState(false);
  // El enlace vale una sola vez: si falla lo de después, no se vuelve a gastar
  const comprobado = useRef(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (password !== repetida) {
      setError("Las dos contraseñas no son iguales.");
      return;
    }
    setError(null);
    setCargando(true);
    // Se comprueba al guardar y no al abrir la página: algunos correos abren
    // antes los enlaces para revisarlos y lo gastarían
    if (!comprobado.current) {
      const { error: fallo } = await supabase.auth.verifyOtp({ token_hash: token, type: "recovery" });
      if (fallo) {
        console.warn(fallo);
        setCargando(false);
        if (fallo.code === "otp_expired") alCaducar();
        else setError(errorAlCambiar(fallo.message));
        return;
      }
      comprobado.current = true;
    }
    const { error: fallo } = await supabase.auth.updateUser({ password });
    setCargando(false);
    if (fallo) {
      console.warn(fallo);
      setError(errorAlCambiar(fallo.message));
      return;
    }
    setHecha(true);
  }

  if (hecha) {
    return (
      <div role="status">
        <h1 className="text-2xl font-black tracking-tight">Contraseña cambiada</h1>
        <p className="mt-2 text-texto-2">Ya has entrado aquí. Si usas la app instalada, ábrela y entra con la contraseña nueva.</p>
        <BotonEnlace className="mt-6 w-full" href="/">
          Ir a PÍSALO
        </BotonEnlace>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-black tracking-tight">Pon tu contraseña nueva</h1>
      <p className="mt-1 text-sm text-texto-3">Al menos 6 caracteres.</p>
      <form onSubmit={guardar} className="mt-6 flex flex-col gap-4">
        <Campo etiqueta="Contraseña nueva" tipo="password" valor={password} onCambio={setPassword} autoComplete="new-password" minLength={6} />
        <Campo etiqueta="Repítela" tipo="password" valor={repetida} onCambio={setRepetida} autoComplete="new-password" minLength={6} />
        {error && (
          <p role="alert" className="text-sm text-acento-2">
            {error}
          </p>
        )}
        <Boton type="submit" disabled={cargando}>
          {cargando ? "Un momento…" : "Guardar contraseña"}
        </Boton>
      </form>
    </>
  );
}
