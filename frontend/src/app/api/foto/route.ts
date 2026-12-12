// Foto de perfil: PUT la cambia (el cuerpo es el JPEG ya recortado por la app)
// y DELETE la quita. Las fotos van al bucket público "avatares"
// (023_foto_perfil.sql), donde solo escribe este servidor.

import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const BUCKET = "avatares";
const MAXIMO = 400_000; // bytes; un recorte de 320x320 ocupa unos 30 KB

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
}
type Sb = ReturnType<typeof db>;

async function usuario(sb: Sb, req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return null;
  const { data } = await sb.auth.getUser(token);
  return data.user ?? null;
}

// Guarda la dirección donde la leen los demás (usuarios) y donde la lee su
// propia cabecera (los datos de la cuenta, igual que el nombre)
async function guardar(sb: Sb, yo: string, foto: string | null) {
  const { error } = await sb.from("usuarios").update({ foto }).eq("id", yo);
  if (error) throw error;
  const { error: errorCuenta } = await sb.auth.admin.updateUserById(yo, { user_metadata: { foto } });
  if (errorCuenta) throw errorCuenta;
}

// Solo se guarda la foto actual: las anteriores se borran
async function borrarOtras(sb: Sb, yo: string, menos: string | null) {
  const { data } = await sb.storage.from(BUCKET).list(yo);
  const sobran = (data ?? []).map((f) => `${yo}/${f.name}`).filter((ruta) => ruta !== menos);
  if (sobran.length) await sb.storage.from(BUCKET).remove(sobran);
}

export async function PUT(req: Request) {
  const sb = db();
  const yo = await usuario(sb, req);
  if (!yo) return Response.json({ error: "Tienes que iniciar sesión" }, { status: 401 });

  if (Number(req.headers.get("content-length") ?? 0) > MAXIMO)
    return Response.json({ error: "La foto pesa demasiado" }, { status: 413 });
  const datos = new Uint8Array(await req.arrayBuffer());
  if (datos.length > MAXIMO) return Response.json({ error: "La foto pesa demasiado" }, { status: 413 });
  // Que de verdad sea un JPEG, diga lo que diga la petición
  if (datos[0] !== 0xff || datos[1] !== 0xd8 || datos[2] !== 0xff)
    return Response.json({ error: "Ese archivo no es una foto" }, { status: 400 });

  // Un nombre nuevo cada vez, para que nadie vea la antigua guardada en caché
  const ruta = `${yo.id}/${crypto.randomUUID()}.jpg`;
  try {
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(ruta, datos, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    const foto = sb.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
    await guardar(sb, yo.id, foto);
    await borrarOtras(sb, yo.id, ruta);
    return Response.json({ foto });
  } catch (e) {
    console.error("foto", e);
    return Response.json({ error: "No se ha podido guardar la foto" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const sb = db();
  const yo = await usuario(sb, req);
  if (!yo) return Response.json({ error: "Tienes que iniciar sesión" }, { status: 401 });
  try {
    await guardar(sb, yo.id, null);
    await borrarOtras(sb, yo.id, null);
    return Response.json({ foto: null });
  } catch (e) {
    console.error("foto", e);
    return Response.json({ error: "No se ha podido quitar la foto" }, { status: 500 });
  }
}
