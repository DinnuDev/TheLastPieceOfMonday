// Game: owns the loop, the current level and timeline, and moves between screens.
import { ALL_LEVELS, chapterOf } from '../levels/index.js';
import { validateLevel } from '../levels/LevelValidator.js';
import { parseLevel } from '../gameplay/Simulation.js';
import { Timeline } from '../gameplay/Timeline.js';
import { Renderer } from '../engine/Renderer.js';
import { Renderer3D } from '../engine3d/Renderer3D.js';
import { Portraits } from '../engine3d/Portraits.js';
import { manager as textureManager } from '../engine3d/Materials.js';
import { T_LADDER, solidAt } from '../gameplay/Simulation.js';
import { SaveManager } from '../systems/SaveManager.js';
import { AudioManager } from '../systems/AudioManager.js';
import { InputManager } from '../systems/InputManager.js';
import { AchievementManager } from '../systems/AchievementManager.js';
import { DialogueManager } from '../narrative/DialogueManager.js';
import { SCENES, FRAGMENTS, CHAPTER_END_TEXT } from '../narrative/story.js';
import { Screens, esc, keyName } from '../ui/Screens.js';

const $ = id => document.getElementById(id);
const LEVELS = ALL_LEVELS;
const STEP_MS = 150;

export class Game {
  async init() {
    this.save = new SaveManager();
    await this.save.init();
    this.audio = new AudioManager();
    // 3D when the device supports WebGL; the hand-drawn 2D renderer is the fallback.
    try { this.renderer = new Renderer3D($('view')); this.is3D = true; }
    catch (e) { console.warn('3D unavailable, using 2D renderer:', e.message); this.renderer = new Renderer($('view')); this.is3D = false; }
    document.body.classList.toggle('is3d', this.is3D);
    this.screens = new Screens(this);
    this.dialogue = new DialogueManager(this.audio, { renderer: this.renderer, portraits3d: this.is3D ? { Portraits } : null });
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
    const axis = e => this.rotated ? e.clientY : e.clientX;
    view.addEventListener('pointerdown', e => { drag = { x: axis(e) }; this.wake(); });
    window.addEventListener('pointermove', e => { if (!drag || this.mode !== 'play') return; this.renderer.panBy(axis(e) - drag.x); drag.x = axis(e); });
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
    const s = this.save.data.settings;
    const touch = s.touchControls === 'on' || (s.touchControls === 'auto' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window));
    // The game is always landscape. A phone held upright gets the whole UI turned a quarter, with no prompt.
    this.rotated = touch && vh > vw;
    document.documentElement.style.setProperty('--vw', vw + 'px');
    document.documentElement.style.setProperty('--vh', vh + 'px');
    document.body.classList.toggle('rotated', this.rotated);
    document.body.classList.toggle('portrait', false);
    document.body.classList.toggle('landscape', true);
    document.body.classList.toggle('touch', touch);
    this.touch = touch;
    const playing = this.mode === 'play' || this.mode === 'dialogue' && this.level;
    $('pad').hidden = !(touch && playing && this.view.mode !== 'vignette');
    const lh = this.rotated ? vw : vh;
    $('keybar').hidden = !(!touch && playing && this.view.mode !== 'vignette' && lh > 420);
    const stage = $('stage');
    const w = stage.clientWidth, h = stage.clientHeight;
    const hud = $('hud');
    const top = hud.hidden ? 0 : hud.offsetHeight + 10;
    const bottom = (touch && !$('pad').hidden) ? 40 : 0;
    const dlg = (this.mode === 'dialogue' && !$('dialogue').hidden) ? Math.min($('dialogue').offsetHeight, h * .45) : 0;
    this.renderer.resize(w, h, { top, bottom: Math.max(bottom, dlg * .85), left: 0, right: 0 });
    if (this.mode === 'map') this.screens.renderMap();
  }

  /** On phones, ask the browser for full-screen landscape on the first tap (no prompt; silently ignored where unsupported). */
  tryLandscape() {
    if (!this.touch || this._triedLandscape) return;
    this._triedLandscape = true;
    const el = document.documentElement;
    const lock = () => { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch {} };
    if (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return lock();
    try { const p = el.requestFullscreen?.({ navigationUI: 'hide' }); p && p.then(lock).catch(() => {}); } catch {}
  }

  /** Show only the controls that do something right now; fade them when idle. */
  updateControls() {
    if (!this.tl || !this.L) return;
    const S = this.tl.state, L = this.L, p = S.actors.at(-1);
    const tile = (x, y) => (x < 0 || y < 0 || x >= L.w || y >= L.h) ? 1 : L.tiles[y * L.w + x];
    const canUp = tile(p.x, p.y) === T_LADDER && !solidAt(L, S, p.x, p.y - 1);
    const canDown = (tile(p.x, p.y + 1) === T_LADDER || tile(p.x, p.y) === T_LADDER) && !solidAt(L, S, p.x, p.y + 1);
    const onLever = L.levers.some(l => l.x === p.x && l.y === p.y);
    const canRewind = L.maxEchoes > 0 && this.tl.current.length > 0 && this.tl.echoes.length < L.maxEchoes;
    const canUndo = this.tl.current.length > 0 || this.tl.echoes.length > 0;
    const waitUseful = L.maxEchoes > 0 || L.npcs.length > 0;
    const vis = { U: canUp, D: canDown, I: onLever, rewind: canRewind, undo: canUndo, W: waitUseful, L: true, R: true };
    $('pad').querySelectorAll('[data-act]').forEach(b => b.classList.toggle('off', !vis[b.dataset.act]));
    $('pad').querySelector('[data-act=I]').classList.toggle('hot', onLever);
    $('keybar').querySelectorAll('[data-k]').forEach(sp => sp.classList.toggle('off', vis[sp.dataset.k] === false));
    // a floating prompt above Eli when there is something to use or climb
    const pr = $('prompt');
    const k = key => (this.save.data.settings.keys[key] || [])[0];
    const label = onLever ? (this.touch ? 'Use the lever' : `<kbd>${keyName(k('I'))}</kbd> pull the lever`) : (canUp || canDown) && !this.promptedLadder ? (this.touch ? 'Climb ▲ ▼' : `<kbd>${keyName(k('U'))}</kbd><kbd>${keyName(k('D'))}</kbd> climb`) : '';
    if (label && this.renderer.tileScreen && this.mode === 'play') {
      const sp = this.renderer.tileScreen(p.x, p.y, 1.25);
      pr.innerHTML = label; pr.hidden = false; pr.style.left = sp.x + 'px'; pr.style.top = sp.y + 'px';
      if (canUp || canDown) clearTimeout(this._ladderT), this._ladderT = setTimeout(() => { if (this.index > 1) this.promptedLadder = true; }, 4000);
    } else pr.hidden = true;
  }

  wake() {
    const pad = $('pad'); pad.classList.remove('idle');
    clearTimeout(this._idleT); this._idleT = setTimeout(() => pad.classList.add('idle'), 4500);
  }

  // ---------- screens ----------
  toMenu() {
    if (this.updateReady) return this.applyUpdate();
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
    const cur = chapterOf(this.level || this.save.data.currentLevel); if (cur) this.screens.selectedChapter = cur.number;
    this.mode = 'map'; $('hud').hidden = true;
    this.view = { mode: 'vignette', vignette: 'town' };
    this.screens.renderMap(); this.screens.show('map');
    this.layout();
  }

  _wireUI() {
    const sfx = () => this.audio.sfx('ui');
    ['m-continue', 'm-new', 'm-chapters'].forEach(id => $(id).addEventListener('pointerdown', () => this.tryLandscape()));
    this._wireInstall();
    // dialogue shortcuts
    window.addEventListener('keydown', e => {
      if (this.mode !== 'dialogue' || e.repeat) return;
      if (e.code === 'KeyA') { e.preventDefault(); e.stopPropagation(); this.dialogue.toggleAuto(); }
      if (e.code === 'KeyL') { e.preventDefault(); e.stopPropagation(); this.dialogue.toggleLog(); }
    }, true);
    // texture loading progress for the first visit
    const bar = document.createElement('div'); bar.className = 'loadbar'; bar.hidden = true; bar.innerHTML = '<i></i>'; $('stage').appendChild(bar);
    textureManager.onProgress = (url, done, total) => { bar.hidden = done >= total; bar.firstChild.style.width = (done / total * 100) + '%'; };
    $('m-continue').onclick = () => { sfx(); this.continueGame(); };
    $('m-new').onclick = () => { sfx(); this.save.hasProgress ? this.screens.confirm('Start a new game?', 'This erases your current progress and memories found. Settings are kept.', () => this.newGame()) : this.newGame(); };
    $('m-chapters').onclick = () => { sfx(); this.back = 'menu'; this.openMap(); };
    $('m-settings').onclick = () => { sfx(); this.openSub('settings', 'menu'); };
    $('m-credits').onclick = () => { sfx(); this.openSub('credits', 'menu'); };
    $('btn-pause').onclick = () => this.pause();
    $('btn-hint').onclick = () => this.showHint();
    $('btn-view').onclick = () => this.toggleOverview();
    // mouse wheel and two-finger pinch zoom between the whole room and close on Eli
    const view = $('view');
    view.addEventListener('wheel', e => { if (this.mode !== 'play' || !this.renderer.setZoom) return; e.preventDefault(); this.renderer.setZoom(this.renderer.zoomLevel - e.deltaY * .0015); this._syncViewBtn(); }, { passive: false });
    const touches = new Map(); let pinch0 = null, zoom0 = 1;
    view.addEventListener('pointerdown', e => { touches.set(e.pointerId, e); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); zoom0 = this.renderer.zoomLevel ?? 1; } });
    view.addEventListener('pointermove', e => { if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, e); if (touches.size === 2 && pinch0 && this.renderer.setZoom) { const [a, b] = [...touches.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); this.renderer.setZoom(zoom0 + (d - pinch0) / 250); this._syncViewBtn(); } });
    const up = e => { touches.delete(e.pointerId); if (touches.size < 2) pinch0 = null; };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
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

  _wireInstall() {
    const btn = $('m-install');
    const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (standalone) return;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.installEvt = e; btn.hidden = false; });
    window.addEventListener('appinstalled', () => { btn.hidden = true; this.screens.toast('Installed. You can open it from your home screen or app list.'); });
    if (ios) btn.hidden = false;
    btn.onclick = async () => {
      this.audio.sfx('ui');
      if (this.installEvt) { this.installEvt.prompt(); const r = await this.installEvt.userChoice.catch(() => null); if (r && r.outcome === 'accepted') btn.hidden = true; this.installEvt = null; return; }
      $('installhelp-body').innerHTML = ios
        ? '<ol><li>Tap the <b>Share</b> button in Safari.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>.</li></ol>'
        : '<p>Open this page in Chrome, Edge, Samsung Internet or Safari, then choose <b>Install app</b> or <b>Add to Home Screen</b> from the browser menu.</p>';
      this.subBack = 'menu'; this.mode = 'installhelp'; this.screens.show('installhelp');
    };
  }

  /** Called when a new version has been downloaded in the background. */
  onUpdateReady() {
    this.updateReady = true;
    if (['menu', 'map', 'done'].includes(this.mode)) return this.applyUpdate();
    if (!this._updNote) { this._updNote = true; this.screens.toast('A new version is ready. It will load after this room.'); }
  }
  applyUpdate() {
    this.persistProgress(); this.save.save(true);
    const b = document.createElement('div'); b.className = 'update-banner'; b.textContent = 'Updating…'; $('root').appendChild(b);
    setTimeout(() => location.reload(), 350);
  }

  openSub(id, back) {
    this.subBack = back;
    if (id === 'settings') this.screens.renderSettings();
    if (id === 'controls') this.screens.renderControls();
    this.mode = id; this.screens.show(id);
  }

  goBack() {
    this.audio.sfx('ui');
    if (['settings', 'controls', 'credits', 'installhelp'].includes(this.mode)) {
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
    if (this.renderer.setZoom) { this.renderer.setZoom(this.save.data.settings.camera ?? 1); this._syncViewBtn(); }
    this.renderer.snapTo(this.tl.history.at(-1));
    this.screens.hud(this.def, index, this.tl);
    this.updateForecast();
    this.promptedLadder = index > 1;
    this.updateControls(); this.wake();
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
    this.updateControls();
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
    this.wake();
    if (this.mode === 'dialogue') {
      if (['I', 'W', 'R', 'D', 'confirm'].includes(act) && src !== 'repeat') this.dialogue.advance();
      else if (act === 'pause') this.dialogue.finish();
      return;
    }
    if (this.mode === 'play') {
      if (act === 'pause') return this.pause();
      if (act === 'hint') return this.showHint();
      if (act === 'overview') return src === 'repeat' ? null : this.toggleOverview();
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
    this.renderer.fx && this.renderer.fx(events, before, after);
    this.save.data.stats.steps++;
    const p = after.actors.at(-1), q = before.actors.at(-1);
    if (p.y > q.y && !p.climb) this.audio.sfx('land');
    else if (p.climb) this.audio.sfx('climb');
    else if (p.x !== q.x) this.audio.sfx('step');
    for (const e of events) {
      if (e.t === 'bump' && e.who === 'player') this.audio.sfx('bump');
      else if (e.t === 'memory') { this.audio.sfx('memory'); this.achievements.unlock('first-memory'); this.screens.status('Eli remembers. The pencil-drawn floors become real, and the faded ones let go.'); }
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

  toggleOverview() {
    if (!this.renderer.setZoom) return;
    const z = (this.renderer.zoomLevel ?? 1) > .5 ? 0 : 1;
    this.renderer.setZoom(z); this.save.data.settings.camera = z; this.save.save();
    this._syncViewBtn();
    this.screens.status(z ? 'Close camera on Eli.' : 'Overview of the whole room.');
  }
  _syncViewBtn() { const b = $('btn-view'); if (!b) return; const close = (this.renderer.zoomLevel ?? 1) > .5; b.setAttribute('aria-pressed', String(!close)); b.title = close ? 'Overview: see the whole room (O)' : 'Close camera on Eli (O)'; }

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
    if (id === 'c2-09') this.achievements.unlock('felix');
    const ch = chapterOf(id);
    const chFrags = Object.keys(FRAGMENTS).filter(k => ch.levels.some(l => l.id === k));
    if (chFrags.length && chFrags.every(k => d.fragments.includes(k))) this.achievements.unlock(`all-fragments-c${ch.number}`);
    const isLast = ch.levels.at(-1).id === id;   // last room of its chapter
    const key = `${id}:end`;
    const scenes = SCENES[key] && !this.seen(key) ? [key] : [];
    $('hud').hidden = false;
    this.playScenes(scenes, () => {
      if (isLast) this.achievements.unlock(`chapter-${ch.number}`);
      this.mode = 'done'; this.view = { mode: 'play' };
      this.screens.done(this.def, this.index, result, newFragment, isLast);
      this.layout();
    });
  }

  nextAfterDone() {
    this.audio.sfx('ui');
    if (this.updateReady) { const next = LEVELS[this.index + 1]; if (next) this.save.data.currentLevel = next.id; return this.applyUpdate(); }
    const next = LEVELS[this.index + 1];
    if (next) {
      if (next.chapter !== this.def.chapter) this.screens.toast(`<b>${esc(chapterOf(next.id).title)}</b> — Chapter ${next.chapter} begins.`);
      return this.startLevel(next.id);
    }
    // end of what has been built so far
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
    if (this.mode === 'play' && !$('prompt').hidden && this.renderer.tileScreen) { const p = this.tl.state.actors.at(-1), sp = this.renderer.tileScreen(p.x, p.y, 1.25); $('prompt').style.left = sp.x + 'px'; $('prompt').style.top = sp.y + 'px'; }
    if (this.mode !== 'play') $('prompt').hidden = true;
  }
}
