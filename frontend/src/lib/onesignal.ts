// Identificadores públicos de OneSignal: no son secretos, van en el código de cualquier web
const ONESIGNAL_APP_ID = "f09f9903-075f-486d-aac1-773b12f9e475";
const SAFARI_WEB_ID = "web.onesignal.auto.2c2f7f93-c22c-4405-a44b-05589b796f38";

// Solo los tipos del SDK de OneSignal que usamos
export type OneSignalApi = {
  init: (opciones: { appId: string; safari_web_id?: string }) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout: () => Promise<void>;
  Notifications: {
    permission: boolean;
    isPushSupported: () => boolean;
    requestPermission: () => Promise<void>;
  };
  User: {
    PushSubscription: {
      id?: string | null;
      token?: string | null;
      optedIn?: boolean;
      optIn: () => Promise<void>;
      optOut: () => Promise<void>;
      addEventListener: (evento: "change", escuchador: () => void) => void;
    };
  };
};

declare global {
  interface Window {
    OneSignalDeferred?: Array<
      (OneSignal: OneSignalApi) => void | Promise<void>
    >;
  }
}

let promesa: Promise<OneSignalApi | null> | null = null;

// Inicia OneSignal una vez y devuelve el SDK listo, o null si no se puede usar
export function getOneSignal(): Promise<OneSignalApi | null> {
  if (promesa) return promesa;

  if (window.location.hostname === "localhost") {
    promesa = Promise.resolve(null);
    return promesa;
  }

  promesa = new Promise((resolve) => {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        await OneSignal.init({
          appId: ONESIGNAL_APP_ID,
          safari_web_id: SAFARI_WEB_ID,
        });
        resolve(OneSignal);
      } catch (error) {
        console.warn("No se pudo iniciar OneSignal", error);
        resolve(null);
      }
    });
  });
  return promesa;
}
// Resultado de pedir los avisos en este móvil:
// - activos: OneSignal ya tiene este móvil dado de alta
// - cancelado: cerró el aviso del móvil sin contestar
// - bloqueados: dijo que no (o los tiene bloqueados en los ajustes)
// - sin-alta: dio permiso, pero el móvil no ha conseguido darse de alta en el
//   servicio de avisos de Google (pasa con los Servicios de Google Play
//   desactualizados o en móviles sin ellos)
// - no-disponible: este navegador no tiene avisos
export type ResultadoAvisos = "activos" | "cancelado" | "bloqueados" | "sin-alta" | "no-disponible";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function conPlazo<T>(p: Promise<T>, ms: number): Promise<T | "plazo"> {
  return Promise.race([p, esperar(ms).then(() => "plazo" as const)]);
}

// Pide permiso directamente al navegador, en el mismo toque del botón: si
// antes se espera a otra cosa (OneSignal cargando), Chrome puede tomarlo como
// una petición sin toque y no enseñar el aviso, sobre todo en la app instalada.
function pedirPermisoNativo(): Promise<NotificationPermission | "plazo"> {
  if (typeof Notification === "undefined") return Promise.resolve("default");
  if (Notification.permission !== "default") return Promise.resolve(Notification.permission);
  try {
    return conPlazo(Notification.requestPermission(), 60_000);
  } catch {
    return Promise.resolve("default");
  }
}

// Pide permiso y da de alta este móvil. Nunca se queda colgado y siempre dice
// cómo ha ido. Si no sale bien, apunta en qué paso se quedó (fallos_avisos).
export async function activarAvisos(): Promise<ResultadoAvisos> {
  activando = true;
  try {
    const r = await pedirYDarDeAlta();
    if (r === "bloqueados") guardar(CLAVE_QUIERE, false); // ha dicho que no: no se le insiste
    return r;
  } finally {
    activando = false;
  }
}

// Mientras se están activando no hay que avisar de que faltan
let activando = false;
export const activandoAvisos = () => activando;

async function pedirYDarDeAlta(): Promise<ResultadoAvisos> {
  if (movilApp()) {
    // En la app de Android ya se dio permiso al abrirla: no se pregunta otra vez
    apuntarDesactivados(false);
    const { vincularApp } = await import("@/lib/appAndroid");
    if ((await vincularApp()) === "vinculada") return "activos";
  }
  const nativo = pedirPermisoNativo(); // lo primero, sin esperar a nada
  apuntarDesactivados(false);
  const os = await conPlazo(getOneSignal(), 15_000);
  if (os === "plazo") {
    await apuntarFallo(null, "OneSignal no carga en 15 s");
    return "sin-alta";
  }
  if (!os || !os.Notifications.isPushSupported()) return "no-disponible";

  let error: string | null = null;
  const respuesta = await nativo;
  if (respuesta === "plazo") error = "el aviso de permiso no contesta en 60 s";
  const permiso = typeof Notification === "undefined" ? "default" : Notification.permission;
  if (permiso === "denied") {
    await apuntarFallo(os, "permiso denegado", "bloqueados");
    return "bloqueados";
  }
  if (permiso !== "granted") {
    // El aviso no salió o lo cerró: se prueba también por OneSignal
    try {
      if ((await conPlazo(os.Notifications.requestPermission(), 30_000)) === "plazo") error = "requestPermission sin respuesta";
    } catch (e) {
      error = String(e);
    }
    const ahora = typeof Notification === "undefined" ? "default" : Notification.permission;
    if (ahora === "denied") {
      await apuntarFallo(os, error ?? "permiso denegado", "bloqueados");
      return "bloqueados";
    }
    if (ahora !== "granted" && !os.Notifications.permission) {
      await apuntarFallo(os, error ?? "el aviso de permiso no salió o se cerró", "cancelado");
      return "cancelado";
    }
  }

  try {
    if ((await conPlazo(registrar(os), 20_000)) === "plazo") error = "registrar sin respuesta en 20 s";
  } catch (e) {
    error = String(e);
  }
  // OneSignal tarda en tener la suscripción (en iPhone, a veces más de 5 s)
  for (let i = 0; i < 40 && !suscritoWeb(os); i++) await esperar(500);
  if (suscritoWeb(os)) return "activos";
  await apuntarFallo(os, error, "sin-alta");
  return "sin-alta";
}

