// Los boletos durante el partido: cada minuto (/api/avisos-directo) se mira en
// ESPN cómo va cada apuesta y se guarda en boletos.directo, para que se vean en
// verde (ya ganada) o tachadas (ya perdida) sin esperar al final. Si un boleto
// queda ganado antes de que acabe, se avisa con una notificación (los puntos se
// suman al terminar, en backend/sync_puntos.py).
//
// Reglas de los jugadores (las mismas que en sync_puntos.py):
//  - solo valen si sale de titular; si no, esa parte se anula y la cuota del
//    boleto se recalcula sin ella,
//  - si lo cambian, la apuesta sigue con el que entra por él (y así sucesivamente).
// Todo cuenta a los 90 minutos: con prórroga, lo que ya estaba decidido en los
// 90 se queda como estaba.

import type { SupabaseClient } from "@supabase/supabase-js";
import { cuota, ganancia, type Modelo, type Seleccion } from "@/lib/cuotas";
import { fichaDe, type Ficha } from "@/lib/mvpServidor";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const SEVILLA_ESPN = "243";
// Un boleto ganado se avisa tras 3 minutos así (por si el VAR anula el gol)
const ESPERA_AVISO = 3 * 60_000;

type Veredicto = boolean | "nula" | null;
export type SelDirecto = { v: Veredicto; n?: string };
export type DirectoBoleto = {
  sel: SelDirecto[];
  // Cuota recalculada sin las partes que no cuentan
  cuota?: number;
  ganado_desde?: string;
  avisado?: boolean;
};

type JugadorVivo = {
  nombre: string;
  titular: boolean;
  goles: number;
  asist: number;
  tarjeta: boolean;
  tiros: number;
  puerta: number;
  sale_por?: string;
};

export type Vivo = {
  fin: boolean; // los 90 minutos ya han terminado
  primeraHecha: boolean;
  prorroga: boolean;
  alineacion: boolean;
  s: number;
  r: number;
  partes: [[number, number], [number, number]];
  primer: "sevilla" | "rival" | null;
  golFinal: boolean;
  penalti: boolean;
  roja: boolean;
  amarillas: number;
  // Tarjetas (amarillas o rojas) de cada equipo en los 90 minutos [Sevilla, rival]
  tarjetas: [number, number];
  // Córners, tiros... de cada equipo [Sevilla, rival]; null con prórroga (ESPN la suma)
  stats: Record<string, [number, number]> | null;
  jugadores: Record<string, JugadorVivo>;
};

const ESTADISTICAS: Record<string, string> = {
  corners: "wonCorners",
  tiros: "totalShots",
  puerta: "shotsOnTarget",
  faltas: "foulsCommitted",
  fueras: "offsides",
  amarillas: "yellowCards",
};

// Mercado de estadística: (estadística, de quién). Igual que en sync_puntos.py
const MERCADOS_STATS: Record<string, [string, "total" | "sevilla" | "rival" | "comparar"]> = {
  corners: ["corners", "total"],
  corners_sevilla: ["corners", "sevilla"],
  corners_rival: ["corners", "rival"],
  mas_corners: ["corners", "comparar"],
  tiros: ["tiros", "total"],
  tiros_sevilla: ["tiros", "sevilla"],
  tiros_rival: ["tiros", "rival"],
  puerta: ["puerta", "total"],
  puerta_sevilla: ["puerta", "sevilla"],
  puerta_rival: ["puerta", "rival"],
  faltas: ["faltas", "total"],
  fueras: ["fueras", "total"],
  amarillas_sevilla: ["amarillas", "sevilla"],
  amarillas_rival: ["amarillas", "rival"],
};

const ganador = (s: number, r: number) => (s > r ? "sevilla" : r > s ? "rival" : "empate");

