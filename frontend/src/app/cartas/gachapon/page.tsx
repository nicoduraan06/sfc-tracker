import { redirect } from "next/navigation";

// El gachapón tiene ahora su propia sección
export default function Antigua() {
  redirect("/gachapon");
}
