// Preguntas de la trivia de El Descanso a partir de lo que ha pasado en la
// primera parte (datos de ESPN). Se generan en el servidor: las respuestas
// correctas se guardan en la base de datos y al navegador solo le llegan las
// preguntas. El marcador no se pregunta porque sale en la pantalla.

import type { Directo } from "@/lib/directo";
import { nombreCorto } from "@/lib/equipos";

import type { PreguntaTrivia } from "@/lib/descanso";
type ConRespuesta = PreguntaTrivia & { correcta: number };

const SEVILLA_ESPN = "243";
const FORMACIONES = ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2", "5-3-2", "4-1-4-1", "3-4-3", "4-4-1-1"];

function barajar<T>(lista: T[]): T[] {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

// Coloca la buena entre las demás opciones, en un sitio al azar
function pregunta(texto: string, buena: string, otras: string[]): ConRespuesta {
  const opciones = barajar([buena, ...otras.filter((o) => o !== buena)]);
  return { texto, opciones, correcta: opciones.indexOf(buena) };
}

const siNo = (texto: string, si: boolean) => ({ texto, opciones: ["Sí", "No"], correcta: si ? 0 : 1 });

// Números cercanos al bueno, sin negativos
function numeros(bueno: number) {
  const otros = barajar([bueno - 1, bueno + 1, bueno + 2, bueno - 2, bueno + 3].filter((n) => n >= 0 && n !== bueno));
  return otros.slice(0, 3).map(String);
}

export function generarTrivia(d: Directo): { preguntas: PreguntaTrivia[]; correctas: number[] } {
  const nombre = (id: string | null) =>
    id === d.local.id ? nombreCorto(d.local.nombre) : id === d.visitante.id ? nombreCorto(d.visitante.nombre) : "";
  const titulares = d.alineaciones.flatMap((a) => a.titulares.map((j) => j.nombre));
  const otrosJugadores = (bueno: string) => barajar(titulares.filter((n) => n !== bueno)).slice(0, 3);
  const minuto = (m: string) => Number(/\d+/.exec(m)?.[0] ?? 0);

  const goles = d.eventos.filter((e) => e.tipo === "gol");
  const amarillas = d.eventos.filter((e) => e.tipo === "amarilla");
  const rojas = d.eventos.filter((e) => e.tipo === "roja");
  const cambios = d.eventos.filter((e) => e.tipo === "cambio");
  const sevilla = d.alineaciones.find((a) => a.equipoId === SEVILLA_ESPN);

  // Las más interesantes primero; las de sí/no completan si faltan
  const buenas: ConRespuesta[] = [];
  const relleno: ConRespuesta[] = [];

  const primerGol = goles[0];
  if (primerGol?.jugador && titulares.length >= 4) {
    buenas.push(pregunta("¿Quién marcó el primer gol del partido?", primerGol.jugador, otrosJugadores(primerGol.jugador)));
  }
  if (primerGol) {
    const m = minuto(primerGol.minuto);
    const tramo = m <= 15 ? 0 : m <= 30 ? 1 : 2;
    const tramos = ["Antes del 15'", "Entre el 15' y el 30'", "Del 30' al descanso"];
    buenas.push({ texto: "¿Cuándo llegó el primer gol?", opciones: tramos, correcta: tramo });
  }
  const primeraAmarilla = amarillas[0];
  if (primeraAmarilla?.jugador && titulares.length >= 4) {
    buenas.push(
      pregunta("¿Quién vio la primera tarjeta amarilla?", primeraAmarilla.jugador, otrosJugadores(primeraAmarilla.jugador)),
    );
  }
  buenas.push(
    pregunta(
      "¿Cuántas tarjetas amarillas ha habido en la primera parte?",
      String(amarillas.length),
      numeros(amarillas.length),
    ),
  );
  if (primeraAmarilla && nombre(primeraAmarilla.equipoId)) {
    relleno.push(
      pregunta("¿Qué equipo vio la primera amarilla?", nombre(primeraAmarilla.equipoId), [
        nombreCorto(d.local.nombre),
        nombreCorto(d.visitante.nombre),
      ]),
    );
  }
  if (sevilla?.formacion) {
    buenas.push(
      pregunta(
        "¿Con qué dibujo ha salido hoy el Sevilla?",
        sevilla.formacion,
        barajar(FORMACIONES.filter((f) => f !== sevilla.formacion)).slice(0, 3),
      ),
    );
  }
  relleno.push(siNo("¿Ha intervenido el VAR en la primera parte?", d.var.length > 0));
  relleno.push(siNo("¿Ha habido algún cambio en la primera parte?", cambios.length > 0));
  relleno.push(siNo("¿Ha habido alguna expulsión?", rojas.length > 0));

  const elegidas = [...barajar(buenas), ...barajar(relleno)].slice(0, 3);
  return {
    preguntas: elegidas.map(({ texto, opciones }) => ({ texto, opciones })),
    correctas: elegidas.map((p) => p.correcta),
  };
}
