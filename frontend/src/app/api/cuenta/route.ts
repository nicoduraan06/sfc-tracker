// Borrar la cuenta de quien lo pide: sus datos (046_borrar_cuenta.sql), su foto
// y su alta en OneSignal. No se puede deshacer.

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";

export async function DELETE(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "sin sesión" }, { status: 401 });

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { data } = await sb.auth.getUser(token);
  const id = data.user?.id;
  if (!id) return Response.json({ error: "sin sesión" }, { status: 401 });

  const { error } = await sb.rpc("borrar_cuenta", { p_usuario: id });
  if (error) {
    console.error("cuenta", error);
    return Response.json({ error: "no se pudo borrar" }, { status: 500 });
  }

  // La cuenta ya no existe: si algo de esto falla, se apunta y no se le da un error
  const fotos = sb.storage.from("avatares");
  const limpieza = await Promise.allSettled([
    fotos.list(id).then(async ({ data: lista, error: fallo }) => {
      if (fallo) throw fallo;
      if (!lista.length) return;
      const { error: alQuitar } = await fotos.remove(lista.map((f) => `${id}/${f.name}`));
      if (alQuitar) throw alQuitar;
    }),
    fetch(`https://api.onesignal.com/apps/${ONESIGNAL_APP_ID}/users/by/external_id/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Authorization: `Key ${process.env.ONESIGNAL_API_KEY}` },
    }).then((r) => {
      if (!r.ok && r.status !== 404) throw new Error(`OneSignal ${r.status}`);
    }),
  ]);
  for (const r of limpieza) if (r.status === "rejected") console.error("cuenta: limpieza", id, r.reason);

  return Response.json({ borrada: true });
}
