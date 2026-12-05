/**
 * Service worker for installation and offline use. Local assets are cache-first, and other same-origin files are network-first.
 */
const CACHE_PREFIX = 'prp-';
const CACHE = 'prp-1.13.16';
// vendor/supabase.js is intentionally omitted so visitors who never sign in never download it.
const SHELL = [
  "./",
  "index.html",
  "css/tokens.css",
  "css/styles.css",
  "fonts/inter-latin.woff2",
  "fonts/inter-latin-ext.woff2",
  "fonts/oxanium-latin.woff2",
  "fonts/oxanium-latin-ext.woff2",
  "manifest.json",
  "icon.svg",
  "favicon.png",
  "assets/backgrounds/orbital.svg",
  "assets/backgrounds/stars.svg",
  "assets/backgrounds/moons.svg",
  "assets/cubes/2.webp",
  "assets/modes/classic.svg",
  "assets/modes/platform.svg",
  "assets/ranks/classic-1.webp",
  "assets/ranks/classic-2.webp",
  "assets/ranks/classic-3.webp",
  "assets/ranks/classic-4.webp",
  "assets/ranks/classic-5.webp",
  "assets/ranks/platformer-1.webp",
  "assets/ranks/platformer-2.webp",
  "assets/ranks/platformer-3.webp",
  "assets/ranks/platformer-4.webp",
  "assets/ranks/platformer-5.webp",
  "vendor/Sortable.min.js",
  "js/config.js",
  "js/data-styles.js",
  "js/i18n.js",
  "js/utils.js",
  "js/level-rating.js",
  "js/estimate.js",
  "js/state.js",
  "js/wishlist-runs.js",
  "js/demonlist.js",
  "js/api.js",
  "js/ranking-sync.js",
  "js/sheet.js",
  "js/nlw.js",
  "js/relay.js",
  "js/gd.js",
  "js/cloud.js",
  "js/account.js",
  "js/cloud-model.js",
  "js/sync.js",
  "js/public-view.js",
  "js/local-migration.js",
  "js/components/help-tip.js",
  "js/components/faces.js",
  "js/components/empty-list.js",
  "js/components/deaths-input.js",
  "js/components/duration-input.js",
  "js/components/number-step.js",
  "js/components/nlw-tier.js",
  "js/components/list-view.js",
  "js/components/rating-input.js",
  "js/components/levels.js",
  "js/components/wishlists.js",
  "js/components/wishlist-runs-ui.js",
  "js/notifications.js",
  "js/components/search.js",
  "js/components/timeline.js",
  "js/components/rankings.js",
  "js/components/compare.js",
  "js/components/estimate-place.js",
  "js/components/estimate-screen.js",
  "js/components/estimate-form.js",
  "js/components/compare-screen.js",
  "js/components/stats.js",
  "js/components/home.js",
  "js/components/level-form-guard.js",
  "js/components/dialogs.js",
  "js/components/thumbnail-viewer.js",
  "js/components/local-data.js",
  "js/components/account-ui.js",
  "js/components/shell.js",
  "js/render.js",
  "js/events.js",
  "js/app-update.js",
  "js/main.js"
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      // Other apps on the same origin keep their caches; only this app's older versions go.
      .then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => clients.claim())
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  // Revalidate so a new deploy's cache is never filled from an old deploy's HTTP cache entry
  const res = await fetch(request, { cache: 'no-cache' });
  // Cache writes can fail, for example when storage is full or the response is partial.
  if (res.ok) await cache.put(request, res.clone()).catch(() => {});
  return res;
}

function networkFirst(request) {
  return fetch(request, { cache: 'no-cache' })
    .then(res => {
      // An error page must never replace the good copy that offline mode falls back to
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(request, copy));
      }
      return res;
    })
    .catch(() => caches.match(request));
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const assetsPath = new URL('assets/', location.href).pathname;
  e.respondWith(url.pathname.startsWith(assetsPath) ? cacheFirst(e.request) : networkFirst(e.request));
});
