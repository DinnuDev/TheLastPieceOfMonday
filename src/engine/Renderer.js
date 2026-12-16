// Canvas renderer: cached static layers, camera framing for any aspect ratio, interpolated motion,
// the rewind effect, echo path previews and the paper finish.
import {
  TS, INK, THEMES, rng, hashStr, drawBackdrop, drawRoom, drawPlate, drawDoor, drawLever, drawBox, drawExit,
  drawFragment, drawPerson, LOOKS, paperTexture, drawVignette, wline, CHANNEL,
} from './Art.js';

const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;

export class Renderer {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.W = 1; this.H = 1; this.dpr = 1;
    this.inset = { top: 0, bottom: 0, left: 0, right: 0 };
    this.cam = { x: 0, y: 0, s: 1, follow: false };
    this.prev = null; this.cur = null; this.t0 = 0; this.dur = 150;
    this.doorOpen = []; this.leverAng = [];
    this.particles = [];
    this.rewinding = null;
    this.mode = 'menu';
    this.opts = { quality: 'high', highContrast: false, reducedMotion: false };
  }

  configure(opts) {
    const rebuild = opts.quality !== this.opts.quality || opts.highContrast !== this.opts.highContrast;
    Object.assign(this.opts, opts);
    if (rebuild) this._buildLayers();
  }

  resize(w, h, inset) {
    const cap = this.opts.quality === 'low' ? 1 : 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, cap);
    this.W = Math.max(1, w); this.H = Math.max(1, h);
    if (inset) this.inset = inset;
    this.c.width = Math.round(this.W * this.dpr); this.c.height = Math.round(this.H * this.dpr);
    this.c.style.width = this.W + 'px'; this.c.style.height = this.H + 'px';
    this._frame(true);
    this._buildLayers();
  }

  setLevel(L, def) {
    this.L = L; this.def = def; this.theme = THEMES[def.theme] || THEMES.street;
    this.doorOpen = L.doors.map(() => 0); this.leverAng = L.levers.map(() => -0.6);
    this.particles = [];
    this._frame(true);
    this._buildLayers();
  }

  // ---- camera ----
  _frame(snap) {
    if (!this.L) return;
    const L = this.L, th = this.theme;
    const roofH = th.indoor ? Math.min(L.w * TS * .22, TS * 2.6) : 0;
    const top = roofH + TS * .6, bottom = TS * .5, side = TS * .4;
    const ww = L.w * TS + side * 2, wh = L.h * TS + top + bottom;
    const aw = this.W - this.inset.left - this.inset.right, ah = this.H - this.inset.top - this.inset.bottom;
    let s = Math.min(aw / ww, ah / wh);
    // Upright phones: zoom in so the room uses the tall screen, and let the camera follow Eli.
    if (this.H > this.W * 1.05) s = Math.max(s, Math.min(ah * .5 / wh, 58 / TS));
    const minTile = 34; // never let tiles get smaller than this
    if (s * TS < minTile) s = Math.min(minTile / TS, ah / wh);
    this.cam.follow = s * ww > aw + 1;
    this.cam.s = s; this.roofH = roofH;
    const cy = this.inset.top + (ah - wh * s) / 2 + top * s;
    this.cam.y = cy;
    this._targetX(snap);
  }
  _targetX(snap) {
    const L = this.L, s = this.cam.s;
    const aw = this.W - this.inset.left - this.inset.right;
    let x;
    if (!this.cam.follow) x = this.inset.left + (aw - L.w * TS * s) / 2;
    else {
      const p = this._playerPos() || { x: L.start.x, y: 0 };
      x = this.inset.left + aw / 2 - (p.x + .5) * TS * s + (this.cam.pan || 0);
      x = Math.min(this.inset.left + TS * .4 * s, Math.max(this.inset.left + aw - (L.w * TS + TS * .4) * s, x));
    }
    if (snap) this.cam.x = x; this.cam.tx = x;
  }
  _playerPos() {
    if (!this.cur) return null;
    const a = this.cur.actors[this.cur.actors.length - 1];
    return a;
  }

  _buildLayers() {
    if (!this.L || !this.W) return;
    const L = this.L, def = this.def, hc = this.opts.highContrast;
    // backdrop at screen resolution, a little wider than the stage for parallax
    const bw = Math.round(this.W * 1.2), bh = Math.round(this.H);
    const b = this.bg || (this.bg = document.createElement('canvas'));
    b.width = Math.round(bw * this.dpr); b.height = Math.round(bh * this.dpr);
    const bg = b.getContext('2d'); bg.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const ground = this.cam.y + L.h * TS * this.cam.s;
    if (hc) { bg.fillStyle = '#f7f1e3'; bg.fillRect(0, 0, bw, bh); }
    else drawBackdrop(bg, bw, bh, def.theme, hashStr(def.id), def.id === 'c1-10' ? '7:41' : '7:42', Math.min(.95, Math.max(.35, (ground - L.h * TS * this.cam.s * .35) / bh)));
    // static room at a resolution matched to the camera scale
    const res = Math.min(3, Math.max(1, this.cam.s * this.dpr));
    const ox = TS * 1.2, oy = this.roofH + TS * .6;
    const sw = L.w * TS + ox * 2, sh = L.h * TS + oy;
    const st = this.st || (this.st = document.createElement('canvas'));
    st.width = Math.ceil(sw * res); st.height = Math.ceil(sh * res);
    const g = st.getContext('2d'); g.setTransform(res, 0, 0, res, ox * res, oy * res);
    if (this.theme.indoor) this._roof(g, L);
    if (hc) {
      g.fillStyle = '#fffdf6'; g.fillRect(TS, TS, L.w * TS - 2 * TS, L.h * TS - 2 * TS);
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const t = L.tiles[y * L.w + x];
        if (t === 1 && (this.theme.indoor || y > 0)) { g.fillStyle = '#3a2f26'; g.fillRect(x * TS, y * TS, TS, TS); }
        if (t === 2) { g.strokeStyle = '#8a4b14'; g.lineWidth = 4; g.beginPath(); g.moveTo(x * TS + 11, y * TS); g.lineTo(x * TS + 11, y * TS + TS); g.moveTo(x * TS + TS - 11, y * TS); g.lineTo(x * TS + TS - 11, y * TS + TS); for (let k = 0; k < 3; k++) { g.moveTo(x * TS + 11, y * TS + 8 + k * 16); g.lineTo(x * TS + TS - 11, y * TS + 8 + k * 16); } g.stroke(); }
      }
    } else drawRoom(g, L, def, this.opts.quality);
    this.stOx = ox; this.stOy = oy; this.stRes = res;
  }

  _roof(g, L) {
    const r = rng(hashStr(this.def.id + 'roof'));
    const W = L.w * TS, h = this.roofH;
    g.beginPath(); g.moveTo(-TS * .5, 2); wline(g, -TS * .5, 2, W / 2, -h, r, 2, true); wline(g, W / 2, -h, W + TS * .5, 2, r, 2, true); g.closePath();
    g.fillStyle = this.theme.roof; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke();
    g.save(); g.clip(); g.globalAlpha = .3; g.strokeStyle = INK; g.lineWidth = 1.2;
    for (let y = -h + 10; y < 4; y += 12) { g.beginPath(); for (let x = -TS; x < W + TS; x += 18) { g.moveTo(x + (y / 12 % 2) * 9, y); g.arc(x + 9 + (y / 12 % 2) * 9, y, 9, Math.PI, 0, true); } g.stroke(); }
    g.restore();
    const cx = W * .72; g.beginPath(); g.rect(cx, -h * .62 - 26, 22, 40); g.fillStyle = '#9a5a44'; g.fill(); g.lineWidth = 2.2; g.stroke();
    g.beginPath(); g.arc(W / 2, -h * .42, Math.min(14, h * .18), 0, 6.29); g.fillStyle = '#f3d9a6'; g.fill(); g.stroke();
  }

  // ---- state updates ----
  screenToTile(sx, sy) {
    if (!this.L) return null;
    const x = Math.floor((sx - this.cam.x) / (TS * this.cam.s)), y = Math.floor((sy - this.cam.y) / (TS * this.cam.s));
    return (x < 0 || y < 0 || x >= this.L.w || y >= this.L.h) ? null : { x, y };
  }
  tileScreen(x, y, lift = .5) { return { x: this.cam.x + (x + .5) * TS * this.cam.s, y: this.cam.y + (y + 1 - lift) * TS * this.cam.s, tile: TS * this.cam.s }; }
  setMarker() {} showDemo() {}

  panBy(dx) { if (!this.cam.follow) return; const lim = this.L.w * TS * this.cam.s; this.cam.pan = Math.max(-lim, Math.min(lim, (this.cam.pan || 0) + dx)); }
  setSnapshots(prev, cur, dur = 150) { this.cam.pan = 0; this.prev = prev; this.cur = cur; this.t0 = performance.now(); this.dur = this.opts.reducedMotion ? 60 : dur; this._spawnFx(prev, cur); }
  snapTo(cur) { this.cam.pan = 0; this.prev = cur; this.cur = cur; this.t0 = 0; }

  playRewind(history, done) {
    if (this.opts.reducedMotion || history.length < 2) { this.flash = performance.now(); done(); return; }
    const step = Math.max(16, Math.min(45, 900 / history.length));
    this.rewinding = { history, i: history.length - 1, step, last: performance.now(), done, start: performance.now() };
  }

  _spawnFx(prev, cur) {
    if (!prev || !cur || this.opts.reducedMotion) return;
    cur.actors.forEach(a => {
      const p = prev.actors.find(q => q.key === a.key);
      if (p && a.y > p.y + 0) this._dust(a.x, a.y, 5);
    });
    cur.boxes.forEach((b, i) => { const p = prev.boxes[i]; if (p && (b.x !== p.x)) this._dust(b.x, b.y, 3); if (p && b.y > p.y) this._dust(b.x, b.y, 8); });
  }
  _dust(tx, ty, n) {
    for (let i = 0; i < n; i++) this.particles.push({ x: (tx + .5) * TS + (Math.random() - .5) * 20, y: (ty + 1) * TS - 2, vx: (Math.random() - .5) * 40, vy: -Math.random() * 30, life: 1 });
  }

  // ---- drawing ----
  render(now, view) {
    const g = this.g, dpr = this.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = now / 1000, still = this.opts.reducedMotion;
    if (view.mode === 'vignette') { drawVignette(g, this.W, this.H, view.vignette, t, still); this._paper(g); return; }
    if (!this.L) { g.fillStyle = '#f1dcb4'; g.fillRect(0, 0, this.W, this.H); return; }

    // rewind playback drives which snapshots are shown
    let prev = this.prev, cur = this.cur, k = 1;
    if (this.rewinding) {
      const R = this.rewinding;
      while (now - R.last >= R.step && R.i > 0) { R.i--; R.last += R.step; }
      cur = R.history[R.i]; prev = R.history[Math.min(R.history.length - 1, R.i + 1)];
      k = Math.min(1, (now - R.last) / R.step);
      if (R.i === 0 && now - R.last >= R.step) { const d = R.done; this.rewinding = null; this.flash = now; d(); prev = this.prev; cur = this.cur; k = 1; }
    } else if (this.t0) k = Math.min(1, (now - this.t0) / this.dur);
    if (!cur) return;

    // camera follow
    if (this.cam.follow) { this._targetX(false); this.cam.x += (this.cam.tx - this.cam.x) * Math.min(1, (still ? 1 : .15)); }
    const s = this.cam.s;

    // backdrop with gentle parallax
    const par = this.cam.follow ? (this.cam.x - this.inset.left) * .15 : 0;
    g.drawImage(this.bg, 0, 0, this.bg.width, this.bg.height, -this.W * .1 + Math.max(-this.W * .1, Math.min(this.W * .1, par)), 0, this.W * 1.2, this.H);

    g.save(); g.translate(this.cam.x, this.cam.y); g.scale(s, s);
    // ground beneath the scene
    const L = this.L;
    if (this.opts.highContrast) { g.fillStyle = '#3a2f26'; g.fillRect(-4000, L.h * TS - TS * .5, 8000 + L.w * TS, 4000); }
    else {
      // grass verge, then soil with a few drawn stones
      const gy = L.h * TS - TS * .55;
      g.fillStyle = '#7d9a48'; g.fillRect(-4000, gy, 8000 + L.w * TS, 4000);
      g.fillStyle = '#6b4f3a'; g.fillRect(-4000, gy + 14, 8000 + L.w * TS, 4000);
      g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-4000, gy); g.lineTo(4000 + L.w * TS, gy); g.stroke();
      if (!this.soil) { const rr = rng(5); this.soil = Array.from({ length: 60 }, () => [rr() * 2 - .5, rr(), 3 + rr() * 6]); }
      g.fillStyle = 'rgba(42,33,25,.25)';
      for (const [u, v, r0] of this.soil) { g.beginPath(); g.ellipse(u * L.w * TS, gy + 30 + v * TS * 4, r0, r0 * .6, 0, 0, 6.29); g.fill(); }
    }
    g.drawImage(this.st, -this.stOx, -this.stOy, this.st.width / this.stRes, this.st.height / this.stRes);

    // circuitry objects
    const r = rng(hashStr(this.def.id + 'dyn'));
    L.plates.forEach((p, i) => drawPlate(g, p.x, p.y, cur.platesDown[i], p.ch));
    L.levers.forEach((l, i) => { const target = cur.levers[i] ? .6 : -.6; this.leverAng[i] += (target - this.leverAng[i]) * (still ? 1 : .25); drawLever(g, l.x, l.y, this.leverAng[i], l.ch); });
    drawExit(g, L.exit.x, L.exit.y, t, still);
    L.doors.forEach((d, i) => { const target = cur.doorsOpen[i] ? 1 : 0; this.doorOpen[i] += (target - this.doorOpen[i]) * (still ? 1 : .22); drawDoor(g, d.x, d.y, this.doorOpen[i], d.ch, d.inv, rng(i + 9)); });
    if (L.fragment && !cur.fragmentTaken) drawFragment(g, L.fragment.x, L.fragment.y, t, still);
    (L.ghosts || []).forEach((gt, i) => {
      const solid = cur.gsolid && cur.gsolid[i];
      g.save(); g.beginPath(); g.rect(gt.x * TS + 2, gt.y * TS + 2, TS - 4, TS - 4);
      if (solid) { g.fillStyle = gt.kind === '~' ? '#7f9cc0' : '#c9b28e'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke(); }
      else { g.setLineDash([5, 4]); g.strokeStyle = gt.kind === '~' ? '#2c5a8c' : '#8a6a3a'; g.lineWidth = 2; g.stroke(); }
      g.restore();
    });
    if (!cur.memory) (L.orbs || []).forEach(o => { const cx = (o.x + .5) * TS, cy = (o.y + .5) * TS + (still ? 0 : Math.sin(t * 2.4) * 3); g.save(); g.globalAlpha = .35; g.fillStyle = '#9cc8ff'; g.beginPath(); g.arc(cx, cy, 15, 0, 6.29); g.fill(); g.restore(); g.beginPath(); g.arc(cx, cy, 8, 0, 6.29); g.fillStyle = '#dff0ff'; g.fill(); g.strokeStyle = '#2c5a8c'; g.lineWidth = 2; g.stroke(); });

    // echo path preview (assistance option)
    if (view.forecast && !this.rewinding) this._forecast(g, view.forecast);

    // boxes
    cur.boxes.forEach((b, i) => {
      const p = prev && prev.boxes[i] || b;
      const kk = b.y > p.y ? k * k : ease(k);
      drawBox(g, p.x + (b.x - p.x) * kk, p.y + (b.y - p.y) * kk, rng(i + 3));
    });

    // people: townsfolk, echoes, then Eli on top
    for (const a of cur.actors) {
      const p = (prev && prev.actors.find(q => q.key === a.key)) || a;
      const fall = a.y > p.y && !a.climb;
      const kk = fall ? k * k : ease(k);
      const x = (p.x + (a.x - p.x) * kk + .5) * TS, y = (p.y + (a.y - p.y) * kk + 1) * TS;
      const moving = k < 1 && (a.x !== p.x || a.y !== p.y);
      const onLadder = L.tiles[a.y * L.w + a.x] === 2 && (a.climb || p.y !== a.y);
      const breathe = still ? 0 : Math.sin(t * 2 + (a.n || 0)) * .6;
      if (a.kind === 'echo') {
        drawPerson(g, x, y, LOOKS.echo, { face: a.face, phase: k * Math.PI, walking: moving && !onLadder, climb: onLadder && moving, alpha: this.opts.highContrast ? .95 : .8, ghost: true, breathe });
        g.save(); g.globalAlpha = .95; g.beginPath(); g.arc(x, y - 56, 7, 0, 6.29); g.fillStyle = a.done ? '#d8e4ef' : '#2c5a8c'; g.fill(); g.strokeStyle = '#2c5a8c'; g.lineWidth = 1.6; g.stroke();
        g.fillStyle = a.done ? '#2c5a8c' : '#fff'; g.font = '700 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(a.n), x, y - 55.5); g.restore();
      } else if (a.kind === 'npc') {
        drawPerson(g, x, y, LOOKS[a.name] || LOOKS.pruett, { face: a.face, phase: k * Math.PI, walking: moving, breathe });
      } else {
        drawPerson(g, x, y, LOOKS.eli, { face: a.face, phase: k * Math.PI, walking: moving && !onLadder, climb: onLadder, breathe });
      }
    }

    // dust
    for (const q of this.particles) {
      q.life -= 1 / 40; q.x += q.vx / 60; q.y += q.vy / 60; q.vy += 1.2;
      g.globalAlpha = Math.max(0, q.life) * .6; g.fillStyle = '#d9c7a4'; g.beginPath(); g.arc(q.x, q.y, 2.5 * q.life + 1, 0, 6.29); g.fill();
    }
    g.globalAlpha = 1;
    this.particles = this.particles.filter(q => q.life > 0);
    g.restore();

    // rewind wash
    if (this.rewinding) this._rewindFx(g, now);
    else if (this.flash && now - this.flash < 400) { g.fillStyle = `rgba(255,244,214,${.5 * (1 - (now - this.flash) / 400)})`; g.fillRect(0, 0, this.W, this.H); }
    this._paper(g);
  }

  _forecast(g, paths) {
    g.save();
    g.setLineDash([2, 6]); g.lineCap = 'round';
    paths.forEach(({ n, pts }) => {
      if (pts.length < 2) return;
      g.beginPath();
      pts.forEach((p, i) => { const x = (p.x + .5) * TS, y = (p.y + .62) * TS; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.strokeStyle = 'rgba(44,90,140,.55)'; g.lineWidth = 3; g.stroke();
      const e = pts[pts.length - 1];
      g.setLineDash([]); g.beginPath(); g.arc((e.x + .5) * TS, (e.y + .62) * TS, 4, 0, 6.29); g.fillStyle = 'rgba(44,90,140,.55)'; g.fill(); g.setLineDash([2, 6]);
    });
    g.restore();
  }

  _rewindFx(g, now) {
    const R = this.rewinding, p = Math.min(1, (now - R.start) / (R.history.length * R.step));
    g.save();
    g.fillStyle = `rgba(92,62,32,${.18 + .12 * Math.sin(p * Math.PI)})`; g.fillRect(0, 0, this.W, this.H);
    const cx = this.W / 2, cy = this.H / 2, rad = Math.min(this.W, this.H) * .22;
    g.globalAlpha = .55; g.strokeStyle = '#fff4d6'; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(cx, cy, rad * (0.6 + i * .35 + p * .3), 0, 6.29); g.stroke(); }
    const a = -p * Math.PI * 6;
    g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * rad * .8, cy + Math.sin(a) * rad * .8); g.stroke();
    g.lineWidth = 7; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a / 12) * rad * .5, cy + Math.sin(a / 12) * rad * .5); g.stroke();
    g.restore();
  }

  _paper(g) {
    if (this.opts.quality === 'low') return;
    if (!this.paperPat) this.paperPat = g.createPattern(paperTexture(), 'repeat');
    g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .16; g.fillStyle = this.paperPat; g.fillRect(0, 0, this.W, this.H); g.restore();
    // soft vignette at the page edge
    const v = g.createRadialGradient(this.W / 2, this.H / 2, Math.min(this.W, this.H) * .45, this.W / 2, this.H / 2, Math.max(this.W, this.H) * .75);
    v.addColorStop(0, 'rgba(60,40,20,0)'); v.addColorStop(1, 'rgba(60,40,20,.28)');
    g.fillStyle = v; g.fillRect(0, 0, this.W, this.H);
  }
}
