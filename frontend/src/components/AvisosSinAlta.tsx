"use client";

import { useEffect, useState } from "react";
import BotonNotificaciones from "@/components/BotonNotificaciones";
import Hoja from "@/components/ui/Hoja";
import { avisosDesactivados, getOneSignal, suscrito } from "@/lib/onesignal";
import { tutorialEnCurso } from "@/lib/tutorial";
import { useUsuario } from "@/lib/useUsuario";

// Si alguien dio permiso a los avisos pero su móvil no terminó de darse de
// alta (y la app no lo ha conseguido sola al abrirse), se le avisa con el
// botón para activarlos y probarlos. Como mucho, una vez al día.
const CLAVE = "pisalo:aviso-sin-alta";
const hoy = () => new Date().toLocaleDateString("sv-SE");

export default function AvisosSinAlta() {
  const usuario = useUsuario();
  const [abierta, setAbierta] = useState(false);

  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    // Antes, que OneSignalInit intente terminar el alta por su cuenta
    const t = setTimeout(async () => {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      if (avisosDesactivados() || localStorage.getItem(CLAVE) === hoy() || tutorialEnCurso()) return;
      const os = await getOneSignal();
      if (!vivo || !os || suscrito(os)) return;
      localStorage.setItem(CLAVE, hoy());
      setAbierta(true);
    }, 12_000);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [usuario]);

  return (
    <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Tus avisos no se activaron bien">
      <p className="mb-4 text-sm text-texto-2">
        Diste permiso, pero este móvil no llegó a darse de alta, así que ahora mismo no te llegarían los
        avisos de goles, alineación y porra. Dale a Activar avisos y, cuando salgan activados, a Probar.
      </p>
      <BotonNotificaciones conPreferencias={false} />
    </Hoja>
  );
}
