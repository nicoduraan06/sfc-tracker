"use client";

import Script from "next/script";
import { useEffect } from "react";
import { desvincularApp, guardarMovilDeLaApp, vincularApp } from "@/lib/appAndroid";
import { getOneSignal, suscritoWeb, terminarAlta } from "@/lib/onesignal";
import { useUsuario } from "@/lib/useUsuario";

export default function OneSignalInit() {
  const usuario = useUsuario();
  // undefined = comprobando sesión; null = sin sesión; texto = id del usuario
  const id = usuario === undefined ? undefined : (usuario?.id ?? null);

  useEffect(() => {
    guardarMovilDeLaApp();
    if (id === undefined) return;
    const app = id ? vincularApp() : desvincularApp();
    getOneSignal()
      .then(async (OneSignal) => {
        if (!OneSignal) return;
        if (!id) return OneSignal.logout();
        await OneSignal.login(id);
        // Los avisos llegan por la app: los de Chrome saldrían repetidos
        if ((await app) === "vinculada") {
          if (suscritoWeb(OneSignal)) await OneSignal.User.PushSubscription.optOut();
          return;
        }
        await terminarAlta(OneSignal);
      })
      .catch((error) => console.warn("OneSignal", error));
  }, [id]);

  return (
    <Script
      src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
      strategy="afterInteractive"
    />
  );
}