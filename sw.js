```javascript
/**
 * Nom du cache pour cette application
 */
const CACHE_NAME = 'by-papouch-v1';

/**
 * Liste des ressources statiques à mettre en cache lors de l'installation
 */
const ASSETS = [
    '/',
    '/index.html',
    '/assets/css/main.css',
    '/assets/css/utils.css',
    '/assets/css/components/chat.css',
    '/assets/css/components/modal.css',
    '/assets/css/components/sidebar.css',
    '/assets/css/components/onboarding.css',
    'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Sora:wght@600;700;800&display=swap'
];

/**
 * Vérifie si la requête est pour une ressource statique et la met en cache
 * @param {Request} request - La requête à traiter
 * @returns {Promise<Response>} - La réponse de la requête
 */
async function handleCacheFirst(request) {
    const cache = await caches.open(CACHE_NAME);
    try {
        // Tente d'obtenir la réponse depuis le cache
        const cachedResponse = await cache.match(request);
        if (cachedResponse) return cachedResponse;

        // Si pas trouvé dans le cache, récupère la réponse du réseau et la stocke en cache
        const networkResponse = await fetch(request);
        await cache.put(request, networkResponse.clone());
        return networkResponse;
    } catch {
        // En cas d'erreur, tente de récupérer depuis le cache (Cache-First)
        return cache.match(request);
    }
}

/**
 * Vérifie si la requête est pour une ressource statique et met en cache
 * @param {Request} request - La requête à traiter
 * @returns {Promise<Response>} - La réponse de la requête
 */
async function handleNetworkFirst(request) {
    try {
        // Tente d'obtenir la réponse depuis le réseau
        const networkResponse = await fetch(request);
        // Si succès, stocke la réponse en cache pour une utilisation future
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, networkResponse.clone());
        return networkResponse;
    } catch {
        // En cas d'erreur, tente de récupérer depuis le cache (Network-First)
        const cache = await caches.open(CACHE_NAME);
        return cache.match(request);
    }
}

/**
 * Gestionnaire d'événement install
 * @param {ExtendableEvent} event - L'événement install
 */
self.addEventListener('install', async (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ASSETS))
            .then(() => self.skipWaiting())
    );
});

/**
 * Gestionnaire d'événement activate
 * @param {ExtendableEvent} event - L'événement activate
 */
self.addEventListener('activate', async (event) => {
    // Supprime les anciens caches non nécessaires
    const cacheNames = await caches.keys();
    const promises = cacheNames.map(cacheName => {
        if (cacheName !== CACHE_NAME) return caches.delete(cacheName);
        return Promise.resolve();
    });
    event.waitUntil(Promise.all(promises));
    self.clients.claim(); // Forcé le service worker à prendre en charge immédiatement les clients
});

/**
 * Gestionnaire d'événement fetch
 * @param {FetchEvent} event - L'événement fetch
 */
self.addEventListener('fetch', (event) => {
    const request = event.request;

    // Ignorer les requêtes non HTTP/HTTPS
    if (!request.url.startsWith(self.location.origin)) return;

    // Ignorer les requêtes API sensibles
    if (request.url.includes('/api/') || request.url.includes('//localhost')) {
        event.respondWith(handleNetworkFirst(request));
        return;
    }

    // Pour les ressources statiques, utiliser la stratégie Cache-First
    event.respondWith(handleCacheFirst(request));
});

