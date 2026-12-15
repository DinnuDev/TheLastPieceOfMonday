// Plays a scene line by line with a typewriter effect, portraits and per-character voice blips.
import { CAST } from './story.js';
import { drawPortrait } from '../engine/Art.js';

const SPEED = { slow: 28, normal: 48, fast: 90, instant: 1e9 }; // characters per second

export class DialogueManager {
  constructor(audio) {
    this.audio = audio;
    this.el = document.getElementById('dialogue');
    this.box = this.el.querySelector('.dlg-box');
    this.name = document.getElementById('dlg-name');
    this.line = document.getElementById('dlg-line');
    this.portrait = document.getElementById('dlg-portrait');
    this.active = false; this.speed = 'normal';
    this.box.addEventListener('click', e => { if (e.target.closest('#dlg-skip')) return; this.advance(); });
    document.getElementById('dlg-skip').addEventListener('click', () => this.finish());
  }

  play(scene, onDone) {
    this.scene = scene; this.i = -1; this.onDone = onDone; this.active = true;
    this.el.hidden = false;
    this.audio.duck(true);
    this._next();
  }

  _next() {
    this.i++;
    const ln = this.scene.lines[this.i];
    if (!ln) return this.finish();
    const who = CAST[ln.who] || CAST.narrator;
    this.name.textContent = who.name;
    this.box.className = 'dlg-box ' + (who.portrait ? '' : 'noportrait ') + (ln.who === 'narrator' ? 'narrator ' : '') + (who.style || '');
    if (who.portrait) drawPortrait(this.portrait, who.portrait);
    this.full = ln.text; this.shown = 0; this.t0 = performance.now(); this.voice = who.voice;
    this.line.textContent = '';
    this._tick();
  }

  _tick() {
    cancelAnimationFrame(this.raf);
    const cps = SPEED[this.speed] || SPEED.normal;
    const n = Math.min(this.full.length, Math.floor((performance.now() - this.t0) / 1000 * cps));
    if (n !== this.shown) {
      if (this.voice && Math.floor(n / 3) !== Math.floor(this.shown / 3) && /\w/.test(this.full[n - 1] || '')) this.audio.sfx('blip', this.voice);
      this.shown = n; this.line.textContent = this.full.slice(0, n);
    }
    if (n < this.full.length) this.raf = requestAnimationFrame(() => this._tick());
  }

  advance() {
    if (!this.active) return;
    if (this.shown < this.full.length) { cancelAnimationFrame(this.raf); this.shown = this.full.length; this.line.textContent = this.full; return; }
    this._next();
  }

  finish() {
    if (!this.active) return;
    cancelAnimationFrame(this.raf);
    this.active = false; this.el.hidden = true;
    this.audio.duck(false);
    const cb = this.onDone; this.onDone = null; cb && cb();
  }
}
