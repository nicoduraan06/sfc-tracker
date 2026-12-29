// node src/lib/contrasena.test.ts
import assert from "node:assert/strict";
// @ts-expect-error -- node lee el .ts tal cual y necesita la extensión
import { errorAlCambiar, errorAlPedir, tokenDelEnlace } from "./contrasena.ts";

const t = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8";
assert.equal(tokenDelEnlace(`#token=${t}`), t);
assert.equal(tokenDelEnlace(`#token=pkce_${t}`), `pkce_${t}`);
assert.equal(tokenDelEnlace(""), null);
assert.equal(tokenDelEnlace("#token="), null);
assert.equal(tokenDelEnlace("#token={{ .TokenHash }}"), null);
assert.match(errorAlPedir("For security purposes, you can only request this after 42 seconds."), /Espera un minuto/);
assert.match(errorAlPedir("Error sending recovery email"), /No se ha podido enviar/);
assert.match(errorAlCambiar("New password should be different from the old password."), /ya era tu/);
console.log("OK");
