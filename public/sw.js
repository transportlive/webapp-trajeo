/*
 * Notifications, and nothing else: no `fetch`, so no page and no answer of the server is
 * ever kept or changed here.
 */
const ID = /^[\w:.~-]{1,120}$/;

/** The page of a message, always one of this site. */
function pathOf(data) {
  const { type, alertId, routeId, stopId } = data ?? {};
  if (type === 'commute' && ID.test(alertId)) return `/board/alerts/${encodeURIComponent(alertId)}`;
  if (typeof routeId === 'string') return `/line/${encodeURIComponent(routeId)}`;
  if (typeof stopId === 'string') return `/stop/${encodeURIComponent(stopId)}`;
  return '/following';
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch {
    // Shown without its text: a browser asks for one notification for each message.
  }
  const data = message.data ?? {};
  event.waitUntil(
    self.registration.showNotification(String(message.title ?? 'Trajeo'), {
      body: String(message.body ?? ''),
      icon: '/icon-192.png',
      // The news about one journey takes the place of the news before it.
      ...(data.alertId ? { tag: `commute-${data.alertId}`, renotify: true } : null),
      data,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { data } = event.notification;
  event.waitUntil(
    (async () => {
      const [page] = await self.clients.matchAll({ type: 'window' });
      if (!page) return self.clients.openWindow(pathOf(data));
      // An open page keeps its session: it goes there by itself.
      page.postMessage({ type: 'notification', data });
      return page.focus();
    })(),
  );
});
