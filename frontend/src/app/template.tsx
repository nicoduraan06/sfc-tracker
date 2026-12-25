"use client";

import { usePathname } from "next/navigation";

// Next vuelve a montar este componente en cada cambio de página: así cada
// página entra con una transición suave. Va en CSS para que se vea en cuanto
// llega, sin esperar a que arranque el JavaScript. La sala del gachapón, a
// pantalla completa, entra directamente (el desplazamiento la descolocaría).
export default function Template({ children }: { children: React.ReactNode }) {
  const enSala = usePathname().startsWith("/gachapon");
  return <div className={enSala ? undefined : "entrar-pagina"}>{children}</div>;
}
