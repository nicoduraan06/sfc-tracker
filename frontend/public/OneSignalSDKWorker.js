// Apunta a qué hora llega cada aviso a este móvil, también con la app cerrada.
// Enseñar el aviso es cosa de OneSignal; si esto falla, no le afecta.
self.addEventListener("push", (e) => {
  e.waitUntil(
    (async () => {
      const aviso = e.data?.json()?.custom?.i;
      const sub = await self.registration.pushManager.getSubscription();
      if (!aviso || !sub) return;
      await fetch("/api/aviso-recibido", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aviso, movil: sub.endpoint.slice(-16) }),
      });
    })().catch(() => {}),
  );
});

importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
