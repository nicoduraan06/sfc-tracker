// Prórroga, penaltis y eliminatorias guardadas en `partidos` (las rellenan la
// sincronización y el aviso en directo). Los goles del partido incluyen la
// prórroga, pero no la tanda.

export const CAMPOS_ELIMINATORIA = "prorroga, penaltis_sevilla, penaltis_rival, global_sevilla, global_rival, pasa";

export type DatosEliminatoria = {
  es_local: boolean;
  prorroga?: boolean | null;
  penaltis_sevilla?: number | null;
  penaltis_rival?: number | null;
  global_sevilla?: number | null;
  global_rival?: number | null;
  pasa?: boolean | null;
};

// Penaltis y global en el orden del marcador (local-visitante)
export function enOrden(p: DatosEliminatoria) {
  const par = (s?: number | null, r?: number | null) =>
    s == null || r == null ? null : p.es_local ? ([s, r] as const) : ([r, s] as const);
  return { penaltis: par(p.penaltis_sevilla, p.penaltis_rival), global: par(p.global_sevilla, p.global_rival) };
}

// "pen. 2-0" / "pró." para el calendario
export function etiquetaCorta(p: DatosEliminatoria) {
  const { penaltis } = enOrden(p);
  if (penaltis) return `pen. ${penaltis[0]}-${penaltis[1]}`;
  return p.prorroga ? "prórroga" : null;
}

export function textoPasa(pasa: boolean | null | undefined, final = false) {
  if (pasa == null) return null;
  if (final) return pasa ? "🏆 ¡Campeones!" : "Final perdida";
  return pasa ? "✅ Pasa el Sevilla" : "❌ Eliminado";
}
