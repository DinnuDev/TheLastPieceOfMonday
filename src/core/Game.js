// Game: owns the loop, the current level and timeline, and moves between screens.
import { CHAPTER_1 } from '../levels/chapter1.js';
import { validateLevel } from '../levels/LevelValidator.js';
import { parseLevel } from '../gameplay/Simulation.js';
import { Timeline } from '../gameplay/Timeline.js';
import { Renderer } from '../engine/Renderer.js';
import { SaveManager } from '../systems/SaveManager.js';
import { AudioManager } from '../systems/AudioManager.js';
import { InputManager } from '../systems/InputManager.js';
import { AchievementManager } from '../systems/AchievementManager.js';
import { DialogueManager } from '../narrative/DialogueManager.js';
import { SCENES, FRAGMENTS, CHAPTER_END_TEXT } from '../narrative/story.js';
import { Screens, esc } from '../ui/Screens.js';

const $ = id => document.getElementById(id);
const LEVELS = CHAPTER_1.levels;
const STEP_MS = 150;

export class Game {
  async init() {
    this.save = new SaveManager();
    await this.save.init();
    this.audio = new AudioManager();
    this.renderer = new Renderer($('view'));
    this.screens = new Screens(this);
    this.dialogue = new DialogueManager(this.audio);
    this.achievements = new AchievementManager(this.save, a => { this.audio.sfx('achievement'); this.screens.toast(`Achievement: <b>${esc(a.title)}</b><br>${esc(a.desc)}`); });
    const handler = (act, src) => this.onAction(act, src);
    handler.gameplayFocus = () => this.mode === 'play';
    this.input = new InputManager(handler);
    this.input.bindButtons($('pad'));
    this.mode = 'menu';
    this.view = { mode: 'vignette', vignette: 'town' };
    this.pending = null;

    // Validate every level at start-up so broken data is caught early (solutions are checked in tests).
    for (const def of LEVELS) { const e = validateLevel(def); if (e.length) console.error('Level data problem:', e); }

    this._wireUI();
    this.applySettings();
    window.addEventListener('resize', () => this.layout());
    window.visualViewport?.addEventListener('resize', () => this.layout());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save.save(true); if (this.mode === 'play') this.pause(); } });
    // The first gesture anywhere unlocks audio (browser autoplay rules).
    const unlock = () => { this.audio.unlock(); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });

    // Drag the scene sideways to look around when the camera is following Eli.
    const view = $('view'); let drag = null;
    view.addEventListener('pointerdown', e => { drag = { x: e.clientX }; });
    window.addEventListener('pointermove', e => { if (!drag || this.mode !== 'play') return; this.renderer.panBy(e.clientX - drag.x); drag.x = e.clientX; });
    window.addEventListener('pointerup', () => { drag = null; });
    $('loading').remove();
    this.layout();
    this.toMenu();
    if (this.save.notice) this.screens.toast(esc(this.save.notice));
    this.last = performance.now();
    const loop = now => { this.frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------- settings & layout ----------
  applySettings() {
    const s = this.save.data.settings;
    const sysReduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.reduced = s.reducedMotion === null ? sysReduce : s.reducedMotion;
    document.body.classList.toggle('reduce-motion', this.reduced);
    document.body.classList.toggle('high-contrast', !!s.highContrast);
    document.documentElement.style.setProperty('--ts', { s: .9, m: 1, l: 1.15, xl: 1.3 }[s.textSize] || 1);
    this.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    this.input.setBindings(s.keys);
    this.dialogue.speed = s.textSpeed;
    this.renderer.configure({ quality: s.quality, highContrast: !!s.highContrast, reducedMotion: this.reduced });
    this.layout();
  }

  layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const portrait = vh > vw * 1.05;
    const s = this.save.data.settings;
    const touch = s.touchControls === 'on' || (s.touchControls === 'auto' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window));
    document.body.classList.toggle('portrait', portrait);
    document.body.classList.toggle('landscape', !portrait);
    document.body.classList.toggle('touch', touch);
    const playing = this.mode === 'play' || this.mode === 'dialogue' && this.level;
    $('pad').hidden = !(touch && playing && this.view.mode !== 'vignette');
    $('keybar').hidden = !(!touch && playing && this.view.mode !== 'vignette' && vh > 500);
    const stage = $('stage');
    const r = stage.getBoundingClientRect();
    const hud = $('hud');
    const top = hud.hidden ? 0 : hud.getBoundingClientRect().height + 8;
    const bottom = (touch && !portrait && !$('pad').hidden) ? 48 : 0;
    const dlg = (this.mode === 'dialogue' && !$('dialogue').hidden) ? Math.min($('dialogue').getBoundingClientRect().height, r.height * .45) : 0;
    this.renderer.resize(r.width, r.height, { top, bottom: Math.max(bottom, dlg * .8), left: 0, right: 0 });
    if (this.mode === 'map') this.screens.renderMap();
  }

  // ---------- screens ----------
  toMenu() {
    this.mode = 'menu';
    this.level = null;
    $('hud').hidden = true;
    this.view = { mode: 'vignette', vignette: 'town' };
    const has = this.save.hasProgress;
    $('m-continue').disabled = !has;
    $('m-continue').title = has ? '' : 'Nothing to continue yet';
    $('m-note').textContent = '';
    this.screens.show('menu');
    this.audio.playMusic('menu');
    this.layout();
  }

  openMap() {
    this.mode = 'map'; $('hud').hidden = true;
    this.view = { mode: 'vignette', vignette: 'town' };
    this.screens.renderMap(); this.screens.show('map');
    this.layout();
  }

  _wireUI() {
    const sfx = () => this.audio.sfx('ui');
    $('m-continue').onclick = () => { sfx(); this.continueGame(); };
    $('m-new').onclick = () => { sfx(); this.save.hasProgress ? this.screens.confirm('Start a new game?', 'This erases your current progress and memories found. Settings are kept.', () => this.newGame()) : this.newGame(); };
    $('m-chapters').onclick = () => { sfx(); this.back = 'menu'; this.openMap(); };
    $('m-settings').onclick = () => { sfx(); this.openSub('settings', 'menu'); };
    $('m-credits').onclick = () => { sfx(); this.openSub('credits', 'menu'); };
    $('btn-pause').onclick = () => this.pause();
    $('btn-hint').onclick = () => this.showHint();
    $('hint-slip').onclick = () => { $('hint-slip').hidden = true; };
    $('p-resume').onclick = () => this.resume();
    $('p-restart').onclick = () => { this.resume(); this.restartLevel(); };
    $('p-hint').onclick = () => { this.resume(); this.showHint(); };
    $('p-map').onclick = () => { this.persistProgress(); this.back = 'pause'; this.openMap(); };
    $('p-settings').onclick = () => this.openSub('settings', 'pause');
    $('p-controls').onclick = () => this.openSub('controls', 'pause');
    $('p-menu').onclick = () => { this.persistProgress(); this.toMenu(); };
    $('d-next').onclick = () => this.nextAfterDone();
    $('d-replay').onclick = () => this.startLevel(this.def.id, { skipStory: true });
    $('d-map').onclick = () => { this.back = 'menu'; this.openMap(); };
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => this.goBack());
  }

  openSub(id, back) {
    this.subBack = back;
    if (id === 'settings') this.screens.renderSettings();
    if (id === 'controls') this.screens.renderControls();
    this.mode = id; this.screens.show(id);
  }

  goBack() {
    this.audio.sfx('ui');
    if (this.mode === 'settings' || this.mode === 'controls' || this.mode === 'credits') {
      if (this.subBack === 'pause') { this.mode = 'pause'; this.screens.show('pause'); }
      else this.toMenu();
      return;
    }
    if (this.mode === 'map') { if (this.back === 'pause' && this.level) { this.mode = 'pause'; this.view = { mode: 'play' }; $('hud').hidden = false; this.screens.show('pause'); this.layout(); } else this.toMenu(); }
  }

  newGame() {
    this.save.reset();
    this.startLevel(LEVELS[0].id);
  }

  continueGame() {
    const d = this.save.data;
    const id = d.inProgress?.level || d.currentLevel;
    if (id && LEVELS.some(l => l.id === id)) this.startLevel(id, { resume: true });
    else { this.back = 'menu'; this.openMap(); }
  }

  isUnlocked(id) {
    const i = LEVELS.findIndex(l => l.id === id);
    return i === 0 || !!this.save.data.completed[LEVELS[i - 1].id] || !!this.save.data.completed[id];
  }

  // ---------- levels ----------
  startLevel(id, opts = {}) {
    const index = LEVELS.findIndex(l => l.id === id);
    if (index < 0) return;
    this.def = LEVELS[index]; this.index = index;
    this.L = parseLevel(this.def);
    this.tl = new Timeline(this.L);
    const ip = this.save.data.inProgress;
    if (opts.resume && ip && ip.level === id) this.tl.load(ip);
    this.level = id; this.hintsShown = 0; this.usedUndo = false;
    $('hint-slip').hidden = true;
    this.renderer.setLevel(this.L, this.def);
    this.renderer.snapTo(this.tl.history.at(-1));
    this.screens.hud(this.def, index, this.tl);
    this.updateForecast();
    this.save.data.currentLevel = id; this.save.save();
    this.screens.hideAll();
    this.audio.playMusic('c1');
    const go = () => {
      this.mode = 'play'; this.view = { mode: 'play' }; $('hud').hidden = false; this.layout();
      this.screens.status(`${this.def.title}. ${this.def.objective}`);
      // Narrow screens hide the objective line in the HUD, so show it once on a slip.
      if (innerWidth <= 560) { const s = $('hint-slip'); s.innerHTML = `<b>Goal.</b> ${esc(this.def.objective)}`; s.hidden = false; clearTimeout(this.slipT); this.slipT = setTimeout(() => { if (!this.hintsShown) s.hidden = true; }, 6000); }
    };
    const scenes = [];
    if (!opts.skipStory) {
      if (index === 0 && !this.seen('intro')) scenes.push('intro');
      if (SCENES[`${id}:start`] && !this.seen(`${id}:start`)) scenes.push(`${id}:start`);
    }
    $('hud').hidden = false;
    this.mode = 'play'; this.view = { mode: 'play' };
    this.layout();
    this.playScenes(scenes, go);
  }

  seen(key) { return this.save.data.seen.includes(key); }

  playScenes(keys, done) {
    if (!keys.length) return done();
    const key = keys[0], scene = SCENES[key];
    if (!this.seen(key)) { this.save.data.seen.push(key); this.save.save(); }
    this.mode = 'dialogue';
    if (scene.vignette) { this.view = { mode: 'vignette', vignette: scene.vignette }; $('hud').hidden = true; document.body.classList.add('has-vignette'); }
    else { this.view = { mode: 'play' }; $('hud').hidden = !this.level; document.body.classList.remove('has-vignette'); }
    this.dialogue.play(scene, () => { document.body.classList.remove('has-vignette'); this.playScenes(keys.slice(1), done); });
    this.layout();
  }

  restartLevel() {
    this.tl.restart(); this.renderer.snapTo(this.tl.history.at(-1));
    this.afterChange(); this.audio.sfx('undo');
  }

  persistProgress() {
    if (!this.tl || !this.level) return;
    this.save.data.inProgress = this.tl.won ? null : { level: this.level, ...this.tl.toJSON() };
    this.save.save();
  }

  afterChange() {
    this.screens.hudTick(this.tl);
    this.updateForecast();
    this.persistProgress();
  }

  updateForecast() {
    this.forecast = null;
    if (!this.save.data.settings.echoPaths || !this.tl || !this.tl.echoes.length) return;
    // Look ahead: what will each echo do over the next ticks if Eli just waits?
    const probe = new Timeline(this.L);
    probe.echoes = this.tl.echoes.slice(); probe.current = this.tl.current.slice(); probe.replay();
    const start = probe.history.at(-1);
    const paths = start.actors.filter(a => a.kind === 'echo' && !a.done).map(a => ({ n: a.n, pts: [{ x: a.x, y: a.y }] }));
    for (let i = 0; i < 24 && paths.length; i++) {
      probe.act('W');
      const snap = probe.history.at(-1);
      for (const p of paths) { const a = snap.actors.find(q => q.n === p.n && q.kind === 'echo'); const last = p.pts.at(-1); if (a.x !== last.x || a.y !== last.y) p.pts.push({ x: a.x, y: a.y }); }
      if (snap.actors.every(a => a.kind !== 'echo' || a.done)) break;
    }
    this.forecast = paths;
  }

  // ---------- input ----------
  onAction(act, src) {
    if (this.mode === 'dialogue') {
      if (['I', 'W', 'R', 'D', 'confirm'].includes(act) && src !== 'repeat') this.dialogue.advance();
      else if (act === 'pause') this.dialogue.finish();
      return;
    }
    if (this.mode === 'play') {
      if (act === 'pause') return this.pause();
      if (act === 'hint') return this.showHint();
      if (this.renderer.rewinding) return;
      if (act === 'rewind') return src === 'repeat' ? null : this.doRewind();
      if (act === 'undo') return this.doUndo();
      if (act === 'restart') return src === 'repeat' ? null : this.restartLevel();
      if ('LRUDWI'.includes(act) && act.length === 1) {
        const busy = performance.now() < this.renderer.t0 + STEP_MS * .7;
        if (busy) { this.pending = act; return; }
        return this.doStep(act);
      }
      return;
    }
    // menus: arrows move focus, Escape goes back
    if (act === 'pause') {
      if (this.mode === 'pause') return this.resume();
      if (['settings', 'controls', 'credits', 'map'].includes(this.mode)) return this.goBack();
      return;
    }
    if (src === 'repeat') return;
    if (['U', 'D', 'L', 'R'].includes(act)) {
      const scr = [...document.querySelectorAll('.screen')].find(s => !s.hidden);
      if (!scr) return;
      const f = [...scr.querySelectorAll('button:not([disabled]), select, input')].filter(e => e.offsetParent);
      const i = f.indexOf(document.activeElement);
      if (act === 'L' || act === 'R') { if (document.activeElement?.type === 'range' || document.activeElement?.tagName === 'SELECT') return; }
      const n = (act === 'U' || act === 'L') ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length;
      f[n]?.focus();
    }
  }

  doStep(a) {
    if (this.tl.won) return;
    const before = this.tl.history.at(-1);
    const events = this.tl.act(a);
    const after = this.tl.history.at(-1);
    this.renderer.setSnapshots(before, after, STEP_MS);
    this.save.data.stats.steps++;
    const p = after.actors.at(-1), q = before.actors.at(-1);
    if (p.y > q.y && !p.climb) this.audio.sfx('land');
    else if (p.climb) this.audio.sfx('climb');
    else if (p.x !== q.x) this.audio.sfx('step');
    for (const e of events) {
      if (e.t === 'bump' && e.who === 'player') this.audio.sfx('bump');
      else if (e.t === 'fragment') { this.audio.sfx('fragment'); this.screens.toast(`You found a memory: <b>${esc(FRAGMENTS[this.level]?.title || 'a memory')}</b>`); this.achievements.unlock('first-fragment'); }
      else if (e.t !== 'win' && e.t !== 'bump') this.audio.sfx(e.t);
    }
    this.afterChange();
    if (this.tl.won) { this.mode = 'won'; setTimeout(() => this.onWin(), 380); }
  }

  doRewind() {
    if (this.tl.won) return;
    const history = this.tl.history.slice();
    if (!this.tl.maxEchoes) { this.audio.sfx('refuse'); this.screens.toast('The watch is still in the hall. Undo (Z) or restart (T) if you get stuck.'); return; }
    const r = this.tl.rewind();
    if (r === 'empty') { this.audio.sfx('refuse'); this.screens.toast('Do something first: the watch sends back what you did.'); return; }
    if (r === 'full') { this.audio.sfx('refuse'); this.screens.toast(`The watch can only carry ${this.tl.maxEchoes} echo${this.tl.maxEchoes > 1 ? 'es' : ''} here. Undo (Z) takes the last one back.`); return; }
    this.audio.sfx('rewind');
    this.save.data.stats.rewinds++;
    this.achievements.unlock('first-echo');
    if (this.tl.echoes.length >= 2) this.achievements.unlock('two-echoes');
    if (this.save.data.stats.rewinds >= 100) this.achievements.unlock('hundred-rewinds');
    this.renderer.playRewind(history, () => { this.renderer.snapTo(this.tl.history[0]); this.audio.sfx('echo'); });
    this.screens.status(`Rewound to 7:42. Echo ${this.tl.echoes.length} will repeat what you just did.`);
    this.afterChange();
  }

  doUndo() {
    const r = this.tl.undo();
    if (!r) return;
    this.usedUndo = true; this.save.data.stats.undos++;
    this.renderer.snapTo(this.tl.history.at(-1));
    this.audio.sfx('undo');
    if (r === 'echo') this.screens.status('Took back the last echo.');
    this.afterChange();
  }

  showHint() {
    const h = this.def.hints;
    const n = Math.min(h.length, (this.hintsShown || 0) + 1);
    this.hintsShown = n;
    this.screens.hint(h[n - 1], n);
  }

  pause() {
    if (this.mode !== 'play') return;
    this.persistProgress();
    this.mode = 'pause';
    $('pause-where').textContent = `${this.def.title} · tick ${this.tl.tick} · ${this.tl.echoes.length}/${this.tl.maxEchoes} echoes`;
    this.screens.show('pause');
    $('pad').querySelectorAll('.down').forEach(b => b.classList.remove('down'));
    this.input.held.clear();
  }
  resume() { this.mode = 'play'; this.screens.hideAll(); this.view = { mode: 'play' }; $('hud').hidden = false; this.layout(); }

  // ---------- winning ----------
  onWin() {
    const d = this.save.data, id = this.level;
    const result = { ticks: this.tl.tick, echoes: this.tl.echoes.length, fragment: this.tl.state.fragmentTaken };
    const prev = d.completed[id];
    d.completed[id] = { ...result, best: Math.min(result.ticks, prev?.best ?? Infinity), fragment: result.fragment || !!prev?.fragment };
    const newFragment = result.fragment && !d.fragments.includes(id);
    if (newFragment) d.fragments.push(id);
    d.inProgress = null;
    const next = LEVELS[this.index + 1];
    if (next && !d.completed[next.id]) d.currentLevel = next.id;
    this.save.save(true);
    this.audio.sfx('win');
    if (this.L.maxEchoes && !this.usedUndo) this.achievements.unlock('no-undo');
    if (id === 'c1-08') this.achievements.unlock('pruett');
    if (Object.keys(FRAGMENTS).every(k => d.fragments.includes(k))) this.achievements.unlock('all-fragments-c1');
    const isLast = this.index === LEVELS.length - 1;
    const key = `${id}:end`;
    const scenes = SCENES[key] && !this.seen(key) ? [key] : [];
    $('hud').hidden = false;
    this.playScenes(scenes, () => {
      if (isLast) this.achievements.unlock('chapter-1');
      this.mode = 'done'; this.view = { mode: 'play' };
      this.screens.done(this.def, this.index, result, newFragment, isLast);
      this.layout();
    });
  }

  nextAfterDone() {
    this.audio.sfx('ui');
    const next = LEVELS[this.index + 1];
    if (next) return this.startLevel(next.id);
    // end of the vertical slice
    this.mode = 'map'; this.back = 'menu';
    this.screens.toast(esc(CHAPTER_END_TEXT));
    this.openMap();
  }

  // ---------- loop ----------
  frame(now) {
    this.input.update(now);
    if (this.pending && this.mode === 'play' && now >= this.renderer.t0 + STEP_MS * .7 && !this.renderer.rewinding) {
      const a = this.pending; this.pending = null; this.doStep(a);
    }
    const view = this.view.mode === 'vignette' ? this.view : { mode: 'play', forecast: this.mode === 'play' || this.mode === 'pause' ? this.forecast : null };
    this.renderer.render(now, view);
  }
}
