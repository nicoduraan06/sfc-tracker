// Cuotas de la porra: mercados, probabilidad de un boleto y su cuota.
//
// El modelo de cada partido (goles esperados de cada equipo, córners, tiros y
// tarjetas esperados, lo de cada jugador...) lo guarda backend/cuotas.py al
// abrirse la porra. Con él, aquí se calcula la probabilidad de que salga TODO
// lo del boleto a la vez, recorriendo cada marcador posible, cómo se reparten
// sus goles entre las dos partes y entre los jugadores. Así una combinada de
// cosas relacionadas ("2-1" y "gana el Sevilla", "marca Isaac" e "Isaac tira a
// puerta") no paga como si fueran independientes, y lo imposible no se puede elegir.
//
// Lo usan la pantalla del boleto y /api/boleto, que es quien guarda la cuota:
// la cuota que se ve y la que se cobra salen de aquí. Cómo se resuelve cada
// mercado está en backend/sync_puntos.py (tiene que decir lo mismo).

type Par = [number, number]; // [Sevilla, rival]

export type Modelo = {
  sevilla: number; // goles esperados del Sevilla
  rival: number;
  primera_parte: number; // parte de los goles que llegan antes del descanso
  final_segunda: number; // parte de los de la segunda que llegan del 75 en adelante
  penalti: number;
  roja: number;
  amarillas: number; // media de amarillas del partido
  goleadores: Record<string, number>; // id de jugador -> parte de los goles del Sevilla
  // Desde dic. 2026: estadísticas esperadas de cada equipo y lo de cada jugador
  stats?: { corners: Par; tiros: Par; puerta: Par; faltas: Par; fueras: Par; amarillas: Par };
  jugadores?: Record<string, { puerta: number; asist: number; tarjeta: number }>;
};

export type Seleccion = { mercado: string; opcion: string };

export type Opcion = { valor: string; texto: string };
export type Mercado = { clave: string; titulo: string; grupo: string; opciones: Opcion[]; corto?: string };

// Puntos que tiene cada usuario para apostar en cada partido (no se acumulan)
export const PUNTOS_POR_PARTIDO = 10;
export const MAX_BOLETOS = 10;
// Ganar un boleto de esta cuota o más da 10 Bilardines (uno por partido, 029_premio_cuota_alta.sql)
export const CUOTA_PREMIO = 10;
export const BILARDINES_PREMIO = 10;
// Las apuestas con cuotas empiezan en el Cartagena - Sevilla de Copa (15/12/2026)
export const hayCuotas = () => Date.now() >= Date.parse("2026-12-13T00:00:00+01:00");
export const MAX_SELECCIONES = 12;
// Lo que se queda "la casa": un poco más en las combinadas, como en las de verdad
const MARGEN_SIMPLE = 0.06;
const MARGEN_COMBINADA = 0.1;
const MAX_GOLES = 9;
// Goles de cada equipo que se pueden poner en el resultado exacto
export const MAX_GOLES_EXACTO = MAX_GOLES;

// Apuestas de jugadores del Sevilla: se pueden elegir varios jugadores del mismo
// mercado en un boleto ("marcan Isaac y Ejuke")
export const DE_JUGADOR: Record<string, { titulo: string; corto: string; texto: (n: string) => string }> = {
  goleador: { titulo: "Marca", corto: "Marca", texto: (n) => `Marca ${n}` },
  doblete: { titulo: "Marca 2 o más", corto: "2+ goles", texto: (n) => `${n} marca 2 o más` },
  puerta_jugador: { titulo: "Tira a puerta", corto: "A puerta", texto: (n) => `${n} tira a puerta` },
  puerta_jugador_2: { titulo: "2 o más tiros a puerta", corto: "2+ a puerta", texto: (n) => `${n}: 2+ tiros a puerta` },
  asistencia: { titulo: "Da una asistencia", corto: "Asiste", texto: (n) => `${n} da una asistencia` },
  marca_o_asiste: { titulo: "Marca o asiste", corto: "Marca o asiste", texto: (n) => `${n} marca o asiste` },
  tarjeta_jugador: { titulo: "Ve tarjeta", corto: "Tarjeta", texto: (n) => `Tarjeta para ${n}` },
};
export const esDeJugador = (mercado: string) => mercado in DE_JUGADOR;

