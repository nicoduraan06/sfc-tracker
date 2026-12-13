// Cuotas de la porra: mercados, probabilidad de un boleto y su cuota.
//
// El modelo de cada partido (goles esperados de cada equipo, opciones de cada
// jugador de marcar...) lo guarda backend/cuotas.py al abrirse la porra. Con él,
// aquí se calcula la probabilidad de que salga TODO lo del boleto a la vez,
// recorriendo cada marcador posible y cómo se reparten sus goles entre las dos
// partes. Así una combinada de cosas relacionadas ("2-1" y "gana el Sevilla")
// no paga como si fueran independientes, y lo imposible no se puede elegir.
//
// Lo usan la pantalla del boleto y /api/boleto, que es quien guarda la cuota:
// la cuota que se ve y la que se cobra salen de aquí.

export type Modelo = {
  sevilla: number; // goles esperados del Sevilla
  rival: number;
  primera_parte: number; // parte de los goles que llegan antes del descanso
  final_segunda: number; // parte de los de la segunda que llegan del 75 en adelante
  penalti: number;
  roja: number;
  amarillas: number; // media de amarillas del partido
  goleadores: Record<string, number>; // id de jugador -> parte de los goles del Sevilla
};

export type Seleccion = { mercado: string; opcion: string };

export type Opcion = { valor: string; texto: string };
export type Mercado = { clave: string; titulo: string; grupo: string; opciones: Opcion[] };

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

// Líneas de más/menos
const LINEAS_GOLES = ["0.5", "1.5", "2.5", "3.5", "4.5"];
const LINEAS_SEVILLA = ["0.5", "1.5", "2.5", "3.5"];
const LINEA_AMARILLAS = 4.5;

const linea = (l: string, que: string): Opcion[] => [
  { valor: `mas_${l}`, texto: `Más de ${l.replace(".", ",")} ${que}` },
  { valor: `menos_${l}`, texto: `Menos de ${l.replace(".", ",")} ${que}` },
];

// Los mercados de un partido. El de goleador lleva los jugadores del modelo.
export function mercados(rival: string, jugadores: { id: string; nombre: string }[]): Mercado[] {
  const sn = (s: number, r: number) => ({ valor: `${s}-${r}`, texto: `${s}-${r}` });
  const exactos: Opcion[] = [];
  for (let s = 0; s <= MAX_GOLES_EXACTO; s++) for (let r = 0; r <= MAX_GOLES_EXACTO; r++) exactos.push(sn(s, r));
  return [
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
    { clave: "exacto", titulo: "Resultado exacto (Sevilla - rival)", grupo: "Principales", opciones: exactos },
    {
      clave: "goleador",
      titulo: "Marca en el partido (Sevilla)",
      grupo: "Goleadores",
      opciones: jugadores.map((j) => ({ valor: j.id, texto: j.nombre })),
    },
    {
      clave: "goles",
      titulo: "Goles en el partido",
      grupo: "Goles",
      opciones: LINEAS_GOLES.flatMap((l) => linea(l, "goles")),
    },
    {
      clave: "goles_sevilla",
      titulo: "Goles del Sevilla",
      grupo: "Goles",
      opciones: LINEAS_SEVILLA.flatMap((l) => linea(l, "goles")),
    },
    {
      clave: "ambos",
      titulo: "¿Marcan los dos equipos?",
      grupo: "Goles",
      opciones: [
        { valor: "si", texto: "Sí" },
        { valor: "no", texto: "No" },
      ],
    },
    {
      clave: "porteria",
      titulo: "¿El Sevilla deja su portería a cero?",
      grupo: "Goles",
      opciones: [
        { valor: "si", texto: "Sí" },
        { valor: "no", texto: "No" },
      ],
    },
    {
      clave: "descanso",
      titulo: "Resultado al descanso",
      grupo: "Minutos",
      opciones: [
        { valor: "sevilla", texto: "Gana el Sevilla" },
        { valor: "empate", texto: "Empate" },
        { valor: "rival", texto: `Gana ${rival}` },
      ],
    },
    {
      clave: "primer_gol",
      titulo: "Primer gol",
      grupo: "Minutos",
      opciones: [
        { valor: "sevilla", texto: "Sevilla" },
        { valor: "rival", texto: rival },
        { valor: "nadie", texto: "Nadie" },
      ],
    },
    {
      clave: "gol_final",
      titulo: "¿Gol del minuto 75 en adelante?",
      grupo: "Minutos",
      opciones: [
        { valor: "si", texto: "Sí" },
        { valor: "no", texto: "No" },
      ],
    },
    {
      clave: "penalti",
      titulo: "¿Habrá penalti?",
      grupo: "Más",
      opciones: [
        { valor: "si", texto: "Sí" },
        { valor: "no", texto: "No" },
      ],
    },
    {
      clave: "roja",
      titulo: "¿Habrá expulsión?",
      grupo: "Más",
      opciones: [
        { valor: "si", texto: "Sí" },
        { valor: "no", texto: "No" },
      ],
    },
    {
      clave: "amarillas",
      titulo: "Tarjetas amarillas",
      grupo: "Más",
      opciones: linea(String(LINEA_AMARILLAS), "amarillas"),
    },
  ];
}

// ---------------------------------------------------------------------------
// Probabilidad

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
const poisson = (k: number, l: number) => (Math.exp(-l) * l ** k) / factorial(k);
const binomial = (k: number, n: number, p: number) =>
  (factorial(n) / (factorial(k) * factorial(n - k))) * p ** k * (1 - p) ** (n - k);

