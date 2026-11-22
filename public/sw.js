// Service worker chỉ lo thông báo nhắc học (Web Push). Không cache trang nào.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'SealIELTS';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'Time for a quick IELTS session.',
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      tag: data.tag || 'sealielts-reminder',
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin);
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const same = wins.find(w => new URL(w.url).origin === target.origin);
      if (same) {
        await same.focus();
        if (same.url !== target.href && 'navigate' in same) await same.navigate(target.href).catch(() => {});
        return;
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
