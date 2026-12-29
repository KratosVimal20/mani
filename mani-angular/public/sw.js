/* Shows bill reminders, also when MANI is closed. It does not store or change any pages. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch { /* shown with the default text */ }
  // iPhones withdraw the permission from apps that receive a push and show nothing, so always show one.
  e.waitUntil(self.registration.showNotification(m.title || 'MANI', { body: m.body || 'You have a bill coming up.', icon: 'icons/icon-192.png', tag: 'bills' }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open.length) return open[0].focus();
    return self.clients.openWindow(new URL('./#/recurring', self.registration.scope).href);
  })());
});
