import NoticiasLista from "@/components/NoticiasLista";
import { getNoticias } from "@/lib/datos";

export const revalidate = 300;

export const metadata = { title: "Noticias · PÍSALO" };

export default async function NoticiasPage() {
  // Último mes de noticias; los filtros y la búsqueda se hacen ya en el móvil,
  // al instante y sin volver a cargar
  const noticias = await getNoticias(400);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 pt-6">
      <div className="px-1">
        <h1 className="text-3xl font-black tracking-tight">Noticias</h1>
        <p className="mt-1 text-sm text-texto-3">
          Lo último del Sevilla en {new Set(noticias.map((n) => n.fuente)).size} medios. Los
          rumores son información de prensa sin confirmar.
        </p>
      </div>
      <NoticiasLista noticias={noticias} />
    </main>
  );
}
