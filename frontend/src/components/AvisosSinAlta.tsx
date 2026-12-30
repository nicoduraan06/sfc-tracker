"use client";

import { useEffect, useState } from "react";
import BotonNotificaciones from "@/components/BotonNotificaciones";
import Hoja from "@/components/ui/Hoja";
import { activandoAvisos, avisosPorApp, avisosRotos, getOneSignal, quiereAvisos, suscrito, terminarAlta } from "@/lib/onesignal";
import { tutorialEnCurso } from "@/lib/tutorial";
import { useUsuario } from "@/lib/useUsuario";

// Si alguien aceptó los avisos en este móvil pero no le funcionan (y la app no ha
// conseguido arreglarlo sola), se le dice, con el botón para activarlos. Como
// mucho una vez al día; si los tiene bloqueados en los ajustes, una sola vez.
const CLAVE = "pisalo:aviso-sin-alta";
const CLAVE_BLOQUEADOS = "pisalo:aviso-bloqueados";
const hoy = () => new Date().toLocaleDateString("sv-SE");

export default function AvisosSinAlta() {
  const usuario = useUsuario();
  const [caso, setCaso] = useState<"reintentar" | "bloqueados">("reintentar");
  const [abierta, setAbierta] = useState(false);
  const id = usuario?.id;

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;

    async function comprobar() {
      if (typeof Notification === "undefined" || avisosPorApp()) return;
      const os = await getOneSignal();
      if (!os || activandoAvisos()) return;
      await terminarAlta(os); // lo primero, intentar arreglarlo sin molestar
      if (!vivo || activandoAvisos() || tutorialEnCurso() || document.querySelector('[role="dialog"]')) return;
      const roto = avisosRotos({ permiso: Notification.permission, suscrito: suscrito(os), quiere: quiereAvisos() });
      if (roto !== "bloqueados") localStorage.removeItem(CLAVE_BLOQUEADOS);
      if (!roto) return;
      const [clave, valor] = roto === "bloqueados" ? [CLAVE_BLOQUEADOS, "1"] : [CLAVE, hoy()];
      if (localStorage.getItem(clave) === valor) return;
      localStorage.setItem(clave, valor);
      setCaso(roto);
      setAbierta(true);
    }

    // Al abrir la app y al volver a ella, dejando un rato a que OneSignal arranque
    const programar = () => {
      clearTimeout(t);
      if (document.visibilityState === "visible") t = setTimeout(comprobar, 12_000);
    };
    programar();
    document.addEventListener("visibilitychange", programar);
    return () => {
      vivo = false;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", programar);
    };
  }, [id]);

  return (
    <Hoja abierta={abierta} onCerrar={() => setAbierta(false)} titulo="Tus avisos no están bien activados">
      <p className="mb-4 text-sm text-texto-2">
        {caso === "bloqueados"
          ? "Los habías aceptado, pero ahora están bloqueados y no te llegarían los goles, la alineación ni la porra. A veces pasa al instalar la app."
          : "Los habías aceptado, pero ahora mismo no te llegarían los goles, la alineación ni la porra. Dale a Activar avisos y listo."}
      </p>
      <BotonNotificaciones conPreferencias={false} />
    </Hoja>
  );
}