/* eslint-disable @typescript-eslint/no-explicit-any */
// Lo que llevamos de partido, sacado del resumen de ESPN. null si no ha
// empezado o si los goles aún no cuadran con el marcador (entonces se espera)
export function hechosVivo(d: any, plantilla: Ficha[]): Vivo | null {
  const comp = d?.header?.competitions?.[0];
  const status = comp?.status;
  const estado = status?.type?.state;
  if (!comp || !estado || estado === "pre") return null;
  const periodo = Number(status.period ?? 1);
  const nombreEstado = `${status.type?.name ?? ""}`;
  const prorroga = periodo > 2 || /AET|PEN/.test(nombreEstado);
  const fin = estado === "post" || periodo > 2;

  const marcador = (sevilla: boolean) =>
    Number(comp.competitors.find((c: any) => (`${c.team?.id}` === SEVILLA_ESPN) === sevilla)?.score ?? NaN);
  const claves = new Map<string, string>();
  const nombres = new Map<string, string>();
  for (const ro of d.rosters ?? []) {
    for (const p of ro.roster ?? []) {
      const id = `${p.athlete?.id}`;
      const nombre = p.athlete?.displayName ?? "";
      const ficha = `${ro.team?.id}` === SEVILLA_ESPN ? fichaDe({ nombre, dorsal: p.jersey ?? null }, plantilla) : undefined;
      claves.set(id, ficha?.id ?? `espn:${id}`);
      nombres.set(ficha?.id ?? `espn:${id}`, ficha?.nombre ?? nombre);
    }
  }

  const eventos = (d.keyEvents ?? []).map((k: any) => ({
    periodo: Number(k.period?.number ?? 1),
    seg: Number(k.clock?.value ?? 0),
    sevilla: `${k.team?.id}` === SEVILLA_ESPN,
    tipo: `${k.type?.text ?? ""}`,
    gol: k.scoringPlay === true,
    gente: (k.participants ?? []).map((x: any) => claves.get(`${x.athlete?.id}`)),
  }));
  const goles = eventos.filter((e: any) => e.gol && e.periodo <= 4);
  const cuadran = () => {
    const aFavor = goles.filter((g: any) => g.sevilla).length;
    return aFavor === marcador(true) && goles.length - aFavor === marcador(false);
  };
  if (!cuadran()) {
    // ESPN a veces apunta el gol en propia puerta al equipo que lo mete: se
    // prueba al revés. Si aun así no cuadra, va con retraso y se espera
    for (const g of goles) if (/own goal/i.test(g.tipo)) g.sevilla = !g.sevilla;
    if (!cuadran()) return null;
  }

  const noventa = eventos.filter((e: any) => e.periodo <= 2);
  const goles90 = noventa.filter((e: any) => e.gol).sort((a: any, b: any) => a.periodo - b.periodo || a.seg - b.seg);
  const cuenta = (periodo: number, sevilla: boolean) =>
    goles90.filter((g: any) => g.periodo === periodo && g.sevilla === sevilla).length;
  const partes: Vivo["partes"] = [
    [cuenta(1, true), cuenta(1, false)],
    [cuenta(2, true), cuenta(2, false)],
  ];
  const penaltiComentario = (d.commentary ?? []).some((c: any) => /^penalty conceded/i.test(`${c.text ?? ""}`));
  const tarjeta = (e: any, re: RegExp) => !e.gol && re.test(e.tipo);

  let stats: Vivo["stats"] = null;
  if (!prorroga) {
    const equipos = d.boxscore?.teams ?? [];
    const de = (sevilla: boolean, nombre: string) => {
      const t = equipos.find((x: any) => (`${x.team?.id}` === SEVILLA_ESPN) === sevilla);
      const v = (t?.statistics ?? []).find((s: any) => s.name === nombre)?.displayValue;
      return Number(v ?? 0) || 0;
    };
    if (equipos.length === 2) {
      stats = Object.fromEntries(
        Object.entries(ESTADISTICAS).map(([k, n]) => [k, [de(true, n), de(false, n)] as [number, number]]),
      );
    }
  }

  const jugadores: Record<string, JugadorVivo> = {};
  const rosterSevilla = (d.rosters ?? []).find((ro: any) => `${ro.team?.id}` === SEVILLA_ESPN)?.roster ?? [];
  for (const p of rosterSevilla) {
    if (!p.starter && !p.subbedIn) continue;
    const st = Object.fromEntries((p.stats ?? []).map((s: any) => [s.name, Number(s.value ?? 0) || 0]));
    const clave = claves.get(`${p.athlete?.id}`)!;
    const sustituto = p.subbedOut ? p.subbedOutFor?.athlete?.id : null;
    jugadores[clave] = {
      nombre: nombres.get(clave) ?? "",
      titular: Boolean(p.starter),
      goles: 0,
      asist: 0,
      tarjeta: false,
      tiros: st.totalShots ?? 0,
      puerta: st.shotsOnTarget ?? 0,
      ...(sustituto ? { sale_por: claves.get(`${sustituto}`) ?? `espn:${sustituto}` } : {}),
    };
  }
  for (const e of noventa) {
    if (!e.sevilla) continue;
    const [a, b] = e.gente;
    if (e.gol && !/own goal/i.test(e.tipo)) {
      if (a && jugadores[a]) jugadores[a].goles++;
      if (b && jugadores[b]) jugadores[b].asist++;
    } else if (tarjeta(e, /card/i) && a && jugadores[a]) jugadores[a].tarjeta = true;
  }

  return {
    fin,
    primeraHecha: fin || periodo >= 2 || /HALFTIME/i.test(nombreEstado),
    prorroga,
    alineacion: rosterSevilla.filter((p: any) => p.starter).length >= 11,
    s: partes[0][0] + partes[1][0],
    r: partes[0][1] + partes[1][1],
    partes,
    primer: goles90[0] ? (goles90[0].sevilla ? "sevilla" : "rival") : null,
    golFinal: goles90.some((g: any) => g.periodo === 2 && g.seg >= 74 * 60),
    penalti: penaltiComentario || noventa.some((e: any) => /penalty/i.test(e.tipo)),
    roja: noventa.some((e: any) => tarjeta(e, /red card|second yellow/i)),
    amarillas: noventa.filter((e: any) => tarjeta(e, /yellow card/i) && !/second yellow/i.test(e.tipo)).length,
    tarjetas: [true, false].map(
      (sev) => noventa.filter((e: any) => e.sevilla === sev && tarjeta(e, /card/i) && !/second yellow/i.test(e.tipo)).length,
    ) as [number, number],
    stats,
    jugadores,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// Lo que lleva "el puesto" de un jugador: él y los que entraron por él
function puesto(h: Vivo, id: string) {
  const t = { goles: 0, asist: 0, tarjeta: false, tiros: 0, puerta: 0, ahora: "" };
  const vistos = new Set<string>();
  let actual: string | undefined = id;
  while (actual && h.jugadores[actual] && !vistos.has(actual)) {
    vistos.add(actual);
    const j: JugadorVivo = h.jugadores[actual];
    t.goles += j.goles;
    t.asist += j.asist;
    t.tarjeta ||= j.tarjeta;
    t.tiros += j.tiros;
    t.puerta += j.puerta;
    if (actual !== id) t.ahora = j.nombre;
    actual = j.sale_por;
  }
  return t;
}

// "Más de X" / "Menos de X": se sabe en cuanto se pasa la línea, o al final
function lineaVivo(opcion: string, n: number, fin: boolean, nota: string): SelDirecto {
  const [lado, l] = opcion.split("_");
  const pasa = n > Number(l);
  const v: Veredicto = pasa ? lado === "mas" : fin ? lado === "menos" : null;
  return { v, n: nota };
}

// Si ya ha ocurrido algo que no se puede deshacer (un gol, una tarjeta...)
const siYa = (ocurrio: boolean, opcion: string, fin: boolean): Veredicto =>
  ocurrio ? opcion === "si" : fin ? opcion === "no" : null;

// Cómo va una apuesta. undefined: no se puede mirar ahora (se deja como estaba)
export function veredictoVivo(sel: Seleccion, h: Vivo): SelDirecto | undefined {
  const { mercado: m, opcion: o } = sel;
  const { s, r, fin } = h;
  const [[s1, r1], [s2, r2]] = h.partes;
  const alFinal = (v: boolean): SelDirecto => ({ v: fin ? v : null });
  switch (m) {
    case "1x2":
      return alFinal(ganador(s, r) === o);
    case "doble":
      return alFinal(o.split("_").includes(ganador(s, r)));
    case "margen": {
      const d = s - r;
      const ok = { empate: d === 0, sevilla_1: d === 1, sevilla_2: d >= 2, rival_1: d === -1 }[o] ?? d <= -2;
      return alFinal(ok);
    }
    case "par_impar":
      return alFinal(((s + r) % 2 === 0) === (o === "par"));
    case "exacto": {
      const [a, b] = o.split("-").map(Number);
      return { v: s > a || r > b ? false : fin ? s === a && r === b : null };
    }
    case "goles":
      return lineaVivo(o, s + r, fin, `Van ${s + r}`);
    case "goles_sevilla":
      return lineaVivo(o, s, fin, `Van ${s}`);
    case "goles_rival":
      return lineaVivo(o, r, fin, `Van ${r}`);
    case "ambos":
      return { v: siYa(s > 0 && r > 0, o, fin) };
    case "porteria":
      return { v: r > 0 ? o === "no" : fin ? o === "si" : null };
    case "gana_a_cero":
      return { v: r > 0 ? o === "no" : fin ? (s > 0) === (o === "si") : null };
    case "descanso":
      return { v: h.primeraHecha ? ganador(s1, r1) === o : null };
    case "goles_1t":
      return lineaVivo(o, s1 + r1, h.primeraHecha, `Van ${s1 + r1}`);
    case "descanso_final": {
      const [a, b] = o.split("_");
      if (h.primeraHecha && ganador(s1, r1) !== a) return { v: false };
      return alFinal(ganador(s1, r1) === a && ganador(s, r) === b);
    }
    case "parte_mas_goles": {
      const g1 = s1 + r1;
      const g2 = s2 + r2;
      return alFinal({ primera: g1 > g2, segunda: g2 > g1 }[o] ?? g1 === g2);
    }
    case "sevilla_ambas_partes":
      if (s1 > 0 && s2 > 0) return { v: o === "si" };
      if (h.primeraHecha && s1 === 0) return { v: o === "no" };
      return alFinal(o === "no");
    case "primer_gol":
      return { v: h.primer ? h.primer === o : fin ? o === "nadie" : null };
    case "gol_final":
      return { v: siYa(h.golFinal, o, fin) };
    case "penalti":
      return { v: siYa(h.penalti, o, fin) };
    case "roja":
      return { v: siYa(h.roja, o, fin) };
    case "amarillas":
      return lineaVivo(o, h.amarillas, fin, `Van ${h.amarillas}`);
    case "ambos_tarjeta": {
      const [ts, tr] = h.tarjetas ?? [0, 0];
      return { v: siYa(ts > 0 && tr > 0, o, fin), n: `${ts}-${tr}` };
    }
  }

  if (m in MERCADOS_STATS) {
    if (!h.stats) return undefined; // con prórroga, lo decidido en los 90 se queda
    const [est, quien] = MERCADOS_STATS[m];
    const [x, y] = h.stats[est];
    if (quien === "comparar") return { ...alFinal(ganador(x, y) === o), n: `${x}-${y}` };
    const n = quien === "total" ? x + y : quien === "sevilla" ? x : y;
    return lineaVivo(o, n, fin, `Van ${n}`);
  }

  // Jugadores: hasta que salga la alineación no se sabe si es titular
  if (!h.alineacion) return { v: null };
  const j = h.jugadores[o];
  if (!j?.titular) return { v: "nula", n: "No es titular" };
  const t = puesto(h, o);
  const nota = t.ahora ? `Lo sigue ${t.ahora}` : undefined;
  const cumple = (ok: boolean): SelDirecto => ({ v: ok ? true : fin ? false : null, ...(nota ? { n: nota } : {}) });
  switch (m) {
    case "goleador":
      return cumple(t.goles >= 1);
    case "doblete":
      return cumple(t.goles >= 2);
    case "asistencia":
      return cumple(t.asist >= 1);
    case "marca_o_asiste":
      return cumple(t.goles >= 1 || t.asist >= 1);
    case "tarjeta_jugador":
      return cumple(t.tarjeta);
    case "puerta_jugador":
    case "puerta_jugador_2": {
      if (h.prorroga) return undefined;
      const r = cumple(t.puerta >= (m === "puerta_jugador" ? 1 : 2));
      return { ...r, n: `${t.puerta} a puerta${nota ? ` · ${nota}` : ""}` };
    }
  }
  return { v: null };
}

// El estado de un boleto con lo que llevamos de partido
export function seguirBoleto(
  b: { selecciones: Seleccion[]; cuota: number; directo: DirectoBoleto | null },
  h: Vivo,
  modelo: Modelo | null,
  ahora: Date,
): DirectoBoleto {
  const antes = b.directo;
  const sel = b.selecciones.map((s, i): SelDirecto => {
    const v = veredictoVivo(s, h);
    if (v) return v;
    const previo = antes?.sel[i];
    // Con prórroga, lo que no se decidió en los 90 minutos no cuenta
    if (previo && previo.v !== null) return previo;
    return h.prorroga ? { v: "nula", n: "Hubo prórroga" } : { v: null };
  });
  const cuentan = b.selecciones.filter((_, i) => sel[i].v !== "nula");
  const vs = sel.map((x) => x.v).filter((v) => v !== "nula");
  const ganado = vs.length > 0 && vs.every((v) => v === true);
  const nuevo: DirectoBoleto = { sel };
  if (cuentan.length > 0 && cuentan.length < b.selecciones.length && modelo) {
    const c = cuota(cuentan, modelo);
    // Nunca más de lo que pagaba con todo
    if (c) nuevo.cuota = Math.min(b.cuota, c);
  }
  if (ganado) nuevo.ganado_desde = antes?.ganado_desde ?? ahora.toISOString();
  // Solo se avisa de lo que se gana antes del final: lo que se decide al
  // acabar ya lo cuenta el aviso de los puntos
  if (antes?.avisado || (ganado && !antes?.ganado_desde && h.fin)) nuevo.avisado = true;
  return nuevo;
}

type Enviar = (aviso: { clave: string; titulo: string; texto: string }, destinatarios: string[], url: string) => Promise<boolean>;

// Revisa todos los boletos del partido, guarda los cambios y avisa de los ganados
export async function seguirBoletos(
  sb: SupabaseClient,
  partidoId: string,
  evento: { id: string; liga: string },
  enviar: Enviar,
  web: string,
) {
  const [{ data: partido }, { data: porras }, { data: plantilla }, resumen] = await Promise.all([
    sb.from("partidos").select("modelo").eq("id", partidoId).maybeSingle(),
    sb
      .from("porras")
      .select("usuario_id, boletos(id, selecciones, cuota, apuesta, ganado, directo)")
      .eq("partido_id", partidoId),
    sb.from("jugadores").select("id, nombre, dorsal").eq("activo", true),
    fetch(`${ESPN}/${evento.liga}/summary?event=${evento.id}`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null),
  ]);
  const h = resumen && hechosVivo(resumen, (plantilla ?? []) as Ficha[]);
  if (!h) return { boletos: "sin datos" };
  const modelo = (partido?.modelo ?? null) as Modelo | null;

  type Fila = {
    usuario_id: string;
    boletos: { id: string; selecciones: Seleccion[]; cuota: number; apuesta: number; ganado: number | null; directo: DirectoBoleto | null }[];
  };
  const ahora = new Date();
  let cambios = 0;
  const ganadores: { usuario: string; id: string; texto: string }[] = [];
  for (const p of (porras ?? []) as Fila[]) {
    for (const b of p.boletos) {
      if (b.ganado !== null) continue; // ya resuelto
      const nuevo = seguirBoleto({ ...b, cuota: Number(b.cuota) }, h, modelo, ahora);
      // Aviso: ganado antes del final de los 90 y confirmado unos minutos (VAR)
      const desde = nuevo.ganado_desde ? Date.parse(nuevo.ganado_desde) : null;
      if (desde && !nuevo.avisado) {
        if (h.fin || ahora.getTime() - desde >= ESPERA_AVISO) {
          nuevo.avisado = true;
          const premio = ganancia(b.apuesta, nuevo.cuota ?? Number(b.cuota));
          const que = b.selecciones.length > 1 ? `Tu combinada de ${b.selecciones.length}` : "Tu apuesta";
          ganadores.push({
            usuario: p.usuario_id,
            id: b.id,
            texto: `${que} ya está ganada: +${premio} puntos, que se suman al acabar el partido.`,
          });
        }
      }
      if (JSON.stringify(nuevo) === JSON.stringify(b.directo)) continue;
      await sb.from("boletos").update({ directo: nuevo }).eq("id", b.id);
      cambios++;
    }
  }

  // Avisos, solo a quien tiene activados los de la porra
  let avisos = 0;
  if (ganadores.length) {
    const { data: usuarios } = await sb
      .from("usuarios")
      .select("id")
      .eq("avisos_porra", true)
      .in(
        "id",
        ganadores.map((g) => g.usuario),
      );
    const quieren = new Set((usuarios ?? []).map((u) => u.id as string));
    for (const g of ganadores) {
      if (!quieren.has(g.usuario)) continue;
      const clave = `boleto_ganado:${g.id}`;
      const { data: nuevo } = await sb
        .from("notificaciones_enviadas")
        .upsert({ clave }, { onConflict: "clave", ignoreDuplicates: true })
        .select();
      if (!nuevo?.length) continue;
      const ok = await enviar({ clave, titulo: "🎉 ¡Boleto ganado!", texto: g.texto }, [g.usuario], `${web}/porra`);
      if (ok) avisos++;
      else await sb.from("notificaciones_enviadas").delete().eq("clave", clave);
    }
  }
  return { boletos: cambios, avisos };
}
