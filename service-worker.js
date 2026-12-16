"use strict";

self.addEventListener("push", (event) => {
  event.waitUntil(self.registration.showNotification("MindfulMe", {
    body: "Neue Nachricht oder Anfrage",
    icon: new URL("icon-192.png", self.registration.scope).href,
    tag: "mindfulme-inbox",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url.startsWith(self.registration.scope));
    if (existing) {
      existing.postMessage({ type: "mindfulme-open-inbox" });
      await existing.focus();
    } else {
      const url = new URL(self.registration.scope);
      url.searchParams.set("inbox", "1");
      await self.clients.openWindow(url.href);
    }
  })());
});
