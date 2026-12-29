const CACHE_NAME = 'lumiqe-public-v3';
const STATIC_ASSETS = ['/manifest.json'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((key) => key.startsWith('lumiqe-') && key !== CACHE_NAME)
                .map((key) => caches.delete(key))
        ))
    );
    self.clients.claim();
});

function isPublicAsset(url) {
    return url.pathname === '/manifest.json' || url.pathname.startsWith('/_next/static/');
}

function canCache(response) {
    const cacheControl = response.headers.get('cache-control') || '';
    return response.ok && response.type !== 'opaque' &&
        !/\b(private|no-store|no-cache)\b/i.test(cacheControl);
}

// ─── Push Notification Handler ────────────────────────────
self.addEventListener('push', (event) => {
    let data = { title: 'Lumiqe', body: 'You have a new notification', url: '/' };
    try {
        data = event.data ? event.data.json() : data;
    } catch {
        // Use defaults if JSON parsing fails
    }

    event.waitUntil(
        self.registration.showNotification(data.title, {
            body: data.body,
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            data: { url: data.url || '/' },
            vibrate: [100, 50, 100],
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = event.notification.data?.url || '/';
    event.waitUntil(
        self.clients.matchAll({ type: 'window' }).then((clients) => {
            for (const client of clients) {
                if (client.url.includes(url) && 'focus' in client) {
                    return client.focus();
                }
            }
            return self.clients.openWindow(url);
        })
    );
});

// ─── Fetch Handler ────────────────────────────────────────
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.method !== 'GET') return;

    if (request.method !== 'GET' || url.origin !== self.location.origin || !isPublicAsset(url)) return;

    event.respondWith(caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
            if (canCache(response)) {
                const copy = response.clone();
                event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
            }
            return response;
        });
    }));
});