// Da de alta este móvil, con el permiso ya concedido. optIn() solo registra el
// móvil si es OneSignal quien pide el permiso; como aquí lo pedimos nosotros, se
// quedaba en "activado" sin registrar nada. Lo que registra es requestPermission()
// (con el permiso dado no enseña ningún aviso).
async function registrar(os: OneSignalApi) {
  await os.User.PushSubscription.optIn();
  if (!suscritoWeb(os)) await os.Notifications.requestPermission();
}

// Dado de alta de verdad: sin token, el móvil no tiene dirección a la que mandar avisos
export const suscritoWeb = (os: OneSignalApi) =>
  Boolean(os.User.PushSubscription.optedIn && os.User.PushSubscription.id && os.User.PushSubscription.token);
// Le llegan a este móvil, por la app de Android o por el navegador
export const suscrito = (os: OneSignalApi) => avisosPorApp() || suscritoWeb(os);

// Si el usuario los quita a mano desde el perfil, no se le vuelven a dar de alta solos
const CLAVE_DESACTIVADOS = "pisalo:avisos-desactivados";
// Los ha aceptado alguna vez aquí. En Android, Chrome y la app instalada comparten
// este recuerdo: así se sabe que los quería aunque al instalar se pierda el permiso.
const CLAVE_QUIERE = "pisalo:avisos-quiere";
function guardar(clave: string, si: boolean) {
  try {
    if (si) localStorage.setItem(clave, "1");
    else localStorage.removeItem(clave);
  } catch {}
}
function leer(clave: string) {
  try {
    return localStorage.getItem(clave) === "1";
  } catch {
    return false;
  }
}
export const apuntarDesactivados = (si: boolean) => {
  guardar(CLAVE_DESACTIVADOS, si);
  guardar(CLAVE_QUIERE, !si);
};
export const avisosDesactivados = () => leer(CLAVE_DESACTIVADOS);
export const quiereAvisos = () => leer(CLAVE_QUIERE);

// La app de Android de este móvil: su suscripción de avisos y su versión. Chrome,
// la web instalada y la app comparten este recuerdo (ver lib/appAndroid.ts).
const CLAVE_APP = "pisalo:movil-app";
const CLAVE_VERSION = "pisalo:version-app";
const leerTexto = (clave: string) => {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
};
export const movilApp = () => leerTexto(CLAVE_APP);
export const versionApp = () => Number(leerTexto(CLAVE_VERSION) ?? 0); // 0: no la tiene
export function apuntarApp(movil: string | null, version: string | null) {
  try {
    for (const [clave, valor] of [[CLAVE_APP, movil], [CLAVE_VERSION, version]] as const) {
      if (valor) localStorage.setItem(clave, valor);
      else localStorage.removeItem(clave);
    }
  } catch {
    /* sin almacenamiento disponible */
  }
}
export const avisosPorApp = () => Boolean(movilApp()) && !avisosDesactivados();

// ¿Hay que decirle que sus avisos no funcionan en este aparato? Solo si los había
// aceptado aquí: a quien no los quiere, o los tiene en otro aparato, no se le molesta.
export function avisosRotos(e: {
  permiso: NotificationPermission;
  suscrito: boolean;
  quiere: boolean;
}): "reintentar" | "bloqueados" | null {
  if (!e.quiere) return null;
  if (e.permiso === "denied") return "bloqueados";
  return e.suscrito ? null : "reintentar";
}

// Al abrir la app: si el móvil ya dio permiso pero el alta no terminó (p. ej.
// porque se cerró la bienvenida antes de tiempo), se termina sola, sin tocar nada.
export async function terminarAlta(os: OneSignalApi) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  if (avisosDesactivados()) return;
  guardar(CLAVE_QUIERE, true);
  if (suscrito(os)) return;
  try {
    await conPlazo(registrar(os), 20_000);
  } catch (e) {
    console.warn("OneSignal alta", e);
  }
}

export const esAppInstalada = () =>
  typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches;

// Guarda en qué estado se quedó el móvil para poder ver después por qué falló
async function apuntarFallo(os: OneSignalApi | null, error: string | null, resultado = "sin-alta") {
  try {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const registros = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistrations() : [];
    const trabajadores = await Promise.all(
      registros.map(async (r) => ({
        ambito: r.scope,
        guion: r.active?.scriptURL ?? null,
        suscripcion: Boolean(await r.pushManager?.getSubscription().catch(() => null)),
      })),
    );
    await supabase.from("fallos_avisos").insert({
      detalle: {
        error,
        resultado,
        permiso: typeof Notification === "undefined" ? null : Notification.permission,
        optedIn: os?.User.PushSubscription.optedIn ?? null,
        idOneSignal: os?.User.PushSubscription.id ?? null,
        trabajadores,
        instalada: window.matchMedia("(display-mode: standalone)").matches,
        navegador: navigator.userAgent,
      },
    });
  } catch {
    /* apuntarlo es solo para depurar */
  }
}
