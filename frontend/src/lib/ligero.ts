// Móviles justos de memoria (4 GB o menos; solo lo dice Chrome) o con ahorro de
// datos: la misma app sin lo que más les cuesta pintar (cristales, desenfoques
// y 3D de adorno). Se marca <html data-ligero> antes de pintar nada; los
// estilos están en globals.css.
export const GUION_LIGERO = `(function(n){if((n.deviceMemory||8)<=4||(n.connection||{}).saveData)document.documentElement.dataset.ligero=""})(navigator)`;

export const esLigero = () => document.documentElement.dataset.ligero !== undefined;
