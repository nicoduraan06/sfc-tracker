import Link from "next/link";
import { notFound } from "next/navigation";
import FotoJugador from "@/components/plantilla/FotoJugador";
import GraficaValor from "@/components/plantilla/GraficaValor";
import Aparecer from "@/components/ui/Aparecer";
import { getJugador } from "@/lib/datos";
import {
  apercibido,
  banderaUrl,
  edad,
  escudoClubTm,
  etiquetaVuelta,
  formatoValor,
  lugarEs,
  paisEs,
  PIE,
  posicionEs,
} from "@/lib/jugadores";

export const revalidate = 300;
// Sin fichas hechas de antemano: cada una se genera en su primera visita y se guarda
export const generateStaticParams = () => [];

const formatoFecha = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" });
const formatoMes = new Intl.DateTimeFormat("es-ES", { month: "short", year: "numeric" });

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const j = await getJugador((await params).id);
  return { title: j ? `${j.nombre} · PÍSALO` : "Jugador · PÍSALO" };
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  if (valor === null || valor === undefined || valor === "") return null;
  return (
    <div className="rounded-2xl bg-superficie-2 p-3">
      <p className="etiqueta !text-[10px]">{etiqueta}</p>
      <p className="mt-1 text-sm font-bold">{valor}</p>
    </div>
  );
}

function Cifra({ valor, etiqueta }: { valor: number | string; etiqueta: string }) {
  return (
    <div className="text-center">
      <p className="text-2xl font-black tabular-nums">{valor}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-texto-4">{etiqueta}</p>
    </div>
  );
}

function costeTexto(coste: number | null, tipo: string | null) {
  if (tipo === "loan") return "Cedido";
  if (tipo === "endOfLoan" || tipo === "end_of_loan") return "Fin de cesión";
  if (!coste) return tipo === "free" || tipo === "freeTransfer" ? "Libre" : "";
  return formatoValor(coste);
}

