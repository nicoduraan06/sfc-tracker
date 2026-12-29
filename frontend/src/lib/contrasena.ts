// Contraseña olvidada: el enlace del correo y los errores en cristiano.

// El enlace lleva el código detrás de # (así no llega a los registros del
// servidor): /login/contrasena#token=abc123
export function tokenDelEnlace(hash: string) {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  return token && /^[\w-]{20,}$/.test(token) ? token : null;
}

export function errorAlPedir(mensaje: string) {
  const m = mensaje.toLowerCase();
  if (m.includes("security purposes") || m.includes("rate limit")) return "Acabas de pedir uno. Espera un minuto y vuelve a probar.";
  if (m.includes("captcha")) return "No hemos podido comprobar que no eres un robot. Vuelve a intentarlo.";
  if (m.includes("validate email") || m.includes("is invalid")) return "Ese email no parece correcto.";
  return "No se ha podido enviar el correo. Prueba otra vez en un rato.";
}

export function errorAlCambiar(mensaje: string) {
  const m = mensaje.toLowerCase();
  if (m.includes("different from the old")) return "Esa ya era tu contraseña. Pon una distinta.";
  if (m.includes("at least")) return "La contraseña debe tener al menos 6 caracteres.";
  if (m.includes("weak") || m.includes("pwned")) return "Esa contraseña es muy fácil de adivinar. Prueba con otra.";
  return "No se ha podido cambiar la contraseña. Prueba otra vez.";
}