// Estadísticas de equipo: cómo se llaman y cuánto varían (dispersión de la binomial negativa)
const ESTADISTICAS = {
  corners: { que: "córners", disp: 12 },
  tiros: { que: "tiros", disp: 15 },
  puerta: { que: "tiros a puerta", disp: 20 },
  faltas: { que: "faltas", disp: 25 },
  fueras: { que: "fueras de juego", disp: 6 },
  amarillas: { que: "amarillas", disp: 12 },
} as const;
type Estadistica = keyof typeof ESTADISTICAS;
// Mercados de estadísticas: [estadística, de quién]
// "ambos": ¿los dos equipos ven al menos una? (va con las amarillas para que combine bien con sus líneas)
// shortcut: la cuota cuenta solo amarillas y la liquidación también una roja directa (rarísima), si se nota, meter las rojas en el modelo
const MERCADOS_STATS: Record<string, [Estadistica, "total" | "sevilla" | "rival" | "comparar" | "ambos"]> = {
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
  amarillas: ["amarillas", "total"],
  amarillas_sevilla: ["amarillas", "sevilla"],
  amarillas_rival: ["amarillas", "rival"],
  ambos_tarjeta: ["amarillas", "ambos"],
};

// Líneas de más/menos
const LINEAS_GOLES = ["0.5", "1.5", "2.5", "3.5", "4.5"];
const LINEAS_SEVILLA = ["0.5", "1.5", "2.5", "3.5"];
const LINEAS_RIVAL = ["0.5", "1.5", "2.5"];
const LINEAS_PRIMERA = ["0.5", "1.5", "2.5"];
const LINEA_AMARILLAS = 4.5; // la de antes de tener estadísticas

const FACTORIALES = [1];
for (let i = 1; i <= 170; i++) FACTORIALES.push(FACTORIALES[i - 1] * i);

const decimal = (l: string) => l.replace(".", ",");
const linea = (l: string, que: string): Opcion[] => [
  { valor: `mas_${l}`, texto: `Más de ${decimal(l)} ${que}` },
  { valor: `menos_${l}`, texto: `Menos de ${decimal(l)} ${que}` },
];
// Líneas alrededor de lo esperado: las más cercanas a la media, sin las que
// están casi seguras o casi imposibles (más de un 94 %)
function lineasDe(media: number, cuantas: number): string[] {
  const centro = Math.floor(media) + 0.5;
  const candidatas: number[] = [];
  for (let l = Math.max(0.5, centro - 4); l <= centro + 4; l++) {
    let menos = 0;
    for (let k = 0; k < l; k++) menos += (Math.exp(-media) * media ** k) / (FACTORIALES[k] ?? Infinity);
    if (menos > 0.06 && menos < 0.94) candidatas.push(l);
  }
  return candidatas
    .sort((x, y) => Math.abs(x - media) - Math.abs(y - media))
    .slice(0, cuantas)
    .sort((x, y) => x - y)
    .map((l) => l.toFixed(1));
}

const siNo: Opcion[] = [
  { valor: "si", texto: "Sí" },
  { valor: "no", texto: "No" },
];

