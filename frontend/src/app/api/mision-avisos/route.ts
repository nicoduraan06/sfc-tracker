// Misión de Pretemporada "activar los avisos": se comprueba en OneSignal que el
// usuario con sesión tiene de verdad algún dispositivo suscrito y, si es así,
// se le pagan los Bilardines (una sola vez, lo controla la base de datos).

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";

type Suscripcion = { type: string; enabled?: boolean; notification_types?: number };

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "sin sesión" }, { status: 401 });

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { data: auth } = await sb.auth.getUser(token);
  const id = auth.user?.id;
  if (!id) return Response.json({ error: "sin sesión" }, { status: 401 });

  const r = await fetch(
    `https://api.onesignal.com/apps/${ONESIGNAL_APP_ID}/users/by/external_id/${encodeURIComponent(id)}`,
    { headers: { Authorization: `Key ${process.env.ONESIGNAL_API_KEY}` }, cache: "no-store" },
  );
  const usuario = r.ok ? await r.json() : null;
  const activos = ((usuario?.subscriptions ?? []) as Suscripcion[]).filter(
    (s) => /push/i.test(s.type) && s.enabled !== false && (s.notification_types ?? 1) > 0,
  );
  if (activos.length === 0) return Response.json({ pagada: false, motivo: "sin avisos activos" });

  const { data: pagada, error } = await sb.rpc("pagar_mision", { p_usuario: id, p_mision: "avisos" });
  if (error) return Response.json({ error: "no se pudo pagar" }, { status: 500 });
  return Response.json({ pagada: Boolean(pagada) });
}
