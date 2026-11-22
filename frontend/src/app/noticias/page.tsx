import NoticiasLista from "@/components/NoticiasLista";
import { getNoticias } from "@/lib/datos";

export const revalidate = 60;

export const metadata = { title: "Noticias · SFC Tracker" };

export default async function NoticiasPage() {
  const noticias = await getNoticias(80);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">
          Noticias <span className="text-red-500">del Sevilla</span>
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          Titulares de varios medios, con enlace a la noticia original. Los
          rumores son información de prensa sin confirmar.
        </p>
      </div>
      <NoticiasLista noticias={noticias} />
    </main>
  );
}