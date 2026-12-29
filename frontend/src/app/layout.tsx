import type { Metadata, Viewport } from "next";
import { Caveat, Geist, Geist_Mono } from "next/font/google";
import InstalarApp from "@/components/InstalarApp";
import AvisosSinAlta from "@/components/AvisosSinAlta";
import Bienvenida from "@/components/tutorial/Bienvenida";
import Pretemporada from "@/components/tutorial/Pretemporada";
import Tutorial from "@/components/tutorial/Tutorial";
import CartelLogro from "@/components/logros/CartelLogro";
import Navegacion from "@/components/Navegacion";
import OneSignalInit from "@/components/OneSignalInit";
import Proveedores from "@/components/Proveedores";
import { GUION_INSTALAR } from "@/lib/instalar";
import { GUION_LIGERO } from "@/lib/ligero";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
// Letra a mano, de tiza, para la pizarra del tutorial
// (y la mono, de los códigos): se bajan solo donde se usan
const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], preload: false });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

const DESCRIPCION = "La app sevillista: la porra con tus amigos, el partido en directo, cartas y toda la actualidad del Sevilla FC.";

export const metadata: Metadata = {
  title: "PÍSALO",
  metadataBase: new URL("https://sfc-tracker.vercel.app"),
  description: DESCRIPCION,
  // La vista previa al mandar un enlace (p. ej. la invitación a una liga por WhatsApp)
  openGraph: {
    title: "PÍSALO",
    description: DESCRIPCION,
    siteName: "PÍSALO",
    locale: "es_ES",
    type: "website",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512 }],
  },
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
  // Como una app: sin zoom con dos dedos ni al tocar un campo de texto
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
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
    <html lang="es" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${caveat.variable} min-h-screen bg-fondo pb-28 text-texto antialiased`}
      >
        <script dangerouslySetInnerHTML={{ __html: GUION_LIGERO + ";" + GUION_INSTALAR }} />
        <Proveedores>
          <Navegacion />
          <InstalarApp />
          <Bienvenida />
          <Tutorial />
          <Pretemporada />
          <AvisosSinAlta />
          <CartelLogro />
          {children}
        </Proveedores>
        <OneSignalInit />
      </body>
    </html>
  );
}