// Los mercados de un partido. Los de jugador llevan los jugadores del modelo;
// las líneas de córners, tiros y tarjetas salen de lo esperado en el modelo.
export function mercados(rival: string, jugadores: { id: string; nombre: string }[], m?: Modelo): Mercado[] {
  const exactos: Opcion[] = [];
  for (let s = 0; s <= MAX_GOLES_EXACTO; s++)
    for (let r = 0; r <= MAX_GOLES_EXACTO; r++) exactos.push({ valor: `${s}-${r}`, texto: `${s}-${r}` });
  const nombres = { sevilla: "Sevilla", empate: "Empate", rival };
  const descansoFinal: Opcion[] = [];
  for (const a of ["sevilla", "empate", "rival"] as const)
    for (const b of ["sevilla", "empate", "rival"] as const)
      descansoFinal.push({ valor: `${a}_${b}`, texto: `${nombres[a]} / ${nombres[b]}` });

  const lista: Mercado[] = [
    {
      clave: "1x2",
      titulo: "Resultado del partido",
      grupo: "Principales",
      opciones: [
        { valor: "sevilla", texto: "Gana el Sevilla" },
        { valor: "empate", texto: "Empate" },
        { valor: "rival", texto: `Gana ${rival}` },
      ],
    },
    {
      clave: "doble",
      titulo: "Doble oportunidad",
      grupo: "Principales",
      opciones: [
        { valor: "sevilla_empate", texto: "Sevilla o empate" },
        { valor: "sevilla_rival", texto: "Gana alguno" },
        { valor: "empate_rival", texto: `Empate o ${rival}` },
      ],
    },
    { clave: "exacto", titulo: "Resultado exacto", grupo: "Principales", opciones: exactos },
    {
      clave: "margen",
      titulo: "Margen de victoria",
      grupo: "Principales",
      opciones: [
        { valor: "sevilla_2", texto: "Sevilla por 2 o más" },
        { valor: "sevilla_1", texto: "Sevilla por 1" },
        { valor: "empate", texto: "Empate" },
        { valor: "rival_1", texto: `${rival} por 1` },
        { valor: "rival_2", texto: `${rival} por 2 o más` },
      ],
    },
    { clave: "gana_a_cero", titulo: "¿El Sevilla gana sin encajar?", grupo: "Principales", corto: "Gana sin encajar", opciones: siNo },
    { clave: "descanso_final", titulo: "Descanso / Final", grupo: "Principales", corto: "Descanso/Final", opciones: descansoFinal },
    { clave: "goles", titulo: "Goles en el partido", grupo: "Goles", opciones: LINEAS_GOLES.flatMap((l) => linea(l, "goles")) },
    { clave: "goles_sevilla", titulo: "Goles del Sevilla", grupo: "Goles", opciones: LINEAS_SEVILLA.flatMap((l) => linea(l, "goles")) },
    { clave: "goles_rival", titulo: `Goles de ${rival}`, grupo: "Goles", opciones: LINEAS_RIVAL.flatMap((l) => linea(l, "goles")) },
    { clave: "ambos", titulo: "¿Marcan los dos equipos?", grupo: "Goles", corto: "Marcan los dos", opciones: siNo },
    { clave: "porteria", titulo: "¿El Sevilla deja su portería a cero?", grupo: "Goles", corto: "Portería a cero", opciones: siNo },
    {
      clave: "sevilla_ambas_partes",
      titulo: "¿El Sevilla marca en las dos partes?",
      grupo: "Goles",
      corto: "Sevilla marca en las dos partes",
      opciones: siNo,
    },
    {
      clave: "par_impar",
      titulo: "Goles: ¿par o impar?",
      grupo: "Goles",
      corto: "Goles",
      opciones: [
        { valor: "par", texto: "Par (0 cuenta)" },
        { valor: "impar", texto: "Impar" },
      ],
    },
    {
      clave: "descanso",
      titulo: "Resultado al descanso",
      grupo: "Minutos",
      corto: "Al descanso",
      opciones: [
        { valor: "sevilla", texto: "Gana el Sevilla" },
        { valor: "empate", texto: "Empate" },
        { valor: "rival", texto: `Gana ${rival}` },
      ],
    },
    { clave: "goles_1t", titulo: "Goles en la primera parte", grupo: "Minutos", opciones: LINEAS_PRIMERA.flatMap((l) => linea(l, "goles")) },
    {
      clave: "parte_mas_goles",
      titulo: "Parte con más goles",
      grupo: "Minutos",
      corto: "Parte con más goles",
      opciones: [
        { valor: "primera", texto: "Primera" },
        { valor: "segunda", texto: "Segunda" },
        { valor: "igual", texto: "Igual" },
      ],
    },
    {
      clave: "primer_gol",
      titulo: "Primer gol",
      grupo: "Minutos",
      corto: "Primer gol",
      opciones: [
        { valor: "sevilla", texto: "Sevilla" },
        { valor: "rival", texto: rival },
        { valor: "nadie", texto: "Nadie" },
      ],
    },
    { clave: "gol_final", titulo: "¿Gol del minuto 75 en adelante?", grupo: "Minutos", corto: "Gol del 75'", opciones: siNo },
  ];

  // Jugadores del Sevilla (tiros, asistencias y tarjetas solo si el modelo los tiene)
  for (const [clave, j] of Object.entries(DE_JUGADOR)) {
    if (clave !== "goleador" && clave !== "doblete" && m && !m.jugadores) continue;
    lista.push({
      clave,
      titulo: j.titulo,
      grupo: "Jugadores",
      corto: j.corto,
      opciones: jugadores.map((x) => ({ valor: x.id, texto: x.nombre })),
    });
  }

  // Córners, tiros y tarjetas: las líneas, alrededor de lo esperado
  const st = m?.stats;
  const lineas = (media: number, que: string, cuantas: number) =>
    lineasDe(media, cuantas).flatMap((l) => linea(l, que));
  const total = (k: Estadistica) => (st ? st[k][0] + st[k][1] : 0);
  if (st) {
    lista.push(
      { clave: "corners", titulo: "Córners del partido", grupo: "Córners", opciones: lineas(total("corners"), "córners", 5) },
      { clave: "corners_sevilla", titulo: "Córners del Sevilla", grupo: "Córners", opciones: lineas(st.corners[0], "córners", 4) },
      { clave: "corners_rival", titulo: `Córners de ${rival}`, grupo: "Córners", opciones: lineas(st.corners[1], "córners", 4) },
      {
        clave: "mas_corners",
        titulo: "¿Quién saca más córners?",
        grupo: "Córners",
        opciones: [
          { valor: "sevilla", texto: "Sevilla" },
          { valor: "empate", texto: "Los mismos" },
          { valor: "rival", texto: rival },
        ],
      },
      { clave: "puerta", titulo: "Tiros a puerta del partido", grupo: "Tiros", opciones: lineas(total("puerta"), "a puerta", 5) },
      { clave: "puerta_sevilla", titulo: "Tiros a puerta del Sevilla", grupo: "Tiros", opciones: lineas(st.puerta[0], "a puerta", 4) },
      { clave: "puerta_rival", titulo: `Tiros a puerta de ${rival}`, grupo: "Tiros", opciones: lineas(st.puerta[1], "a puerta", 4) },
      { clave: "tiros", titulo: "Tiros del partido (a puerta o no)", grupo: "Tiros", opciones: lineas(total("tiros"), "tiros", 5) },
      { clave: "tiros_sevilla", titulo: "Tiros del Sevilla", grupo: "Tiros", opciones: lineas(st.tiros[0], "tiros", 4) },
      { clave: "tiros_rival", titulo: `Tiros de ${rival}`, grupo: "Tiros", opciones: lineas(st.tiros[1], "tiros", 4) },
    );
  }
  lista.push({
    clave: "amarillas",
    titulo: "Tarjetas amarillas del partido",
    grupo: "Tarjetas",
    opciones: st ? lineas(total("amarillas"), "amarillas", 4) : linea(String(LINEA_AMARILLAS), "amarillas"),
  });
  if (st) {
    lista.push(
      { clave: "amarillas_sevilla", titulo: "Amarillas del Sevilla", grupo: "Tarjetas", opciones: lineas(st.amarillas[0], "amarillas", 3) },
      { clave: "amarillas_rival", titulo: `Amarillas de ${rival}`, grupo: "Tarjetas", opciones: lineas(st.amarillas[1], "amarillas", 3) },
      { clave: "ambos_tarjeta", titulo: "¿Ven tarjeta los dos equipos?", grupo: "Tarjetas", corto: "Tarjeta para los dos", opciones: siNo },
    );
  }
  lista.push(
    { clave: "roja", titulo: "¿Habrá expulsión?", grupo: "Tarjetas", corto: "Expulsión", opciones: siNo },
    { clave: "penalti", titulo: "¿Habrá penalti?", grupo: "Tarjetas", corto: "Penalti", opciones: siNo },
  );
  if (st) {
    lista.push(
      { clave: "faltas", titulo: "Faltas del partido", grupo: "Tarjetas", opciones: lineas(total("faltas"), "faltas", 4) },
      { clave: "fueras", titulo: "Fueras de juego del partido", grupo: "Tarjetas", opciones: lineas(total("fueras"), "fueras de juego", 4) },
    );
  }
  return lista;
}

