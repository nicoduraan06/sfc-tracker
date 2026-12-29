import type { NextConfig } from "next";

// Cabeceras de seguridad para todas las páginas
const seguridad = [
  // Nadie puede meter PÍSALO dentro de su web (evita que engañen con clics encima)
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  // El navegador no adivina el tipo de los archivos
  { key: "X-Content-Type-Options", value: "nosniff" },
  // A las webs de fuera solo se les dice el dominio, no la página exacta
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Siempre por HTTPS
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Permisos que la app no usa, cerrados
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

// El trabajador del OCR se arranca por ruta (no se ve al empaquetar): sus
// archivos y dependencias se incluyen a mano
const OCR = [
  "tesseract.js",
  "tesseract.js-core",
  "wasm-feature-detect",
  "regenerator-runtime",
  "is-url",
  "bmp-js",
  "zlibjs",
  "node-fetch",
  "idb-keyval",
].map((p) => `./node_modules/${p}/**/*`);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Que `next dev` no escriba su AGENTS.md en el repo
  agentRules: false,
  // El OCR del once (onceImagen.ts) carga su motor y su trabajador desde
  // node_modules: sin empaquetar, y con sus archivos incluidos en la función
  serverExternalPackages: ["tesseract.js", "tesseract.js-core"],
  outputFileTracingIncludes: {
    "/api/avisos-directo": OCR,
  },
  // Fotos de los medios que solo las dan a tamaño grande (lib/fotoNoticia.ts)
  images: {
    minimumCacheTTL: 2678400, // un mes: la foto de una noticia no cambia
    remotePatterns: [
      { protocol: "https", hostname: "objetos.estaticos-marca.com", pathname: "/assets/**" },
      { protocol: "https", hostname: "d3ikwi7vygxzy7.cloudfront.net", pathname: "/articulos/**" },
      { protocol: "https", hostname: "www.vamosmisevillafc.com", pathname: "/wp-content/uploads/**" },
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: seguridad }];
  },
};

export default nextConfig;
