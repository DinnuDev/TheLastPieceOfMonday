// Cinematic dialogue: letterbox bars, the camera turns to whoever is speaking, a card that points at them,
// a live 3D portrait (2D fallback), typewriter text with voice blips, and Auto, History and Skip controls.
import { CAST } from './story.js';
import { drawPortrait } from '../engine/Art.js';

const SPEED = { slow: 28, normal: 48, fast: 90, instant: 1e9 }; // characters per second
// Which character in a level speaks for each cast member (snapshot keys used by the renderer).
const IN_WORLD = { eli: 'p', pruett: 'npruett' };
const NAME_COLORS = { eli: '#d8692e', felix: '#5f8a3a', pruett: '#7b4f8e', gus: '#2b4a63', watch: '#b0862e', lamplighter: '#3a3546' };

export class DialogueManager {
  constructor(audio, opts = {}) {
    this.audio = audio; this.renderer = opts.renderer; this.portraits = null;
    this.el = document.getElementById('dialogue');
    this.box = this.el.querySelector('.dlg-box');
    this.name = document.getElementById('dlg-name');
    this.line = document.getElementById('dlg-line');
    this.portrait = document.getElementById('dlg-portrait');
    this.portrait3d = document.getElementById('dlg-portrait3d');
    this.logEl = document.getElementById('dlg-log');
    this.autoBtn = document.getElementById('dlg-auto');
    this.active = false; this.speed = 'normal'; this.auto = false; this.history = [];
    if (opts.portraits3d) { try { const { Portraits } = opts.portraits3d; this.portraits = new Portraits(this.portrait3d); } catch { this.portraits = null; } }
    this.box.addEventListener('click', e => { if (e.target.closest('button')) return; this.advance(); });
    document.getElementById('dlg-skip').addEventListener('click', () => this.finish());
    document.getElementById('dlg-next').addEventListener('click', () => this.advance());
    this.autoBtn.addEventListener('click', () => this.toggleAuto());
    document.getElementById('dlg-logbtn').addEventListener('click', () => this.toggleLog());
    document.getElementById('dlg-logclose').addEventListener('click', () => this.toggleLog(false));
    this._last = performance.now();
  }

  play(scene, onDone) {
    this.scene = scene; this.i = -1; this.onDone = onDone; this.active = true;
    this.el.hidden = false; document.body.classList.add('cinematic');
    this.audio.duck(true);
    this._next();
  }

  toggleAuto() {
    this.auto = !this.auto;
    this.autoBtn.setAttribute('aria-pressed', String(this.auto));
    if (this.auto && this.shown >= (this.full || '').length) this._scheduleAuto();
  }
  toggleLog(force) {
    const open = force ?? this.logEl.hidden;
    this.logEl.hidden = !open;
    if (open) {
      const list = this.logEl.querySelector('ol');
      list.innerHTML = '';
      for (const h of this.history.slice(-60)) {
        const li = document.createElement('li');
        const b = document.createElement('b'); b.textContent = h.name ? h.name + ' ' : ''; b.style.color = NAME_COLORS[h.who] || '';
        const s = document.createElement('span'); s.textContent = h.text;
        li.append(b, s); list.appendChild(li);
      }
      list.scrollTop = list.scrollHeight;
    }
  }