export default async function JugadorPage({ params }: { params: Promise<{ id: string }> }) {
  const j = await getJugador((await params).id);
  if (!j) notFound();

  const anos = edad(j.fecha_nacimiento);
  const historial = j.valor_historial ?? [];
  const trayectoria = j.trayectoria ?? [];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-6">
      <Link href="/plantilla" className="toque self-start px-1 text-sm font-medium text-acento">
        ← Plantilla
      </Link>

      {/* Cabecera */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-6 text-white shadow-2xl shadow-sevilla/30">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-4 -top-10 text-[11rem] font-black leading-none text-white/10 tabular-nums"
        >
          {j.dorsal ?? ""}
        </span>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)" }}
        />
        <div className="relative flex items-end gap-4">
          <FotoJugador
            nombre={j.nombre}
            url={j.foto_url}
            tamano={104}
            className="ring-4 ring-white/80 shadow-2xl"
          />
          <div className="min-w-0 pb-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
              {j.dorsal !== null && `#${j.dorsal} · `}
              {posicionEs(j.posicion_detalle)}
            </p>
            <h1 className="text-3xl font-black leading-tight tracking-tight">{j.nombre}</h1>
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-white/90">
              {(j.nacionalidades ?? []).map((n) => (
                <span key={n} className="flex items-center gap-1.5">
                  {banderaUrl(n) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={banderaUrl(n)!} alt="" className="h-3 w-[18px] rounded-[2px] object-cover" />
                  )}
                  {paisEs(n)}
                </span>
              ))}
            </p>
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap gap-2">
          {j.capitan && (
            <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-black">Capitán</span>
          )}
          {j.baja && (
            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-sevilla">
              {j.baja.tipo === "lesion" ? "🩹 " : "🟥 "}
              {j.baja.motivo}
            </span>
          )}
          {j.baja && (j.baja.tipo === "lesion" || j.baja.vuelta) && (
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
              {etiquetaVuelta(j.baja).texto}
            </span>
          )}
          {!j.baja && apercibido(j) && (
            <span className="rounded-full bg-yellow-300 px-3 py-1 text-xs font-bold text-black">
              🟨 Apercibido ({j.amarillas_liga} amarillas)
            </span>
          )}
        </div>
      </section>

      {/* Valor de mercado */}
      <Aparecer>
        <section className="tarjeta p-5">
          <p className="etiqueta">Valor de mercado</p>
          <p className="mt-1 text-4xl font-black tracking-tight">{formatoValor(j.valor_mercado)}</p>
          <div className="mt-3">
            <GraficaValor historial={historial} />
          </div>
        </section>
      </Aparecer>

      {/* Datos personales */}
      <Aparecer>
        <section className="tarjeta p-5">
          <p className="etiqueta">Ficha</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Dato etiqueta="Edad" valor={anos !== null ? `${anos} años` : null} />
            <Dato etiqueta="Altura" valor={j.altura ? `${(j.altura / 100).toFixed(2).replace(".", ",")} m` : null} />
            <Dato etiqueta="Pie" valor={j.pie ? (PIE[j.pie] ?? j.pie) : null} />
            <Dato
              etiqueta="Contrato hasta"
              valor={j.contrato_hasta ? formatoMes.format(new Date(j.contrato_hasta)) : null}
            />
            <Dato
              etiqueta="En el Sevilla desde"
              valor={j.llegada ? formatoMes.format(new Date(j.llegada)) : null}
            />
            <Dato etiqueta="Llegó del" valor={j.procedencia} />
            <Dato
              etiqueta="Nacimiento"
              valor={
                j.fecha_nacimiento
                  ? `${formatoFecha.format(new Date(j.fecha_nacimiento))}${j.lugar_nacimiento ? ` · ${lugarEs(j.lugar_nacimiento)}` : ""}`
                  : null
              }
            />
            <Dato
              etiqueta="Otras posiciones"
              valor={(j.posiciones_secundarias ?? []).map(posicionEs).join(", ")}
            />
          </div>
          {j.nombre_completo && j.nombre_completo !== j.nombre && (
            <p className="mt-3 text-xs text-texto-4">Nombre completo: {j.nombre_completo}</p>
          )}
        </section>
      </Aparecer>

      {/* Temporada */}
      <Aparecer>
        <section className="tarjeta p-5">
          <p className="etiqueta">Temporada 2026/27</p>
          <div className="mt-4 grid grid-cols-3 gap-y-4">
            <Cifra valor={j.partidos} etiqueta="Partidos" />
            <Cifra valor={j.goles} etiqueta="Goles" />
            <Cifra valor={j.asistencias} etiqueta="Asistencias" />
            <Cifra valor={`${j.minutos}'`} etiqueta="Minutos" />
            <Cifra valor={j.amarillas} etiqueta="Amarillas" />
            <Cifra valor={j.rojas} etiqueta="Rojas" />
          </div>

          {j.porCompeticion.length > 0 && (
            <div className="mt-5 overflow-hidden rounded-2xl bg-superficie-2">
              <div className="grid grid-cols-[1fr_repeat(5,1.8rem)] gap-1 px-3 py-2 text-[10px] font-semibold uppercase text-texto-4">
                <span>Competición</span>
                <span className="text-center">PJ</span>
                <span className="text-center">Min</span>
                <span className="text-center">G</span>
                <span className="text-center">A</span>
                <span className="text-center">🟨</span>
              </div>
              {j.porCompeticion.map((c) => (
                <div
                  key={c.competicion}
                  className="grid grid-cols-[1fr_repeat(5,1.8rem)] gap-1 border-t border-borde-suave px-3 py-2.5 text-sm tabular-nums"
                >
                  <span className="truncate font-semibold">{c.competicion}</span>
                  <span className="text-center">{c.partidos}</span>
                  <span className="text-center text-texto-3">{c.minutos}</span>
                  <span className="text-center font-bold">{c.goles}</span>
                  <span className="text-center font-bold">{c.asistencias}</span>
                  <span className="text-center">{c.amarillas}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </Aparecer>

      {/* Trayectoria */}
      {trayectoria.length > 0 && (
        <Aparecer>
          <section className="tarjeta p-5">
            <p className="etiqueta">Trayectoria</p>
            <ol className="relative mt-4 ml-5 border-l-2 border-borde">
              {trayectoria.map((t, i) => (
                <li key={i} className="relative mb-5 pl-6 last:mb-0">
                  <span className="absolute -left-[19px] top-0 flex size-9 items-center justify-center rounded-full bg-white shadow ring-1 ring-black/5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={escudoClubTm(t.hacia.id)} alt="" className="size-6 object-contain" loading="lazy" />
                  </span>
                  <p className="font-bold leading-tight">{t.hacia.nombre}</p>
                  <p className="text-xs text-texto-3">
                    {t.fecha ? formatoMes.format(new Date(t.fecha)) : t.temporada} · desde {t.desde.nombre}
                  </p>
                  {costeTexto(t.coste, t.tipo) && (
                    <span className="mt-1 inline-block rounded-full bg-superficie-2 px-2 py-0.5 text-[11px] font-semibold text-texto-2">
                      {costeTexto(t.coste, t.tipo)}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </Aparecer>
      )}

      <p className="pb-2 text-center text-[11px] text-texto-4">Datos: Transfermarkt</p>
    </main>
  );
}
