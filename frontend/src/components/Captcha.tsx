"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

// Captcha invisible de Cloudflare (Turnstile). A la gente normal no le pide nada:
// solo si el navegador parece un robot sale una casilla para marcar. Supabase
// comprueba el token al entrar o crear cuenta.
// Si no hay clave configurada (NEXT_PUBLIC_TURNSTILE_SITE_KEY), no hace nada.

export const CLAVE_CAPTCHA = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

type Turnstile = {
  render: (el: HTMLElement, opciones: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function cargarScript(): Promise<Turnstile> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    let s = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    if (!s) {
      s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", () => (window.turnstile ? resolve(window.turnstile) : reject()));
    s.addEventListener("error", () => reject());
  });
}

export type CaptchaRef = { reiniciar: () => void };

// onToken recibe el token cuando Cloudflare da el visto bueno (o null si caduca)
const Captcha = forwardRef<CaptchaRef, { onToken: (t: string | null) => void }>(function Captcha(
  { onToken },
  ref,
) {
  const caja = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const aviso = useRef(onToken);
  useEffect(() => {
    aviso.current = onToken;
  }, [onToken]);

  useImperativeHandle(ref, () => ({
    // Cada token vale para un solo intento: tras un fallo se pide otro
    reiniciar: () => {
      aviso.current(null);
      if (id.current && window.turnstile) window.turnstile.reset(id.current);
    },
  }));

  useEffect(() => {
    if (!CLAVE_CAPTCHA || !caja.current) return;
    let vivo = true;
    cargarScript()
      .then((t) => {
        if (!vivo || !caja.current) return;
        id.current = t.render(caja.current, {
          sitekey: CLAVE_CAPTCHA,
          appearance: "interaction-only", // invisible salvo que haga falta
          theme: "auto",
          language: "es",
          callback: (token: string) => aviso.current(token),
          "expired-callback": () => aviso.current(null),
          "error-callback": () => aviso.current(null),
        });
      })
      .catch(() => {});
    return () => {
      vivo = false;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, []);

  if (!CLAVE_CAPTCHA) return null;
  return <div ref={caja} className="flex justify-center empty:hidden" />;
});

export default Captcha;
