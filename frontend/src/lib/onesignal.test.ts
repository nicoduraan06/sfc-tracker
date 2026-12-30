// node src/lib/onesignal.test.ts
import assert from "node:assert";
// @ts-expect-error -- node lee el .ts tal cual y necesita la extensión
import { avisosRotos } from "./onesignal.ts";

const e = (permiso: NotificationPermission, suscrito: boolean, quiere: boolean) => avisosRotos({ permiso, suscrito, quiere });
assert.equal(e("granted", true, true), null); // todo bien
assert.equal(e("granted", false, true), "reintentar"); // aceptó, pero el alta no terminó
assert.equal(e("default", false, true), "reintentar"); // aceptó en Chrome y al instalar se perdió el permiso
assert.equal(e("denied", true, true), "bloqueados"); // aceptó y luego quedaron bloqueados
assert.equal(e("default", false, false), null); // nunca los ha pedido aquí (o los tiene en otro aparato)
assert.equal(e("denied", false, false), null); // dijo que no
console.log("ok");
