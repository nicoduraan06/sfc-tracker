// Fichajes, cesiones y salidas del primer equipo, leídos de las noticias
// oficiales de sevillafc.es. Aquí solo se entiende la noticia (sin red ni base
// de datos: se prueba con `node src/lib/fichajes.test.ts`); quien las busca,
// las guarda y avisa es fichajesServidor.ts.

export type Movimiento = {
  tipo: "fichaje" | "cesion" | "salida" | "salida_cedido" | "renovacion";
  nombre: string;
  club: string | null; // de dónde viene o a dónde va
  posicion: string | null; // grupo que usa la web
  posicionDetalle: string | null; // como la escribe Transfermarkt
  // Llega para la temporada que viene: se avisa, pero aún no entra en la plantilla
  masAdelante: boolean;
};

export type NoticiaClub = { slug: string; titulo: string; entradilla: string; parrafos: string[] };

// Enlaces de la portada de noticias que pueden hablar de un fichaje
export const PUEDE_SER =
  /fichaje|traspas|cesion|cedido|refuerz|renovacion|renuev|acuerdo|incorpora|desvincul|rescision|rescinde/;
const NO_ES =
  /femenin|juvenil|filial|cantera|atletico-(?!de-madrid)|-sat-|genuine|entrevista|declaraciones|presentacion|rueda-prensa|abono|socio|asiento|patrocini|colaboracion|universidad|cuerpo-tecnico|director-deportivo|fichajes-sevilla-fc/;
const ES_MUJER = /femenin|\bliga f\b|\bjugadora|\b(?:la|una) (?:delantera|centrocampista|defensa|lateral|guardameta|portera|extremo|atacante|central)\b/;

const plano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Sin letras que cambien la longitud: las posiciones valen en el original
const palabras = (s: string) => plano(s).split(/[^a-z0-9]+/).filter(Boolean);

const PUESTOS: [RegExp, string, string | null][] = [
  [/guardameta|portero|cancerbero/, "Goalkeeper", "Goalkeeper"],
  [/(?:lateral|carrilero) (?:derecho|diestro)/, "Defence", "Right-Back"],
  [/(?:lateral|carrilero) (?:izquierdo|zurdo)/, "Defence", "Left-Back"],
  [/lateral|carrilero|defensor/, "Defence", null],
  [/defensa central|\bcentral\b|zaguero|\bdefensa\b/, "Defence", "Centre-Back"],
  [/pivote|mediocentro defensivo/, "Midfield", "Defensive Midfield"],
  [/mediapunta/, "Midfield", "Attacking Midfield"],
  [/centrocampista|mediocentro|medular|volante/, "Midfield", "Central Midfield"],
  [/extremo (?:derecho|diestro)/, "Offence", "Right Winger"],
  [/extremo (?:izquierdo|zurdo)|\bextremo\b/, "Offence", "Left Winger"],
  [/delantero|atacante|ariete|punta\b|para el ataque/, "Offence", "Centre-Forward"],
];

function puesto(texto: string): [string | null, string | null] {
  const t = plano(texto);
  let mejor: { en: number; grupo: string; detalle: string | null } | null = null;
  for (const [patron, grupo, detalle] of PUESTOS) {
    const en = t.search(patron);
    if (en >= 0 && (!mejor || en < mejor.en)) mejor = { en, grupo, detalle };
  }
  return [mejor?.grupo ?? null, mejor?.detalle ?? null];
}

