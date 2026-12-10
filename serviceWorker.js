// Garde la page d'accueil sur l'appareil pour ouvrir l'app sans réseau. L'app chiffrée, elle, est gardée par index.html.
// Le réseau passe d'abord : une nouvelle version publiée s'ouvre dès le lancement suivant.
const SHELL_CACHE = 'modelerShell';
const SHELL_FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const NETWORK_TIMEOUT_MILLISECONDS = 4000;
const SHELL_ADDRESSES = new Set(SHELL_FILES.map((name) => new URL(name, self.registration.scope).href));

// Donne l'adresse gardée qui correspond à une demande, ou null si ce fichier n'est pas à nous (pages de test voisines).
function shellAddressOf(request) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  const address = url.origin + url.pathname.replace(/\/index\.html$/, '/');
  return SHELL_ADDRESSES.has(address) ? address : null;
}

// Télécharge un fichier de la page et remplace la copie gardée.
async function downloadShellFile(address, options) {
  const response = await fetch(address, { cache: 'no-cache', ...options });
  if (!response.ok) throw new Error(`${address} : ${response.status}`);
  const cache = await caches.open(SHELL_CACHE);
  await cache.put(address, response.clone());
  return response;
}

// Répond par le réseau, ou par la copie gardée si le réseau manque ou tarde.
async function answerShellRequest(address) {
  const cache = await caches.open(SHELL_CACHE);
  const saved = await cache.match(address);
  if (!saved) return downloadShellFile(address);
  try {
    return await downloadShellFile(address, { signal: AbortSignal.timeout(NETWORK_TIMEOUT_MILLISECONDS) });
  } catch {
    return saved;
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(Promise.all([...SHELL_ADDRESSES].map((address) => downloadShellFile(address))));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const address = shellAddressOf(event.request);
  if (address) event.respondWith(answerShellRequest(address));
});
