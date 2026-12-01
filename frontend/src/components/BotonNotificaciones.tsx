"use client";

import { useEffect, useState } from "react";
import PreferenciasAvisos from "@/components/PreferenciasAvisos";
import { getOneSignal, type OneSignalApi } from "@/lib/onesignal";

type Estado =
  | "cargando"
  | "no-disponible"
  | "ios-instalar"
  | "bloqueado"
  | "inactivo"
  | "activo";

function esIosSinInstalar() {
  const ua = navigator.userAgent;
  const esIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const instalada =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return esIos && !instalada;
}

function calcular(os: OneSignalApi): Estado {
  if (
    typeof Notification !== "undefined" &&
    Notification.permission === "denied"
  ) {
    return "bloqueado";
  }
  return os.User.PushSubscription.optedIn ? "activo" : "inactivo";
}

// conPreferencias=false: solo activar/desactivar (el perfil muestra las
// preferencias aparte, aunque los avisos aún no estén activados en este móvil)
export default function BotonNotificaciones({ conPreferencias = true }: { conPreferencias?: boolean }) {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    let cancelado = false;

    async function leer() {
      if (esIosSinInstalar()) {
        if (!cancelado) setEstado("ios-instalar");
        return;
      }
      const os = await getOneSignal();
      if (cancelado) return;
      if (!os || !os.Notifications.isPushSupported()) {
        setEstado("no-disponible");
        return;
      }
      setEstado(calcular(os));
      os.User.PushSubscription.addEventListener("change", () => {
        if (!cancelado) setEstado(calcular(os));
      });
    }

    leer();
    return () => {
      cancelado = true;
    };
  }, []);

  async function cambiar(activar: boolean) {
    setTrabajando(true);
    try {
      const os = await getOneSignal();
      if (!os) return;
      if (activar) {
        await os.Notifications.requestPermission();
        if (os.Notifications.permission) {
          await os.User.PushSubscription.optIn();
        }
      } else {
        await os.User.PushSubscription.optOut();
      }
      setEstado(calcular(os));
    } catch (error) {
      console.warn("Notificaciones", error);
    } finally {
      setTrabajando(false);
    }
  }

  if (estado === "cargando") return null;

  return (
    <div className="tarjeta flex items-start gap-3 p-4 text-sm">
      <span aria-hidden className="text-2xl">🔔</span>
      <div className="flex-1">
      {estado === "no-disponible" && (
        <p className="text-texto-3">
          Los avisos solo funcionan en la web publicada y en navegadores
          compatibles.
        </p>
      )}

      {estado === "ios-instalar" && (
        <p className="text-texto-2">
          En iPhone los avisos solo funcionan con la app instalada: pulsa{" "}
          <strong>Compartir</strong> y luego{" "}
          <strong>Añadir a pantalla de inicio</strong>, abre la app desde su
          icono y actívalos desde aquí.
        </p>
      )}

      {estado === "bloqueado" && (
        <p className="text-texto-2">
          Has bloqueado las notificaciones de esta web. Para recibirlas,
          actívalas en los ajustes del navegador o del móvil.
        </p>
      )}

      {estado === "inactivo" && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-texto-2">
            Recibe avisos de partido y de porra.
          </p>
          <button
            type="button"
            onClick={() => cambiar(true)}
            disabled={trabajando}
            className="shrink-0 rounded-full bg-sevilla px-4 py-2 font-bold text-white transition-transform active:scale-95 disabled:opacity-60"
          >
            Activar avisos
          </button>
        </div>
      )}

      {estado === "activo" && (
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold text-exito">Avisos activados ✓</p>
          <button
            type="button"
            onClick={() => cambiar(false)}
            disabled={trabajando}
            className="text-texto-3 transition-colors hover:text-texto disabled:opacity-60"
          >
            Desactivar
          </button>
        </div>
      )}
      {estado === "activo" && conPreferencias && <PreferenciasAvisos />}
      </div>
    </div>
  );
}