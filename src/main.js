// Entry point.
import { Game } from './core/Game.js';

const game = new Game();
game.init().catch(err => {
  console.error(err);
  const p = document.getElementById('loading');
  if (p) p.textContent = 'The storybook would not open: ' + err.message;
});
window.__game = game; // handy for debugging and browser tests

// Offline support where the host allows service workers (a normal web server or installed PWA).
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch { /* sandboxed host: no offline cache */ }
}
