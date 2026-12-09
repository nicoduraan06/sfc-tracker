import Link from "next/link";
import Bajas from "@/components/Bajas";
import TarjetaPartido from "@/components/calendario/TarjetaPartido";
import ProximoPartido from "@/components/ProximoPartido";
import Racha from "@/components/Racha";
import Resumen from "@/components/Resumen";
import Saludo from "@/components/Saludo";
import TablaClasificacion from "@/components/TablaClasificacion";
import UltimaHora from "@/components/UltimaHora";
import Seccion from "@/components/ui/Seccion";
import {
  getBajas,
  getCalendario,
  getClasificacion,
  getNoticias,
  getProximoPartido,
  getUltimosResultados,
} from "@/lib/datos";

// La página se regenera como mucho cada 60 segundos
export const revalidate = 60;

// Orden de la portada: lo más inmediato arriba (el partido y la porra), luego
// cómo va el equipo, quién no está, qué se cuenta y, al final, la tabla.
export default async function Home() {
  const [partido, bajas, noticias, resultados, clasificacion, calendario] = await Promise.all([
    getProximoPartido(),
    getBajas(),
    getNoticias(8),
    getUltimosResultados(8),
    getClasificacion(),
    getCalendario(),
  ]);
  // Los siguientes al de la tarjeta grande
  const siguientes = calendario.proximos.filter((p) => p.id !== partido?.id).slice(0, 3);

  const sevilla = clasificacion?.filas.find((f) => f.equipo === "Sevilla FC");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-5">
      <div className="flex flex-col gap-4">
        <Saludo />
        {partido ? (
          <ProximoPartido partido={partido} />
        ) : (
          <div className="tarjeta p-6 text-center text-texto-3">
            No hay partidos próximos.
          </div>
        )}
        {/* La plantilla ya no está en la barra de abajo: se entra desde aquí */}
        <Link
          href="/plantilla"
          className="tarjeta group flex items-center gap-4 p-4 transition-transform active:scale-[0.98]"
        >
          <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ef1b2a] to-sevilla-oscuro text-white shadow-lg shadow-sevilla/30">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden>
              <circle cx="9" cy="8" r="3.5" />
              <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
              <circle cx="17" cy="9" r="2.5" />
              <path d="M17 14.5c2.2 0 3.9 1.4 4.5 4" />
            </svg>
          </span>
          <span className="flex-1">
            <span className="block font-bold">Plantilla</span>
            <span className="block text-sm text-texto-3">Jugadores, dorsales y fichas</span>
          </span>
          <span className="text-xl text-texto-3 transition-transform group-hover:translate-x-1">→</span>
        </Link>
      </div>

      {siguientes.length > 0 && (
        <Seccion titulo="Próximos partidos" enlace={{ href: "/calendario", texto: "Calendario" }}>
          <ul className="flex flex-col gap-2">
            {siguientes.map((p) => (
              <li key={p.id}>
                <TarjetaPartido partido={p} />
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {sevilla && (
        <Seccion titulo="Cómo va el Sevilla">
          <Resumen
            posicion={sevilla.posicion}
            puntos={sevilla.puntos}
            jugados={sevilla.partidos_jugados}
            resultados={resultados}
          />
        </Seccion>
      )}

      {resultados.length > 0 && (
        <Seccion titulo="Últimos partidos">
          <Racha resultados={resultados} />
        </Seccion>
      )}

      <Seccion titulo="Enfermería">
        <Bajas bajas={bajas} />
      </Seccion>

      {noticias.length > 0 && (
        <Seccion titulo="Última hora" enlace={{ href: "/noticias", texto: "Ver todas" }}>
          <UltimaHora noticias={noticias} />
        </Seccion>
      )}

      {clasificacion && (
        <Seccion titulo="Clasificación">
          <TablaClasificacion filas={clasificacion.filas} jornada={clasificacion.jornada} />
        </Seccion>
      )}
    </main>
  );
}
