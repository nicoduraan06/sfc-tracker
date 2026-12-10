// Arrancar el tutorial desde cualquier sitio (la bienvenida, el perfil...).
// El tutorial escucha este evento.

export const EVENTO_TUTORIAL = "pisalo:tutorial";

export function iniciarTutorial() {
  window.dispatchEvent(new Event(EVENTO_TUTORIAL));
}

// Mientras el tutorial no está terminado, la bienvenida nueva no se enseña a
// nadie (se sigue usando la pantalla /bienvenida de siempre)
export const TUTORIAL_LISTO = false;
