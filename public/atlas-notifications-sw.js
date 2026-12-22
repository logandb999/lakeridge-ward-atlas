// No fetch interceptor: private household data is never cached by this worker.
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch { return; }
  if (!data || typeof data.title !== 'string') return;
  const path = data.path === '/?setup=directory' ? data.path : '/';
  event.waitUntil(self.registration.showNotification(data.title, {
    body: typeof data.body === 'string' ? data.body : '',
    icon: '/atlas-icon-192.png', data: { path }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.path === '/?setup=directory' ? '/?setup=directory' : '/', self.location.origin);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for (const client of windows) {
      if (client.url === url.href) return client.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
