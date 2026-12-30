// La app de Android abre la web con ?movil=<su suscripción de OneSignal>. Aquí esa
// suscripción pasa a la cuenta que tenga la sesión abierta, y así le llegan sus avisos.

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const { movil } = ((await req.json().catch(() => null)) ?? {}) as { movil?: unknown };
  if (!token) return Response.json({ error: "sin sesión" }, { status: 401 });
  if (typeof movil !== "string" || !/^[0-9a-f-]{36}$/i.test(movil)) {
    return Response.json({ error: "falta el móvil" }, { status: 400 });
  }

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { data: auth } = await sb.auth.getUser(token);
  if (!auth.user) return Response.json({ error: "sin sesión" }, { status: 401 });

  const pedir = (ruta: string, method: string) =>
    fetch(`https://api.onesignal.com/apps/${ONESIGNAL_APP_ID}/${ruta}`, {
      method,
      headers: { Authorization: `Key ${process.env.ONESIGNAL_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ identity: { external_id: auth.user.id } }),
    }).catch(() => null);

  let r = await pedir(`subscriptions/${movil}/owner`, "PATCH");
  // Quien nunca ha activado avisos no existe en OneSignal: se le crea y se repite.
  if (r?.status === 404 && (await pedir("users", "POST"))?.ok) {
    r = await pedir(`subscriptions/${movil}/owner`, "PATCH");
  }
  return Response.json({ vinculado: Boolean(r?.ok) }, { status: r?.ok ? 200 : 502 });
}
