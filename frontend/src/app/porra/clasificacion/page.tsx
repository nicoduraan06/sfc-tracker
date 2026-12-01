import { redirect } from "next/navigation";

// La clasificación general se ha sustituido por la de cada liga privada. Esta
// dirección se mantiene por los enlaces antiguos (avisos push ya enviados).
export default function ClasificacionPorraPage() {
  redirect("/ligas");
}
