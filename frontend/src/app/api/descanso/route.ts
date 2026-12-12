// El Descanso: estado y rondas de minijuegos. Solo se puede empezar una ronda
// si ESPN dice que el partido está en el descanso; los puntos y los pagos los
// controla la base de datos (020_descanso.sql), con su tope por partido.

import { createClient } from "@supabase/supabase-js";
import { elegirJuegos, type EstadoDescanso, type Once } from "@/lib/descanso";
import { generarTrivia } from "@/lib/triviaDescanso";
import { buscarPartidoEspn, filasAlineacion, getDirecto, type Directo } from "@/lib/directo";

const SEVILLA_ESPN = "243";

// "Rubén Vargas" -> "Vargas"
const apellido = (n: string) => n.split(" ").slice(-1)[0];

function onceDe(d: Directo | null): Once | null {
  const a = d?.alineaciones.find((x) => x.equipoId === SEVILLA_ESPN);
  if (!a || a.titulares.length < 11) return null;
  return {
    formacion: a.formacion,
    filas: filasAlineacion(a.titulares, a.formacion).map((f) =>
      f.map((j) => ({ nombre: apellido(j.nombre), dorsal: j.dorsal })),
    ),
  };
}

export const dynamic = "force-dynamic";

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
  return data.user?.id ?? null;
}

// El partido de ahora (empezado hace menos de 3 h) y si está en el descanso
async function partidoActual(sb: Sb) {
  const ahora = Date.now();
  const { data } = await sb
    .from("partidos")
    .select("id, fecha, rival, es_local")
    .gte("fecha", new Date(ahora - 3 * 3600_000).toISOString())
    .lte("fecha", new Date(ahora + 15 * 60_000).toISOString())
    .order("fecha", { ascending: false })
    .limit(1);
  const p = data?.[0];
  if (!p) return null;
  const evento = await buscarPartidoEspn(p.fecha).catch(() => null);
  const d = evento ? await getDirecto(evento.id, evento.liga).catch(() => null) : null;
  return {
    abierto: d?.estado === "descanso",
    directo: d,
    once: onceDe(d),
    partido: {
      id: p.id as string,
      fecha: p.fecha as string,
      local: d?.local.nombre ?? (p.es_local ? "Sevilla FC" : p.rival),
      visitante: d?.visitante.nombre ?? (p.es_local ? p.rival : "Sevilla FC"),
      golesLocal: d?.local.goles ?? null,
      golesVisitante: d?.visitante.goles ?? null,
    },
  };
}

export async function GET(req: Request) {
  const sb = db();
  const [yo, actual] = await Promise.all([usuario(sb, req), partidoActual(sb)]);
  let estado: EstadoDescanso["yo"] = null;
  if (yo && actual) {
    const { data } = await sb.rpc("estado_descanso", { p_usuario: yo, p_partido: actual.partido.id });
    estado = data;
  }
  // La hora a la que se avisó del descanso (la apunta /api/avisos-directo)
  let desde: string | null = null;
  if (actual?.abierto) {
    const { data } = await sb
      .from("notificaciones_enviadas")
      .select("enviada_en")
      .eq("clave", `descanso:${actual.partido.id}`)
      .maybeSingle();
    desde = data?.enviada_en ?? null;
  }
  const r: EstadoDescanso = {
    abierto: actual?.abierto ?? false,
    desde,
    partido: actual?.partido ?? null,
    once: actual?.once ?? null,
    yo: estado,
  };
  return Response.json(r);
}

export async function POST(req: Request) {
  const sb = db();
  const yo = await usuario(sb, req);
  if (!yo) return Response.json({ error: "Tienes que iniciar sesión" }, { status: 401 });
  const cuerpo = await req.json().catch(() => ({}));

  if (cuerpo.accion === "empezar") {
    const actual = await partidoActual(sb);
    if (!actual?.abierto) return Response.json({ error: "El Descanso solo se juega en el descanso" }, { status: 409 });
    const juegos = elegirJuegos(Boolean(actual.once));
    const { data, error } = await sb.rpc("empezar_ronda_descanso", {
      p_usuario: yo,
      p_partido: actual.partido.id,
      p_juegos: juegos,
    });
    if (error) return Response.json({ error: error.message }, { status: 409 });
    return Response.json({ ronda: data, juegos });
  }

  if (cuerpo.accion === "terminar") {
    const puntos = Math.round(Number(cuerpo.puntos));
    if (typeof cuerpo.ronda !== "string" || !Number.isFinite(puntos)) {
      return Response.json({ error: "Datos de la ronda incorrectos" }, { status: 400 });
    }
    const { data, error } = await sb.rpc("terminar_ronda_descanso", {
      p_usuario: yo,
      p_ronda: cuerpo.ronda,
      p_puntos: puntos,
    });
    if (error) return Response.json({ error: error.message }, { status: 409 });
    return Response.json(data);
  }

  // Trivia de la 1ª parte: las preguntas se hacen aquí con los datos del
  // partido; las respuestas buenas se quedan en la base de datos
  if (cuerpo.accion === "trivia") {
    const actual = await partidoActual(sb);
    if (!actual?.abierto || !actual.directo) {
      return Response.json({ error: "La trivia solo se juega en el descanso" }, { status: 409 });
    }
    const { preguntas, correctas } = generarTrivia(actual.directo);
    const { data, error } = await sb.rpc("empezar_trivia_descanso", {
      p_usuario: yo,
      p_partido: actual.partido.id,
      p_preguntas: preguntas,
      p_correctas: correctas,
    });
    if (error) return Response.json({ error: error.message }, { status: 409 });
    return Response.json({ partido: actual.partido.id, preguntas: data });
  }

  if (cuerpo.accion === "responder") {
    const respuestas = Array.isArray(cuerpo.respuestas)
      ? cuerpo.respuestas.slice(0, 5).map((r: unknown) => (Number.isInteger(r) ? r : -1))
      : null;
    if (typeof cuerpo.partido !== "string" || !respuestas) {
      return Response.json({ error: "Respuestas incorrectas" }, { status: 400 });
    }
    const { data, error } = await sb.rpc("responder_trivia_descanso", {
      p_usuario: yo,
      p_partido: cuerpo.partido,
      p_respuestas: respuestas,
    });
    if (error) return Response.json({ error: error.message }, { status: 409 });
    return Response.json(data);
  }

  return Response.json({ error: "Acción desconocida" }, { status: 400 });
}
