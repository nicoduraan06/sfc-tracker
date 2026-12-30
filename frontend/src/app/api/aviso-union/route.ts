// Aviso a una liga cuando alguien entra en ella. La app lo llama justo después de
// unirse; aquí se comprueba que de verdad acaba de entrar y se avisa al momento a
// los que ya estaban y tienen activados los avisos de porra y ligas. Una vez por
// persona y liga: si esto falla, lo manda sync_avisos.py (misma clave).

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";
const WEB = "https://sfc-tracker.vercel.app";

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const { liga } = (await req.json().catch(() => ({}))) as { liga?: unknown };
  if (!token) return Response.json({ error: "sin sesión" }, { status: 401 });
  if (typeof liga !== "string") return Response.json({ error: "falta la liga" }, { status: 400 });

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { data: auth } = await sb.auth.getUser(token);
  const yo = auth.user?.id;
  if (!yo) return Response.json({ error: "sin sesión" }, { status: 401 });

  const { data: entrada } = await sb
    .from("liga_miembros")
    .select("unido_en, ligas(nombre), usuarios(nombre)")
    .eq("liga_id", liga)
    .eq("usuario_id", yo)
    .gte("unido_en", new Date(Date.now() - 5 * 60_000).toISOString())
    .maybeSingle();
  if (!entrada) return Response.json({ avisado: false, motivo: "no acaba de entrar en esa liga" });

  const { data: companeros, error } = await sb
    .from("liga_miembros")
    .select("usuario_id, usuarios!inner(avisos_porra)")
    .eq("liga_id", liga)
    .lt("unido_en", entrada.unido_en)
    .eq("usuarios.avisos_porra", true);
  if (error) return Response.json({ avisado: false, motivo: "error al leer la liga" }, { status: 500 });
  const destinatarios = companeros.map((c) => c.usuario_id as string);
  if (destinatarios.length === 0) return Response.json({ avisado: false, motivo: "nadie a quien avisar" });

  const clave = `union:${liga}:${yo}`;
  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return Response.json({ avisado: false, motivo: "ya avisado" });

  const nombre = (x: unknown) => (x as { nombre: string } | null)?.nombre;
  const titulo = "👋 Nuevo rival";
  const texto = `${nombre(entrada.usuarios) ?? "Alguien"} se ha unido a ${nombre(entrada.ligas) ?? "tu liga"}.`;
  const r = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: { Authorization: `Key ${process.env.ONESIGNAL_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: ONESIGNAL_APP_ID,
      target_channel: "push",
      include_aliases: { external_id: destinatarios },
      headings: { en: titulo, es: titulo },
      contents: { en: texto, es: texto },
      url: `${WEB}/ligas/${liga}`,
      priority: 10,
    }),
  }).catch(() => null);
  if (!r?.ok) {
    await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
    return Response.json({ avisado: false, motivo: "error al enviar" }, { status: 502 });
  }
  return Response.json({ avisado: true, destinatarios: destinatarios.length });
}
