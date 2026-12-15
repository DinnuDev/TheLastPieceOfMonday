// Service worker: caches the whole game on first load so it starts and plays offline.
const VERSION = 'tlpom-v0.1.0';
const CORE = [
  './', './index.html', './manifest.json', './styles/game.css', './assets/icon.svg', './assets/icon-192.png', './assets/icon-512.png',
  './src/main.js', './src/core/Game.js', './src/engine/Art.js', './src/engine/Renderer.js',
  './src/gameplay/Simulation.js', './src/gameplay/Timeline.js', './src/levels/chapter1.js', './src/levels/LevelValidator.js',
  './src/narrative/story.js', './src/narrative/DialogueManager.js', './src/systems/AudioManager.js', './src/systems/InputManager.js',
  './src/systems/SaveManager.js', './src/systems/AchievementManager.js', './src/ui/Screens.js',
];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // cache first for game files, refreshed in the background
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
      const net = fetch(req).then(res => { if (res.ok) caches.open(VERSION).then(c => c.put(req, res.clone())); return res; }).catch(() => hit);
      return hit || net;
    }));
  } else if (url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('gstatic.com')) {
    // fonts: use the cache when offline, fall back to system fonts otherwise
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { caches.open(VERSION).then(c => c.put(req, res.clone())); return res; }).catch(() => new Response('', { status: 503 }))));
  }
});
