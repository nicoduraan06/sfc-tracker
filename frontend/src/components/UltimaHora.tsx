import type { Noticia } from "@/lib/datos";
import { esCaraJugador, estiloTipo } from "@/lib/noticias";

const formato = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

// Carrusel de las últimas noticias en la portada
export default function UltimaHora({ noticias }: { noticias: Noticia[] }) {
  if (noticias.length === 0) return null;

  return (
    <ul className="carrusel -mx-4 gap-3 px-4 pb-2 [scroll-padding-inline:1rem]">
      {noticias.map((n) => {
        const estilo = estiloTipo(n.tipo);
        return (
          <li key={n.id} className="w-[78%] max-w-80">
            <a
              href={n.url ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="tarjeta flex h-full flex-col overflow-hidden transition-transform active:scale-[0.98]"
            >
              <div className={`relative h-28 bg-gradient-to-br ${estilo.fondo}`}>
                {n.imagen && esCaraJugador(n.imagen) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={n.imagen}
                    alt=""
                    loading="lazy"
                    className="absolute bottom-0 left-1/2 h-[92%] w-auto -translate-x-1/2 object-contain drop-shadow-xl"
                  />
                ) : n.imagen ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={n.imagen}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 size-full object-cover"
                  />
                ) : (
                  <span aria-hidden className="absolute right-3 top-3 text-3xl drop-shadow">
                    {estilo.icono}
                  </span>
                )}
                <span className="absolute bottom-2 left-3 rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur">
                  {estilo.texto}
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