// ---------------------------------------------------------------------------
// Probabilidad

const factorial = (n: number): number => FACTORIALES[n] ?? Infinity;
const combinaciones = (n: number, k: number) => factorial(n) / (factorial(k) * factorial(n - k));
const poisson = (k: number, l: number) => (Math.exp(-l) * l ** k) / factorial(k);
const binomial = (k: number, n: number, p: number) => combinaciones(n, k) * p ** k * (1 - p) ** (n - k);
// P(Poisson(l) >= n)
function alMenos(n: number, l: number) {
  if (n <= 0) return 1;
  let menos = 0;
  for (let k = 0; k < n; k++) menos += poisson(k, l);
  return Math.max(0, 1 - menos);
}

// Binomial negativa: como Poisson pero con más variación, como los córners de verdad
function binomialNegativa(media: number, disp: number): number[] {
  const m = Math.max(media, 0.01);
  const p = disp / (disp + m);
  const tope = Math.ceil(m + 8 * Math.sqrt(m + (m * m) / disp)) + 4;
  const v = [p ** disp];
  for (let k = 1; k <= tope; k++) {
    v.push((v[k - 1] * (k - 1 + disp) * (1 - p)) / k);
    if (k > m && v[k] < 1e-9) break; // la cola ya no cuenta
  }
  return v;
}

