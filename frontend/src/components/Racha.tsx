import Link from "next/link";
import Escudo from "@/components/Escudo";
import { nombreCompeticion, nombreCorto } from "@/lib/equipos";

export type ResultadoPartido = {
  id: string;
  rival: string;
  rival_escudo?: string | null;
  fecha: string;
  competicion: string;
  es_local: boolean;
  goles_sevilla: number;
  goles_rival: number;
};

export type Letra = "G" | "E" | "P";

export function letraDe(r: ResultadoPartido): Letra {
  if (r.goles_sevilla > r.goles_rival) return "G";
  if (r.goles_sevilla < r.goles_rival) return "P";
  return "E";
}

export const COLOR_LETRA: Record<Letra, string> = {
  G: "bg-emerald-500",
  E: "bg-zinc-400 dark:bg-zinc-500",
  P: "bg-sevilla",
};

const TEXTO_LETRA: Record<Letra, string> = {
  G: "Victoria",
  E: "Empate",
  P: "Derrota",
};

const formatoFecha = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
});

// Últimos resultados en tarjetas que se deslizan con el dedo
export default function Racha({ resultados }: { resultados: ResultadoPartido[] }) {
  if (resultados.length === 0) return null;

  return (
    <ul className="carrusel -mx-4 gap-3 px-4 pb-2 [scroll-padding-inline:1rem]">
      {resultados.map((r) => {
        const letra = letraDe(r);
        const local = r.es_local ? "Sevilla FC" : r.rival;
        const visitante = r.es_local ? r.rival : "Sevilla FC";
        const golesLocal = r.es_local ? r.goles_sevilla : r.goles_rival;
        const golesVisitante = r.es_local ? r.goles_rival : r.goles_sevilla;

        return (
          <li key={r.id} className="w-44">
            <Link href={`/partido/${r.id}`} className="tarjeta block p-4 transition-transform active:scale-[0.97]">
            <div className="flex items-center justify-between">
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${COLOR_LETRA[letra]}`}
              >
                {TEXTO_LETRA[letra]}
              </span>
              <span className="text-[11px] font-medium text-texto-4">
                {formatoFecha.format(new Date(r.fecha))}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <Escudo equipo={local} url={r.es_local ? null : r.rival_escudo} tamano={34} />
              <span className="text-2xl font-black tabular-nums tracking-tight">
                {golesLocal}
                <span className="mx-1 text-texto-4">-</span>
                {golesVisitante}
              </span>
              <Escudo equipo={visitante} url={r.es_local ? r.rival_escudo : null} tamano={34} />
            </div>

            <p className="mt-3 truncate text-center text-xs font-medium text-texto-3">
              {r.es_local ? "vs" : "en"} {nombreCorto(r.rival)} · {nombreCompeticion(r.competicion)}
            </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
