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

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: seguridad }];
  },
};

export default nextConfig;
