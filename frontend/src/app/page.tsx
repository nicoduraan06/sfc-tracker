import Link from "next/link";
import Bajas from "@/components/Bajas";
import ProximoPartido from "@/components/ProximoPartido";
import Racha from "@/components/Racha";
import TablaClasificacion from "@/components/TablaClasificacion";
import {
  getBajas,
  getClasificacion,
  getNoticias,
  getProximoPartido,
  getUltimosResultados,
  type Noticia,
} from "@/lib/datos";

// La página se regenera como mucho cada 60 segundos
export const revalidate = 60;

const formato = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

function UltimaHora({ noticias }: { noticias: Noticia[] }) {
  if (noticias.length === 0) return null;

  return (
    <section className="w-full max-w-2xl rounded-2xl border border-white/10 bg-neutral-900 p-6 shadow-xl">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-red-500">
          Última hora
        </h2>
        <Link href="/noticias" className="text-xs text-red-400 hover:underline">
          Ver todas →
        </Link>
      </div>
      <ul className="mt-4 divide-y divide-white/5 text-sm">
        {noticias.map((n) => (
          <li key={n.id} className="py-2">
            <a
              href={n.url ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium transition-colors hover:text-red-400"
            >
              {n.titulo}
            </a>
            <p className="mt-0.5 text-xs text-neutral-500">
              {n.fuente} · {formato.format(new Date(n.fecha))}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function Home() {
  const [partido, bajas, noticias, resultados, clasificacion] = await Promise.all([
    getProximoPartido(),
    getBajas(),
    getNoticias(3),
    getUltimosResultados(),
    getClasificacion(),
  ]);

  return (
    <main className="flex flex-col items-center gap-6 px-4 py-8">
      {partido ? (
        <ProximoPartido partido={partido} />
      ) : (
        <p className="text-neutral-400">No hay partidos próximos.</p>
      )}

      <Bajas bajas={bajas} />

      <UltimaHora noticias={noticias} />

      <Racha resultados={resultados} />

      {clasificacion && (
        <TablaClasificacion
          filas={clasificacion.filas}
          jornada={clasificacion.jornada}
        />
      )}
    </main>
  );
}