const masMenos = (valor: string, n: number) => {
  const [lado, l] = valor.split("_");
  return lado === "mas" ? n > Number(l) : n < Number(l);
};

const ganador = (s: number, r: number) => (s > r ? "sevilla" : s < r ? "rival" : "empate");

// Lo que solo depende del marcador final
function cumpleMarcador(sel: Seleccion, s: number, r: number): boolean | null {
  const o = sel.opcion;
  switch (sel.mercado) {
    case "1x2":
      return ganador(s, r) === o;
    case "doble":
      return o.split("_").includes(ganador(s, r));
    case "exacto":
      return o === `${s}-${r}`;
    case "goles":
      return masMenos(o, s + r);
    case "goles_sevilla":
      return masMenos(o, s);
    case "goles_rival":
      return masMenos(o, r);
    case "ambos":
      return (s > 0 && r > 0) === (o === "si");
    case "porteria":
      return (r === 0) === (o === "si");
    case "gana_a_cero":
      return (s > 0 && r === 0) === (o === "si");
    case "par_impar":
      return ((s + r) % 2 === 0) === (o === "par");
    case "margen": {
      const d = s - r;
      if (o === "empate") return d === 0;
      if (o === "sevilla_1") return d === 1;
      if (o === "sevilla_2") return d >= 2;
      if (o === "rival_1") return d === -1;
      return d <= -2;
    }
    default:
      return null; // no depende (solo) del marcador
  }
}

// Lo de la estadística sabiendo que el Sevilla llega al menos a "exige" (si los
// jugadores del boleto ya lo obligan): así lo imposible sale imposible
function condicionada(sels: Seleccion[], a: number[], b: number[], minA: number, minB: number, exige: number) {
  if (exige <= minA) return cumpleEstadistica(sels, a, b, minA, minB);
  const base = cumpleEstadistica([], a, b, minA, minB, exige);
  return base > 0 ? cumpleEstadistica(sels, a, b, minA, minB, exige) / base : 0;
}

// Lo que depende de cómo se reparten los goles entre las dos partes
const DE_PARTES = new Set([
  "descanso",
  "primer_gol",
  "gol_final",
  "descanso_final",
  "goles_1t",
  "parte_mas_goles",
  "sevilla_ambas_partes",
]);

function cumplePartes(sel: Seleccion, s1: number, r1: number, s2: number, r2: number): boolean {
  const o = sel.opcion;
  switch (sel.mercado) {
    case "descanso":
      return ganador(s1, r1) === o;
    case "descanso_final": {
      const [a, b] = o.split("_");
      return ganador(s1, r1) === a && ganador(s1 + s2, r1 + r2) === b;
    }
    case "goles_1t":
      return masMenos(o, s1 + r1);
    case "parte_mas_goles": {
      const g1 = s1 + r1;
      const g2 = s2 + r2;
      return o === "primera" ? g1 > g2 : o === "segunda" ? g2 > g1 : g1 === g2;
    }
    case "sevilla_ambas_partes":
      return (s1 > 0 && s2 > 0) === (o === "si");
    default:
      return true;
  }
}

