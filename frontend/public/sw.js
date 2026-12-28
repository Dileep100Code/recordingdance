/* Sankranti 2027 Recording Dance — Mobile Web Push Service Worker */

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "🔥 New Recording Dance Uploaded!",
    body: "Tap to view location & directions on Sankranti 2027",
    icon: "/images/sankranti-logo.jpg",
    badge: "/images/sankranti-logo.jpg",
    image: "/images/sankranti-logo.jpg",
    tag: "sankranti-2027-upload",
    url: "/",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      data.body = event.data.text() || data.body;
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || "/images/sankranti-logo.jpg",
    badge: data.badge || "/images/sankranti-logo.jpg",
    image: data.image || "/images/sankranti-logo.jpg",
    tag: data.tag || "sankranti-2027-upload",
    renotify: true,
    vibrate: [180, 80, 180],
    requireInteraction: false,
    data: {
      url: data.url || "/",
      spot_id: data.spot_id || null,
    },
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate?.(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
