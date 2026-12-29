import type { EstadoLesion, JugadorPlantilla } from "@/lib/datos";

const FECHA_VUELTA = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });

// La etiqueta de la vuelta de una baja, con lo último que cuentan las noticias
export function etiquetaVuelta(b: { estado: EstadoLesion; vuelta: string | null }): {
  texto: string;
  buena: boolean;
} {
  if (b.estado === "alta") return { texto: "✅ Recibe el alta", buena: true };
  if (b.estado === "grupo") return { texto: "💪 Ya entrena con el grupo", buena: true };
  if (!b.vuelta) return { texto: "Sin fecha", buena: false };
  // Si la fecha prevista ya ha pasado y aún no consta el alta, no se enseña una
  // fecha vieja: está a punto de volver
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
  if (b.vuelta.slice(0, 10) < hoy) return { texto: "A punto de volver", buena: true };
  // Transfermarkt pone el 30 de junio cuando se pierde lo que queda de temporada
  if (b.vuelta.slice(5, 10) === "06-30") return { texto: "Fin de temporada", buena: false };
  return { texto: `Vuelve ${FECHA_VUELTA.format(new Date(b.vuelta))}`, buena: false };
}

type PartidoSancion = { rival: string; fecha: string; competicion: string; estado: string };
export type Sancion = { causa: "amarillas" | "roja" | "otra"; competicion: string | null; partidos: PartidoSancion[] };

// De una sanción de Transfermarkt («Sancionado por roja (LaLiga)», con sus
// fechas) a por qué es y qué partidos se pierde: los de esa competición entre
// las dos fechas. partidos: los del Sevilla, del más antiguo al más nuevo.
export function sancionDe(
  b: { motivo: string; desde: string | null; vuelta: string | null },
  partidos: PartidoSancion[],
): Sancion {
  const competicion = /\(([^)]+)\)\s*$/.exec(b.motivo)?.[1] ?? null;
  const causa = /amarilla/i.test(b.motivo) ? "amarillas" : /roja/i.test(b.motivo) ? "roja" : "otra";
  const enBd = competicion === "LaLiga" ? "Primera Division" : competicion;
  const suyos = partidos.filter(
    (p) =>
      p.competicion !== "Amistoso" &&
      (!enBd || p.competicion === enBd) &&
      (!b.desde || p.fecha.slice(0, 10) >= b.desde.slice(0, 10)) &&
      (!b.vuelta || p.fecha.slice(0, 10) <= b.vuelta.slice(0, 10)),
  );
  // Acumular amarillas siempre es un partido (normas de la RFEF, art. 34). Sin
  // fecha de vuelta no se sabe cuántos son: no se inventa
  return { causa, competicion, partidos: causa === "amarillas" ? suyos.slice(0, 1) : b.vuelta ? suyos : [] };
}

export const CAUSA_SANCION: Record<Sancion["causa"], string> = {
  amarillas: "Acumulación de amarillas",
  roja: "Tarjeta roja",
  otra: "Sanción",
};

export const sancionCumplida = (s: Sancion) => s.partidos.length > 0 && s.partidos.every((p) => p.estado === "finalizado");

const CLASE_BUENA = "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
const CLASE_NORMAL = "bg-superficie-2 text-texto-2";
export const claseVuelta = (buena: boolean) => (buena ? CLASE_BUENA : CLASE_NORMAL);

export const POSICION_ES: Record<string, string> = {
  Goalkeeper: "Portero",
  "Centre-Back": "Central",
  "Left-Back": "Lateral izquierdo",
  "Right-Back": "Lateral derecho",
  "Defensive Midfield": "Mediocentro defensivo",
  "Central Midfield": "Mediocentro",
  "Attacking Midfield": "Mediapunta",
  "Left Midfield": "Interior izquierdo",
  "Right Midfield": "Interior derecho",
  "Left Winger": "Extremo izquierdo",
  "Right Winger": "Extremo derecho",
  "Second Striker": "Segundo delantero",
  "Centre-Forward": "Delantero centro",
};

export const posicionEs = (p: string | null | undefined) => (p ? (POSICION_ES[p] ?? p) : "");

export const GRUPOS = [
  { clave: "Goalkeeper", titulo: "Porteros" },
  { clave: "Defence", titulo: "Defensas" },
  { clave: "Midfield", titulo: "Centrocampistas" },
  { clave: "Offence", titulo: "Delanteros" },
] as const;

