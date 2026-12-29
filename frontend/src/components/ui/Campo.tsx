// Campo de texto de los formularios de la cuenta
export default function Campo({
  etiqueta,
  valor,
  onCambio,
  tipo = "text",
  autoComplete,
  minLength,
  maxLength,
}: {
  etiqueta: string;
  valor: string;
  onCambio: (v: string) => void;
  tipo?: string;
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-texto-2">
      {etiqueta}
      <input
        type={tipo}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        required
        minLength={minLength}
        maxLength={maxLength}
        autoComplete={autoComplete}
        className="rounded-2xl border border-borde bg-superficie-2 px-4 py-3 text-base text-texto outline-none focus:border-sevilla"
      />
    </label>
  );
}
