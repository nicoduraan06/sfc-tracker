import { supabase } from "@/lib/supabase";

// La app de Android (carpeta android/) abre la web con ?movil=<su suscripción de
// avisos>. Se guarda por si aún no ha entrado en su cuenta, y se quita del enlace
// para que no acabe compartido.
const CLAVE = "pisalo:movil-app";

export function guardarMovilDeLaApp() {
  const url = new URL(window.location.href);
  const movil = url.searchParams.get("movil");
  if (!movil) return;
  try {
    localStorage.setItem(CLAVE, movil);
  } catch {
    /* sin almacenamiento disponible */
  }
  url.searchParams.delete("movil");
  history.replaceState(history.state, "", url);
}

// Con la sesión abierta: los avisos de la app pasan a ser los de esta cuenta
export async function vincularApp() {
  let movil: string | null = null;
  try {
    movil = localStorage.getItem(CLAVE);
  } catch {
    /* sin almacenamiento disponible */
  }
  const { data } = await supabase.auth.getSession();
  if (!movil || !data.session) return;
  const r = await fetch("/api/vincular-app", {
    method: "POST",
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ movil }),
  }).catch(() => null);
  if (r?.ok) localStorage.removeItem(CLAVE); // la app lo vuelve a mandar cada vez que se abre
}
