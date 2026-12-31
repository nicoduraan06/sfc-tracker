"use client";

import { useEffect, useState } from "react";
import PreferenciasAvisos from "@/components/PreferenciasAvisos";
import { desvincularApp } from "@/lib/appAndroid";
import { pedirInstalar } from "@/lib/instalar";
import { activarAvisos, apuntarDesactivados, esAppInstalada, getOneSignal, movilApp, suscrito, terminarAlta, type OneSignalApi } from "@/lib/onesignal";
import { supabase } from "@/lib/supabase";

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
    !movilApp() && // con la app de Android, el permiso de Chrome da igual
    typeof Notification !== "undefined" &&
    Notification.permission === "denied"
  ) {
    return "bloqueado";
  }
  // Solo "activo" si le pueden llegar: OneSignal dice optedIn aunque no lo haya registrado
  return suscrito(os) ? "activo" : "inactivo";
}

// conPreferencias=false: solo activar/desactivar (el perfil muestra las
// preferencias aparte, aunque los avisos aún no estén activados en este móvil)
export default function BotonNotificaciones({ conPreferencias = true }: { conPreferencias?: boolean }) {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [trabajando, setTrabajando] = useState(false);
  const [prueba, setPrueba] = useState<string | null>(null);
  const [fallo, setFallo] = useState<"sin-alta" | "cancelado" | null>(null);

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
      os.User.PushSubscription.addEventListener("change", () => {
        if (!cancelado) setEstado(calcular(os));
      });
      // Con permiso ya dado (p. ej. en la bienvenida), se termina el alta sin pedir otro toque
      if (calcular(os) === "inactivo") await terminarAlta(os);
      if (!cancelado) setEstado(calcular(os));
    }

    leer();
    return () => {
      cancelado = true;
    };
  }, []);

  async function cambiar(activar: boolean) {
    setTrabajando(true);
    try {
      if (activar) {
        // Sin esperar a nada antes: el aviso de permiso tiene que salir del toque
        const r = await activarAvisos();
        setFallo(r === "sin-alta" ? "sin-alta" : r === "cancelado" ? "cancelado" : null);
        const os = await getOneSignal();
        if (os) setEstado(calcular(os));
        else if (r === "bloqueados") setEstado("bloqueado");
        return;
      }
      const os = await getOneSignal();
      if (!os) return;
      apuntarDesactivados(true);
      await Promise.all([desvincularApp(), os.User.PushSubscription.optOut()]);
      setEstado(calcular(os));
    } catch (error) {
      console.warn("Notificaciones", error);
    } finally {
      setTrabajando(false);
    }
  }

  // Vuelve a vincular este móvil con la cuenta y pide al servidor un aviso de prueba
  async function probar() {
    setTrabajando(true);
    setPrueba(null);
    try {
      const { data } = await supabase.auth.getSession();
      const sesion = data.session;
      if (!sesion) {
        setPrueba("Entra con tu cuenta para probar los avisos.");
        return;
      }
      const os = await getOneSignal();
      await os?.login(sesion.user.id);
      const r = await fetch("/api/probar-avisos", {
        method: "POST",
        headers: { Authorization: `Bearer ${sesion.access_token}` },
      });
      if (!r.ok) {
        setPrueba("No se ha podido hacer la prueba. Inténtalo en un rato.");
        return;
      }
      const d: {
        preferencias: Record<string, boolean | null> | null;
        dispositivos: { id: string; activo: boolean }[];
        enviado: boolean;
        errores: unknown;
      } = await r.json();
      const esteId = movilApp() ?? os?.User.PushSubscription.id;
      const este = d.dispositivos.find((x) => x.id === esteId);
      const activos = d.dispositivos.filter((x) => x.activo).length;
      const apagados = Object.entries(d.preferencias ?? {})
        .filter(([, v]) => v === false)
        .map(([k]) => ({ avisos_directo: "partido", avisos_porra: "porra", avisos_club: "club", avisos_gachapon: "tirada gratis" })[k] ?? k);

      const lineas: string[] = [];
      if (!este) lineas.push("Este móvil no estaba vinculado a tu cuenta. Ya lo he vinculado: vuelve a probar en unos segundos.");
      else if (!este.activo) lineas.push("Este móvil está vinculado, pero dado de baja. Desactiva y vuelve a activar los avisos.");
      if (d.enviado) lineas.push(`Aviso de prueba enviado a ${activos} dispositivo${activos === 1 ? "" : "s"}. Si no te llega en un minuto, revisa las notificaciones del navegador o de la app en los ajustes del móvil (y el modo No molestar).`);
      else lineas.push("OneSignal no tiene ningún dispositivo activo con tu cuenta, así que no te puede llegar nada.");
      if (apagados.length) lineas.push(`Tienes apagados los avisos de: ${apagados.join(", ")}.`);
      setPrueba(lineas.join(" "));
    } catch (error) {
      console.warn("Prueba de avisos", error);
      setPrueba("No se ha podido hacer la prueba. Inténtalo en un rato.");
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
        <div className="flex items-center justify-between gap-3">
          <p className="text-texto-2">En iPhone y iPad los avisos solo funcionan con la app instalada.</p>
          <button
            type="button"
            onClick={pedirInstalar}
            className="shrink-0 rounded-full bg-sevilla px-4 py-2 font-bold text-white transition-transform active:scale-95"
          >
            Instalar
          </button>
        </div>
      )}

      {estado === "bloqueado" && (
        <p className="text-texto-2">
          {esAppInstalada()
            ? "Las notificaciones de PÍSALO están bloqueadas en este móvil. Actívalas en Ajustes del móvil › Aplicaciones › PÍSALO › Notificaciones y vuelve a abrir la app."
            : "Has bloqueado las notificaciones de esta web. Para recibirlas, actívalas en los ajustes del navegador o del móvil."}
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
            {trabajando ? "Activando…" : "Activar avisos"}
          </button>
        </div>
      )}
      {estado === "inactivo" && fallo === "cancelado" && (
        <p className="mt-2 text-xs text-texto-2">
          No ha salido el aviso para dar permiso.{" "}
          {esAppInstalada()
            ? "Mira en Ajustes del móvil › Aplicaciones › PÍSALO › Notificaciones que estén permitidas y vuelve a darle a Activar avisos. Si sigue igual, actívalos desde la web en Chrome: valen también para la app."
            : "Vuelve a darle a Activar avisos y, cuando salga, toca Permitir."}
        </p>
      )}
      {estado === "inactivo" && fallo === "sin-alta" && (
        <p className="mt-2 text-xs text-texto-2">
          {/iphone|ipad|ipod|macintosh/i.test(navigator.userAgent)
            ? "Has dado permiso, pero el iPhone aún no ha terminado de darse de alta en los avisos. Cierra la app del todo, vuelve a abrirla y, si sigue así, dale otra vez a Activar avisos."
            : "Has dado permiso, pero este móvil no ha conseguido darse de alta en los avisos. Suele arreglarse actualizando Chrome y los «Servicios de Google Play» desde Play Store y reiniciando el móvil. Después, vuelve a darle a Activar avisos."}
        </p>
      )}

      {estado === "activo" && (
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold text-exito">Avisos activados ✓</p>
          <button
            type="button"
            onClick={probar}
            disabled={trabajando}
            className="ml-auto text-texto-2 underline-offset-2 transition-colors hover:text-texto hover:underline disabled:opacity-60"
          >
            Probar
          </button>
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
      {estado === "activo" && prueba && <p className="mt-2 text-xs text-texto-2">{prueba}</p>}
      {estado === "activo" && conPreferencias && <PreferenciasAvisos />}
      </div>
    </div>
  );
}