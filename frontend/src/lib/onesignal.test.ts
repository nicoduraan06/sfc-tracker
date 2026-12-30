// node src/lib/onesignal.test.ts
import assert from "node:assert";
// @ts-expect-error -- node lee el .ts tal cual y necesita la extensión
import { apuntarApp, apuntarDesactivados, avisosPorApp, avisosRotos, suscrito, versionApp } from "./onesignal.ts";

const e = (permiso: NotificationPermission, suscrito: boolean, quiere: boolean) => avisosRotos({ permiso, suscrito, quiere });
assert.equal(e("granted", true, true), null); // todo bien
assert.equal(e("granted", false, true), "reintentar"); // aceptó, pero el alta no terminó
assert.equal(e("default", false, true), "reintentar"); // aceptó en Chrome y al instalar se perdió el permiso
assert.equal(e("denied", true, true), "bloqueados"); // aceptó y luego quedaron bloqueados
assert.equal(e("default", false, false), null); // nunca los ha pedido aquí (o los tiene en otro aparato)
assert.equal(e("denied", false, false), null); // dijo que no

// Con la app de Android, los avisos cuentan como activos aunque Chrome no tenga los suyos
const memoria = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => memoria.set(k, v),
    removeItem: (k: string) => memoria.delete(k),
  },
});
const sinChrome = { User: { PushSubscription: { optedIn: false } } } as Parameters<typeof suscrito>[0];
assert.equal(suscrito(sinChrome), false);
assert.equal(versionApp(), 0);
apuntarApp("un-movil", "3");
assert.equal(suscrito(sinChrome), true);
assert.equal(versionApp(), 3);
apuntarDesactivados(true); // los quita en el perfil
assert.equal(avisosPorApp(), false);
apuntarDesactivados(false);
apuntarApp(null, null); // borra la app: vuelve a mandar Chrome
assert.equal(suscrito(sinChrome), false);
console.log("ok");
