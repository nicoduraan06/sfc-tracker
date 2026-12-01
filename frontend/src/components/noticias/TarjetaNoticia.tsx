import type { Noticia } from "@/lib/datos";
import { esCaraJugador, estiloTipo, haceCuanto } from "@/lib/noticias";

// Portada de la noticia: la foto del medio o, si no tiene, un degradado con el
// icono de su categoría
function Portada({ n, className }: { n: Noticia; className: string }) {
  const estilo = estiloTipo(n.tipo);
  if (n.imagen && esCaraJugador(n.imagen)) {
    return (
      <div
        aria-hidden
        className={`relative flex items-end justify-center overflow-hidden bg-gradient-to-br ${estilo.fondo} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={n.imagen}
          alt=""
          loading="lazy"
          className="h-[88%] w-auto object-contain object-bottom drop-shadow-xl"
        />
      </div>
    );
  }
  if (n.imagen) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={n.imagen}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`bg-superficie-2 object-cover ${className}`}
      />
    );
  }
  return (
    <div
      aria-hidden
      className={`flex items-center justify-center bg-gradient-to-br ${estilo.fondo} ${className}`}
    >
      <span className="text-3xl drop-shadow">{estilo.icono}</span>
    </div>
  );
}

function Etiqueta({ tipo }: { tipo: string }) {
  const e = estiloTipo(tipo);
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${e.etiqueta}`}>
      {e.texto}
    </span>
  );
}

const enlace = (n: Noticia) => ({
  href: n.url ?? "#",
  target: "_blank",
  rel: "noopener noreferrer",
});

// La más reciente, en grande
export function NoticiaDestacada({ n, ahora }: { n: Noticia; ahora: number | null }) {
  return (
    <a
      {...enlace(n)}
      className="tarjeta group block overflow-hidden transition-transform active:scale-[0.98]"
    >
      <div className="relative">
        <Portada n={n} className="aspect-[16/9] w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <span className="rounded-full bg-sevilla px-2.5 py-1 text-[10px] font-black uppercase tracking-wider">
            Lo último
          </span>
          <p className="mt-2 line-clamp-3 text-xl font-black leading-tight">{n.titulo}</p>
        </div>
      </div>
      <div className="p-4">
        {n.resumen && <p className="line-clamp-3 text-sm text-texto-2">{n.resumen}</p>}
        <div className="mt-3 flex items-center gap-2 text-xs text-texto-4">
          <Etiqueta tipo={n.tipo} />
          <span className="truncate">
            {n.fuente} · {haceCuanto(n.fecha, ahora)}
          </span>
        </div>
      </div>
    </a>
  );
}

// Fila normal de la lista: texto a la izquierda y portada pequeña a la derecha
export function NoticiaFila({ n, ahora }: { n: Noticia; ahora: number | null }) {
  return (
    <a
      {...enlace(n)}
      className="flex gap-3 p-4 transition-colors active:bg-superficie-2"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Etiqueta tipo={n.tipo} />
          <span className="truncate text-[11px] text-texto-4">{haceCuanto(n.fecha, ahora)}</span>
        </div>
        <p className="mt-1.5 line-clamp-3 font-semibold leading-snug">{n.titulo}</p>
        {n.resumen && (
          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-texto-3">{n.resumen}</p>
        )}
        <p className="mt-1.5 truncate text-xs font-medium text-texto-4">{n.fuente}</p>
      </div>
      <Portada n={n} className="size-20 shrink-0 rounded-2xl" />
    </a>
  );
}
