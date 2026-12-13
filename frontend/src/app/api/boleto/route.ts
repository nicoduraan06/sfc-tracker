// Apostar boletos en el partido de la porra. Un boleto apostado ya no se puede
// retirar ni cambiar: solo se pueden añadir más con los puntos que queden.
//
// Cada usuario tiene 10 puntos por partido para repartir entre sus boletos. Las
// cuotas las calcula el servidor con el modelo del partido, nunca la app: así
// nadie puede guardarse una cuota inventada. Que la porra siga abierta, el
// total apostado y el comodín (uno por ronda) los vuelve a comprobar la base de
// datos (030_boletos_sin_retirar.sql).

import { createClient } from "@supabase/supabase-js";
import { MAX_BOLETOS, PUNTOS_POR_PARTIDO, boletoValido, cuota, type Modelo } from "@/lib/cuotas";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const ERRORES: Record<string, string> = {
  porra_cerrada: "La porra de este partido ya está cerrada.",
  comodin_usado: "Ya has usado el comodín en esta ronda.",
  sin_cuotas: "Este partido todavía no tiene cuotas.",
  demasiados_puntos: `Solo tienes ${PUNTOS_POR_PARTIDO} puntos para apostar en este partido.`,
  ya_tienes_porra: "Ya tienes una porra de marcador en este partido.",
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
  Object.entries(ERRORES).find(([clave]) => texto.includes(clave))?.[1] ?? "No se pudieron guardar los boletos.";

const mal = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const cuerpo = await req.json().catch(() => null);
  const partido = cuerpo?.partido;
  const lista = cuerpo?.boletos;
  if (typeof partido !== "string" || !UUID.test(partido)) return mal("Falta el partido");
  // Vacío vale si solo se activa el comodín
  if (!Array.isArray(lista) || lista.length > MAX_BOLETOS) {
    return mal("Los boletos no son válidos");
  }
  const sb = db();
  const yo = await usuario(sb, req);
  if (!yo) return mal("Tienes que iniciar sesión", 401);

  const { data: p } = await sb.from("partidos").select("modelo").eq("id", partido).maybeSingle();
  const modelo = p?.modelo as Modelo | null;
  if (!modelo) return mal(ERRORES.sin_cuotas, 409);

  const boletos = [];
  for (const b of lista) {
    const apuesta = b?.apuesta;
    if (!Number.isInteger(apuesta) || apuesta < 1 || apuesta > PUNTOS_POR_PARTIDO) {
      return mal("Cada boleto lleva de 1 a 10 puntos");
    }
    if (!boletoValido(b?.selecciones, modelo)) return mal("Hay un boleto que no es válido");
    const c = cuota(b.selecciones, modelo);
    if (c === null) return mal("Hay un boleto con una combinación que no puede darse");
    // Las cuotas se ajustan con las casas de apuestas cada pocas horas: si la
    // que vio el usuario ya no es la de ahora, no se apuesta sin que la vea
    if (typeof b.cuota === "number" && Math.abs(b.cuota - c) > 1e-6) {
      return Response.json(
        { error: `Las cuotas se acaban de actualizar: ahora este boleto paga ${c.toFixed(2).replace(".", ",")}. Revísalo y vuelve a apostar.`, cambiadas: true },
        { status: 409 },
      );
    }
    boletos.push({ selecciones: b.selecciones, apuesta, cuota: c });
  }
  if (boletos.reduce((t, b) => t + b.apuesta, 0) > PUNTOS_POR_PARTIDO) {
    return mal(ERRORES.demasiados_puntos);
  }

  const { data: quedan, error } = await sb.rpc("apostar_boletos", {
    p_usuario: yo,
    p_partido: partido,
    p_boletos: boletos,
    p_comodin: cuerpo.comodin === true,
  });
  if (error) return mal(mensaje(error.message), 409);
  return Response.json({ boletos, quedan });
}
