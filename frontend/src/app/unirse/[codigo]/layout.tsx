import type { Metadata } from "next";

// Lo que enseña WhatsApp al mandar la invitación
const title = "Te invitan a una liga en PÍSALO";
const description = "Entra en la liga y compite en la porra del Sevilla con tus amigos.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, images: ["/icons/icon-512.png"] },
};

export default function InvitacionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
