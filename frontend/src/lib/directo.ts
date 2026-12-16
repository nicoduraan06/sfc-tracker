// Datos del partido en directo desde la API pública de ESPN (sin clave, con
// caché de 10 s). Se consulta desde el navegador cada pocos segundos mientras
// se juega, así que el marcador va prácticamente al momento.

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const SEVILLA_ESPN = "243";

// pausa: parado entre partes de una eliminatoria (final de los 90 con prórroga
// por delante, descanso de la prórroga, antes de los penaltis)
export type EstadoDirecto = "previa" | "en_juego" | "descanso" | "pausa" | "penaltis" | "final";

// Por qué está parado el partido cuando el estado es "pausa"
export type MotivoPausa = "prorroga" | "descanso_prorroga" | "penaltis";

// Tanda de penaltis: cada tiro, marcado (true) o no
export type TandaPenaltis = { local: boolean[]; visitante: boolean[] };

// Ronda de la eliminatoria, según ESPN ("Copa del Rey, Round of 32", "Semifinals"...)
export type Ronda = "previa" | "playoff" | "dieciseisavos" | "octavos" | "cuartos" | "semis" | "final";

export function rondaDe(texto: string): Ronda | null {
  if (/semi/i.test(texto)) return "semis";
  if (/quarter|cuartos/i.test(texto)) return "cuartos";
  if (/round of 16|octavos/i.test(texto)) return "octavos";
  if (/round of 32|dieciseisavos/i.test(texto)) return "dieciseisavos";
  if (/play-?off|knockout round/i.test(texto)) return "playoff";
  if (/\bfinal\b/i.test(texto)) return "final";
  if (/round|ronda|qualif/i.test(texto)) return "previa";
  return null;
}

// Eliminatoria que se decide en este partido (único o vuelta de ida y vuelta)
export type Eliminatoria = {
  ronda: Ronda | null;
  vuelta: boolean;
  // Global de la ida y la vuelta (local/visitante de este partido)
  global: { local: number; visitante: number } | null;
  // Es la final de la competición: el que pasa, gana el título
  final: boolean;
  // Quién pasa (id de ESPN), cuando ya se sabe
  pasa: string | null;
};

export type EquipoDirecto = {
  id: string;
  nombre: string;
  escudo: string | null;
  goles: number | null;
  esSevilla: boolean;
};

export type EventoDirecto = {
  minuto: string;
  tipo: "gol" | "amarilla" | "roja" | "cambio" | "descanso" | "inicio" | "final" | "var" | "otro";
  equipoId: string | null;
  texto: string;
  jugador: string | null;
};

// Revisiones y decisiones del VAR (salen del comentario minuto a minuto de ESPN)
export type DecisionVar = "revision" | "anulado" | "penalti" | "sin_penalti" | "roja" | "gol_valido" | "otra";

export type EventoVar = {
  secuencia: number;
  minuto: string;
  decision: DecisionVar;
  equipoId: string | null;
  jugador: string | null;
};

export type JugadorAlineacion = {
  dorsal: string | null;
  nombre: string;
  posicion: string;
  titular: boolean;
  // Puesto en la formación (1 portero ... 11) según Opta: fijo para cada formación
  puesto: number | null;
  // Id en ESPN, si ha llegado a jugar y lo que ha hecho (para elegir al MVP)
  id: string;
  jugo: boolean;
  stats: StatsJugador;
};

export type StatsJugador = {
  goles: number;
  asistencias: number;
  tiros: number;
  tirosPuerta: number;
  paradas: number;
  faltasRecibidas: number;
  amarillas: number;
  rojas: number;
  propias: number;
};

export type Alineacion = {
  equipoId: string;
  equipo: string;
  formacion: string | null;
  titulares: JugadorAlineacion[];
  suplentes: JugadorAlineacion[];
};

// Reloj de ESPN: segundos jugados (solo cambia de minuto en minuto) y parte
export type RelojEspn = { segundos: number; periodo: number };

