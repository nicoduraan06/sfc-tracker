import type { Noticia } from "@/lib/datos";

// Cada tipo de noticia tiene su color y su icono, para distinguirlas de un
// vistazo sin necesidad de foto.
export const ESTILO_NOTICIA: Record<
  Noticia["tipo"],
  { texto: string; fondo: string; icono: string }
> = {
  fichaje: { texto: "Fichaje", fondo: "from-emerald-500 to-emerald-700", icono: "✍️" },
  rumor: { texto: "Rumor", fondo: "from-amber-400 to-orange-600", icono: "👀" },
  lesion: { texto: "Lesión", fondo: "from-rose-500 to-red-700", icono: "🩹" },
  general: { texto: "Actualidad", fondo: "from-zinc-600 to-zinc-800", icono: "📰" },
};

const formato = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

export default function UltimaHora({ noticias }: { noticias: Noticia[] }) {
  if (noticias.length === 0) return null;

  return (
    <ul className="carrusel -mx-4 gap-3 px-4 pb-2 [scroll-padding-inline:1rem]">
      {noticias.map((n) => {
        const estilo = ESTILO_NOTICIA[n.tipo] ?? ESTILO_NOTICIA.general;
        return (
          <li key={n.id} className="w-[78%] max-w-80">
            <a
              href={n.url ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="tarjeta flex h-full flex-col overflow-hidden transition-transform active:scale-[0.98]"
            >
              <div
                className={`relative flex h-20 items-end justify-between bg-gradient-to-br p-3 text-white ${estilo.fondo}`}
              >
                <span className="rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide backdrop-blur">
                  {estilo.texto}
                </span>
                <span aria-hidden className="text-3xl drop-shadow">
                  {estilo.icono}
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <p className="line-clamp-3 font-semibold leading-snug">{n.titulo}</p>
                <p className="text-xs text-texto-4">
                  {n.fuente} · {formato.format(new Date(n.fecha))}
                </p>
              </div>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
