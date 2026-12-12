// Votación del MVP de un partido: ver cómo va (GET) y votar (POST). Las reglas
// (un voto por persona, cuándo cierra, no ver los resultados antes de votar)
// las aplica la base de datos (024_mvp.sql).

import { createClient } from "@supabase/supabase-js";
import { buscarPartidoEspn, getDirecto } from "@/lib/directo";
import { horaDeVotar, type EstadoMvp } from "@/lib/mvp";
import { guardarCandidatos } from "@/lib/mvpServidor";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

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

const partidoDe = (req: Request) => {
  const id = new URL(req.url).searchParams.get("partido") ?? "";
  return UUID.test(id) ? id : null;
};

export async function GET(req: Request) {
  const id = partidoDe(req);
  if (!id) return Response.json({ error: "Falta el partido" }, { status: 400 });
  const sb = db();
  const yo = await usuario(sb, req);
  const estado = async () => {
    const { data, error } = await sb.rpc("estado_mvp", { p_usuario: yo, p_partido: id });
    if (error) throw error;
    return data as EstadoMvp | null;
  };

  try {
    let e = await estado();
    // Normalmente ya los ha guardado el vigilante del directo; si no, ahora
    if (e && e.candidatos.length === 0 && e.abierta) {
      const { data: p } = await sb.from("partidos").select("fecha").eq("id", id).maybeSingle();
      if (p && horaDeVotar(p.fecha)) {
        const evento = await buscarPartidoEspn(p.fecha).catch(() => null);
        const d = evento ? await getDirecto(evento.id, evento.liga).catch(() => null) : null;
        if (d && (await guardarCandidatos(sb, id, d))) e = await estado();
      }
    }
    return Response.json(e && e.candidatos.length > 0 ? e : null);
  } catch (error) {
    console.error("mvp", error);
    return Response.json({ error: "No se ha podido cargar la votación" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const id = partidoDe(req);
  const cuerpo = await req.json().catch(() => ({}));
  if (!id || typeof cuerpo?.jugador !== "string") {
    return Response.json({ error: "Faltan datos" }, { status: 400 });
  }
  const sb = db();
  const yo = await usuario(sb, req);
  if (!yo) return Response.json({ error: "Tienes que iniciar sesión" }, { status: 401 });
  const { data, error } = await sb.rpc("votar_mvp", { p_usuario: yo, p_partido: id, p_jugador: cuerpo.jugador });
  if (error) return Response.json({ error: error.message }, { status: 409 });
  return Response.json(data);
}