export const PIE: Record<string, string> = { right: "Diestro", left: "Zurdo", both: "Ambidiestro" };

// País (en inglés, como lo da Transfermarkt) -> código ISO para la bandera
const ISO: Record<string, string> = {
  Spain: "ES", Portugal: "PT", France: "FR", Germany: "DE", Italy: "IT", England: "GB",
  Netherlands: "NL", Belgium: "BE", Switzerland: "CH", Austria: "AT", Greece: "GR",
  Croatia: "HR", Serbia: "RS", Georgia: "GE", Poland: "PL", Denmark: "DK", Norway: "NO",
  Sweden: "SE", Scotland: "GB", Wales: "GB", Ireland: "IE", Ukraine: "UA", Türkiye: "TR",
  Turkey: "TR", Morocco: "MA", Algeria: "DZ", Tunisia: "TN", Senegal: "SN", Mali: "ML",
  "Cote d'Ivoire": "CI", Ghana: "GH", Nigeria: "NG", Cameroon: "CM", Guinea: "GN",
  "DR Congo": "CD", Togo: "TG", Benin: "BJ", Gabon: "GA", Egypt: "EG", Brazil: "BR",
  Argentina: "AR", Uruguay: "UY", Chile: "CL", Colombia: "CO", Paraguay: "PY", Peru: "PE",
  Ecuador: "EC", Venezuela: "VE", Mexico: "MX", "United States": "US", Canada: "CA",
  Japan: "JP", "Korea, South": "KR", Australia: "AU", "Czech Republic": "CZ",
  Slovakia: "SK", Slovenia: "SI", Hungary: "HU", Romania: "RO", Bulgaria: "BG",
  Albania: "AL", Kosovo: "XK", "Bosnia-Herzegovina": "BA", Montenegro: "ME",
  "North Macedonia": "MK", "Cape Verde": "CV", Angola: "AO", "Equatorial Guinea": "GQ",
  "Dominican Republic": "DO", Cuba: "CU", "Costa Rica": "CR", Honduras: "HN",
};

const PAIS_ES: Record<string, string> = {
  Spain: "España", Portugal: "Portugal", France: "Francia", Germany: "Alemania",
  Italy: "Italia", England: "Inglaterra", Netherlands: "Países Bajos", Belgium: "Bélgica",
  Switzerland: "Suiza", Greece: "Grecia", Croatia: "Croacia", Serbia: "Serbia",
  Georgia: "Georgia", Morocco: "Marruecos", Senegal: "Senegal", Mali: "Malí",
  "Cote d'Ivoire": "Costa de Marfil", Nigeria: "Nigeria", Cameroon: "Camerún",
  Brazil: "Brasil", Argentina: "Argentina", Uruguay: "Uruguay", Chile: "Chile",
  Colombia: "Colombia", Mexico: "México", "United States": "Estados Unidos",
  Scotland: "Escocia", Denmark: "Dinamarca", Poland: "Polonia", Türkiye: "Turquía",
  Algeria: "Argelia", Ghana: "Ghana", Togo: "Togo", Benin: "Benín", Ireland: "Irlanda",
  "DR Congo": "R. D. del Congo", Guinea: "Guinea", "Equatorial Guinea": "Guinea Ecuatorial",
  Austria: "Austria", Sweden: "Suecia", Norway: "Noruega", Japan: "Japón",
};

export const paisEs = (p: string) => PAIS_ES[p] ?? p;

// Imagen de la bandera (los emojis de bandera no se ven en Windows)
export function banderaUrl(pais: string) {
  const iso = pais === "England" ? "gb-eng" : pais === "Scotland" ? "gb-sct" : pais === "Wales" ? "gb-wls" : ISO[pais]?.toLowerCase();
  return iso ? `https://flagcdn.com/w80/${iso}.png` : null;
}

// "Valladolid, Spain" -> "Valladolid, España"
export const lugarEs = (lugar: string) =>
  lugar
    .split(", ")
    .map((p) => paisEs(p))
    .join(", ");

// 25000000 -> "25 M€", 800000 -> "800 mil €"
export function formatoValor(euros: number | null | undefined) {
  if (!euros) return "—";
  if (euros >= 1_000_000) {
    const m = euros / 1_000_000;
    return `${m % 1 === 0 ? m : m.toFixed(1).replace(".", ",")} M€`;
  }
  return `${Math.round(euros / 1000)} mil €`;
}

