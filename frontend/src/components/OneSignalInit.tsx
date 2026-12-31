"use client";

import Script from "next/script";
import { useEffect } from "react";
import { apagarChrome, desvincularApp, guardarMovilDeLaApp, vincularApp } from "@/lib/appAndroid";
import { conPlazo, getOneSignal, terminarAlta } from "@/lib/onesignal";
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
        const entrar = OneSignal.login(id);
        if ((await app) === "vinculada") {
          await conPlazo(entrar, 10_000).catch(() => null); // aunque falle, Chrome se apaga igual
          return apagarChrome(OneSignal);
        }
        await entrar;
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