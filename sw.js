// Service worker for The Last Piece of Monday.
// Built by tools/build-sw.mjs: VERSION changes on every deploy, so installed copies update themselves.
const VERSION = 'tlpom-b6a2a5966e8f';
const FILES = ["./","./assets/icon-192.png","./assets/icon-512.png","./assets/icon-maskable-512.png","./assets/icon.svg","./assets/screenshot-wide.jpg","./assets/textures/brass_albedo.jpg","./assets/textures/brass_height.png","./assets/textures/brass_normal.jpg","./assets/textures/brass_rough.jpg","./assets/textures/brick_albedo.jpg","./assets/textures/brick_height.png","./assets/textures/brick_normal.jpg","./assets/textures/brick_rough.jpg","./assets/textures/cardboard_albedo.jpg","./assets/textures/cardboard_height.png","./assets/textures/cardboard_normal.jpg","./assets/textures/cardboard_rough.jpg","./assets/textures/cobble_albedo.jpg","./assets/textures/cobble_height.png","./assets/textures/cobble_normal.jpg","./assets/textures/cobble_rough.jpg","./assets/textures/darkwood_albedo.jpg","./assets/textures/darkwood_height.png","./assets/textures/darkwood_normal.jpg","./assets/textures/darkwood_rough.jpg","./assets/textures/grass_albedo.jpg","./assets/textures/grass_height.png","./assets/textures/grass_normal.jpg","./assets/textures/grass_rough.jpg","./assets/textures/knit_albedo.jpg","./assets/textures/knit_height.png","./assets/textures/knit_normal.jpg","./assets/textures/knit_rough.jpg","./assets/textures/paintwood_albedo.jpg","./assets/textures/paintwood_height.png","./assets/textures/paintwood_normal.jpg","./assets/textures/paintwood_rough.jpg","./assets/textures/plaster_albedo.jpg","./assets/textures/plaster_height.png","./assets/textures/plaster_normal.jpg","./assets/textures/plaster_rough.jpg","./assets/textures/plasterwarm_albedo.jpg","./assets/textures/plasterwarm_height.png","./assets/textures/plasterwarm_normal.jpg","./assets/textures/plasterwarm_rough.jpg","./assets/textures/reddoor_albedo.jpg","./assets/textures/reddoor_height.png","./assets/textures/reddoor_normal.jpg","./assets/textures/reddoor_rough.jpg","./assets/textures/roof_albedo.jpg","./assets/textures/roof_height.png","./assets/textures/roof_normal.jpg","./assets/textures/roof_rough.jpg","./assets/textures/soil_albedo.jpg","./assets/textures/soil_height.png","./assets/textures/soil_normal.jpg","./assets/textures/soil_rough.jpg","./assets/textures/stationbrick_albedo.jpg","./assets/textures/stationbrick_height.png","./assets/textures/stationbrick_normal.jpg","./assets/textures/stationbrick_rough.jpg","./assets/textures/stone_albedo.jpg","./assets/textures/stone_height.png","./assets/textures/stone_normal.jpg","./assets/textures/stone_rough.jpg","./assets/textures/tile_albedo.jpg","./assets/textures/tile_height.png","./assets/textures/tile_normal.jpg","./assets/textures/tile_rough.jpg","./assets/textures/wallpaper_blue_albedo.jpg","./assets/textures/wallpaper_blue_height.png","./assets/textures/wallpaper_blue_normal.jpg","./assets/textures/wallpaper_blue_rough.jpg","./assets/textures/wallpaper_stripe_albedo.jpg","./assets/textures/wallpaper_stripe_height.png","./assets/textures/wallpaper_stripe_normal.jpg","./assets/textures/wallpaper_stripe_rough.jpg","./assets/textures/weave_albedo.jpg","./assets/textures/weave_height.png","./assets/textures/weave_normal.jpg","./assets/textures/weave_rough.jpg","./assets/textures/wood_albedo.jpg","./assets/textures/wood_height.png","./assets/textures/wood_normal.jpg","./assets/textures/wood_rough.jpg","./index.html","./manifest.json","./src/core/Game.js","./src/engine/Art.js","./src/engine/Renderer.js","./src/engine3d/Characters.js","./src/engine3d/Detail.js","./src/engine3d/Effects.js","./src/engine3d/Materials.js","./src/engine3d/Portraits.js","./src/engine3d/Renderer3D.js","./src/engine3d/Scenes.js","./src/engine3d/World.js","./src/gameplay/Pathfind.js","./src/gameplay/Simulation.js","./src/gameplay/Timeline.js","./src/levels/LevelValidator.js","./src/levels/chapter1.js","./src/levels/chapter2.js","./src/levels/index.js","./src/main.js","./src/narrative/DialogueManager.js","./src/narrative/story.js","./src/systems/AchievementManager.js","./src/systems/AudioManager.js","./src/systems/InputManager.js","./src/systems/SaveManager.js","./src/ui/Coach.js","./src/ui/Screens.js","./src/ui/TimelineBar.js","./styles/game.css","./vendor/three/LICENSE","./vendor/three/addons/environments/RoomEnvironment.js","./vendor/three/addons/geometries/RoundedBoxGeometry.js","./vendor/three/addons/math/SimplexNoise.js","./vendor/three/addons/postprocessing/EffectComposer.js","./vendor/three/addons/postprocessing/GTAOPass.js","./vendor/three/addons/postprocessing/MaskPass.js","./vendor/three/addons/postprocessing/OutputPass.js","./vendor/three/addons/postprocessing/Pass.js","./vendor/three/addons/postprocessing/RenderPass.js","./vendor/three/addons/postprocessing/ShaderPass.js","./vendor/three/addons/postprocessing/UnrealBloomPass.js","./vendor/three/addons/shaders/CopyShader.js","./vendor/three/addons/shaders/GTAOShader.js","./vendor/three/addons/shaders/LuminosityHighPassShader.js","./vendor/three/addons/shaders/OutputShader.js","./vendor/three/addons/shaders/PoissonDenoiseShader.js","./vendor/three/three.module.js"];

self.addEventListener('install', e => {
  // Fetch every file fresh (bypassing the HTTP cache) into this version's cache, then take over at once.
  e.waitUntil(caches.open(VERSION).then(async c => {
    await Promise.all(FILES.map(f => fetch(new Request(f, { cache: 'reload' })).then(r => { if (r.ok) return c.put(f, r); }).catch(() => {})));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('tlpom-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === 'navigate') {
      // pages: network first so a new release is seen quickly; cache when offline
      e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(k => k.put('./index.html', c)); return r; })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./'))));
      return;
    }
    // game files: from this version's cache, falling back to the network
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const c = r.clone(); caches.open(VERSION).then(k => k.put(req, c)); }
      return r;
    })));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const c = r.clone(); caches.open(VERSION).then(k => k.put(req, c)); return r; }).catch(() => new Response('', { status: 503 }))));
  }
});
