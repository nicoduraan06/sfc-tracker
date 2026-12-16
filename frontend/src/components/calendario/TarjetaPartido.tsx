import Link from "next/link";
import Escudo from "@/components/Escudo";
import type { PartidoCalendario } from "@/lib/datos";
import { etiquetaCorta } from "@/lib/eliminatoria";
import { nombreCompeticion, nombreCorto } from "@/lib/equipos";

const formatoDia = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  timeZone: "Europe/Madrid",
});
const formatoHora = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

// La API manda 00:00 UTC cuando aún no hay hora fijada
const sinHora = (f: Date) => f.getUTCHours() === 0 && f.getUTCMinutes() === 0;

function Resultado({ p }: { p: PartidoCalendario }) {
  const s = p.goles_sevilla ?? 0;
  const r = p.goles_rival ?? 0;
  const color = s > r ? "bg-emerald-500" : s < r ? "bg-sevilla" : "bg-texto-4";
  const letra = s > r ? "V" : s < r ? "D" : "E";
  const local = p.es_local ? s : r;
  const visitante = p.es_local ? r : s;
  const extra = etiquetaCorta(p);
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-xl font-black tabular-nums">
        {local}-{visitante}
      </span>
      {extra && <span className="-mt-1 text-[10px] font-semibold text-texto-3">{extra}</span>}
      <span className={`rounded-full px-2 text-[10px] font-black text-white ${color}`}>
        {letra}
        {/* Solo cuando el marcador no lo dice: penaltis o global de la eliminatoria */}
        {p.pasa != null && (s === r || p.global_sevilla != null) && (p.pasa ? " · pasa" : " · fuera")}
      </span>
    </div>
  );
}

export default function TarjetaPartido({ partido: p }: { partido: PartidoCalendario }) {
  const fecha = new Date(p.fecha);
  // Día y día de la semana en hora de Madrid (el servidor va en UTC)
  const partes = formatoDia.formatToParts(fecha);
  const diaSemana = partes.find((x) => x.type === "weekday")?.value ?? "";
  const dia = partes.find((x) => x.type === "day")?.value ?? "";
  const jugado = p.estado === "finalizado";
  const enDirecto = p.estado === "en_directo";

  return (
    <Link
      href={`/partido/${p.id}`}
      className="tarjeta flex items-center gap-3 p-3.5 transition-transform active:scale-[0.98]"
    >
      {/* Fecha */}
      <div className="flex w-12 shrink-0 flex-col items-center rounded-2xl bg-superficie-2 py-2 text-center">
        <span className="text-[10px] font-bold uppercase text-texto-4">
          {diaSemana.replace(".", "")}
        </span>
        <span className="text-lg leading-tight font-black tabular-nums">{dia}</span>
      </div>

      {/* Rival */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm">
          <Escudo equipo={p.rival} url={p.rival_escudo} tamano={30} />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-bold">
            {p.es_local ? "vs " : "en "}
            {nombreCorto(p.rival)}
          </span>
          <span className="block truncate text-xs text-texto-3">
            {nombreCompeticion(p.competicion)}
            {p.ronda && ` · ${p.ronda}`} · {p.es_local ? "En casa" : "Fuera"}
          </span>
        </span>
      </div>

      {/* Hora o resultado */}
      <div className="shrink-0 text-right">
        {jugado ? (
          <Resultado p={p} />
        ) : enDirecto ? (
          <span className="flex items-center gap-1.5 rounded-full bg-sevilla px-2.5 py-1 text-xs font-black text-white">
            <span className="size-1.5 rounded-full bg-white" style={{ animation: "latido 1.2s ease-in-out infinite" }} />
            DIRECTO
          </span>
        ) : (
          <span className="text-lg font-black tabular-nums">
            {sinHora(fecha) ? <span className="text-xs font-semibold text-texto-3">Por confirmar</span> : formatoHora.format(fecha)}
          </span>
        )}
      </div>
    </Link>
  );
}
