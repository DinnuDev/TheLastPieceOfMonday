// Entry point.
import { Game } from './core/Game.js';

const game = new Game();
game.init().catch(err => {
  console.error(err);
  const p = document.getElementById('loading');
  if (p) p.textContent = 'The storybook would not open: ' + err.message;
});
window.__game = game; // handy for debugging and browser tests

// Offline play and automatic updates where the host allows service workers (a web server or an installed app).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  (async () => {
    try {
      const hadController = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      // A new version took control: apply it at a safe moment (between rooms or in a menu).
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) game.onUpdateReady?.(); });
      const check = () => reg.update().catch(() => {});
      setInterval(check, 15 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      window.addEventListener('online', check);
    } catch { /* sandboxed host: no offline cache or auto-update */ }
  })();
}
