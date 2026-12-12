// Círculo con la foto del usuario o, si no ha puesto, su inicial y un color fijo calculado a partir de su
// nombre, para que cada amigo tenga siempre el mismo.
const COLORES = [
  "from-rose-500 to-red-700",
  "from-amber-400 to-orange-600",
  "from-emerald-400 to-teal-600",
  "from-sky-400 to-blue-600",
  "from-violet-400 to-purple-600",
  "from-pink-400 to-fuchsia-600",
  "from-lime-400 to-green-600",
  "from-cyan-400 to-sky-600",
];

function colorDe(nombre: string) {
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES[h % COLORES.length];
}

export default function Avatar({
  nombre,
  foto,
  tamano = 40,
  className = "",
}: {
  nombre: string;
  foto?: string | null;
  tamano?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      style={{ width: tamano, height: tamano, fontSize: tamano * 0.42 }}
      className={`relative inline-flex shrink-0 overflow-hidden items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-md ${colorDe(nombre)} ${className}`}
    >
      {(nombre.trim()[0] ?? "?").toUpperCase()}
      {/* Encima de la inicial: si la foto no carga, se ve la inicial */}
      {foto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
    </span>
  );
}
