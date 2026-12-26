// Ambient Service Worker types compatible with tsconfig's DOM lib (no global no-default-lib override)
interface PrecacheEntry {
  url: string;
  revision: string | null;
}

interface SWClient {
  id: string;
  url: string;
  focused?: boolean;
  focus?: () => Promise<SWClient>;
  postMessage: (message: unknown) => void;
}

interface SWClients {
  claim: () => Promise<void>;
  matchAll: (options?: { type?: string; includeUncontrolled?: boolean }) => Promise<SWClient[]>;
  openWindow: (url: string) => Promise<SWClient | null>;
}

interface ExtendableEventLike extends Event {
  waitUntil: (promise: Promise<unknown>) => void;
}

interface FetchEventLike extends ExtendableEventLike {
  request: Request;
  respondWith: (response: Promise<Response> | Response) => void;
}

interface SyncEventLike extends ExtendableEventLike {
  tag: string;
}

interface MessageEventLike extends ExtendableEventLike {
  data: {
    type?: string;
    pendingChanges?: boolean;
    pendingCount?: number;
    linkedEmail?: string | null;
  } | null;
}

interface NotificationEventLike extends ExtendableEventLike {
  notification: {
    close: () => void;
  };
}

interface SWRegistration {
  showNotification?: (
    title: string,
    options?: {
      body?: string;
      icon?: string;
      badge?: string;
      tag?: string;
      renotify?: boolean;
      data?: Record<string, unknown>;
    }
  ) => Promise<void>;
}

interface SWGlobalScope {
  __WB_MANIFEST?: Array<PrecacheEntry | string>;
  location: Location;
  caches: CacheStorage;
  clients: SWClients;
  registration: SWRegistration;
  skipWaiting: () => Promise<void>;
  addEventListener: (
    type: string,
    listener: (event: any) => void
  ) => void;
}

declare global {
  interface Window {
    __WB_MANIFEST?: Array<PrecacheEntry | string>;
  }
}

const sw = self as unknown as SWGlobalScope;

const PRECACHE_NAME = 'gbels-app-precache-v2';
const RUNTIME_CACHE_NAME = 'gbels-runtime-cache-v2';
const SYNC_META_CACHE = 'gbels-drive-sync-meta';
const AUTH_CACHE_NAME = 'gbels-auth-persistence-v1';
const SYNC_META_KEY = '/__gbels_drive_queue_meta.json';
const DRIVE_BG_SYNC_TAG = 'gbels-drive-auto-backup';

interface StoredQueueMeta {
  pendingChanges: boolean;
  pendingCount: number;
  linkedEmail: string | null;
  updatedAt: string;
}

async function saveQueueMeta(meta: StoredQueueMeta): Promise<void> {
  try {
    const cache = await sw.caches.open(SYNC_META_CACHE);
    await cache.put(
      SYNC_META_KEY,
      new Response(JSON.stringify(meta), {
        headers: { 'Content-Type': 'application/json' }
      })
    );
  } catch {
    // Ignore cache write errors
  }
}

async function readQueueMeta(): Promise<StoredQueueMeta | null> {
  try {
    const cache = await sw.caches.open(SYNC_META_CACHE);
    const res = await cache.match(SYNC_META_KEY);
    if (!res) return null;
    return (await res.json()) as StoredQueueMeta;
  } catch {
    return null;
  }
}

function getManifestUrls(): string[] {
  // Literal `self.__WB_MANIFEST` required by vite-plugin-pwa injectManifest
  const entries = self.__WB_MANIFEST;
  if (!Array.isArray(entries)) return [];
  return entries
    .map(entry => (typeof entry === 'string' ? entry : entry?.url))
    .filter((u): u is string => typeof u === 'string' && u.length > 0);
}

sw.addEventListener('install', (event: ExtendableEventLike) => {
  event.waitUntil(
    (async () => {
      const urls = Array.from(new Set(['/', '/index.html', ...getManifestUrls()]));
      try {
        const cache = await sw.caches.open(PRECACHE_NAME);
        await Promise.allSettled(
          urls.map(async url => {
            try {
              const req = new Request(url, { cache: 'reload' });
              const resp = await fetch(req);
              if (resp && resp.ok) {
                await cache.put(url, resp);
              }
            } catch {
              // Skip individual uncacheable entries
            }
          })
        );
      } finally {
        await sw.skipWaiting();
      }
    })()
  );
});

async function warmAppShellCache(): Promise<void> {
  const urls = Array.from(new Set(['/', '/index.html', ...getManifestUrls()]));
  try {
    const [precache, runtime] = await Promise.all([
      sw.caches.open(PRECACHE_NAME),
      sw.caches.open(RUNTIME_CACHE_NAME)
    ]);
    await Promise.allSettled(
      urls.map(async url => {
        try {
          const resp = await fetch(new Request(url, { cache: 'no-cache' }));
          if (resp && resp.ok) {
            await precache.put(url, resp.clone());
            await runtime.put(url, resp);
          }
        } catch {
          // Ignore while offline
        }
      })
    );
  } catch {
    // Ignore cache warm errors
  }
}