export type Directo = {
  id: string;
  liga: string;
  estado: EstadoDirecto;
  pausa: MotivoPausa | null;
  prorroga: boolean;
  tanda: TandaPenaltis | null;
  eliminatoria: Eliminatoria | null;
  minuto: string | null;
  reloj: RelojEspn | null;
  local: EquipoDirecto;
  visitante: EquipoDirecto;
  eventos: EventoDirecto[];
  var: EventoVar[];
  alineaciones: Alineacion[];
};

type EventoEspn = { id: string; date: string; league?: { slug?: string } };

// Busca en el calendario de ESPN el partido que empieza a esa hora (±3 h)
export async function buscarPartidoEspn(fecha: string) {
  const objetivo = new Date(fecha).getTime();
  const urls = [
    `${ESPN}/all/teams/${SEVILLA_ESPN}/schedule?fixture=true`,
    `${ESPN}/all/teams/${SEVILLA_ESPN}/schedule`,
  ];
  for (const url of urls) {
    const r = await fetch(url);
    if (!r.ok) continue;
    const d = (await r.json()) as { events?: EventoEspn[] };
    const e = (d.events ?? []).find(
      (x) => Math.abs(new Date(x.date).getTime() - objetivo) < 3 * 3600 * 1000,
    );
    if (e) return { id: e.id, liga: e.league?.slug ?? "all" };
  }
  return null;
}

const TIPOS_EVENTO: [RegExp, EventoDirecto["tipo"]][] = [
  [/own goal|goal/i, "gol"],
  [/red card|second yellow/i, "roja"],
  [/yellow card/i, "amarilla"],
  [/substitution/i, "cambio"],
  [/halftime/i, "descanso"],
  [/kickoff|start 2nd half|second half begins/i, "inicio"],
  [/end regular time|full time|match ends|second half ends/i, "final"],
];

// ESPN marca los goles con scoringPlay (así entran también "Penalty - Scored",
// "Own Goal"...); un penalti fallado o parado no es gol
function tipoEvento(texto: string, marca: boolean): EventoDirecto["tipo"] {
  if (marca) return "gol";
  const tipo = TIPOS_EVENTO.find(([re]) => re.test(texto))?.[1] ?? "otro";
  return tipo === "gol" && /missed|saved|disallowed/i.test(texto) ? "otro" : tipo;
}

// ESPN da los textos en inglés: los rehacemos en español con sus datos
function textoEspanol(
  tipo: EventoDirecto["tipo"],
  tipoTexto: string,
  nombres: string[],
  equipo: string,
) {
  const [a, b] = nombres;
  const de = equipo ? ` (${equipo})` : "";
  switch (tipo) {
    case "gol":
      if (/own goal/i.test(tipoTexto)) return `Gol en propia puerta de ${a ?? "un jugador"}${de}`;
      if (/penalty/i.test(tipoTexto)) return `¡Gol de penalti de ${a ?? equipo}!${de}`;
      return `¡Gol de ${a ?? equipo}!${de}${b ? ` Asistencia de ${b}.` : ""}`;
    case "amarilla":
      return `Tarjeta amarilla para ${a ?? "un jugador"}${de}`;
    case "roja":
      return `Tarjeta roja para ${a ?? "un jugador"}${de}`;
    case "cambio":
      return a && b ? `Cambio${de}: entra ${a} y sale ${b}` : `Cambio${de}`;
    case "descanso":
      return "Descanso";
    case "inicio":
      return /2nd|second/i.test(tipoTexto) ? "Empieza la segunda parte" : "Empieza el partido";
    case "final":
      return "Final del partido";
    default:
      return tipoTexto;
  }
}

