// Prueba de avisos para el usuario con sesión: dice qué preferencias tiene,
// qué dispositivos tiene OneSignal vinculados a su cuenta y le manda un aviso
// de prueba. Sirve para saber por qué a alguien no le llegan las notificaciones.

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";
const WEB = "https://sfc-tracker.vercel.app";

type Suscripcion = {
  id: string;
  type: string;
  enabled?: boolean;
  notification_types?: number;
  device_model?: string;
  device_os?: string;
  web_auth?: string;
};

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "sin sesión" }, { status: 401 });

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { data: auth } = await sb.auth.getUser(token);
  const id = auth.user?.id;
  if (!id) return Response.json({ error: "sin sesión" }, { status: 401 });

  const { data: prefs } = await sb
    .from("usuarios")
    .select("avisos_directo, avisos_porra, avisos_club, avisos_gachapon")
    .eq("id", id)
    .maybeSingle();

  const cabeceras = {
    Authorization: `Key ${process.env.ONESIGNAL_API_KEY}`,
    "Content-Type": "application/json",
  };

  // Dispositivos que OneSignal tiene vinculados a este usuario
  const r = await fetch(
    `https://api.onesignal.com/apps/${ONESIGNAL_APP_ID}/users/by/external_id/${encodeURIComponent(id)}`,
    { headers: cabeceras, cache: "no-store" },
  );
  const usuario = r.ok ? await r.json() : null;
  const dispositivos = ((usuario?.subscriptions ?? []) as Suscripcion[])
    .filter((s) => /push/i.test(s.type))
    .map((s) => ({
      id: s.id,
      tipo: s.type,
      // notification_types > 0: suscrito; negativo o 0: dado de baja o sin permiso
      activo: s.enabled !== false && (s.notification_types ?? 1) > 0,
      modelo: [s.device_model, s.device_os].filter(Boolean).join(" ") || null,
    }));

  // Aviso de prueba
  const envio = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: cabeceras,
    body: JSON.stringify({
      app_id: ONESIGNAL_APP_ID,
      target_channel: "push",
      include_aliases: { external_id: [id] },
      headings: { en: "🔔 Prueba de avisos", es: "🔔 Prueba de avisos" },
      contents: { en: "Si ves esto, los avisos te llegan bien.", es: "Si ves esto, los avisos te llegan bien." },
      url: `${WEB}/perfil`,
      priority: 10,
    }),
  });
  const resultado = await envio.json().catch(() => null);

  return Response.json({
    preferencias: prefs ?? null,
    vinculado: r.ok,
    dispositivos,
    enviado: envio.ok && Boolean(resultado?.id),
    errores: resultado?.errors ?? null,
  });
}