sw.addEventListener('activate', (event: ExtendableEventLike) => {
  event.waitUntil(
    (async () => {
      const keys = await sw.caches.keys();
      await Promise.all(
        keys
          .filter(
            k =>
              k !== PRECACHE_NAME &&
              k !== RUNTIME_CACHE_NAME &&
              k !== SYNC_META_CACHE &&
              k !== AUTH_CACHE_NAME
          )
          .map(k => sw.caches.delete(k))
      );
      await sw.clients.claim();
    })()
  );
});

sw.addEventListener('message', (event: MessageEventLike) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'SKIP_WAITING') {
    sw.skipWaiting();
    return;
  }

  if (data.type === 'GBELS_WARM_OFFLINE_CACHE') {
    event.waitUntil(warmAppShellCache());
    return;
  }

  if (data.type === 'GBELS_QUEUE_STATE') {
    event.waitUntil(
      saveQueueMeta({
        pendingChanges: Boolean(data.pendingChanges),
        pendingCount: Number(data.pendingCount || 0),
        linkedEmail: data.linkedEmail || null,
        updatedAt: new Date().toISOString()
      })
    );
  }
});

async function notifyClientsToSync(): Promise<boolean> {
  const windowClients = await sw.clients.matchAll({
    type: 'window',
    includeUncontrolled: true
  });

  if (windowClients.length > 0) {
    windowClients.forEach(client => {
      client.postMessage({ type: 'GBELS_TRIGGER_DRIVE_SYNC' });
    });
    return true;
  }

  const meta = await readQueueMeta();
  if (meta?.pendingChanges && sw.registration?.showNotification) {
    try {
      await sw.registration.showNotification('GBELS AGSPM: Internet Back Online', {
        body: `${meta.pendingCount || 'Pending'} school record update(s) ready for Google Drive upload. Tap once to sync automatically.`,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: 'gbels-drive-pending-sync',
        renotify: true,
        data: { triggerSync: true }
      });
    } catch {
      // Notification permission not granted or unsupported
    }
  }
  return false;
}

sw.addEventListener('sync', (event: SyncEventLike) => {
  if (event.tag === DRIVE_BG_SYNC_TAG) {
    event.waitUntil(notifyClientsToSync());
  }
});

sw.addEventListener('periodicsync', (event: SyncEventLike) => {
  if (event.tag === DRIVE_BG_SYNC_TAG) {
    event.waitUntil(notifyClientsToSync());
  }
});

sw.addEventListener('notificationclick', (event: NotificationEventLike) => {
  event.notification?.close();
  event.waitUntil(
    (async () => {
      const windowClients = await sw.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
      });
      if (windowClients.length > 0) {
        const client = windowClients[0];
        if (typeof client.focus === 'function') {
          await client.focus();
        }
        client.postMessage({ type: 'GBELS_TRIGGER_DRIVE_SYNC' });
      } else {
        const opened = await sw.clients.openWindow('/');
        if (opened) {
          opened.postMessage({ type: 'GBELS_TRIGGER_DRIVE_SYNC' });
        }
      }
    })()
  );
});

function shouldBypassCache(url: URL): boolean {
  if (url.origin !== sw.location.origin) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname === SYNC_META_KEY) return true;
  return false;
}

sw.addEventListener('fetch', (event: FetchEventLike) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url: URL;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (shouldBypassCache(url)) return;

  // Navigation requests: fast network-first (3s timeout) with cached app shell fallback for 100% offline launch
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timerId = controller ? setTimeout(() => controller.abort(), 3000) : null;
        try {
          const networkResp = await fetch(
            req,
            controller ? { signal: controller.signal } : undefined
          );
          if (timerId !== null) clearTimeout(timerId);
          if (networkResp && networkResp.ok) {
            const cache = await sw.caches.open(RUNTIME_CACHE_NAME);
            cache.put(req, networkResp.clone()).catch(() => {});
            cache.put('/index.html', networkResp.clone()).catch(() => {});
            cache.put('/', networkResp.clone()).catch(() => {});
            return networkResp;
          }
          throw new Error('Navigation network response not ok');
        } catch {
          if (timerId !== null) clearTimeout(timerId);
          const [precache, runtime] = await Promise.all([
            sw.caches.open(PRECACHE_NAME),
            sw.caches.open(RUNTIME_CACHE_NAME)
          ]);
          return (
            (await runtime.match(req, { ignoreSearch: true })) ||
            (await runtime.match('/index.html')) ||
            (await runtime.match('/')) ||
            (await precache.match('/index.html')) ||
            (await precache.match('/')) ||
            (await precache.match('./index.html')) ||
            new Response('Offline - Please reopen GBELS AGSPM', { status: 503 })
          );
        }
      })()
    );
    return;
  }

  // Static same-origin assets: cache-first with background refresh
  event.respondWith(
    (async () => {
      const [precache, runtime] = await Promise.all([
        sw.caches.open(PRECACHE_NAME),
        sw.caches.open(RUNTIME_CACHE_NAME)
      ]);
      const cached =
        (await precache.match(req)) ||
        (await runtime.match(req)) ||
        (await precache.match(req, { ignoreSearch: true })) ||
        (await runtime.match(req, { ignoreSearch: true }));

      const networkFetch = fetch(req)
        .then(resp => {
          if (resp && resp.ok) {
            runtime.put(req, resp.clone()).catch(() => {});
          }
          return resp;
        })
        .catch(() => null);

      if (cached) {
        return cached;
      }

      const fresh = await networkFetch;
      return fresh || new Response('', { status: 504 });
    })()
  );
});

export {};
