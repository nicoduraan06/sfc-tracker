// node src/lib/fotoNoticia.test.ts
import assert from "node:assert/strict";
// @ts-expect-error -- node lee el .ts tal cual y necesita la extensión
import { fotoNoticia as f } from "./fotoNoticia.ts";

const wp = "https://www.vamosmisevillafc.com/wp-content/uploads/2026/12/20260930_140809_0000";
assert.equal(f(`${wp}-1024x512.png`, false), `${wp}-300x150.png`);
assert.equal(f(`${wp}-1024x512.png`, true), `/_next/image?url=${encodeURIComponent(`${wp}-1024x512.png`)}&w=828&q=75`);
const javi = "https://javisfc.com/wp-content/uploads/2026/12/miguel-sierra";
assert.equal(f(`${javi}-1024x576.webp`, true), `${javi}-768x432.webp`);
assert.equal(f(`${wp}-1024x576.webp`, false), `${wp}-300x169.webp`);
assert.equal(f(`${wp}.webp`, false), `${wp}.webp`);

const ed = "https://images.estadiodeportivo.com/imagenes/editorial/f224d6";
assert.equal(f(`${ed}_1280x720.jpeg`, true), `${ed}_800x450.jpeg`);

const bl = "https://blogger.googleusercontent.com/img/b/R29v/AVvXs";
assert.equal(f(`${bl}/s72-c/image.png`, false), `${bl}/w400/image.png`);
assert.equal(f(`${bl}/s72-w640-h426-c/1000148695.jpg`, true), `${bl}/w800/1000148695.jpg`);

const marca = "https://objetos.estaticos-marca.com/assets/multimedia/imagenes/2026/12/29/17985677859459.jpg";
assert.equal(f(marca, false), `/_next/image?url=${encodeURIComponent(marca)}&w=384&q=75`);
const mundo = "https://imagenes2.mundodeportivo.com/files/og_thumbnail/uploads/2026/09/08/6aa0173f72265.jpeg";
assert.equal(f(mundo, false), mundo);
console.log("fotoNoticia: OK");