export function edad(fecha: string | null | undefined) {
  if (!fecha) return null;
  const n = new Date(fecha);
  const hoy = new Date();
  let e = hoy.getFullYear() - n.getFullYear();
  if (hoy < new Date(hoy.getFullYear(), n.getMonth(), n.getDate())) e--;
  return e;
}

// "José Ángel Carmona" -> "Carmona"; nombres de una palabra se quedan igual
export function apellido(nombre: string) {
  const partes = nombre.split(" ");
  return partes.length > 1 ? partes.slice(1).join(" ") : nombre;
}

/** Con 4 amarillas en LaLiga, la siguiente supone un partido de sanción */
export const apercibido = (j: JugadorPlantilla) => j.amarillas_liga > 0 && j.amarillas_liga % 5 === 4;

export const escudoClubTm = (id: string) => `https://tmssl.akamaized.net/images/wappen/head/${id}.png`;

// Once tipo en 4-3-3 con los que más minutos llevan en cada puesto. Si falta
// un especialista (p. ej. lateral izquierdo) se coge al siguiente de su línea.
export type Hueco = { x: number; y: number; jugador: JugadorPlantilla };

const DISPOSICION: { puestos: string[]; grupo: string; x: number; y: number }[] = [
  { puestos: ["Goalkeeper"], grupo: "Goalkeeper", x: 50, y: 90 },
  { puestos: ["Left-Back"], grupo: "Defence", x: 14, y: 70 },
  { puestos: ["Centre-Back"], grupo: "Defence", x: 37, y: 74 },
  { puestos: ["Centre-Back"], grupo: "Defence", x: 63, y: 74 },
  { puestos: ["Right-Back"], grupo: "Defence", x: 86, y: 70 },
  { puestos: ["Defensive Midfield", "Central Midfield"], grupo: "Midfield", x: 50, y: 54 },
  { puestos: ["Central Midfield", "Left Midfield", "Attacking Midfield"], grupo: "Midfield", x: 25, y: 44 },
  { puestos: ["Central Midfield", "Right Midfield", "Attacking Midfield"], grupo: "Midfield", x: 75, y: 44 },
  { puestos: ["Left Winger", "Left Midfield"], grupo: "Offence", x: 18, y: 20 },
  { puestos: ["Centre-Forward", "Second Striker"], grupo: "Offence", x: 50, y: 13 },
  { puestos: ["Right Winger", "Right Midfield"], grupo: "Offence", x: 82, y: 20 },
];

export function onceTipo(plantilla: JugadorPlantilla[], soloDisponibles: boolean) {
  const candidatos = plantilla
    .filter((j) => !soloDisponibles || !j.baja)
    .sort((a, b) => b.minutos - a.minutos || b.partidos - a.partidos);
  const usados = new Set<string>();
  const once: Hueco[] = [];

  for (const d of DISPOSICION) {
    const j =
      candidatos.find((c) => !usados.has(c.id) && d.puestos.includes(c.posicion_detalle ?? "")) ??
      candidatos.find((c) => !usados.has(c.id) && c.posicion === d.grupo);
    if (!j) continue;
    usados.add(j.id);
    once.push({ x: d.x, y: d.y, jugador: j });
  }

  const banquillo = candidatos.filter((c) => !usados.has(c.id));
  return { once, banquillo };
}

// Bajas que son enfermedades, no lesiones
export const esEnfermedad = (motivo: string) => /gripe|estómago|gastro|enfermedad|covid|apendicitis|cardíacos/i.test(motivo);

// Cuánto lleva de baja: "desde hoy", "hace 5 días", "hace 3 semanas", "hace 2 meses"
export function tiempoDeBaja(desde: string | null): string | null {
  if (!desde) return null;
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date());
  const dias = Math.round((Date.parse(hoy) - Date.parse(desde.slice(0, 10))) / 86_400_000);
  if (dias < 0) return null;
  if (dias === 0) return "desde hoy";
  if (dias === 1) return "desde ayer";
  if (dias < 14) return `hace ${dias} días`;
  if (dias < 60) return `hace ${Math.round(dias / 7)} semanas`;
  return `hace ${Math.round(dias / 30)} meses`;
}
