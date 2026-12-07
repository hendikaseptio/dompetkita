/**
 * Service Worker DompetKita v4
 *
 * Strategi:
 * - Navigasi (HTML): network-first → fallback cache per-URL → offline.html.
 * - XHR Inertia (GET + header X-Inertia): network-first → fallback cache
 *   terpisah (cache kunci per-URL, agar tidak bentrok dengan cache HTML).
 * - Aset statis (termasuk aset dev Vite): stale-while-revalidate.
 * - Request non-GET (POST/PUT/DELETE) dibiarkan ke jaringan; kegagalannya
 *   ditangani aplikasi sebagai antrian offline (lihat lib/offline-sync.ts).
 */
// v4: cache lama (v3) otomatis dibuang saat activate — memaksa klien memakai
// aset terbaru setelah deploy (mencegah bundle basi bertemu API baru).
const VERSION = 'v4';
const STATIC_CACHE = `dompetkita-${VERSION}-static`;
const PAGE_CACHE = `dompetkita-${VERSION}-pages`;
const XHR_CACHE = `dompetkita-${VERSION}-xhr`;
const OFFLINE_URL = '/offline.html';
const KEEP_CACHES = [STATIC_CACHE, PAGE_CACHE, XHR_CACHE];

const PRECACHE_ASSETS = [
    OFFLINE_URL,
    '/manifest.webmanifest',
    '/favicon.svg',
    '/favicon.ico',
    '/apple-touch-icon.png',
    '/icons/icon-192x192.png',
    '/icons/icon-512x512.png',
    '/icons/icon-maskable-192x192.png',
    '/icons/icon-maskable-512x512.png',
];

const STATIC_EXTENSIONS = [
    '.css',
    '.js',
    '.mjs',
    '.cjs',
    '.jsx',
    '.tsx',
    '.ts',
    '.map',
    '.woff',
    '.woff2',
    '.ttf',
    '.otf',
    '.eot',
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.avif',
    '.svg',
    '.ico',
];

const STATIC_PREFIXES = [
    '/icons/',
    '/build/',
    // Aset dev Vite (mode `npm run dev`) agar tetap bisa dipakai offline.
    '/resources/',
    '/node_modules/',
    '/@',
    '/__laravel_vite_plugin__/',
];

function isStaticAsset(pathname) {
    if (pathname === '/manifest.webmanifest') {
        return true;
    }

    if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
        return true;
    }

    return STATIC_EXTENSIONS.some((extension) => pathname.endsWith(extension));
}

// Install event: Pre-cache shell assets & skip waiting
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(STATIC_CACHE)
            .then((cache) => cache.addAll(PRECACHE_ASSETS))
            .then(() => self.skipWaiting()),
    );
});

// Activate event: Clean up old caches & claim clients
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((cacheNames) =>
                Promise.all(
                    cacheNames.map((name) =>
                        KEEP_CACHES.includes(name)
                            ? undefined
                            : caches.delete(name),
                    ),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

async function networkFirstPage(request) {
    try {
        const response = await fetch(request);
        if (response && response.ok) {
            const cache = await caches.open(PAGE_CACHE);
            await cache.put(request, response.clone());
        }
        return response;
    } catch {
        const cache = await caches.open(PAGE_CACHE);
        const cached = await cache.match(request);
        if (cached) {
            return cached;
        }

        const offline = await caches
            .open(STATIC_CACHE)
            .then((staticCache) => staticCache.match(OFFLINE_URL));

        return (
            offline ||
            new Response('Anda sedang offline.', {
                status: 503,
                statusText: 'Offline',
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
        );
    }
}

async function networkFirstInertia(request) {
    try {
        const response = await fetch(request);
        if (response && response.ok) {
            const cache = await caches.open(XHR_CACHE);
            await cache.put(request, response.clone());
        }
        return response;
    } catch {
        const cache = await caches.open(XHR_CACHE);
        const cached = await cache.match(request);
        if (cached) {
            return cached;
        }

        // Belum pernah dikunjungi saat online — biarkan Inertia menangani
        // sebagai galat jaringan (aplikasi lalu menawarkan antrian offline).
        return new Response(JSON.stringify({ message: 'Offline' }), {
            status: 503,
            statusText: 'Offline',
            headers: { 'Content-Type': 'application/json' },
        });
    }
}

async function staleWhileRevalidate(request) {
    const cache = await caches.open(STATIC_CACHE);
    const cached = await cache.match(request);

    const networkPromise = fetch(request)
        .then((response) => {
            if (response && response.ok) {
                cache.put(request, response.clone());
            }
            return response;
        })
        .catch(() => cached);

    return cached || networkPromise;
}

// Fetch event
self.addEventListener('fetch', (event) => {
    const { request } = event;

    // Non-GET (POST/PUT/DELETE) dibiarkan ke jaringan; kegagalannya menjadi
    // pemicu antrian offline di sisi aplikasi.
    if (request.method !== 'GET') {
        return;
    }

    if (!request.url.startsWith('http')) {
        return;
    }

    const url = new URL(request.url);

    // Hanya tangani same-origin; biarkan eksternal (mis. font CDN) normal.
    if (url.origin !== self.location.origin) {
        return;
    }

    // Jangan cache diri sendiri agar update SW tetap berjalan.
    if (url.pathname === '/sw.js') {
        return;
    }

    // Navigasi (HTML halaman)
    if (request.mode === 'navigate') {
        event.respondWith(networkFirstPage(request));
        return;
    }

    // XHR Inertia (GET) — cache terpisah dari cache HTML.
    if (request.headers.get('X-Inertia') === 'true') {
        event.respondWith(networkFirstInertia(request));
        return;
    }

    // Aset statis (gambar, font, css/js termasuk aset dev Vite)
    if (isStaticAsset(url.pathname)) {
        event.respondWith(staleWhileRevalidate(request));
        return;
    }

    // Default: network dengan fallback cache
    event.respondWith(fetch(request).catch(() => caches.match(request)));
});

// Listen for message events (e.g. force skipWaiting)
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});