// Estadísticas de equipo: probabilidad de que se cumplan todas las de una misma
// estadística. Lo de cada equipo va como binomial negativa a partir de un mínimo
// (en los tiros, los goles: cada gol es un tiro a puerta)
// exigeA: lo mínimo que tiene que tener el Sevilla (p. ej. tantas amarillas como
// jugadores suyos con tarjeta en el boleto)
function cumpleEstadistica(sels: Seleccion[], a: number[], b: number[], minA = 0, minB = 0, exigeA = 0): number {
  // Cada condición, leída una vez: (lo del Sevilla, lo del rival) => ¿se cumple?
  const condiciones = sels.map((s): ((x: number, y: number) => boolean) => {
    const quien = MERCADOS_STATS[s.mercado][1];
    if (quien === "comparar") return (x, y) => ganador(x, y) === s.opcion;
    if (quien === "ambos") return (x, y) => (x > 0 && y > 0) === (s.opcion === "si");
    const [lado, l] = s.opcion.split("_");
    const n = Number(l);
    const valor = quien === "total" ? (x: number, y: number) => x + y : quien === "sevilla" ? (x: number) => x : (_: number, y: number) => y;
    return lado === "mas" ? (x, y) => valor(x, y) > n : (x, y) => valor(x, y) < n;
  });
  let p = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < 1e-10) continue;
    for (let j = 0; j < b.length; j++) {
      const w = a[i] * b[j];
      if (w < 1e-12) continue;
      const x = i + minA;
      const y = j + minB;
      if (x >= exigeA && condiciones.every((c) => c(x, y))) p += w;
    }
  }
  return p;
}

// Apuestas de jugadores que dependen de los goles del Sevilla (s): se reparten
// los goles entre los jugadores elegidos y "los demás" (multinomial)
function cumpleJugadores(sels: Seleccion[], s: number, m: Modelo): number {
  const ids = [...new Set(sels.map((x) => x.opcion))];
  // La parte de los goles de cada uno es "si es titular": entre varios
  // titulares a la vez no pueden pasar del 92 % (hay goles de otros y en propia)
  const bruto = ids.map((id) => m.goleadores[id] ?? 0);
  const juntos = bruto.reduce((a, b) => a + b, 0);
  const parte = bruto.map((x) => (juntos > 0.92 ? (x * 0.92) / juntos : x));
  const resto = Math.max(0, 1 - parte.reduce((a, b) => a + b, 0));

  // Probabilidad de lo de un jugador sabiendo cuántos goles mete él (g)
  const deJugador = (i: number, g: number) => {
    let p = 1;
    const a = parte[i];
    const d = m.jugadores?.[ids[i]];
    for (const x of sels) {
      if (x.opcion !== ids[i]) continue;
      switch (x.mercado) {
        case "goleador":
          if (g < 1) return 0;
          break;
        case "doblete":
          if (g < 2) return 0;
          break;
        case "puerta_jugador":
        case "puerta_jugador_2": {
          // Cada gol suyo es un tiro a puerta; el resto de sus tiros a puerta, aparte
          const extra = Math.max((d?.puerta ?? 0) - a * m.sevilla, 0.03);
          p *= alMenos((x.mercado === "puerta_jugador" ? 1 : 2) - g, extra);
          break;
        }
        case "asistencia":
        case "marca_o_asiste": {
          if (x.mercado === "marca_o_asiste" && g >= 1) break;
          // Asiste en alguno de los goles que no mete él
          const b = Math.min(0.95, (d?.asist ?? 0) / Math.max(1 - a, 0.05));
          p *= 1 - (1 - b) ** (s - g);
          break;
        }
      }
    }
    return p;
  };

  const recorrer = (i: number, quedan: number): number => {
    if (i === ids.length) return resto ** quedan;
    let total = 0;
    for (let g = 0; g <= quedan; g++) {
      const w = combinaciones(quedan, g) * parte[i] ** g;
      if (w === 0) continue;
      const f = deJugador(i, g);
      if (f > 0) total += w * f * recorrer(i + 1, quedan - g);
    }
    return total;
  };
  return recorrer(0, s);
}

