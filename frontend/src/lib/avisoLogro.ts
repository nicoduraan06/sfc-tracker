// Aviso de que el usuario acaba de hacer algo que puede dar un logro (tirar,
// votar, jugar...). Lo escucha el cartel emergente (components/logros/CartelLogro)
export const EVENTO_LOGRO = "pisalo:logro";

export function revisarLogros() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_LOGRO));
}

// Lo mismo cuando termine bien una petición al servidor
export async function yRevisarLogros<T>(peticion: Promise<T>): Promise<T> {
  const r = await peticion;
  revisarLogros();
  return r;
}
