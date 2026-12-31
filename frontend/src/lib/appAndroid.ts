import {
  apuntarApp,
  avisosDesactivados,
  conPlazo,
  movilApp,
  suscritoWeb,
  versionApp,
  type OneSignalApi,
} from "@/lib/onesignal";
import { supabase } from "@/lib/supabase";

// La app de Android (carpeta android/) abre la web con ?app=<versión>&movil=<su
// suscripción de avisos> (movil solo si dio permiso). Se guardan y se quitan del
// enlace para que no acaben compartidos.
let abiertaDesdeLaApp = false;

export function guardarMovilDeLaApp() {
  const url = new URL(window.location.href);
  const movil = url.searchParams.get("movil");
  const version = url.searchParams.get("app");
  if (!movil && !version) return;
  abiertaDesdeLaApp = Boolean(movil);
  apuntarApp(movil, version ?? "1"); // las dos primeras versiones no la decían
  url.searchParams.delete("movil");
  url.searchParams.delete("app");
  history.replaceState(history.state, "", url);
  // Al volver desde las apps minimizadas, Chrome enseña la copia guardada de esta
  // dirección sin los datos, que nadie renovaba: podía ser de hace semanas
  fetch(url.pathname, { cache: "reload" }).catch(() => {});
}

// Con la sesión abierta, los avisos de la app pasan a ser los de esta cuenta.
// - vinculada: le llegan por la app, así que Chrome sobra en este móvil
// - pendiente: no se ha podido saber (sin conexión): se deja todo como esté
// - no: aquí no hay app, o la han borrado: los avisos van por Chrome
export async function vincularApp(): Promise<"vinculada" | "pendiente" | "no"> {
  const movil = movilApp();
  if (!movil || avisosDesactivados()) return "no";
  const { data } = await supabase.auth.getSession();
  if (!data.session) return "pendiente";
  const r = await fetch("/api/vincular-app", {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ movil, version: versionApp() }),
  }).catch(() => null);
  if (r?.ok) return "vinculada";
  // Recién abierta desde la app, OneSignal puede no tenerla lista todavía
  if (r?.status !== 410 || abiertaDesdeLaApp) return "pendiente";
  apuntarApp(null, null);
  return "no";
}

// Los avisos llegan por la app: los de Chrome saldrían repetidos. OneSignal no siempre
// los apaga desde aquí (tarda, o ya no ve el permiso), así que se pide también al servidor.
const CLAVE_APAGADO = "pisalo:chrome-apagado";
export async function apagarChrome(os: OneSignalApi) {
  const web = os.User.PushSubscription.id;
  const movil = movilApp();
  if (!web || !movil) return;
  const activo = suscritoWeb(os);
  if (activo) await conPlazo(os.User.PushSubscription.optOut(), 10_000).catch(() => null);
  if (!activo && localStorage.getItem(CLAVE_APAGADO) === web) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  const r = await fetch("/api/vincular-app", {
    method: "PUT",
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ movil, web }),
  }).catch(() => null);
  if (r?.ok) localStorage.setItem(CLAVE_APAGADO, web);
}

// Al cerrar sesión o desactivar los avisos: este móvil deja de ser de la cuenta
export async function desvincularApp() {
  const movil = movilApp();
  if (!movil) return;
  await fetch("/api/vincular-app", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ movil }),
  }).catch(() => null);
}