export function probabilidad(boleto: Seleccion[], m: Modelo): number {
  let fijo = 1;
  const porEstadistica = new Map<Estadistica, Seleccion[]>();
  const delPartido: Seleccion[] = [];
  for (const sel of boleto) {
    const o = sel.opcion;
    if (sel.mercado === "penalti") fijo *= o === "si" ? m.penalti : 1 - m.penalti;
    else if (sel.mercado === "roja") fijo *= o === "si" ? m.roja : 1 - m.roja;
    else if (sel.mercado === "tarjeta_jugador") fijo *= m.jugadores?.[o]?.tarjeta ?? 0;
    else if (sel.mercado === "amarillas" && !m.stats) {
      // Partidos de antes de tener estadísticas
      let menos = 0;
      for (let k = 0; k < LINEA_AMARILLAS; k++) menos += poisson(k, m.amarillas);
      fijo *= o.startsWith("mas") ? 1 - menos : menos;
    } else if (MERCADOS_STATS[sel.mercado]) {
      if (!m.stats) return 0;
      const e = MERCADOS_STATS[sel.mercado][0];
      porEstadistica.set(e, [...(porEstadistica.get(e) ?? []), sel]);
    } else delPartido.push(sel);
  }

  // Lo mínimo que exigen al Sevilla las apuestas de sus jugadores: una amarilla
  // por jugador con tarjeta y 1 o 2 tiros a puerta por cada uno de esos
  const deCadaJugador = (mercado: string) => new Set(boleto.filter((x) => x.mercado === mercado).map((x) => x.opcion));
  const conTiro2 = deCadaJugador("puerta_jugador_2");
  const exige: Partial<Record<Estadistica, number>> = {
    amarillas: deCadaJugador("tarjeta_jugador").size,
    puerta: conTiro2.size * 2 + [...deCadaJugador("puerta_jugador")].filter((j) => !conTiro2.has(j)).length,
  };
  // Las estadísticas que no dependen de los goles, de una vez; los tiros, con cada marcador
  const conGoles: { sels: Seleccion[]; a: number[]; b: number[]; exige: number }[] = [];
  for (const [e, sels] of porEstadistica) {
    const [ma, mb] = m.stats![e];
    const disp = ESTADISTICAS[e].disp;
    if (e === "puerta" || e === "tiros") {
      conGoles.push({
        sels,
        a: binomialNegativa(Math.max(ma - m.sevilla, 0.3), disp),
        b: binomialNegativa(Math.max(mb - m.rival, 0.3), disp),
        exige: e === "puerta" ? (exige.puerta ?? 0) : 0,
      });
    } else fijo *= condicionada(sels, binomialNegativa(ma, disp), binomialNegativa(mb, disp), 0, 0, exige[e] ?? 0);
  }
  if (fijo < 1e-12) return 0;
  if (delPartido.length === 0 && conGoles.length === 0) return fijo;

  const porMarcador = delPartido.filter((x) => cumpleMarcador(x, 0, 0) !== null);
  const porPartes = delPartido.filter((x) => DE_PARTES.has(x.mercado));
  const primero = porPartes.find((x) => x.mercado === "primer_gol");
  const final = porPartes.find((x) => x.mercado === "gol_final");
  const otrasPartes = porPartes.filter((x) => x !== primero && x !== final);
  const deJugadores = delPartido.filter((x) => esDeJugador(x.mercado));
  const q = m.primera_parte;
  const t = m.final_segunda;

  let total = 0;
  for (let s = 0; s <= MAX_GOLES; s++) {
    for (let r = 0; r <= MAX_GOLES; r++) {
      let p = poisson(s, m.sevilla) * poisson(r, m.rival);
      if (p < 1e-9) continue;
      if (!porMarcador.every((x) => cumpleMarcador(x, s, r))) continue;
      if (deJugadores.length) p *= cumpleJugadores(deJugadores, s, m);
      for (const c of conGoles) p *= condicionada(c.sels, c.a, c.b, s, r, c.exige);
      if (p < 1e-14) continue;
      if (porPartes.length === 0) {
        total += p;
        continue;
      }
      // Cómo se reparten los goles entre las dos partes
      let partes = 0;
      for (let s1 = 0; s1 <= s; s1++) {
        for (let r1 = 0; r1 <= r; r1++) {
          let w = binomial(s1, s, q) * binomial(r1, r, q);
          const s2 = s - s1;
          const r2 = r - r1;
          if (!otrasPartes.every((x) => cumplePartes(x, s1, r1, s2, r2))) continue;
          if (primero) {
            const [a, b] = s1 + r1 > 0 ? [s1, r1] : [s2, r2];
            const pSevilla = a + b > 0 ? a / (a + b) : 0;
            w *=
              primero.opcion === "nadie"
                ? s + r === 0
                  ? 1
                  : 0
                : a + b === 0
                  ? 0
                  : primero.opcion === "sevilla"
                    ? pSevilla
                    : 1 - pSevilla;
          }
          if (final) {
            const alguno = 1 - (1 - t) ** (s2 + r2);
            w *= final.opcion === "si" ? alguno : 1 - alguno;
          }
          partes += w;
        }
      }
      total += p * partes;
    }
  }
  return total * fijo;
}

