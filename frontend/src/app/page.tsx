import AlDia from "@/components/AlDia";
import Creditos from "@/components/Creditos";
import AccesoResumen from "@/components/AccesoResumen";
import Bajas from "@/components/Bajas";
import { AccesoMvp } from "@/components/partido/VotacionMvp";
import TarjetaPartido from "@/components/calendario/TarjetaPartido";
import TarjetaCompeticion from "@/components/cuadro/TarjetaCompeticion";
import ProximoPartido from "@/components/ProximoPartido";
import Racha from "@/components/Racha";
import Resumen from "@/components/Resumen";
import AccesoInicio from "@/components/AccesoInicio";
import Saludo from "@/components/Saludo";
import TablaClasificacion from "@/components/TablaClasificacion";
import UltimaHora from "@/components/UltimaHora";
import Seccion from "@/components/ui/Seccion";
import {
  getBajas,
  getCalendario,
  getClasificacion,
  getCuadros,
  getNoticias,
  getProximoPartido,
  getUltimosResultados,
} from "@/lib/datos";

// La página se regenera como mucho cada 60 segundos
export const revalidate = 60;

// Orden de la portada: lo más inmediato arriba (el partido y la porra), luego
// cómo va el equipo, quién no está, qué se cuenta y, al final, la tabla.
export default async function Home() {
  // La hora a la que el servidor hace la página, no el móvil
  // eslint-disable-next-line react-hooks/purity
  const hecha = Date.now();
  const [partido, bajas, noticias, resultados, clasificacion, calendario, cuadros] = await Promise.all([
    getProximoPartido(),
    getBajas(),
    getNoticias(8),
    getUltimosResultados(8),
    getClasificacion(),
    getCalendario(),
    getCuadros(),
  ]);
  // Competiciones de eliminatorias en las que sigue vivo el Sevilla
  const vivas = cuadros.filter((c) => ["vivo", "sorteo", "liga", "campeon"].includes(c.datos.sevilla.estado));
  // Los siguientes al de la tarjeta grande
  const siguientes = calendario.proximos.filter((p) => p.id !== partido?.id).slice(0, 3);

  const sevilla = clasificacion?.filas.find((f) => f.equipo === "Sevilla FC");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-5">
      <AlDia hecha={hecha} />
      <div className="flex flex-col gap-4">
        <Saludo />
        <AccesoInicio />
        <AccesoResumen />
        {partido ? (
          <div data-tutorial="partido">
            <ProximoPartido partido={partido} />
          </div>
        ) : (
          <div className="tarjeta p-6 text-center text-texto-3">
            No hay partidos próximos.
          </div>
        )}
        {/* Votación del partido que se acaba o del último */}
        <AccesoMvp
          partidos={[partido, resultados[0]].flatMap((p) => (p ? [{ id: p.id, fecha: p.fecha }] : []))}
        />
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

      {vivas.length > 0 && (
        <Seccion titulo="Eliminatorias">
          <div data-tutorial="eliminatorias" className="flex flex-col gap-3">
            {vivas.map((c) => (
              <TarjetaCompeticion key={c.slug} cuadro={c} />
            ))}
          </div>
        </Seccion>
      )}

      {sevilla && (
        <div data-tutorial="sevilla">
        <Seccion titulo="Cómo va el Sevilla">
          <Resumen
            posicion={sevilla.posicion}
            puntos={sevilla.puntos}
            jugados={sevilla.partidos_jugados}
            resultados={resultados}
          />
        </Seccion>
        </div>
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
          <div data-tutorial="clasificacion">
          <TablaClasificacion filas={clasificacion.filas} jornada={clasificacion.jornada} />
          </div>
        </Seccion>
      )}

      <Creditos />
    </main>
  );
}
