/*
 * Service worker de GP Bolsas: solo recibe las notificaciones push y abre la pantalla
 * que corresponde al tocarlas. No guarda paginas ni funciona sin conexion: los datos son en vivo.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    // Sin datos legibles se muestra igual: el navegador exige una notificacion por cada push.
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || "GP Bolsas", {
      body: d.cuerpo || "",
      tag: d.tag || undefined,
      renotify: Boolean(d.tag),
      icon: "/pwa/icono-192.png",
      data: { url: d.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Solo pantallas del sistema.
  const destino = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin);
  const url = destino.origin === self.location.origin ? destino.href : self.location.origin;
  e.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Las teles usan el mismo dominio: no se les cambia la pantalla.
      const ventana = ventanas.find((v) => !new URL(v.url).pathname.startsWith("/tv"));
      if (ventana) {
        try {
          // Primero navegar: si no se puede, el toque todavia sirve para abrir una ventana nueva.
          await ventana.navigate(url);
          await ventana.focus();
          return;
        } catch {
          // No se pudo reusar la ventana: se abre otra.
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
