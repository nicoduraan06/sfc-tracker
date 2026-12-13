// Guardar (POST) o quitar (DELETE) el boleto de la porra de un partido.
//
// La cuota la calcula el servidor con el modelo del partido, nunca la app: así
// nadie puede guardarse una cuota inventada. Que la porra siga abierta y el
// comodín (uno por ronda) los comprueba la base de datos (027_boletos.sql).

import { createClient } from "@supabase/supabase-js";
import { boletoValido, cuota, type Modelo } from "@/lib/cuotas";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const ERRORES: Record<string, string> = {
  porra_cerrada: "La porra de este partido ya está cerrada.",
  comodin_usado: "Ya has usado el comodín en esta ronda.",
  sin_cuotas: "Este partido todavía no tiene cuotas.",
};

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
}

async function usuario(sb: ReturnType<typeof db>, req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return null;
  const { data } = await sb.auth.getUser(token);
  return data.user?.id ?? null;
}

const mensaje = (texto: string) =>
  Object.entries(ERRORES).find(([clave]) => texto.includes(clave))?.[1] ?? "No se pudo guardar el boleto.";

export async function POST(req: Request) {
  const cuerpo = await req.json().catch(() => null);
  const partido = cuerpo?.partido;
  if (typeof partido !== "string" || !UUID.test(partido)) {
    return Response.json({ error: "Falta el partido" }, { status: 400 });
  }
  const sb = db();
  const yo = await usuario(sb, req);
  if (!yo) return Response.json({ error: "Tienes que iniciar sesión" }, { status: 401 });

  const { data: p } = await sb.from("partidos").select("modelo").eq("id", partido).maybeSingle();
  const modelo = p?.modelo as Modelo | null;
  if (!modelo) return Response.json({ error: ERRORES.sin_cuotas }, { status: 409 });
  if (!boletoValido(cuerpo.boleto, modelo)) {
    return Response.json({ error: "El boleto no es válido" }, { status: 400 });
  }
  const c = cuota(cuerpo.boleto, modelo);
  if (c === null) {
    return Response.json({ error: "Esa combinación no puede darse" }, { status: 400 });
  }

  const { data, error } = await sb.rpc("guardar_boleto", {
    p_usuario: yo,
    p_partido: partido,
    p_boleto: cuerpo.boleto,
    p_cuota: c,
    p_comodin: cuerpo.comodin === true,
  });
  if (error) return Response.json({ error: mensaje(error.message) }, { status: 409 });
  return Response.json(data);
}

export async function DELETE(req: Request) {
  const partido = new URL(req.url).searchParams.get("partido") ?? "";
  if (!UUID.test(partido)) return Response.json({ error: "Falta el partido" }, { status: 400 });
  const sb = db();
  const yo = await usuario(sb, req);
  if (!yo) return Response.json({ error: "Tienes que iniciar sesión" }, { status: 401 });
  const { error } = await sb.rpc("borrar_boleto", { p_usuario: yo, p_partido: partido });
  if (error) return Response.json({ error: mensaje(error.message) }, { status: 409 });
  return Response.json({ ok: true });
}
