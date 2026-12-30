// Instalar PÍSALO en el móvil. Android deja hacerlo con un botón; el iPhone no
// (Apple solo permite añadirla a mano desde el menú Compartir), así que ahí se
// enseña una guía. Lo lleva todo components/InstalarApp.

import { versionApp } from "@/lib/onesignal";

export type EventoInstalacion = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// La app de Android (carpeta android/): se descarga de aquí, sin Play Store. "version"
// es su versionCode; para sacar otra, ver backend/publicar_app.py.
export const APP_ANDROID = {
  publicada: true,
  version: 6,
  url: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/descargas/PISALO.apk`,
};
// Desde la 1.4 la app se actualiza sola (android/.../Actualizar.java). Si ya no está
// en el móvil, este enlace descarga el archivo
export const seActualizaSola = () => versionApp() >= 5;
export const ENLACE_ACTUALIZAR = `intent://actualizar#Intent;scheme=pisalo;package=es.pisalo.app;S.browser_fallback_url=${encodeURIComponent(APP_ANDROID.url)};end`;
// ¿Hay que ofrecerla aquí? A quien no la tiene, aunque tenga la web instalada, y a
// quien tiene una versión anterior
export const ofrecerApp = () =>
  APP_ANDROID.publicada && dondeEstoy() === "android" && versionApp() < APP_ANDROID.version;

type Ventana = Window & { __instalar?: EventoInstalacion | null };

// Chrome avisa una sola vez, y a veces antes de que la app haya terminado de
// cargar: este trocito va en la cabecera de la página para no perdérselo
export const GUION_INSTALAR = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__instalar=e;dispatchEvent(new Event("pisalo:instalable"))})`;
export const EVENTO_INSTALABLE = "pisalo:instalable";

export const avisoDeChrome = () => (window as Ventana).__instalar ?? null;
export const gastarAviso = () => {
  (window as Ventana).__instalar = null; // cada aviso solo sirve para preguntar una vez
};

// Botones "Instalar" de otras pantallas (perfil, avisos)
export const EVENTO_INSTALAR = "pisalo:instalar";
export const pedirInstalar = () => window.dispatchEvent(new Event(EVENTO_INSTALAR));

export const estaInstalada = () =>
  versionApp() > 0 || // tiene la app de Android, aunque ahora esté en Chrome
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export type Sitio =
  | "iphone-safari"
  | "iphone-otro" // Chrome, Edge o Firefox en el iPhone
  | "ipad"
  | "android"
  | "app-android" // para descargar la app, no para instalar la web
  | "dentro-de-app" // el navegador de Instagram, Facebook...: desde ahí no se puede
  | "ordenador";

export function dondeEstoy(): Sitio {
  const ua = navigator.userAgent;
  const iphone = /iphone|ipod/i.test(ua);
  const ipad = /ipad/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  if ((iphone || ipad || android) && /Instagram|FBAN|FBAV|TikTok|musical_ly|Twitter|Line\/|; wv\)/i.test(ua))
    return "dentro-de-app";
  if (iphone) return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(ua) ? "iphone-otro" : "iphone-safari";
  if (ipad) return "ipad";
  return android ? "android" : "ordenador";
}
