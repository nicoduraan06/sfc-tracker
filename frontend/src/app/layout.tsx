import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import InstalarApp from "@/components/InstalarApp";
import Navegacion from "@/components/Navegacion";
import OneSignalInit from "@/components/OneSignalInit";
import Proveedores from "@/components/Proveedores";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PÍSALO",
  description: "Dashboard visual del Sevilla FC",
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: {
    capable: true,
    title: "PÍSALO",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  // Ocupar toda la pantalla en móviles con muesca (la app respeta las zonas seguras)
  viewportFit: "cover",
  // Color de la barra del navegador en el móvil, a juego con cada tema
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" data-scroll-behavior="smooth">
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen bg-fondo pb-28 text-texto antialiased`}
      >
        <Proveedores>
          <Navegacion />
          <InstalarApp />
          {children}
        </Proveedores>
        <OneSignalInit />
      </body>
    </html>
  );
}