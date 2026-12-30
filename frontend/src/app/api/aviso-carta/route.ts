// Aviso a las ligas cuando alguien saca una carta legendaria o mítica.
// La app lo llama justo después de la tirada; aquí se comprueba en la base de
// datos que esa tirada existe de verdad (así nadie puede inventarse avisos) y
// se manda un push a los compañeros de liga que tienen activados los avisos de
// porra y ligas. Cada tirada se avisa una sola vez.

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";
const WEB = "https://sfc-tracker.vercel.app";

export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "sin sesión" }, { status: 401 });

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { data: auth } = await sb.auth.getUser(token);
  const yo = auth.user?.id;
  if (!yo) return Response.json({ error: "sin sesión" }, { status: 401 });

  // Su última tirada gorda de los últimos 2 minutos
  const { data: tirada } = await sb
    .from("tiradas")
    .select("id, carta_id, rareza, nueva, cartas(nombre)")
    .eq("usuario_id", yo)
    .in("rareza", ["legendaria", "mítica"])
    .gte("creado_en", new Date(Date.now() - 2 * 60_000).toISOString())
    .order("creado_en", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!tirada) return Response.json({ avisado: false, motivo: "sin tirada gorda reciente" });

  const clave = `carta:${tirada.id}`;
  const { data: nuevo } = await sb
    .from("notificaciones_enviadas")
    .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
    .select();
  if (!nuevo?.length) return Response.json({ avisado: false, motivo: "ya avisada" });

  // Compañeros de todas sus ligas (sin repetir y sin él)
  const { data: mias } = await sb.from("liga_miembros").select("liga_id").eq("usuario_id", yo);
  const ligas = (mias ?? []).map((m) => m.liga_id as string);
  if (ligas.length === 0) return Response.json({ avisado: false, motivo: "sin ligas" });

  const { data: companeros } = await sb
    .from("liga_miembros")
    .select("usuario_id, usuarios!inner(avisos_porra)")
    .in("liga_id", ligas)
    .neq("usuario_id", yo)
    .eq("usuarios.avisos_porra", true);
  const destinatarios = [...new Set((companeros ?? []).map((c) => c.usuario_id as string))];
  if (destinatarios.length === 0) return Response.json({ avisado: false, motivo: "nadie a quien avisar" });

  const { data: perfil } = await sb.from("usuarios").select("nombre").eq("id", yo).maybeSingle();
  const nombre = perfil?.nombre ?? "Alguien";
  const carta = (tirada.cartas as unknown as { nombre: string } | null)?.nombre ?? "una carta";
  const mitica = tirada.rareza === "mítica";
  const titulo = mitica ? "🌈 ¡Carta MÍTICA en tu liga!" : "✨ ¡Carta legendaria en tu liga!";
  const texto = `${nombre} ha sacado «${carta}» en el gachapón. ¿Te atreves a tirar?`;

  const r = await fetch("https://api.onesignal.com/notifications", {
    method: "POST",
    headers: { Authorization: `Key ${process.env.ONESIGNAL_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: ONESIGNAL_APP_ID,
      target_channel: "push",
      include_aliases: { external_id: destinatarios },
      headings: { en: titulo, es: titulo },
      contents: { en: texto, es: texto },
      url: `${WEB}/gachapon`,
      priority: 10,
    }),
  });
  if (!r.ok) {
    await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
    return Response.json({ avisado: false, motivo: "error al enviar" }, { status: 502 });
  }
  return Response.json({ avisado: true, destinatarios: destinatarios.length });
}