const masMenos = (valor: string, n: number) => {
  const [lado, l] = valor.split("_");
  return lado === "mas" ? n > Number(l) : n < Number(l);
};

const ganador = (s: number, r: number) => (s > r ? "sevilla" : s < r ? "rival" : "empate");

// Lo que solo depende del marcador final
function cumpleMarcador(sel: Seleccion, s: number, r: number): boolean | null {
  switch (sel.mercado) {
    case "1x2":
      return ganador(s, r) === sel.opcion;
    case "doble":
      return sel.opcion.split("_").includes(ganador(s, r));
    case "exacto":
      return sel.opcion === `${s}-${r}`;
    case "goles":
      return masMenos(sel.opcion, s + r);
    case "goles_sevilla":
      return masMenos(sel.opcion, s);
    case "ambos":
      return (s > 0 && r > 0) === (sel.opcion === "si");
    case "porteria":
      return (r === 0) === (sel.opcion === "si");
    default:
      return null; // no depende (solo) del marcador
  }
}

// Probabilidad de los que no dependen de los goles
function aparte(sel: Seleccion, m: Modelo): number | null {
  switch (sel.mercado) {
    case "penalti":
      return sel.opcion === "si" ? m.penalti : 1 - m.penalti;
    case "roja":
      return sel.opcion === "si" ? m.roja : 1 - m.roja;
    case "amarillas": {
      let menos = 0;
      for (let k = 0; k < LINEA_AMARILLAS; k++) menos += poisson(k, m.amarillas);
      return sel.opcion.startsWith("mas") ? 1 - menos : menos;
    }
    default:
      return null;
  }
}

export function probabilidad(boleto: Seleccion[], m: Modelo): number {
  let fijo = 1;
  const delPartido: Seleccion[] = [];
  for (const sel of boleto) {
    const p = aparte(sel, m);
    if (p === null) delPartido.push(sel);
    else fijo *= p;
  }
  if (delPartido.length === 0) return fijo;

  const porMarcador = delPartido.filter((x) => cumpleMarcador(x, 0, 0) !== null);
  const descanso = delPartido.find((x) => x.mercado === "descanso");
  const primero = delPartido.find((x) => x.mercado === "primer_gol");
  const final = delPartido.find((x) => x.mercado === "gol_final");
  const goleador = delPartido.find((x) => x.mercado === "goleador");
  const parte = goleador ? (m.goleadores[goleador.opcion] ?? 0) : 0;
  const q = m.primera_parte;
  const t = m.final_segunda;

  let total = 0;
  for (let s = 0; s <= MAX_GOLES; s++) {
    for (let r = 0; r <= MAX_GOLES; r++) {
      const pMarcador = poisson(s, m.sevilla) * poisson(r, m.rival);
      if (pMarcador < 1e-12) continue;
      if (!porMarcador.every((x) => cumpleMarcador(x, s, r))) continue;
      let p = pMarcador;
      if (goleador) p *= 1 - (1 - parte) ** s;
      if (!descanso && !primero && !final) {
        total += p;
        continue;
      }
      // Cómo se reparten los goles entre las dos partes
      let porPartes = 0;
      for (let s1 = 0; s1 <= s; s1++) {
        for (let r1 = 0; r1 <= r; r1++) {
          let w = binomial(s1, s, q) * binomial(r1, r, q);
          if (descanso && ganador(s1, r1) !== descanso.opcion) continue;
          const s2 = s - s1;
          const r2 = r - r1;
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
          porPartes += w;
        }
      }
      total += p * porPartes;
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

// Comprueba un boleto que llega de fuera (lo usa /api/boleto)
export function boletoValido(boleto: unknown, m: Modelo): boleto is Seleccion[] {
  if (!Array.isArray(boleto) || boleto.length === 0 || boleto.length > MAX_SELECCIONES) return false;
  const lista = mercados("", Object.keys(m.goleadores).map((id) => ({ id, nombre: "" })));
  const vistos = new Set<string>();
  return boleto.every((x) => {
    if (typeof x?.mercado !== "string" || typeof x?.opcion !== "string") return false;
    if (vistos.has(x.mercado)) return false; // una opción por mercado
    vistos.add(x.mercado);
    return lista.some((mk) => mk.clave === x.mercado && mk.opciones.some((o) => o.valor === x.opcion));
  });
}

// Texto corto de una apuesta, para la liga y el perfil ("Gana el Sevilla", "2-1", "Marca Isaac")
export function textoSeleccion(s: Seleccion, rival: string, jugadores: Map<string, string>) {
  if (s.mercado === "exacto") return s.opcion;
  if (s.mercado === "goleador") return `Marca ${jugadores.get(s.opcion) ?? "?"}`;
  const m = mercados(rival, []).find((x) => x.clave === s.mercado);
  const o = m?.opciones.find((x) => x.valor === s.opcion);
  if (!m || !o) return s.opcion;
  if (["1x2", "doble", "goles", "goles_sevilla", "amarillas"].includes(m.clave)) return o.texto;
  const corto: Record<string, string> = {
    ambos: "Marcan los dos",
    porteria: "Portería a cero",
    descanso: "Al descanso",
    primer_gol: "Primer gol",
    gol_final: "Gol del 75'",
    penalti: "Penalti",
    roja: "Expulsión",
  };
  return `${corto[m.clave] ?? m.titulo}: ${o.texto}`;
}

// Lo que dice el detalle de un boleto ya liquidado
export type DetalleBoleto = { aciertos?: (boolean | null)[]; cuota?: number; comodin?: boolean; anulado?: boolean };