// Escalones como los de las casas de apuestas
function redondear(c: number) {
  const paso =
    c < 2 ? 0.01 : c < 4 ? 0.05 : c < 10 ? 0.1 : c < 20 ? 0.5 : c < 50 ? 1 : c < 200 ? 5 : c < 1000 ? 10 : 50;
  return Math.round(Math.round(c / paso) * paso * 100) / 100;
}

// Cuota del boleto, o null si es imposible (o casi)
export function cuota(boleto: Seleccion[], m: Modelo): number | null {
  if (boleto.length === 0) return null;
  const p = probabilidad(boleto, m);
  if (!(p > 1e-5)) return null;
  const margen = boleto.length > 1 ? MARGEN_COMBINADA : MARGEN_SIMPLE;
  // Sin tope: lo casi imposible (p ≤ 1e-5) no se puede elegir, y el resto paga lo que toque
  return Math.max(1.01, redondear((1 - margen) / p));
}

// Lo que suma un boleto ganado (igual que en backend/sync_puntos.py)
export const ganancia = (apuesta: number, c: number) => Math.floor(apuesta * c + 0.5);

export const textoCuota = (c: number) => c.toFixed(2).replace(".", ",");

export type BoletoApostado = { selecciones: Seleccion[]; apuesta: number; cuota: number };

// Clave de una selección en el boleto: una opción por mercado; en los de jugador, una por jugador
export const claveSeleccion = (s: Seleccion) => (esDeJugador(s.mercado) ? `${s.mercado}|${s.opcion}` : s.mercado);

// Comprueba un boleto que llega de fuera (lo usa /api/boleto)
export function boletoValido(boleto: unknown, m: Modelo): boleto is Seleccion[] {
  if (!Array.isArray(boleto) || boleto.length === 0 || boleto.length > MAX_SELECCIONES) return false;
  const lista = mercados("", Object.keys(m.goleadores).map((id) => ({ id, nombre: "" })), m);
  const vistos = new Set<string>();
  return boleto.every((x) => {
    if (typeof x?.mercado !== "string" || typeof x?.opcion !== "string") return false;
    const clave = claveSeleccion(x);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return lista.some((mk) => mk.clave === x.mercado && mk.opciones.some((o) => o.valor === x.opcion));
  });
}

// Texto corto de una apuesta ("Gana el Sevilla", "2-1", "Marca Isaac", "Más de 9,5 córners")
export function textoSeleccion(s: Seleccion, rival: string, jugadores: Map<string, string>) {
  if (s.mercado === "exacto") return s.opcion;
  const j = DE_JUGADOR[s.mercado];
  if (j) return j.texto(jugadores.get(s.opcion) ?? "?");
  if (s.mercado === "mas_corners")
    return s.opcion === "empate" ? "Los mismos córners" : `Más córners: ${s.opcion === "sevilla" ? "Sevilla" : rival}`;
  if (s.mercado === "ambos_tarjeta") return `Tarjeta para los dos: ${s.opcion === "si" ? "Sí" : "No"}`;
  // Líneas de más/menos: se leen del propio valor (sirve aunque no se tenga el modelo)
  if (/^(mas|menos)_/.test(s.opcion)) {
    const [lado, l] = s.opcion.split("_");
    const est = MERCADOS_STATS[s.mercado];
    const nombres: Record<string, string> = {
      goles: "goles",
      goles_sevilla: "goles del Sevilla",
      goles_rival: `goles de ${rival}`,
      goles_1t: "goles en la 1ª parte",
    };
    const quien = est?.[1] === "sevilla" ? " del Sevilla" : est?.[1] === "rival" ? ` de ${rival}` : "";
    const nombre = nombres[s.mercado] ?? (est ? `${ESTADISTICAS[est[0]].que}${quien}` : s.mercado);
    return `${lado === "mas" ? "Más" : "Menos"} de ${decimal(l)} ${nombre}`;
  }
  const m = mercados(rival, []).find((x) => x.clave === s.mercado);
  const o = m?.opciones.find((x) => x.valor === s.opcion);
  if (!m || !o) return s.opcion;
  if (["1x2", "doble", "margen"].includes(m.clave)) return o.texto;
  return `${m.corto ?? m.titulo}: ${o.texto}`;
}

// Lo que dice el detalle de un boleto ya liquidado
export type DetalleBoleto = { aciertos?: (boolean | null)[]; cuota?: number; comodin?: boolean; anulado?: boolean };
