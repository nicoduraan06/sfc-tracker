// La app de Android abre la web con ?movil=<su suscripción de OneSignal>. Aquí esa
// suscripción pasa a la cuenta que tenga la sesión abierta (POST), y así le llegan
// sus avisos, o deja de ser de nadie (DELETE: cerró sesión o los desactivó). La app
// pregunta con GET de quién es al abrirse (Cuenta.java).

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const API = "https://api.onesignal.com/apps/f09f9903-075f-486d-aac1-773b12f9e475";

type Suscripcion = { id: string; enabled?: boolean; notification_types?: number };

const pedir = (ruta: string, method: string, usuario?: string) =>
  fetch(`${API}/${ruta}`, {
    method,
    headers: { Authorization: `Key ${process.env.ONESIGNAL_API_KEY}`, "Content-Type": "application/json" },
    body: usuario && JSON.stringify({ identity: { external_id: usuario } }),
    cache: "no-store",
  }).catch(() => null);

async function pasarA(movil: string, usuario: string) {
  const r = await pedir(`subscriptions/${movil}/owner`, "PATCH", usuario);
  // Quien nunca ha activado avisos no existe en OneSignal: se le crea y se repite.
  if (r?.status !== 404 || !(await pedir("users", "POST", usuario))?.ok) return r;
  return pedir(`subscriptions/${movil}/owner`, "PATCH", usuario);
}

const esMovil = (movil: unknown): movil is string =>
  typeof movil === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(movil);

async function leerMovil(req: Request) {
  const { movil, version } = ((await req.json().catch(() => null)) ?? {}) as { movil?: unknown; version?: unknown };
  return esMovil(movil) ? { movil, version: Number.isInteger(version) ? (version as number) : 1 } : null;
}

const conectar = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

export async function GET(req: Request) {
  const movil = req.headers.get("x-movil");
  if (!esMovil(movil)) return Response.json({ error: "falta el móvil" }, { status: 400 });
  const { data, error } = await conectar().from("apps_android").select("usuario_id").eq("movil", movil).maybeSingle();
  if (error) return Response.json({ error: "no se pudo leer" }, { status: 500 });
  return Response.json({ usuario: data?.usuario_id ?? null });
}

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "sin sesión" }, { status: 401 });
  const datos = await leerMovil(req);
  if (!datos) return Response.json({ error: "falta el móvil" }, { status: 400 });
  const { movil, version } = datos;

  const sb = conectar();
  const { data: auth } = await sb.auth.getUser(token);
  if (!auth.user) return Response.json({ error: "sin sesión" }, { status: 401 });

  const r = await pasarA(movil, auth.user.id);
  // 410: han borrado la app o le han quitado los avisos; la web vuelve a usar Chrome
  if (r?.status === 404) return Response.json({ vinculado: false }, { status: 410 });
  if (!r?.ok) return Response.json({ vinculado: false }, { status: 502 });

  const u = await pedir(`users/by/external_id/${auth.user.id}`, "GET");
  const suscripciones: Suscripcion[] = u?.ok ? ((await u.json()).subscriptions ?? []) : [];
  const app = suscripciones.find((s) => s.id === movil);
  if (app && (app.enabled === false || (app.notification_types ?? 1) <= 0)) {
    return Response.json({ vinculado: false }, { status: 410 });
  }
  const { error } = await sb.from("apps_android").upsert({ movil, usuario_id: auth.user.id, version });
  if (error) return Response.json({ vinculado: false }, { status: 502 });
  return Response.json({ vinculado: true });
}

// Sin sesión, porque se llama cuando ya se ha cerrado: el identificador del móvil
// es aleatorio y solo lo conoce ese móvil.
export async function DELETE(req: Request) {
  const movil = (await leerMovil(req))?.movil;
  if (!movil) return Response.json({ error: "falta el móvil" }, { status: 400 });
  const { error } = await conectar().from("apps_android").delete().eq("movil", movil);
  if (error) return Response.json({ error: "no se pudo borrar" }, { status: 502 });
  const r = await pasarA(movil, `sin-cuenta-${movil}`);
  return new Response(null, { status: r?.ok || r?.status === 404 ? 204 : 502 });
}