  _next() {
    clearTimeout(this.autoT);
    this.i++;
    const ln = this.scene.lines[this.i];
    if (!ln) return this.finish();
    const who = CAST[ln.who] || CAST.narrator;
    this.who = ln.who;
    this.name.textContent = who.name;
    this.name.style.color = NAME_COLORS[ln.who] || '';
    this.box.className = 'dlg-box ' + (who.portrait ? '' : 'noportrait ') + (ln.who === 'narrator' ? 'narrator ' : '') + (who.style || '');
    this.box.style.setProperty('--accent-who', NAME_COLORS[ln.who] || 'var(--accent)');
    // portrait: live 3D when available, otherwise the drawn one
    if (who.portrait) {
      if (this.portraits) { this.portrait3d.hidden = false; this.portrait.hidden = true; this.portraits.resize(); this.portraits.show(who.portrait); }
      else { this.portrait3d.hidden = true; this.portrait.hidden = false; drawPortrait(this.portrait, who.portrait); }
    }
    // the camera turns to the speaker when they are in the scene
    const key = IN_WORLD[ln.who];
    this.renderer?.focus?.(key || null);
    if (this.renderer) this.renderer.storySpeaker = ln.who;
    this.speakerKey = key;
    this.full = ln.text; this.shown = 0; this.t0 = performance.now(); this.voice = who.voice;
    this.line.textContent = '';
    this.history.push({ who: ln.who, name: who.name, text: ln.text });
    this.box.classList.remove('pop'); void this.box.offsetWidth; this.box.classList.add('pop');
    this._tick();
  }

  _tick() {
    cancelAnimationFrame(this.raf);
    const now = performance.now();
    const cps = SPEED[this.speed] || SPEED.normal;
    const n = Math.min(this.full.length, Math.floor((now - this.t0) / 1000 * cps));
    if (n !== this.shown) {
      if (this.voice && Math.floor(n / 3) !== Math.floor(this.shown / 3) && /\w/.test(this.full[n - 1] || '')) this.audio.sfx('blip', this.voice);
      this.shown = n; this.line.textContent = this.full.slice(0, n);
    }
    const typing = n < this.full.length;
    if (this.renderer) this.renderer.talking = typing;
    if (this.portraits) { this.portraits.talking = typing; this.portraits.render(Math.min(.05, (now - this._last) / 1000)); }
    this._last = now;
    this._point();
    if (!typing && this.auto && !this.autoT) this._scheduleAuto();
    if (this.active) this.raf = requestAnimationFrame(() => this._tick());
  }

  _scheduleAuto() {
    clearTimeout(this.autoT);
    this.autoT = setTimeout(() => {
      this.autoT = null;
      // while the game is out of sight, hold the line until the player is back
      if (document.hidden) { const back = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', back); if (this.active && this.auto) this._scheduleAuto(); } }; document.addEventListener('visibilitychange', back); return; }
      if (this.active && this.auto) this._next();
    }, 900 + this.full.length * 28);
  }

  /** Slide the card toward the speaker and point its tail at them. */
  _point() {
    const pos = this.speakerKey && this.renderer?.speakerScreen?.(this.speakerKey);
    const tail = this.box.querySelector('.dlg-tail');
    if (!pos) { tail.hidden = true; this.box.style.removeProperty('--shift'); return; }
    const stage = document.getElementById('stage').getBoundingClientRect();
    const bw = this.box.offsetWidth, sw = document.getElementById('stage').clientWidth;
    const cx = Math.max(bw / 2 + 12, Math.min(sw - bw / 2 - 12, pos.x));
    this.box.style.setProperty('--shift', `${cx - sw / 2}px`);
    tail.hidden = false;
    tail.style.left = `${Math.max(24, Math.min(bw - 24, pos.x - (cx - bw / 2)))}px`;
  }

  advance() {
    if (!this.active) return;
    if (!this.logEl.hidden) return this.toggleLog(false);
    if (this.shown < this.full.length) { this.shown = this.full.length; this.t0 = -1e9; this.line.textContent = this.full; return; }
    this._next();
  }

  finish() {
    if (!this.active) return;
    cancelAnimationFrame(this.raf); clearTimeout(this.autoT); this.autoT = null;
    this.active = false; this.el.hidden = true; this.logEl.hidden = true;
    document.body.classList.remove('cinematic');
    this.renderer?.focus?.(null); if (this.renderer) { this.renderer.talking = false; this.renderer.storySpeaker = null; }
    this.audio.duck(false);
    const cb = this.onDone; this.onDone = null; cb && cb();
  }
}