// El resumen del partido da el minuto como texto ("30'", "45'+2'"); el
// calendario, en segundos. Se acepta cualquiera de los dos.
function relojDe(status: { clock?: unknown; displayClock?: string; period?: number } | undefined) {
  if (!status) return null;
  const periodo = status.period ?? 1;
  if (typeof status.clock === "number" && status.clock > 0) return { segundos: status.clock, periodo };
  const m = /(\d+)'(?:\s*\+\s*(\d+)')?/.exec(status.displayClock ?? "");
  if (!m) return null;
  return { segundos: (Number(m[1]) + Number(m[2] ?? 0)) * 60, periodo };
}

const TEXTO_VAR: Record<DecisionVar, string> = {
  revision: "El VAR está revisando la jugada",
  anulado: "Gol anulado por el VAR",
  penalti: "El VAR señala penalti",
  sin_penalti: "El VAR dice que no hay penalti",
  roja: "Tarjeta roja tras revisar el VAR",
  gol_valido: "El VAR da el gol por bueno",
  otra: "Decisión del VAR",
};

export const textoVar = (v: EventoVar, equipo: string) =>
  `${TEXTO_VAR[v.decision]}${v.jugador ? ` a ${v.jugador}` : ""}${equipo ? ` (${equipo})` : ""}`;

