import { BotonEnlace } from "@/components/ui/Boton";

// Los dos caminos para quien no ha entrado: cuenta nueva o la que ya tiene
export default function Acceso({ siguiente = "/", className = "" }: { siguiente?: string; className?: string }) {
  return (
    <div className={`flex w-full flex-col gap-2 ${className}`}>
      <BotonEnlace href={`/login?modo=registro&siguiente=${siguiente}`}>Crear cuenta nueva</BotonEnlace>
      <BotonEnlace href={`/login?siguiente=${siguiente}`} variante="secundario">
        Ya tengo cuenta: iniciar sesión
      </BotonEnlace>
    </div>
  );
}