const PARTICULAS = new Set(["de", "da", "do", "dos", "del", "van", "von"]);
const conMayuscula = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((p, i) => (i > 0 && PARTICULAS.has(p) ? p : p.replace(/(^|[-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())))
    .join(" ");

// Los titulares van en mayúsculas («ACUERDO CON X PARA EL TRASPASO DE OSO»,
// «KOCHORASHVILI, REFUERZO…», «EL DELANTERO ROBBIE URE, SEVILLISTA HASTA 2031»)
function nombreDe(n: NoticiaClub): string | null {
  const t = n.titulo.replace(/\s+/g, " ").trim();
  const crudo =
    /(?:traspaso|cesi[oó]n|fichaje|incorporaci[oó]n|compra|salida) de (?!l )([^,.:]+)$/i.exec(t)?.[1] ??
    /^([^,:]+?), (?:refuerzo|(?:\S+ )?fichaje|nuevo|sevillista|cedido|traspasado|primer|jugador|a pr[eé]stamo)/i.exec(t)?.[1] ??
    /^([^,:]+?) (?:renueva|ampl[ií]a|firma|se incorpora|llega|refuerza|ficha|continuar[aá]|jugar[aá]|se marcha)/i.exec(t)?.[1] ??
    null;
  if (!crudo) return null;
  const limpio = crudo
    .replace(
      /^(?:el|los) (?:(?:joven|internacional|defensa|lateral|extremo) )*(?:delantero(?: centro)?|guardameta|portero|central|defensa|lateral|centrocampista|mediocentro|pivote|mediapunta|extremo|atacante|jugador|futbolista|internacional)(?: (?:derecho|izquierdo|zurdo|diestro))? /i,
      "",
    )
    // «El chileno Alexis Sánchez»
    .replace(/^el \S+ (?=\S+ \S)/i, "")
    .trim();
  if (!limpio || limpio.split(" ").length > 5 || /sevilla|acuerdo|club/i.test(limpio)) return null;
  const nombre = conMayuscula(limpio);
  // En el texto suele ir el nombre completo y sin erratas: «Kochorashvili» ->
  // «Giorgi Kochorashvili», «Youssuf Fofana» -> «Youssouf Fofana»
  const partes = nombre.split(" ");
  const ultimo = partes[partes.length - 1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const antes = new RegExp(`(\\p{Lu}[\\p{L}'’-]+) ${ultimo}(?!\\p{L})`, "u").exec(n.parrafos.join(" "))?.[1];
  if (antes && partes.length === 1 && !/^(?:El|La|Con|De|En|Sin|Para|Por|Tras|Como)$/.test(antes)) return `${antes} ${nombre}`;
  if (antes && partes.length === 2 && plano(antes)[0] === plano(partes[0])[0]) return `${antes} ${partes[1]}`;
  return nombre;
}

function clubDe(n: NoticiaClub): string | null {
  const inicio = n.parrafos[0] ?? "";
  const c =
    /Sevilla FC y (?:el |la |los )?(.{2,45}?) (?:han|llegan|acuerdan|alcanzan)\b/.exec(inicio)?.[1] ??
    /acuerdo con (?:el |la )?(.{2,45}?) (?:para|por)\b/i.exec(inicio)?.[1] ??
    /(?:procedente del?|cedido (?:por|desde) el|llega del) ((?:\p{Lu}[\p{L}-]*|de|\d+)(?: (?:\p{Lu}[\p{L}-]*|de|\d+))*)/u.exec(
      `${n.entradilla} ${inicio}`,
    )?.[1] ??
    null;
  return c?.trim() ?? null;
}

const LLEGA =
  /sevillista hasta|firma (?:hasta|por|para)|refuerz[oa]|para la compra|procede(?:nte)? del?\b|al conjunto sevillista|llega (?:como )?cedido|llega a nervion|recala en|nuevo jugador|se incorpora|se convierte en/;
const SE_VA =
  /se marcha|deja el club|agradecer|finaliza su etapa|cierra (?:su etapa|una decada)|nueva etapa|futura venta|llego a (?:nervion|la disciplina)|jugara cedido|al club (?!sevillista|nervion)|al conjunto (?!sevillista|nervion|hispalense)|rescision|desvincul/;

// Qué cuenta una noticia del club, o null si no es un movimiento del primer
// equipo. plantilla: los jugadores que hay ahora (así se sabe quién se va).
export function leerMovimiento<J extends { nombre: string }>(
  n: NoticiaClub,
  plantilla: J[],
): (Movimiento & { jugador: J | null }) | null {
  if (!PUEDE_SER.test(n.slug) || NO_ES.test(n.slug)) return null;
  const titulo = plano(n.titulo);
  const inicio = plano(`${n.titulo}. ${n.entradilla}. ${n.parrafos[0] ?? ""}`);
  if (/: ?["“«]/.test(n.titulo) || ES_MUJER.test(inicio) || /filial|sevilla atletico|sevilla fc c\b/.test(titulo)) return null;

  // Si el titular no deja claro el nombre, el del jugador de la plantilla que cita
  const enTitulo = palabras(n.titulo);
  const nombre = nombreDe(n) ?? plantilla.find((j) => palabras(j.nombre).every((x) => enTitulo.includes(x)))?.nombre;
  if (!nombre) return null;
  // El de la plantilla: mismas palabras (o el apellido, si solo viene uno)
  const suyas = palabras(nombre);
  const iguales = plantilla.filter((j) => {
    const p = palabras(j.nombre);
    return suyas.every((x) => p.includes(x)) || p.every((x) => suyas.includes(x));
  });
  const jugador = iguales.length === 1 ? iguales[0] : null;

  const [posicion, posicionDetalle] = puesto(`${n.titulo}. ${n.entradilla}. ${n.parrafos[0] ?? ""}`);
  const base = { nombre: jugador?.nombre ?? nombre, club: clubDe(n), posicion, posicionDetalle, masAdelante: false, jugador };
  const primera = (n.parrafos[0] ?? "").split(/(?<=[a-záéíóú)\d]{2})\. /)[0];
  const resumen = plano(`${n.titulo}. ${n.entradilla}. ${primera}`);
  // «traspaso de Gattoni» que recuerda su última cesión no es una cesión
  const cedido = !/traspas|finaliz/.test(titulo) && /cesion|cedido|prestamo/.test(resumen);

  if (/renov|renuev|ampl[ií]a|continuara|prolonga/.test(`${n.slug} ${titulo}`))
    // Solo las del primer equipo
    return jugador ? { ...base, tipo: "renovacion", club: null } : null;

  const traspaso = cedido || /fichaj|traspas|compra|refuerz|firma|incorpora|desvincul|rescision|rescinde/.test(`${n.slug} ${inicio}`);
  if (!traspaso) return null;
  // «fichaje-…» en el enlace siempre es una llegada; lo demás, según el texto
  const texto = plano(`${n.titulo}. ${n.entradilla}. ${n.parrafos.slice(0, 2).join(" ")}`);
  const llega =
    /(?:^|-)fichaje(?:-|$)/.test(n.slug) ||
    /sevilla fc (?:se )?refuerza|, refuerzo|sevillista hasta/.test(titulo) || (LLEGA.test(texto) && !SE_VA.test(texto));
  if (llega) {
    // Ya está en la plantilla: es otra noticia del mismo fichaje
    if (jugador) return null;
    return {
      ...base,
      tipo: cedido ? "cesion" : "fichaje",
      masAdelante: /proxima (?:temporada|campana)|proximo (?:verano|curso)|a partir del? (?:1 de )?julio|principio de acuerdo/.test(
        resumen,
      ),
    };
  }
  // Las salidas, solo las de quien está ahora en la plantilla
  return jugador ? { ...base, tipo: cedido ? "salida_cedido" : "salida" } : null;
}

const lista = (nombres: string[]) =>
  nombres.length < 2 ? (nombres[0] ?? "") : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;

export type Guardado = { tipo: Movimiento["tipo"]; nombre: string; club: string | null; mas_adelante?: boolean };

export function avisoMovimiento(f: Guardado): { titulo: string; texto: string } {
  const con = (que: string) => (f.club ? ` ${que}: ${f.club}.` : "");
  const cuando = f.mas_adelante ? "Se incorpora más adelante." : "Ya lo tienes en la plantilla.";
  switch (f.tipo) {
    case "fichaje":
      return { titulo: `✍️ Nuevo fichaje: ${f.nombre}`, texto: `Oficial.${con("Procedencia")} ${cuando}` };
    case "cesion":
      return { titulo: `🔁 Nueva cesión: ${f.nombre}`, texto: `Oficial: llega cedido.${con("Procedencia")} ${cuando}` };
    case "salida":
      return { titulo: `👋 ${f.nombre} deja el Sevilla`, texto: `Oficial.${con("Destino")} ¡Suerte!` };
    case "salida_cedido":
      return { titulo: `👋 ${f.nombre} se va cedido`, texto: `Oficial.${con("Destino")} ¡Suerte!` };
    case "renovacion":
      return { titulo: `🖊️ ${f.nombre} renueva`, texto: "Oficial: amplía su contrato con el Sevilla." };
  }
}

export const avisoApertura = (mercado: string) => ({
  titulo: `🟢 Empieza el mercado de ${mercado}`,
  texto: "Te informaremos de todos los fichajes.",
});

export function avisoCierre(mercado: string, movimientos: Guardado[]): { titulo: string; texto: string } {
  const de = (t: Movimiento["tipo"]) => movimientos.filter((m) => m.tipo === t).map((m) => m.nombre);
  const llegan = [...de("fichaje"), ...de("cesion").map((n) => `${n} (cedido)`)];
  const van = [...de("salida"), ...de("salida_cedido").map((n) => `${n} (cedido)`)];
  const n = llegan.length;
  return {
    titulo: `🔴 Finaliza el mercado de ${mercado}`,
    texto:
      (n === 0 ? "El Sevilla no ha hecho ningún fichaje." : `El Sevilla ha hecho ${n} ${n === 1 ? "fichaje" : "fichajes"}: ${lista(llegan)}.`) +
      (van.length ? ` Se van: ${lista(van)}.` : ""),
  };
}
