import { Oswald } from "next/font/google";
import { nombreCompeticion } from "@/lib/equipos";

// Letra estrecha y alta, como la del logo de la Copa
const estrecha = Oswald({ subsets: ["latin"], weight: "600", display: "swap" });

// Emblema y rótulo de cada competición, con una letra parecida a la suya
const MARCAS: Record<string, { logo: string; rotulo: string; letra: string }> = {
  "Primera Division": {
    logo: "laliga",
    rotulo: "LALIGA",
    letra: "text-[15px] font-black tracking-tight text-[#ff4b44]",
  },
  "Copa del Rey": {
    logo: "copa-del-rey",
    rotulo: "COPA DEL REY",
    letra: `${estrecha.className} text-[15px] tracking-wide text-[#1f1b3a]`,
  },
  "UEFA Champions League": {
    logo: "champions",
    rotulo: "Champions League",
    letra: "font-serif text-sm font-bold tracking-wide text-[#14143c] [font-variant:small-caps]",
  },
  "UEFA Europa League": {
    logo: "europa-league",
    rotulo: "EUROPA LEAGUE",
    letra: "text-[13px] font-black tracking-tight text-neutral-900",
  },
  "UEFA Conference League": {
    logo: "conference",
    rotulo: "CONFERENCE LEAGUE",
    letra: "text-xs font-black tracking-tight text-neutral-900",
  },
  "Supercopa de España": {
    logo: "supercopa",
    rotulo: "SUPERCOPA",
    letra: "text-[13px] font-bold tracking-wide text-[#5d7d8e]",
  },
};

// Placa blanca con el logo y el nombre de la competición, para las tarjetas
// rojas. Si no conocemos su logo (p. ej. un amistoso), solo el nombre. Con la
// ronda o fase debajo ("Dieciseisavos", "Fase de liga · Jornada 3"...)
export default function Competicion({ competicion, ronda }: { competicion: string; ronda?: string | null }) {
  if (ronda) {
    return (
      <span className="flex flex-col items-start gap-1.5">
        <Placa competicion={competicion} />
        <span className="pl-1 text-[11px] font-black uppercase tracking-widest text-white/90">{ronda}</span>
      </span>
    );
  }
  return <Placa competicion={competicion} />;
}

function Placa({ competicion }: { competicion: string }) {
  const marca = MARCAS[competicion];
  if (!marca) {
    return (
      <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
        {nombreCompeticion(competicion)}
      </span>
    );
  }
  return (
    <span className="flex w-fit items-center gap-2 rounded-2xl bg-white py-1.5 pr-3 pl-2 shadow-lg shadow-black/15">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/competiciones/${marca.logo}.webp`} alt="" className="size-8 object-contain" />
      <span className={`leading-none whitespace-nowrap ${marca.letra}`}>{marca.rotulo}</span>
    </span>
  );
}
