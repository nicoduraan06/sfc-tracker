// El móvil avisa aquí de que le ha llegado una notificación (public/OneSignalSDKWorker.js).
// Va sin sesión, porque ocurre con la app cerrada: solo se apuntan el aviso, el
// final de la dirección de avisos del móvil y la hora.

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { aviso, movil } = (await req.json().catch(() => null) ?? {}) as { aviso?: unknown; movil?: unknown };
  if (typeof aviso !== "string" || !/^[0-9a-f-]{36}$/i.test(aviso) || typeof movil !== "string" || movil.length !== 16) {
    return Response.json({ error: "datos incorrectos" }, { status: 400 });
  }
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await sb.rpc("apuntar_recibo", { p_aviso: aviso, p_movil: movil });
  return new Response(null, { status: error ? 500 : 204 });
}
