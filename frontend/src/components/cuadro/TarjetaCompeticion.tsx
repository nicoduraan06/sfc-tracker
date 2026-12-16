import Link from "next/link";
import Competicion from "@/components/Competicion";
import Escudo from "@/components/Escudo";
import { rondasDe, SEVILLA_ESPN, type Cuadro } from "@/lib/cuadros";

const formatoDia = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

// Tarjeta de Inicio de una competición de eliminatorias en la que sigue vivo el
// Sevilla: por dónde va, el próximo rival y el camino hasta la final
export default function TarjetaCompeticion({ cuadro }: { cuadro: Cuadro }) {
  const { sevilla: s, liga } = cuadro.datos;
  const rondas = rondasDe(cuadro.slug);
  const actual = s.ronda ? rondas.indexOf(s.ronda) : -1;
  const fecha = s.proximo?.fecha ? new Date(s.proximo.fecha) : null;
  const conHora = fecha && !(fecha.getUTCHours() === 0 && fecha.getUTCMinutes() === 0);
  const fila = liga?.find((f) => f.id === SEVILLA_ESPN);

  return (
    <Link
      href={`/competicion/${cuadro.slug}`}
      className="relative block overflow-hidden rounded-[1.6rem] bg-gradient-to-br from-[#ef1b2a] via-sevilla to-sevilla-oscuro p-4 text-white shadow-xl shadow-sevilla/20 transition-transform active:scale-[0.98]"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "repeating-linear-gradient(115deg, #fff 0 14px, transparent 14px 44px)" }}
      />
      <div className="relative flex items-center justify-between gap-2">
        <Competicion competicion={cuadro.competicion} />
        <span className="text-xs font-bold text-white/85">Ver cuadro →</span>
      </div>

      <div className="relative mt-4">
        {s.estado === "campeon" && <p className="text-2xl font-black">🏆 ¡CAMPEONES!</p>}
        {s.estado === "sorteo" && (
          <>
            <p className="text-2xl font-black">¡En {s.ronda?.toLowerCase()}!</p>
            <p className="text-sm text-white/80">Esperando el sorteo del próximo rival</p>
          </>
        )}
        {s.estado === "liga" && (
          <>
            <p className="text-2xl font-black">Fase de liga · {fila?.posicion ?? s.posicion}º</p>
            <p className="text-sm text-white/80">
              {fila ? `${fila.puntos} puntos en ${fila.pj} partidos · ` : ""}del 1º al 8º, a octavos; del 9º al 24º, al play-off
            </p>
          </>
        )}
        {s.estado === "vivo" && s.rival && (
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm">
              <Escudo equipo={s.rival.nombre} url={s.rival.escudo} tamano={34} />
            </span>
            <span className="min-w-0">
              <span className="block text-[11px] font-black uppercase tracking-widest text-white/80">{s.ronda}</span>
              <span className="block truncate text-xl font-black">
                {s.proximo?.local === SEVILLA_ESPN ? "vs " : "en "}
                {s.rival.corto}
              </span>
              <span className="block text-xs text-white/80 first-letter:uppercase">
                {conHora ? formatoDia.format(fecha) : "Fecha y hora por confirmar"}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* El camino hasta la final */}
      {actual >= 0 && (
        <div className="relative mt-4 flex items-center gap-1">
          {rondas.map((r, i) => (
            <div key={r} className="flex flex-1 flex-col items-center gap-1">
              <span
                className={`h-1.5 w-full rounded-full ${
                  i < actual || s.estado === "campeon" ? "bg-white" : i === actual ? "bg-white/70" : "bg-white/20"
                }`}
                style={i === actual && s.estado !== "campeon" ? { animation: "latido 1.6s ease-in-out infinite" } : undefined}
              />
              <span className={`text-[9px] font-bold uppercase ${i === actual ? "text-white" : "text-white/55"}`}>
                {r === "Dieciseisavos" ? "1/16" : r === "Octavos" ? "1/8" : r === "Cuartos" ? "1/4" : r === "Semifinales" ? "Semis" : r}
              </span>
            </div>
          ))}
        </div>
      )}
    </Link>
  );
}
