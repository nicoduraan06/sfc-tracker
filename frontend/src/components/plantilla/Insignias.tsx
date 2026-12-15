import type { JugadorPlantilla } from "@/lib/datos";
import { apercibido, esEnfermedad } from "@/lib/jugadores";

// Iconos pequeños sobre la foto: lesión, enfermedad, sanción o apercibido (4 amarillas)
export default function Insignias({ j, className = "" }: { j: JugadorPlantilla; className?: string }) {
  if (j.baja?.tipo === "lesion" && j.baja.estado !== "alta" && esEnfermedad(j.baja.motivo)) {
    return (
      <span
        title={j.baja.motivo}
        className={`flex size-5 items-center justify-center rounded-full bg-white text-[13px] leading-none ring-2 ring-white ${className}`}
      >
        🤒
      </span>
    );
  }
  if (j.baja?.tipo === "lesion" && j.baja.estado !== "alta") {
    return (
      <span
        title={j.baja.motivo}
        className={`flex size-5 items-center justify-center rounded-full bg-sevilla text-[12px] font-black text-white ring-2 ring-white ${className}`}
      >
        +
      </span>
    );
  }
  if (j.baja?.tipo === "sancion") {
    return (
      <span
        title={j.baja.motivo}
        className={`block h-5 w-3.5 rounded-[3px] bg-red-600 ring-2 ring-white ${className}`}
      />
    );
  }
  if (apercibido(j)) {
    return (
      <span
        title="Apercibido: con una amarilla más se pierde el siguiente partido"
        className={`block h-5 w-3.5 rounded-[3px] bg-yellow-400 ring-2 ring-white ${className}`}
      />
    );
  }
  return null;
}
