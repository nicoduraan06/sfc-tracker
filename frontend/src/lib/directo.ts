// Datos del partido en directo desde la API pública de ESPN (sin clave, con
// caché de 10 s). Se consulta desde el navegador cada pocos segundos mientras
// se juega, así que el marcador va prácticamente al momento.

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const SEVILLA_ESPN = "243";

export type EstadoDirecto = "previa" | "en_juego" | "descanso" | "final";

export type EquipoDirecto = {
  id: string;
  nombre: string;
  escudo: string | null;
  goles: number | null;
  esSevilla: boolean;
};

export type EventoDirecto = {
  minuto: string;
  tipo: "gol" | "amarilla" | "roja" | "cambio" | "descanso" | "inicio" | "final" | "otro";
  equipoId: string | null;
  texto: string;
  jugador: string | null;
};

export type JugadorAlineacion = {
  dorsal: string | null;
  nombre: string;
  posicion: string;
  titular: boolean;
};

export type Alineacion = {
  equipoId: string;
  equipo: string;
  formacion: string | null;
  titulares: JugadorAlineacion[];
  suplentes: JugadorAlineacion[];
};

export type Directo = {
  id: string;
  liga: string;
  estado: EstadoDirecto;
  minuto: string | null;
  local: EquipoDirecto;
  visitante: EquipoDirecto;
  eventos: EventoDirecto[];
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

/* eslint-disable @typescript-eslint/no-explicit-any -- respuesta externa sin tipos */
export async function getDirecto(id: string, liga: string): Promise<Directo | null> {
  const r = await fetch(`${ESPN}/${liga}/summary?event=${id}`, { cache: "no-store" });
  if (!r.ok) return null;
  const d: any = await r.json();
  const comp = d.header?.competitions?.[0];
  if (!comp) return null;

  const equipo = (homeAway: string): EquipoDirecto => {
    const c = comp.competitors.find((x: any) => x.homeAway === homeAway);
    const goles = c?.score !== undefined && c?.score !== "" ? Number(c.score) : null;
    return {
      id: c?.team?.id ?? "",
      nombre: c?.team?.displayName ?? "",
      escudo: c?.team?.logos?.[0]?.href ?? c?.team?.logo ?? null,
      goles: Number.isNaN(goles) ? null : goles,
      esSevilla: c?.team?.id === SEVILLA_ESPN,
    };
  };

  const tipo = comp.status?.type ?? {};
  const estado: EstadoDirecto =
    tipo.state === "pre"
      ? "previa"
      : tipo.state === "post"
        ? "final"
        : /HALFTIME/i.test(tipo.name ?? "") // ojo: STATUS_FIRST_HALF no es el descanso
          ? "descanso"
          : "en_juego";

  const nombreEquipo = (id: string | null) =>
    comp.competitors.find((x: any) => x.team?.id === id)?.team?.shortDisplayName ??
    comp.competitors.find((x: any) => x.team?.id === id)?.team?.displayName ??
    "";

  const eventos: EventoDirecto[] = (d.keyEvents ?? []).map((k: any) => {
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
    };
  });

  const alineaciones: Alineacion[] = (d.rosters ?? [])
    .filter((ro: any) => (ro.roster ?? []).length > 0)
    .map((ro: any) => {
      const jugadores: JugadorAlineacion[] = ro.roster.map((p: any) => ({
        dorsal: p.jersey ?? null,
        nombre: p.athlete?.displayName ?? "",
        posicion: p.position?.abbreviation ?? "",
        titular: Boolean(p.starter),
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
    minuto: estado === "en_juego" ? (comp.status?.displayClock ?? null) : null,
    local: equipo("home"),
    visitante: equipo("away"),
    eventos,
    alineaciones,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// Coloca a los titulares en filas según la formación ("4-2-3-1"), de la
// portería hacia arriba y de izquierda a derecha, a partir de la posición que da
// ESPN (G, LB, CD-L, DM, AM-R, F...)
export function filasAlineacion(titulares: JugadorAlineacion[], formacion: string | null) {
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
