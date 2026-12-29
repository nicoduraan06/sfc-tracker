import Link from "next/link";
import { notFound } from "next/navigation";
import FotoJugador from "@/components/plantilla/FotoJugador";
import { nombreCorto } from "@/lib/equipos";
import { GRUPOS } from "@/lib/jugadores";
import { getConvocatoria, type Convocado } from "@/lib/listaConvocatoria";
import { supabase } from "@/lib/supabase";

export const revalidate = 120;

export const metadata = { title: "Convocatoria · PÍSALO" };

const formatoDia = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Madrid",
});

function Fila({ c }: { c: Convocado }) {
  const j = c.jugador;
  const contenido = (
    <>
      <FotoJugador nombre={j?.nombre ?? c.nombre} url={j?.foto_url ?? null} tamano={40} />
      <span className="min-w-0 flex-1 truncate font-semibold">{j?.nombre ?? c.nombre}</span>
      {j?.dorsal != null && (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sevilla text-xs font-black text-white">
          {j.dorsal}
        </span>
      )}
    </>
  );
  return (
    <li>
      {j ? (
        <Link href={`/plantilla/${j.id}`} className="flex items-center gap-3 px-4 py-2.5 active:bg-superficie-2">
          {contenido}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-4 py-2.5">{contenido}</div>
      )}
    </li>
  );
}

export default async function ConvocatoriaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: partido } = await supabase
    .from("partidos")
    .select("id, rival, fecha, es_local")
    .eq("id", id)
    .maybeSingle();
  if (!partido) notFound();

  const conv = await getConvocatoria(partido);
  const lista = conv?.lista ?? [];
  const grupos = [
    ...GRUPOS.map((g) => ({ titulo: g.titulo, jugadores: lista.filter((c) => c.jugador?.posicion === g.clave) })),
    // Los que no están en la plantilla del primer equipo
    { titulo: "Canteranos", jugadores: lista.filter((c) => !c.jugador) },
    {
      titulo: "Otros",
      jugadores: lista.filter((c) => c.jugador && !GRUPOS.some((g) => g.clave === c.jugador?.posicion)),
    },
  ].filter((g) => g.jugadores.length > 0);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-6 pb-32">
      <Link href={`/partido/${partido.id}`} className="toque self-start px-1 text-sm font-medium text-acento">
        ← Partido
      </Link>
      <header className="px-1">
        <p className="text-xs font-bold tracking-wide text-acento uppercase">Convocatoria</p>
        <h1 className="text-3xl font-black tracking-tight">
          {partido.es_local ? `Sevilla - ${nombreCorto(partido.rival)}` : `${nombreCorto(partido.rival)} - Sevilla`}
        </h1>
        <p className="text-sm text-texto-3 first-letter:uppercase">
          {formatoDia.format(new Date(partido.fecha))}
          {lista.length > 0 && ` · ${lista.length} convocados`}
        </p>
      </header>

      {!conv ? (
        <div className="tarjeta p-6 text-center text-texto-3">
          Aún no se ha publicado la convocatoria. Suele salir el día antes del partido.
        </div>
      ) : lista.length === 0 ? (
        <div className="tarjeta p-6 text-center text-texto-3">
          Esta vez el club ha publicado la lista solo en imagen. Puedes verla en la noticia oficial.
        </div>
      ) : (
        grupos.map((g) => (
          <section key={g.titulo} className="tarjeta overflow-hidden">
            <p className="etiqueta px-4 pt-4">
              {g.titulo} · {g.jugadores.length}
            </p>
            <ul className="mt-1 divide-y divide-borde-suave">
              {g.jugadores.map((c) => (
                <Fila key={c.jugador?.id ?? c.nombre} c={c} />
              ))}
            </ul>
          </section>
        ))
      )}

      {conv && (
        <a
          href={conv.noticia.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-full bg-sevilla py-3.5 font-bold text-white shadow-lg shadow-sevilla/30 transition-transform active:scale-[0.98]"
        >
          📰 Ver noticia
          {conv.noticia.fuente && <span className="font-medium text-white/75">· {conv.noticia.fuente}</span>}
        </a>
      )}
      {lista.length > 0 && (
        <p className="px-2 text-center text-xs text-texto-4">
          {conv?.noticia.fuente?.includes("oficial") ? "Lista oficial del Sevilla FC." : "Lista sacada de la noticia."} Los nombres que no están en la plantilla del primer equipo
          aparecen como canteranos.
        </p>
      )}
    </main>
  );
}