// Qué dice una línea del comentario sobre el VAR (null si no habla del VAR)
function decisionVar(texto: string): { decision: DecisionVar; jugador: string | null } | null {
  if (!/\bVAR\b|review/i.test(texto)) return null;
  const anulado = /GOAL OVERTURNED BY VAR:\s*([^(]+?)\s*\(/i.exec(texto);
  if (anulado) return { decision: "anulado", jugador: anulado[1] };
  if (/VAR Decision/i.test(texto)) {
    // "No Goal" acompaña siempre a la línea del gol anulado: ya está avisado
    if (/no goal/i.test(texto)) return null;
    if (/no penalty/i.test(texto)) return { decision: "sin_penalti", jugador: null };
    if (/penalty/i.test(texto)) return { decision: "penalti", jugador: null };
    if (/red card/i.test(texto)) return { decision: "roja", jugador: null };
    if (/goal/i.test(texto)) return { decision: "gol_valido", jugador: null };
    return { decision: "otra", jugador: null };
  }
  // Revisión en marcha (ESPN no siempre la publica)
  if (/(VAR (check|review)|being (checked|reviewed)|checking)/i.test(texto) && !/after a VAR review/i.test(texto)) {
    return { decision: "revision", jugador: null };
  }
  return null;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- respuesta externa sin tipos */
function statsDe(stats: any[]): StatsJugador {
  const de = (clave: string) => Number(stats.find((x) => x.abbreviation === clave)?.value ?? 0) || 0;
  return {
    goles: de("G"),
    asistencias: de("A"),
    tiros: de("SHOT"),
    tirosPuerta: de("SOG"),
    paradas: de("SV"),
    faltasRecibidas: de("FA"),
    amarillas: de("YC"),
    rojas: de("RC"),
    propias: de("OG"),
  };
}

// Competiciones en las que un partido suelto decide la eliminatoria (la Copa
// hasta cuartos, la Supercopa entera). En las europeas, solo la final: el resto
// son liguillas o ida y vuelta (ESPN lo marca con "leg" y "series").
const UNICO = new Set(["esp.copa_del_rey", "esp.super_cup", "uefa.super_cup"]);
// Sin prórroga: si hay empate, directos a los penaltis
const SIN_PRORROGA = new Set(["esp.super_cup", "uefa.super_cup"]);

// Marcas de fase del resumen de ESPN, en el orden en que pasan
const FASES = [
  "end-regular-time",
  "start-extra-time",
  "halftime-extra-time",
  "start-2nd-half-extra-time",
  "end-extra-time",
  "start-shootout",
  "end-match",
];

// Estado real del partido. ESPN da por terminado el partido al acabar los 90
// aunque una eliminatoria vaya empatada (pasó en la Copa en Cartagena): por eso
// una eliminatoria sin decidir nunca se da por terminada.
export function faseDe(d: any, comp: any, vivo: any, liga: string, status: any) {
  const tipo = status?.type ?? {};
  const nombre: string = tipo.name ?? "";
  const periodo = Number(status?.period ?? 0);
  const marcas: string[] = (d.keyEvents ?? []).map((k: any) => `${k.type?.type ?? ""}`).filter((x: string) => FASES.includes(x));
  const ultima = marcas.at(-1) ?? null;
  const fuente = vivo ?? comp;
  const competidores: any[] = fuente?.competitors ?? comp.competitors ?? [];
  const idDe = (lado: string) => comp.competitors.find((x: any) => x.homeAway === lado)?.team?.id ?? "";
  const golesDe = (lado: string) => {
    const c = competidores.find((x: any) => (x.team?.id ?? x.id) === idDe(lado));
    const n = Number(c?.score?.value ?? c?.score);
    return Number.isNaN(n) ? 0 : n;
  };

  // Tanda de penaltis, tiro a tiro
  const tiros = (lado: string): boolean[] =>
    ((d.shootout ?? []).find((s: any) => `${s.id}` === idDe(lado))?.shots ?? [])
      .slice()
      .sort((a: any, b: any) => a.shotNumber - b.shotNumber)
      .map((s: any) => Boolean(s.didScore));
  const tanda: TandaPenaltis | null =
    (d.shootout ?? []).length > 0 ? { local: tiros("home"), visitante: tiros("away") } : null;

  // Eliminatoria
  // En el resumen, "series" es una lista; en el marcador general, un objeto
  const serieDe = (s: any) => (Array.isArray(s) ? (s[0] ?? null) : (s ?? null));
  const serie = serieDe(fuente?.series) ?? serieDe(comp.series);
  const ida = Number((fuente?.leg ?? comp.leg)?.value ?? 0);
  const idaYVuelta = Number(serie?.totalCompetitions ?? 0) === 2 || ida > 0;
  const esFinal = !idaYVuelta && comp.isFinal === true;
  const unico = !idaYVuelta && (UNICO.has(liga) || (liga.startsWith("uefa.") && esFinal));
  const vuelta = idaYVuelta && (ida === 2 || Number(serie?.leg ?? 0) === 2);
  const globalDe = (lado: string) => {
    const s =
      (serie?.competitors ?? []).find((x: any) => `${x.id}` === idDe(lado)) ??
      comp.competitors.find((x: any) => x.homeAway === lado);
    return s?.aggregateScore == null ? null : Number(s.aggregateScore);
  };
  const global =
    vuelta && globalDe("home") !== null && globalDe("away") !== null
      ? { local: globalDe("home")!, visitante: globalDe("away")! }
      : null;
  const ganadorEspn =
    competidores.find((x: any) => x.advance === true)?.team?.id ??
    (serie?.competitors ?? []).find((x: any) => x.winner === true)?.id ??
    (unico ? competidores.find((x: any) => x.winner === true)?.team?.id : null) ??
    null;
  const decide = unico || vuelta;
  const ronda = esFinal
    ? "final"
    : rondaDe(`${serie?.title ?? ""} ${comp.altGameNote ?? ""} ${d.header?.season?.name ?? ""}`);
  const eliminatoria: Eliminatoria | null = decide
    ? { ronda, vuelta, global, final: esFinal, pasa: ganadorEspn ? `${ganadorEspn}` : null }
    : null;
  const empatado = vuelta
    ? global !== null && global.local === global.visitante
    : golesDe("home") === golesDe("away");

  const prorroga =
    periodo > 2 || /AET|EXTRA|OVERTIME/i.test(nombre) || marcas.includes("start-extra-time");
  const sinProrroga = SIN_PRORROGA.has(liga);
  const enTanda = (/SHOOTOUT|PENALT/i.test(nombre) && !/FINAL/i.test(nombre)) || ultima === "start-shootout";

  let estado: EstadoDirecto;
  let pausa: MotivoPausa | null = null;
  if (tipo.state === "pre") estado = "previa";
  else if (enTanda && !/FINAL/i.test(nombre)) estado = "penaltis";
  else if (/HALFTIME/i.test(nombre) && (periodo >= 3 || /ET|EXTRA/i.test(nombre))) {
    estado = "pausa";
    pausa = "descanso_prorroga";
  } else if (/HALFTIME/i.test(nombre)) estado = "descanso"; // ojo: STATUS_FIRST_HALF no es el descanso
  else if (/END_OF_REGULATION|END_OF_EXTRA|END_PERIOD/i.test(nombre) && !/FINAL/i.test(nombre)) estado = "pausa";
  else if (tipo.state === "post") estado = "final";
  else estado = "en_juego";

  // Una eliminatoria empatada y sin ganador aún no ha terminado
  if (estado === "final" && decide && empatado && !ganadorEspn && !/AET|PEN/i.test(nombre) && ultima !== "end-match")
    estado = tanda ? "penaltis" : "pausa";

  if (estado === "pausa" && !pausa)
    pausa = sinProrroga || periodo >= 4 || ultima === "end-extra-time" ? "penaltis" : "prorroga";

  return { estado, pausa, prorroga, tanda, eliminatoria };
}

export async function getDirecto(id: string, liga: string): Promise<Directo | null> {
  // El resumen trae eventos y alineaciones; el marcador general de la
  // competición va algo por delante con el minuto y el resultado, así que de
  // ahí se cogen el reloj y los goles cuando está
  const [r, general] = await Promise.all([
    fetch(`${ESPN}/${liga}/summary?event=${id}`, { cache: "no-store" }),
    fetch(`${ESPN}/${liga}/scoreboard`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null),
  ]);
  if (!r.ok) return null;
  const d: any = await r.json();
  const comp = d.header?.competitions?.[0];
  if (!comp) return null;
  const vivo = general?.events?.find((e: any) => e.id === id)?.competitions?.[0];
  const status = vivo?.status ?? comp.status;

  const numero = (v: unknown) => {
    const n = v !== undefined && v !== null && v !== "" ? Number(v) : NaN;
    return Number.isNaN(n) ? null : n;
  };

  const equipo = (homeAway: string): EquipoDirecto => {
    const c = comp.competitors.find((x: any) => x.homeAway === homeAway);
    const enVivo = vivo?.competitors?.find((x: any) => x.team?.id === c?.team?.id);
    // El mayor de los dos: si uno va con retraso, no "desaparece" un gol
    const marcas = [numero(c?.score), numero(enVivo?.score)].filter((n): n is number => n !== null);
    const goles = marcas.length ? Math.max(...marcas) : null;
    return {
      id: c?.team?.id ?? "",
      nombre: c?.team?.displayName ?? "",
      escudo: c?.team?.logos?.[0]?.href ?? c?.team?.logo ?? null,
      goles,
      esSevilla: c?.team?.id === SEVILLA_ESPN,
    };
  };

  const fase = faseDe(d, comp, vivo, liga, status);
  const { estado, pausa } = fase;

  const nombreEquipo = (id: string | null) =>
    comp.competitors.find((x: any) => x.team?.id === id)?.team?.shortDisplayName ??
    comp.competitors.find((x: any) => x.team?.id === id)?.team?.displayName ??
    "";

  // Equipo por su nombre, para el comentario, que a veces no trae el id
  const equipoPorNombre = (texto: string) =>
    comp.competitors.find(
      (x: any) =>
        texto.includes(`(${x.team?.displayName})`) || texto.includes(`(${x.team?.shortDisplayName})`),
    )?.team?.id ?? null;

  const varEventos: EventoVar[] = (d.commentary ?? []).flatMap((c: any) => {
    const v = decisionVar(`${c.text ?? ""}`);
    if (!v) return [];
    return [
      {
        secuencia: Number(c.sequence ?? 0),
        minuto: c.time?.displayValue ?? "",
        decision: v.decision,
        equipoId: c.play?.team?.id ?? equipoPorNombre(`${c.text ?? ""}`),
        jugador: v.jugador,
        valor: Number(c.time?.value ?? 0),
      },
    ];
  });

  const eventos: EventoDirecto[] = [
    ...(d.keyEvents ?? []).map((k: any) => {
      const tipoTexto = `${k.type?.text ?? ""}`;
      const tipo = tipoEvento(tipoTexto, k.scoringPlay === true);
      const nombres: string[] = (k.participants ?? []).map((p: any) => p.athlete?.displayName).filter(Boolean);
      const equipoId = k.team?.id ?? null;
      return {
        minuto: k.clock?.displayValue ?? "",
        tipo,
        equipoId,
        texto: textoEspanol(tipo, tipoTexto, nombres, nombreEquipo(equipoId)),
        jugador: nombres[0] ?? null,
        valor: Number(k.clock?.value ?? 0),
      };
    }),
    // Las decisiones del VAR también salen en el minuto a minuto
    ...varEventos.map((v: any) => ({
      minuto: v.minuto,
      tipo: "var" as const,
      equipoId: v.equipoId,
      texto: textoVar(v, nombreEquipo(v.equipoId)),
      jugador: v.jugador,
      valor: v.valor,
    })),
  ]
    .sort((a, b) => a.valor - b.valor)
    .map(({ valor, ...e }) => (void valor, e));

  const alineaciones: Alineacion[] = (d.rosters ?? [])
    .filter((ro: any) => (ro.roster ?? []).length > 0)
    .map((ro: any) => {
      const jugadores: JugadorAlineacion[] = ro.roster.map((p: any) => ({
        id: `${p.athlete?.id ?? ""}`,
        jugo: Boolean(p.starter || p.subbedIn),
        stats: statsDe(p.stats ?? []),
        dorsal: p.jersey ?? null,
        nombre: p.athlete?.displayName ?? "",
        posicion: p.position?.abbreviation ?? "",
        titular: Boolean(p.starter),
        puesto: numero(p.formationPlace),
      }));
      return {
        equipoId: ro.team?.id ?? "",
        equipo: ro.team?.displayName ?? "",
        formacion: ro.formation ?? null,
        titulares: jugadores.filter((j) => j.titular),
        suplentes: jugadores.filter((j) => !j.titular),
      };
    });

  return {
    id,
    liga,
    estado,
    pausa,
    prorroga: fase.prorroga,
    tanda: fase.tanda,
    eliminatoria: fase.eliminatoria,
    minuto: estado === "en_juego" ? (status?.displayClock ?? null) : null,
    reloj: estado === "en_juego" ? relojDe(status) : null,
    local: equipo("home"),
    visitante: equipo("away"),
    eventos,
    var: varEventos.map(({ valor, ...v }: any) => (void valor, v)),
    alineaciones,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// Dónde va cada puesto de Opta (formationPlace) en las formaciones habituales:
// filas de la defensa al ataque y, en cada fila, de izquierda a derecha.
// Sacado de 400 partidos de ESPN de las cinco grandes ligas: el número de puesto
// llega con la alineación oficial, aunque las posiciones (LB, CD-L...) tarden
// en completarse.
const PUESTOS: Record<string, number[][]> = {
  "4-2-3-1": [[3, 6, 5, 2], [4, 8], [11, 10, 7], [9]],
  "4-3-3": [[3, 6, 5, 2], [8, 4, 7], [11, 9, 10]],
  "4-4-2": [[3, 6, 5, 2], [11, 8, 4, 7], [9, 10]],
  "4-1-4-1": [[3, 6, 5, 2], [4], [11, 10, 8, 7], [9]],
  "4-3-2-1": [[3, 6, 5, 2], [7, 4, 8], [11, 10], [9]],
  "4-5-1": [[3, 6, 5, 2], [11, 8, 10, 4, 7], [9]],
  "4-4-1-1": [[3, 6, 5, 2], [11, 8, 4, 7], [10], [9]],
  "4-1-3-2": [[3, 6, 5, 2], [4], [11, 8, 7], [10, 9]],
  "4-2-2-2": [[3, 6, 5, 2], [8, 4], [11, 7], [9, 10]],
  "4-1-2-1-2": [[3, 6, 5, 2], [4], [11, 7], [8], [9, 10]],
  "3-4-2-1": [[4, 5, 6], [3, 8, 7, 2], [11, 10], [9]],
  "3-4-3": [[4, 5, 6], [3, 8, 7, 2], [11, 9, 10]],
  "3-4-1-2": [[4, 5, 6], [3, 8, 7, 2], [9], [11, 10]],
  "3-5-2": [[4, 5, 6], [3, 8, 11, 7, 2], [9, 10]],
  "3-1-4-2": [[6, 4, 5], [8], [3, 11, 7, 2], [10, 9]],
  "5-3-2": [[3, 4, 5, 6, 2], [11, 8, 7], [9, 10]],
  "5-4-1": [[3, 4, 5, 6, 2], [11, 10, 8, 7], [9]],
};

// Coloca a los titulares en filas según la formación ("4-2-3-1"), de la
// portería hacia arriba y de izquierda a derecha. Primero por el número de
// puesto; si la formación no está en la tabla, por la posición que da ESPN
// (G, LB, CD-L, DM, AM-R, F...)
export function filasAlineacion(titulares: JugadorAlineacion[], formacion: string | null) {
  const plantilla = formacion ? PUESTOS[formacion] : undefined;
  const porPuesto = new Map(titulares.filter((j) => j.puesto).map((j) => [j.puesto!, j]));
  if (plantilla && titulares.length === 11 && porPuesto.size === 11 && porPuesto.has(1)) {
    const filas = [[porPuesto.get(1)!], ...plantilla.map((fila) => fila.map((n) => porPuesto.get(n)))];
    if (filas.every((f) => f.every(Boolean))) return filas as JugadorAlineacion[][];
  }

  const linea = (p: string) => {
    if (p === "G") return 0;
    if (/B$|CD|SW/.test(p)) return 1;
    if (/DM/.test(p)) return 2;
    if (/^(CM|LM|RM|M)/.test(p)) return 3;
    if (/AM|W$|LW|RW/.test(p)) return 4;
    return 5; // delanteros
  };
  // Banda izquierda (LB, LW...) por fuera, luego centro-izquierda (CD-L),
  // centro, centro-derecha (CD-R) y banda derecha (RB, RW...)
  const lado = (p: string) =>
    /^L/.test(p) ? 0 : /-L$/.test(p) ? 1 : /^R/.test(p) ? 4 : /-R$/.test(p) ? 3 : 2;

  const ordenados = [...titulares].sort(
    (a, b) => linea(a.posicion) - linea(b.posicion) || lado(a.posicion) - lado(b.posicion),
  );
  const portero = ordenados.filter((j) => j.posicion === "G").slice(0, 1);
  const resto = ordenados.filter((j) => !portero.includes(j));

  const cuentas = (formacion ?? "")
    .split("-")
    .map(Number)
    .filter((n) => n > 0);
  const filas: JugadorAlineacion[][] = [portero];
  if (cuentas.reduce((a, b) => a + b, 0) === resto.length) {
    let i = 0;
    for (const n of cuentas) {
      filas.push(resto.slice(i, i + n));
      i += n;
    }
  } else {
    // Formación desconocida: una fila por línea
    for (let l = 1; l <= 5; l++) {
      const fila = resto.filter((j) => linea(j.posicion) === l);
      if (fila.length) filas.push(fila);
    }
  }
  return filas;
}
