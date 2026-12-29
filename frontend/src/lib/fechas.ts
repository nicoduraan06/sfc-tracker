// La API manda 00:00 UTC cuando aún no hay hora fijada
export const sinHora = (f: Date) => f.getUTCHours() === 0 && f.getUTCMinutes() === 0;

const opciones = { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" } as const;
const soloDia = new Intl.DateTimeFormat("es-ES", opciones);
const conHora = new Intl.DateTimeFormat("es-ES", { ...opciones, hour: "2-digit", minute: "2-digit" });

// "domingo, 3 de enero, 14:00" o "domingo, 24 de enero · hora por confirmar"
export function diaYHora(fecha: string) {
  const f = new Date(fecha);
  return sinHora(f) ? `${soloDia.format(f)} · hora por confirmar` : conHora.format(f);
}
