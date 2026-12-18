// Game: owns the loop, the current level and timeline, and moves between screens.
import { ALL_LEVELS, chapterOf, parOf, demoOf } from '../levels/index.js';
import { TimelineBar } from '../ui/TimelineBar.js';
import { briefing, COACH } from '../ui/Coach.js';
import { findPath, isDeadEnd } from '../gameplay/Pathfind.js';
import { createState, step as simStep } from '../gameplay/Simulation.js';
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
const STEP_MS = 130;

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
    this.tbar = new TimelineBar(this);
    this.mode = 'menu';
    this.view = { mode: 'vignette', vignette: 'town' };
    this.pending = null;

    // Validate every level at start-up so broken data is caught early (solutions are checked in tests).
    for (const def of LEVELS) { const e = validateLevel(def); if (e.length) console.error('Level data problem:', e); }

    this._wireUI();
    this.applySettings();
    // iPhones report the new size a little after a turn or a toolbar change, so lay out again shortly after.
    const relayout = () => { this.layout(); clearTimeout(this._lt1); clearTimeout(this._lt2); this._lt1 = setTimeout(() => this.layout(), 180); this._lt2 = setTimeout(() => this.layout(), 520); };
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', relayout);
    window.addEventListener('pageshow', relayout);
    screen.orientation?.addEventListener?.('change', relayout);
    window.visualViewport?.addEventListener('resize', relayout);
    window.visualViewport?.addEventListener('scroll', () => this.layout());
    // Testing aid: ?safe=top,right,bottom,left pretends the device has those safe-area insets (px).
    const sp = new URLSearchParams(location.search).get('safe');
    if (sp) { const [t, r, b, l] = sp.split(',').map(n => (parseFloat(n) || 0) + 'px'); const st = document.documentElement.style; st.setProperty('--env-t', t); st.setProperty('--env-r', r); st.setProperty('--env-b', b); st.setProperty('--env-l', l); }
    // Out of sight (another tab, minimised, phone locked or app switched): stop the music and pause the room.
    const away = () => {
      if (this._away) return; this._away = true;
      this.audio.setAway(true);
      this.save.save(true);
      this.autoPath = null; this.stopPlay?.();
      if (this.mode === 'play') this.pause();
    };
    const back = () => { if (!this._away || document.hidden) return; this._away = false; this.audio.setAway(false); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) away(); else back(); });
    window.addEventListener('pagehide', away);
    window.addEventListener('pageshow', back);
    document.addEventListener('freeze', away);
    document.addEventListener('resume', back);
    // The first gesture anywhere unlocks audio (browser autoplay rules).
    const unlock = () => { this.audio.unlock(); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });

    // Drag the scene sideways to look around when the camera is following Eli.
    const view = $('view'); let drag = null;
    const axis = e => this.rotated ? e.clientY : e.clientX;
    view.addEventListener('pointerdown', e => { drag = { x: axis(e), moved: 0, ox: e.offsetX, oy: e.offsetY, t: performance.now() }; this.wake(); });
    window.addEventListener('pointermove', e => { if (!drag || this.mode !== 'play') return; const d = axis(e) - drag.x; drag.moved += Math.abs(d); this.renderer.panBy(d); drag.x = axis(e); });
    window.addEventListener('pointerup', e => {
      if (drag && drag.moved < 8 && performance.now() - drag.t < 450 && e.target === view && this.mode === 'play') this.tapTo(drag.ox, drag.oy);
      drag = null;
    });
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
    // The visible area: the visual viewport where there is one (Safari's toolbars come and go), else the window.
    const vv = window.visualViewport;
    const vw = Math.round(vv && vv.width > 0 ? Math.min(vv.width * (vv.scale || 1), window.innerWidth || 1e9) : window.innerWidth);
    const vh = Math.round(vv && vv.height > 0 ? Math.min(vv.height * (vv.scale || 1), window.innerHeight || 1e9) : window.innerHeight);
    document.documentElement.style.setProperty('--vt', Math.max(0, Math.round(vv?.offsetTop || 0)) + 'px');
    document.documentElement.style.setProperty('--vl', Math.max(0, Math.round(vv?.offsetLeft || 0)) + 'px');
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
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
    const lh = this.rotated ? vw : vh, lw = this.rotated ? vh : vw;
    document.body.classList.toggle('short', lh < 520);
    document.body.classList.toggle('low', lh <= 460);
    document.body.classList.toggle('narrow', lw <= 560);
    document.body.classList.toggle('wide', lw >= 700);
    document.documentElement.style.setProperty('--gw', lw + 'px');
    document.documentElement.style.setProperty('--gh', lh + 'px');
    document.body.classList.toggle('tiny', lh < 380 || lw < 640);
    const safe = this._safeInsets();
    $('keybar').hidden = !(!touch && playing && this.view.mode !== 'vignette' && lh > 420);
    const stage = $('stage');
    const w = stage.clientWidth, h = stage.clientHeight;
    const hud = $('hud');
    const top = hud.hidden ? 0 : hud.offsetHeight + 10;
    // keep the room's floor clear of the touch controls
    const bottom = (touch && !$('pad').hidden) ? Math.round((document.querySelector('.pad-move')?.offsetHeight || 70) * .6 + 12) : 0;
    const dlg = (this.mode === 'dialogue' && !$('dialogue').hidden) ? Math.min($('dialogue').offsetHeight, h * .45) : 0;
    this.renderer.resize(w, h, { top: Math.max(top, safe.t), bottom: Math.max(bottom, dlg * .85, safe.b), left: safe.l, right: safe.r });
    if (this.mode === 'map') this.screens.renderMap();
  }

  /** Safe-area insets in the game's own (landscape) frame, in px. */
  _safeInsets() {
    let pr = this._safeProbe;
    if (!pr) {
      pr = this._safeProbe = document.createElement('div');
      pr.setAttribute('aria-hidden', 'true');
      pr.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:var(--safe-t) var(--safe-r) var(--safe-b) var(--safe-l)';
      $('root').appendChild(pr);
    }
    const cs = getComputedStyle(pr);
    return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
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
    $('pad').querySelectorAll('[data-act]').forEach(b => {
      const off = !vis[b.dataset.act];
      if (off && !b.classList.contains('off')) { this.input.release(b.dataset.act); b.classList.remove('pressed'); }
      b.classList.toggle('off', off);
    });
    $('pad').querySelector('[data-act=I]').classList.toggle('hot', onLever);
    $('pad').classList.toggle('ladder', canUp || canDown);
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
    const total = Object.values(this.save.data.completed).reduce((n, c) => n + (c.stars || 0), 0);
    $('m-stars').hidden = !total; $('m-stars').textContent = `★ ${total} of ${LEVELS.length * 3} stars`;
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
    $('rules-close').onclick = () => { this.audio.sfx('ui'); this.closeRules(); };
    $('coach-skip').onclick = () => { this.coachOn = false; this.deadWarned = this.deadWarned ? 'shown' : false; this.hideCoach(); };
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
    const btns = [$('m-install'), $('p-install')];
    const ua = navigator.userAgent;
    const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || navigator.standalone === true;
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /android/i.test(ua);
    const inApp = /FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|TikTok|musical_ly|GSA\/|LinkedInApp|Pinterest/i.test(ua);
    const iosOther = ios && /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
    const samsung = /SamsungBrowser/i.test(ua), firefox = /Firefox|FxiOS/i.test(ua);
    const macSafari = !ios && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
    const show = on => btns.forEach(b => { if (b) b.hidden = !on; });
    if (standalone()) return show(false);
    // Offered everywhere: the browser's own install prompt where there is one, clear steps everywhere else.
    show(true);
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.installEvt = e; show(true); });
    window.addEventListener('appinstalled', () => { show(false); this.installEvt = null; this.screens.toast('Installed. Open it from your home screen or app list.'); });
    const ico = {
      share: '<span class="ico" aria-label="Share"><svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg></span>',
      dots: '<span class="ico" aria-label="More"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg></span>',
      kebab: '<span class="ico" aria-label="Menu"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg></span>',
      plus: '<span class="ico" aria-label="Add"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg></span>',
    };
    const steps = list => `<ol class="install-steps">${list.map(x => `<li><span>${x}</span></li>`).join('')}</ol>`;
    const help = () => {
      if (inApp) return `<p class="install-note">This page is open inside another app's browser, which can't install games.</p>` + steps([
        `Tap ${ico.dots} or ${ico.share} in this app and choose <b>Open in ${ios ? 'Safari' : 'browser'}</b>.`,
        'Then tap <b>Install the app</b> in the game menu again.']);
      if (ios && iosOther) return steps([
        `Tap ${ico.share} <b>Share</b> in the address bar.`,
        `Choose ${ico.plus} <b>Add to Home Screen</b> (scroll down the list, or tap <b>More</b>).`,
        'Tap <b>Add</b>. The game appears on your home screen.']) + `<p class="install-note">If you don't see <b>Add to Home Screen</b>, open this page in Safari and try there.</p>`;
      if (ios) return steps([
        `Tap ${ico.share} <b>Share</b> in Safari's toolbar. On newer iPhones it's under ${ico.dots} at the bottom right of the address bar.`,
        `Scroll down and choose ${ico.plus} <b>Add to Home Screen</b>.`,
        'Leave <b>Open as Web App</b> on, then tap <b>Add</b>.',
        'Open <b>Monday</b> from your home screen. It runs full screen.']);
      if (android && samsung) return steps([`Tap the menu ${ico.dots} at the bottom.`, `Choose ${ico.plus} <b>Add page to</b> → <b>Home screen</b>.`, 'Tap <b>Add</b>.']);
      if (android && firefox) return steps([`Tap the menu ${ico.kebab}.`, `Choose <b>Install</b> or <b>Add to Home screen</b>.`, 'Tap <b>Add</b>.']);
      if (android) return steps([`Tap the browser menu ${ico.kebab} at the top right.`, `Choose <b>Install app</b> or <b>Add to Home screen</b>.`, 'Tap <b>Install</b>.']) +
        `<p class="install-note">If nothing shows, give the page a few seconds to finish downloading, then try again.</p>`;
      if (macSafari) return steps([`In Safari's menu bar choose <b>File</b> → <b>Add to Dock…</b>`, 'Click <b>Add</b>.']);
      return steps([`In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu ${ico.kebab} and choose <b>Install The Last Piece of Monday</b>.`, 'Click <b>Install</b>.']) +
        (firefox ? '<p class="install-note">Firefox on computers can\'t install web apps. Open this page in Chrome or Edge to install it.</p>' : '');
    };
    const go = async () => {
      this.audio.sfx('ui');
      if (this.installEvt) {
        const evt = this.installEvt; this.installEvt = null;
        try { await evt.prompt(); const r = await evt.userChoice; if (r && r.outcome === 'accepted') { show(false); return; } } catch {}
        return;
      }
      $('installhelp-body').innerHTML = help();
      this.subBack = this.mode === 'pause' ? 'pause' : 'menu'; this.mode = 'installhelp'; this.screens.show('installhelp');
    };
    btns.forEach(b => b && (b.onclick = go));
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
    this.hintsShown = 0; this.hintsUsed = false; this.demoUsed = false; this.deadWarned = false; this.autoPath = null; this.playing = false;
    this.coachOn = !!COACH[id] && !this.save.data.completed[id];
    this.closeRules(); this.hideCoach();
    this.renderer.showDemo && this.renderer.showDemo(null);
    this.tbar.show(this.L.maxEchoes > 0 || this.L.doors.length > 0 || this.L.npcs.length > 0);
    this.updateControls(); this.wake(); this.tbar.render();
    this.save.data.currentLevel = id; this.save.save();
    this.screens.hideAll();
    this.audio.playMusic('c1');
    const go = () => {
      this.mode = 'play'; this.view = { mode: 'play' }; $('hud').hidden = false; this.layout();
      this.screens.status(`${this.def.title}. ${this.def.objective}`);
      // first visit to a room with mechanics: show how it works
      const rk = 'rules:' + this.def.id;
      if (!this.coachOn && briefing(this.L).length && !this.seen(rk)) { this.save.data.seen.push(rk); this.save.save(); this.openRules(false); }
      this.updateCoach();
      // Narrow screens hide the objective line in the HUD, so show it once on a slip.
      if (document.body.classList.contains('narrow') && !this.coachOn) { const s = $('hint-slip'); s.innerHTML = `<b>Goal.</b> ${esc(this.def.objective)}`; s.hidden = false; clearTimeout(this.slipT); this.slipT = setTimeout(() => { if (!this.hintsShown) s.hidden = true; }, 6000); }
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
    this.tbar.render();
    this.updateCoach();
    if (!this.deadWarned && this.mode === 'play' && isDeadEnd(this.L, this.tl.state)) {
      this.deadWarned = true; this.stopPlay(); this.autoPath = null;
      this.showCoach("Eli can't get out from here. Step back with Undo (Z), or drag the timeline back.", 'undo');
    }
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
    if (src !== 'auto' && act !== 'play') { this.autoPath = null; if (this.playing && act !== 'pause') this.stopPlay(); }
    if (this.mode === 'dialogue') {
      if (['I', 'W', 'R', 'D', 'confirm'].includes(act) && src !== 'repeat') this.dialogue.advance();
      else if (act === 'pause') this.dialogue.finish();
      return;
    }
    if (this.mode === 'play' && this.rulesOpen) {
      if (src === 'repeat') return;
      this.closeRules();
      // Walking straight away is fine: the card steps aside and the move goes through.
      if (!['L', 'R', 'U', 'D'].includes(act)) return;
    }
    if (this.mode === 'play') {
      if (act === 'pause') return this.pause();
      if (act === 'hint') return this.showHint();
      if (act === 'overview') return src === 'repeat' ? null : this.toggleOverview();
      if (this.renderer.rewinding) return;
      if (act === 'rewind') return src === 'repeat' ? null : this.doRewind();
      if (act === 'undo') return this.doUndo();
      if (act === 'redo') return this.doRedo();
      if (act === 'play') return src === 'repeat' ? null : this.togglePlay();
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

  /** Would this move leave Eli (and any box) exactly where they are? Then it is a bump, not a step. */
  _isBump(a) {
    if (!'LRUD'.includes(a)) return false;
    const S = this.tl.state, T = JSON.parse(JSON.stringify(S)); T.events = [];
    simStep(this.L, T, a);
    const p = T.actors.at(-1), q = S.actors.at(-1);
    return p.x === q.x && p.y === q.y && T.boxes.every((b, i) => b.x === S.boxes[i].x && b.y === S.boxes[i].y);
  }

  doStep(a) {
    if (this.tl.won) return;
    // A move into a wall, or up past the top of a ladder, used to cost a tick and quietly shift every echo's
    // timing (holding ▲ at the top of a ladder did this many times over). Now it just bumps: no time passes.
    if (this._isBump(a)) {
      this.input.release(a);
      const now = performance.now();
      if (!this._bumpAt || now - this._bumpAt > 260) { this.audio.sfx('bump'); this.renderer.fx && this.renderer.fx([{ t: 'bump', who: 'player' }], this.tl.history.at(-1), this.tl.history.at(-1)); }
      this._bumpAt = now;
      return;
    }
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

  doRedo() {
    if (!this.tl.future.length || this.renderer.rewinding) return;
    const before = this.tl.history.at(-1);
    const events = this.tl.redo() || [];
    this.renderer.setSnapshots(before, this.tl.history.at(-1), STEP_MS);
    this.renderer.fx && this.renderer.fx(events, before, this.tl.history.at(-1));
    this.audio.sfx('step');
    this.afterChange();
    if (this.tl.won) { this.mode = 'won'; this.stopPlay(); setTimeout(() => this.onWin(), 380); }
  }

  scrubTo(t) {
    if (this.mode !== 'play' || this.renderer.rewinding) return;
    this.stopPlay(); this.autoPath = null;
    if (this.tl.scrubTo(t)) { this.renderer.snapTo(this.tl.history.at(-1)); this.deadWarned = false; this.afterChange(); this.audio.sfx('blip', 660); }
    if (this.tl.won) { this.mode = 'won'; setTimeout(() => this.onWin(), 380); }
  }

  /** Let time run: redo any undone steps, otherwise wait tick by tick and watch the echoes. */
  togglePlay() { if (this.playing) this.stopPlay(); else { this.playing = true; this.playTicks = 0; this.tbar.render(); } }
  stopPlay() { if (!this.playing) return; this.playing = false; this.tbar.render(); }

  /** Walk to a tapped tile, finding the way through the simulation. */
  tapTo(ox, oy) {
    if (this.renderer.rewinding || this.tl.won) return;
    const t = this.renderer.screenToTile && this.renderer.screenToTile(ox, oy);
    const mark = (ok) => { const m = $('tapmark'); m.hidden = false; m.classList.toggle('bad', !ok); m.style.left = ox + 'px'; m.style.top = oy + 'px'; m.style.animation = 'none'; void m.offsetWidth; m.style.animation = ''; };
    if (!t) return;
    const p = this.tl.state.actors.at(-1);
    if (t.x === p.x && t.y === p.y) { if (this.L.levers.some(l => l.x === p.x && l.y === p.y)) this.doStep('I'); else this.doStep('W'); mark(true); return; }
    // tapping the floor below a spot counts as tapping the spot
    const tryAt = [t, { x: t.x, y: t.y - 1 }];
    for (const c of tryAt) {
      const path = findPath(this.L, this.tl.state, c.x, c.y);
      if (path && path.length) { this.autoPath = path; mark(true); return; }
    }
    mark(false); this.audio.sfx('refuse'); this.screens.status("Eli can't get there right now.");
  }

  doUndo() {
    const r = this.tl.undo();
    if (!r) return;
    this.deadWarned = false;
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

  showHint() { this.openRules(true); }

  /** The rules card: how this room works, plus hints and a "Show me" for when you are stuck. */
  openRules(withHints) {
    if (this.mode !== 'play') return;
    this.stopPlay();
    $('rules-title').textContent = this.def.title;
    const items = briefing(this.L, parOf(this.def.id)).map(h => `<li>${h}</li>`);
    if (withHints) {
      const h = this.def.hints, n = this.hintsShown || 0;
      for (let i = 0; i < n; i++) items.push(`<li><span class="hintnum">${i + 1}</span><span><b>Hint.</b> ${esc(h[i])}</span></li>`);
      const btns = [];
      if (n < h.length) btns.push(`<button class="btn small" id="r-hint">${n ? 'Another hint' : 'Give me a hint'}</button>`);
      if (n >= 1) btns.push(`<button class="btn small" id="r-demo">Show me</button>`);
      items.push(`<li class="hintrow"><span></span><span>${btns.join(' ')} <span class="muted">Hints cost the third star.</span></span></li>`);
    }
    $('rules-list').innerHTML = items.join('');
    $('rules').hidden = false; this.rulesOpen = true;
    const rh = $('r-hint'); if (rh) rh.onclick = () => { this.hintsShown = (this.hintsShown || 0) + 1; this.hintsUsed = true; this.openRules(true); };
    const rd = $('r-demo'); if (rd) rd.onclick = () => { this.showDemo(); this.closeRules(); };
    $('rules-close').focus();
  }
  closeRules() { $('rules').hidden = true; this.rulesOpen = false; }

  /** Draw the first timeline of a known solution as a gold path. */
  showDemo() {
    const parts = demoOf(this.def.id); if (!parts) return;
    this.hintsUsed = true; this.demoUsed = true;
    const S = createState(this.L); const pts = [{ x: S.actors.at(-1).x, y: S.actors.at(-1).y }];
    for (const a of parts[0]) { simStep(this.L, S, a); const p = S.actors.at(-1); const last = pts.at(-1); if (p.x !== last.x || p.y !== last.y) pts.push({ x: p.x, y: p.y }); }
    this.renderer.showDemo(pts);
    this.showCoach(parts.length > 1 ? 'The gold path is what your first recording should do. Then Rewind.' : 'The gold path is the way through.', parts.length > 1 ? 'rewind' : null);
    clearTimeout(this._demoT); this._demoT = setTimeout(() => this.renderer.showDemo(null), 14000);
  }

  showCoach(text, key) {
    const k = c => (this.save.data.settings.keys[c] || [])[0];
    const keyText = key && !this.touch ? ` <kbd>${esc(keyName(k(key) || ''))}</kbd>` : '';
    $('coach-text').innerHTML = esc(text) + keyText;
    $('coach').hidden = false;
    document.querySelectorAll('.coach-hi').forEach(e => e.classList.remove('coach-hi'));
    if (key) { const b = $('pad').querySelector(`[data-act="${key}"]`); b && b.classList.add('coach-hi'); const kb = $('keybar').querySelector(`[data-k="${key}"]`); kb && kb.classList.add('coach-hi'); if (key === 'W') $('tb-play').classList.add('coach-hi'); }
  }
  hideCoach() { $('coach').hidden = true; document.querySelectorAll('.coach-hi').forEach(e => e.classList.remove('coach-hi')); this.renderer.setMarker && this.renderer.setMarker(null); }

  updateCoach() {
    const steps = this.coachOn && COACH[this.def.id];
    if (!steps) { if (!this.deadWarned) this.hideCoach(); return; }
    if (this.deadWarned) return;
    const st = steps.find(s => !s.done(this.tl.state, this.tl));
    if (!st) return this.hideCoach();
    this.showCoach(st.text, st.key);
    const tgt = typeof st.target === 'function' ? st.target(this.L) : st.target;
    this.renderer.setMarker && this.renderer.setMarker(tgt || null);
  }

  pause() {
    if (this.mode !== 'play') return;
    this.persistProgress();
    this.mode = 'pause';
    $('pause-where').textContent = `${this.def.title} · tick ${this.tl.tick} · ${this.tl.echoes.length}/${this.tl.maxEchoes} echoes`;
    this.screens.show('pause');
    $('pad').querySelectorAll('.pressed').forEach(b => b.classList.remove('pressed'));
    this.input.held.clear();
  }
  resume() { this.mode = 'play'; this.screens.hideAll(); this.view = { mode: 'play' }; $('hud').hidden = false; this.layout(); }

  // ---------- winning ----------
  onWin() {
    const d = this.save.data, id = this.level;
    const result = { ticks: this.tl.tick, echoes: this.tl.echoes.length, fragment: this.tl.state.fragmentTaken };
    const prev = d.completed[id];
    const par = parOf(id);
    const flags = [true, !par || result.ticks <= par, !this.hintsUsed];
    const bestFlags = (prev?.starFlags || [false, false, false]).map((f, i) => f || flags[i]);
    result.stars = flags; result.par = par;
    d.completed[id] = { ...result, best: Math.min(result.ticks, prev?.best ?? Infinity), fragment: result.fragment || !!prev?.fragment, starFlags: bestFlags, stars: bestFlags.filter(Boolean).length };
    this.stopPlay(); this.autoPath = null; this.hideCoach(); this.renderer.showDemo && this.renderer.showDemo(null);
    if (flags.every(Boolean)) setTimeout(() => this.audio.sfx('achievement'), 900);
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

  /** Point to the exit when the close camera has it off screen. */
  _edgeArrow() {
    const ex = this.L.exit, sp = this.renderer.tileScreen(ex.x, ex.y, .5), el = $('edge-arrow');
    const w = $('stage').clientWidth, h = $('stage').clientHeight, m = 40;
    if (!sp || (sp.x > m && sp.x < w - m && sp.y > m && sp.y < h - m)) { el.hidden = true; return; }
    const cx = Math.max(60, Math.min(w - 60, sp.x)), cy = Math.max(80, Math.min(h - 90, sp.y));
    el.hidden = false; el.style.left = cx + 'px'; el.style.top = cy + 'px';
    el.querySelector('svg').style.transform = `rotate(${Math.atan2(sp.y - cy, sp.x - cx)}rad)`;
  }

  // ---------- loop ----------
  frame(now) {
    this.input.update(now);
    const ready = this.mode === 'play' && !this.rulesOpen && now >= this.renderer.t0 + STEP_MS * .95 && !this.renderer.rewinding;
    if (this.pending && this.mode === 'play' && now >= this.renderer.t0 + STEP_MS * .7 && !this.renderer.rewinding) {
      const a = this.pending; this.pending = null; this.doStep(a);
    } else if (ready && this.autoPath && this.autoPath.length) {
      const a = this.autoPath.shift(); const before = this.tl.state.actors.at(-1);
      this.doStep(a);
      const after = this.tl.state.actors.at(-1);
      if (before.x === after.x && before.y === after.y) this.autoPath = null; // blocked: stop
    } else if (ready && this.playing && now >= (this._playAt || 0)) {
      this._playAt = now + 260;
      const busy = Math.max(0, ...this.tl.echoes.map(e => e.length), ...this.L.npcs.map(n => n.actions.length));
      if (this.tl.future.length) this.doRedo();
      else if (this.tl.tick < busy + 1 && this.playTicks < 60) { this.playTicks++; this.doStep('W'); }
      else this.stopPlay();
    }
    if (this.mode === 'play' && this.renderer.tileScreen && this.L) this._edgeArrow();
    else $('edge-arrow').hidden = true;
    const view = this.view.mode === 'vignette' ? this.view : { mode: 'play', forecast: this.mode === 'play' || this.mode === 'pause' ? this.forecast : null };
    this.renderer.render(now, view);
    if (this.mode === 'play' && !$('prompt').hidden && this.renderer.tileScreen) { const p = this.tl.state.actors.at(-1), sp = this.renderer.tileScreen(p.x, p.y, 1.25); $('prompt').style.left = sp.x + 'px'; $('prompt').style.top = sp.y + 'px'; }
    if (this.mode !== 'play') $('prompt').hidden = true;
  }
}
