"use client";

// Las reglas de las apuestas, explicadas paso a paso con un ejemplo.

import { useState } from "react";
import Hoja from "@/components/ui/Hoja";
import { BILARDINES_PREMIO, CUOTA_PREMIO, PUNTOS_POR_PARTIDO } from "@/lib/cuotas";

const PASOS: [string, string, string][] = [
  ["🎟️", `${PUNTOS_POR_PARTIDO} puntos por partido`, "Cada partido tienes 10 puntos para apostar. No se acumulan: en el siguiente vuelves a tener 10."],
  ["👆", "Toca las cuotas que quieras", "Una sola es una apuesta simple; varias juntas, una combinada (tienen que salir todas). Cuanto más difícil, más alta la cuota."],
  ["✅", "Apuesta tus puntos", "Elige cuántos puntos le metes y apuesta. Puedes hacer varios boletos hasta gastar los 10. Lo apostado ya no se puede retirar."],
  ["🏆", "Si sale, sumas puntos × cuota", "Los puntos van a tu clasificación. Si no sale, ese boleto no suma. Lo que no apuestes tampoco suma."],
];

export default function ComoFunciona() {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-superficie-2 px-3 py-2 text-xs font-bold text-texto-2 transition-transform active:scale-95"
      >
        <span aria-hidden className="flex size-4 items-center justify-center rounded-full bg-texto-3 text-[10px] text-fondo">
          ?
        </span>
        Cómo funciona
      </button>
      <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Cómo funcionan las apuestas">
        <ol className="flex flex-col gap-4">
          {PASOS.map(([emoji, titulo, texto], i) => (
            <li key={titulo} className="flex gap-3">
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-2xl bg-superficie-2 text-xl">
                {emoji}
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-sevilla text-[9px] font-black text-white">
                  {i + 1}
                </span>
              </span>
              <div>
                <p className="text-sm font-bold">{titulo}</p>
                <p className="text-sm text-texto-3">{texto}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-5 rounded-2xl bg-superficie-2 p-4 text-sm">
          <p className="font-bold">Ejemplo</p>
          <p className="mt-1 text-texto-3">
            4 puntos a &quot;2-1 del Sevilla&quot; (cuota 9,60) y 6 a &quot;Sevilla o empate&quot; (1,17). Si gana 2-1
            salen las dos: <b className="text-exito">+38 y +7</b>. Si empata, solo la segunda: <b className="text-exito">+7</b>.
          </p>
        </div>
        <ul className="mt-4 flex flex-col gap-1.5 text-xs text-texto-3">
          <li>🃏 Comodín: duplica lo que ganes en un partido. Uno cada 5 partidos.</li>
          <li>
            🪙 Ganar un boleto de cuota {CUOTA_PREMIO} o más da +{BILARDINES_PREMIO} Bilardines (uno por partido).
          </li>
          <li>⏱ Todo cuenta a los 90 minutos, con el descuento y sin prórroga.</li>
          <li>👟 Las de jugador solo valen si sale de titular. Si no, esa parte se quita del boleto y la cuota se recalcula sin ella (si era lo único, te devuelven lo apostado).</li>
          <li>🔄 Si cambian a tu jugador, la apuesta sigue con el que entra por él.</li>
          <li>📡 Durante el partido tus boletos se van poniendo en verde (o tachados) en directo, y si uno queda ganado antes del final te avisamos.</li>
          <li>🚩 Si hay prórroga, lo de córners, tiros y faltas que no se haya decidido en los 90 minutos se quita del boleto igual.</li>
          <li>🔒 Tus boletos son privados: en la liga solo se ven tus puntos.</li>
        </ul>
      </Hoja>
    </>
  );
}
