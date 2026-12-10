import { redirect } from "next/navigation";

// La antigua pantalla de bienvenida: ahora la bienvenida (avisos y tutorial)
// sale sola al entrar. Los enlaces viejos llevan a donde iban.
export default async function BienvenidaPage({
  searchParams,
}: {
  searchParams: Promise<{ siguiente?: string }>;
}) {
  const { siguiente } = await searchParams;
  redirect(siguiente?.startsWith("/") && !siguiente.startsWith("//") ? siguiente : "/");
}
