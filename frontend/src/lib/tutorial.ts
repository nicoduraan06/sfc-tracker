// Arrancar el tutorial desde cualquier sitio (la bienvenida, el perfil...).
// El tutorial escucha este evento.

export const EVENTO_TUTORIAL = "pisalo:tutorial";

export function iniciarTutorial() {
  window.dispatchEvent(new Event(EVENTO_TUTORIAL));
}

// Interruptor de la bienvenida nueva (avisos + oferta del tutorial)
export const TUTORIAL_LISTO = true;
