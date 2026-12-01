// Nombres cortos para que quepan en el móvil. La API da los nombres oficiales
// largos ("Real Sociedad de Fútbol"); aquí se acortan los que hace falta y al
// resto se le quitan las siglas.
const CORTOS: Record<string, string> = {
  "Club Atlético de Madrid": "Atlético",
  "Real Sociedad de Fútbol": "Real Sociedad",
  "Real Racing Club de Santander": "Racing",
  "RCD Espanyol de Barcelona": "Espanyol",
  "Rayo Vallecano de Madrid": "Rayo",
  "RC Deportivo La Coruña": "Deportivo",
  "Real Betis Balompié": "Betis",
  "Deportivo Alavés": "Alavés",
  "RC Celta de Vigo": "Celta",
  "RCD Mallorca": "Mallorca",
  "Real Madrid CF": "Real Madrid",
  "Real Valladolid CF": "Valladolid",
  "UD Las Palmas": "Las Palmas",
  "CD Leganés": "Leganés",
  "Girona FC": "Girona",
  "Elche CF": "Elche",
  "Levante UD": "Levante",
  "Real Oviedo": "Oviedo",
  "Sevilla FC": "Sevilla",
};

export function nombreCorto(equipo: string) {
  return (
    CORTOS[equipo] ??
    (equipo.replace(/\b(FC|CF|CD|UD|SD|RCD|CA|RC)\b/g, "").trim() || equipo)
  );
}

const COMPETICIONES: Record<string, string> = {
  "Primera Division": "LaLiga",
  "Copa del Rey": "Copa del Rey",
  "UEFA Europa League": "Europa League",
  "UEFA Champions League": "Champions",
  "UEFA Conference League": "Conference",
  "Supercopa de España": "Supercopa",
  Amistoso: "Amistoso",
};

export const nombreCompeticion = (c: string) => COMPETICIONES[c] ?? c;

// Plazas de cada zona de la tabla. Cambian según la temporada (Copa,
// coeficiente UEFA...), por eso viven aquí, fáciles de ajustar.
export function zonaTabla(posicion: number) {
  if (posicion <= 4) return { texto: "Champions", color: "bg-blue-500" };
  if (posicion <= 6) return { texto: "Europa League", color: "bg-orange-500" };
  if (posicion === 7) return { texto: "Conference", color: "bg-green-500" };
  if (posicion >= 18) return { texto: "Descenso", color: "bg-red-600" };
  return null;
}
