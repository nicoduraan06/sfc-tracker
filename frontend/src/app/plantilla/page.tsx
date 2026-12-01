import Link from "next/link";
import Campo from "@/components/plantilla/Campo";
import FotoJugador from "@/components/plantilla/FotoJugador";
import Insignias from "@/components/plantilla/Insignias";
import Seccion from "@/components/ui/Seccion";
import { getPlantilla, type JugadorPlantilla } from "@/lib/datos";
import { apercibido, apellido, formatoValor, GRUPOS, posicionEs } from "@/lib/jugadores";

export const revalidate = 300;

export const metadata = { title: "Plantilla · PÍSALO" };

const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" });

function Destacado({
  titulo,
  j,
  valor,
}: {
  titulo: string;
  j: JugadorPlantilla | undefined;
  valor: string;
}) {
  if (!j) return null;
  return (
    <Link
      href={`/plantilla/${j.id}`}
      className="tarjeta flex items-center gap-3 p-3 transition-transform active:scale-[0.97]"
    >
      <FotoJugador nombre={j.nombre} url={j.foto_url} tamano={44} />
      <div className="min-w-0">
        <p className="etiqueta !text-[9px]">{titulo}</p>
        <p className="truncate text-sm font-bold">{apellido(j.nombre)}</p>
        <p className="text-sm font-black text-acento">{valor}</p>
      </div>
    </Link>
  );
}

function Fila({ j }: { j: JugadorPlantilla }) {
  return (
    <li>
      <Link
        href={`/plantilla/${j.id}`}
        className="flex items-center gap-3 px-4 py-3 transition-colors active:bg-superficie-2"
      >
        <span className="relative">
          <FotoJugador nombre={j.nombre} url={j.foto_url} tamano={46} />
          <Insignias j={j} className="absolute -bottom-0.5 -right-1" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {j.nombre}
            {j.capitan && <span className="ml-1.5 rounded bg-amber-400 px-1 text-[10px] font-black text-black">C</span>}
          </p>
          <p className="truncate text-xs text-texto-3">
            {j.dorsal !== null && `${j.dorsal} · `}
            {posicionEs(j.posicion_detalle)}
          </p>
        </div>
        <div className="flex gap-3 text-center text-xs">
          <div>
            <p className="text-base font-black tabular-nums">{j.goles}</p>
            <p className="text-[9px] uppercase text-texto-4">Gol</p>
          </div>
          <div>
            <p className="text-base font-black tabular-nums">{j.asistencias}</p>
            <p className="text-[9px] uppercase text-texto-4">Asist</p>
          </div>
        </div>
        <span aria-hidden className="text-xl text-texto-4">›</span>
      </Link>
    </li>
  );
}

export default async function PlantillaPage() {
  const plantilla = await getPlantilla();

  const mejor = (campo: keyof JugadorPlantilla) =>
    [...plantilla].sort((a, b) => Number(b[campo] ?? 0) - Number(a[campo] ?? 0))[0];
  const goleador = mejor("goles");
  const asistente = mejor("asistencias");
  const minutos = mejor("minutos");
  const valioso = mejor("valor_mercado");

  const valorTotal = plantilla.reduce((t, j) => t + (j.valor_mercado ?? 0), 0);
  const bajas = plantilla.filter((j) => j.baja);
  const apercibidos = plantilla.filter((j) => !j.baja && apercibido(j));

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-6">
      <div className="px-1">
        <h1 className="text-3xl font-black tracking-tight">Plantilla</h1>
        <p className="mt-1 text-sm text-texto-3">
          {plantilla.length} jugadores · Temporada 2026/27
          {valorTotal > 0 && ` · ${formatoValor(valorTotal)}`}
        </p>
      </div>

      {plantilla.length === 0 ? (
        <p className="tarjeta p-6 text-center text-texto-3">Todavía no hay jugadores.</p>
      ) : (
        <>
          <section>
            <Campo plantilla={plantilla} />
          </section>

          <Seccion titulo="Destacados">
            <div className="grid grid-cols-2 gap-3">
              <Destacado titulo="Goleador" j={goleador} valor={`${goleador?.goles ?? 0} goles`} />
              <Destacado titulo="Asistente" j={asistente} valor={`${asistente?.asistencias ?? 0} asist.`} />
              <Destacado titulo="Más minutos" j={minutos} valor={`${minutos?.minutos ?? 0}'`} />
              <Destacado titulo="Más valioso" j={valioso} valor={formatoValor(valioso?.valor_mercado)} />
            </div>
          </Seccion>

          {(bajas.length > 0 || apercibidos.length > 0) && (
            <Seccion titulo="Bajas y avisos">
              <ul className="tarjeta divide-y divide-borde-suave overflow-hidden">
                {[...bajas, ...apercibidos].map((j) => (
                  <li key={j.id}>
                    <Link href={`/plantilla/${j.id}`} className="flex items-center gap-3 p-4 active:bg-superficie-2">
                      <span className="relative">
                        <FotoJugador nombre={j.nombre} url={j.foto_url} tamano={44} />
                        <Insignias j={j} className="absolute -bottom-0.5 -right-1" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{j.nombre}</p>
                        <p className="truncate text-sm text-texto-3">
                          {j.baja?.motivo ?? `Apercibido · ${j.amarillas_liga} amarillas en LaLiga`}
                        </p>
                      </div>
                      {j.baja && (
                        <span className="shrink-0 rounded-full bg-superficie-2 px-2.5 py-1 text-xs font-medium text-texto-2">
                          {j.baja.vuelta ? `Vuelve ${formatoFecha.format(new Date(j.baja.vuelta))}` : "Sin fecha"}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </Seccion>
          )}

          <Seccion titulo="Toda la plantilla">
            <div className="flex flex-col gap-4">
              {GRUPOS.map((g) => {
                const jugadores = plantilla
                  .filter((j) => j.posicion === g.clave)
                  .sort((a, b) => (a.dorsal ?? 99) - (b.dorsal ?? 99));
                if (jugadores.length === 0) return null;
                return (
                  <div key={g.clave} className="tarjeta overflow-hidden">
                    <p className="etiqueta px-4 pt-4">
                      {g.titulo} · {jugadores.length}
                    </p>
                    <ul className="mt-1 divide-y divide-borde-suave">
                      {jugadores.map((j) => (
                        <Fila key={j.id} j={j} />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </Seccion>
        </>
      )}
    </main>
  );
}
