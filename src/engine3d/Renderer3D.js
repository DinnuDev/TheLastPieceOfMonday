// three.js renderer with the same interface as the 2D renderer, so Game.js can use either.
// Draws the level as a lit, textured diorama with cartoon characters, physics-driven effects and post-processing.
import * as THREE from 'three';
import { setAnisotropy, manager } from './Materials.js';
import { Character, badge } from './Characters.js';
import { buildLevel, buildEnvironment, hashStr } from './World.js';
import { Particles, makeComposer } from './Effects.js';
import { makeScene } from './Scenes.js';
import { setDetail, detail } from './Detail.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const FOV = 30;

export class Renderer3D {
  constructor(canvas) {
    this.c = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!this.gl.getContext()) throw new Error('WebGL unavailable');
    const g = this.gl;
    g.outputColorSpace = THREE.SRGBColorSpace;
    g.toneMapping = THREE.ACESFilmicToneMapping; g.toneMappingExposure = 1.05;
    g.shadowMap.enabled = true; g.shadowMap.type = THREE.PCFSoftShadowMap;
    setAnisotropy(Math.min(8, g.capabilities.getMaxAnisotropy()));
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, .1, 900);
    this.W = 1; this.H = 1; this.dpr = 1;
    this.inset = { top: 0, bottom: 0, left: 0, right: 0 };
    this.opts = { quality: 'high', highContrast: false, reducedMotion: false };
    this.prev = null; this.cur = null; this.t0 = 0; this.dur = 160;
    this.rewinding = null; this.chars = new Map(); this.pending = [];
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camInit = false;
    this.focusKey = null; this.shake = 0; this.pan = 0;
    this.stories = {}; this.last = performance.now();
    this.loading = 0; manager.onStart = () => this.loading++; manager.onLoad = () => { this.loading = 0; };
    this.cam = { x: 0, y: 0, s: 1, follow: false }; // kept for compatibility with older callers
  }

  configure(opts) {
    const changed = opts.quality !== this.opts.quality || opts.highContrast !== this.opts.highContrast;
    Object.assign(this.opts, opts);
    this.tier = setDetail(this.opts.quality);
    const low = this.tier.name === 'low';
    this.gl.shadowMap.enabled = !low;
    if (changed && this.L) this.setLevel(this.L, this.def);
    if (changed) this.resize(this.W, this.H, this.inset);
  }

  resize(w, h, inset) {
    this.W = Math.max(1, w); this.H = Math.max(1, h);
    if (inset) this.inset = inset;
    this.dpr = Math.min(window.devicePixelRatio || 1, detail().dpr);
    this.gl.setPixelRatio(this.dpr); this.gl.setSize(this.W, this.H, true);
    this.camera.aspect = this.W / this.H; this.camera.updateProjectionMatrix();
    if (this.post) { this.post.composer.setPixelRatio(this.dpr); this.post.composer.setSize(this.W, this.H); this.post.grade.uniforms.uAspect.value = this.W / this.H; }
    if (this.particles) this.particles.setScale(this.H * this.dpr / (2 * Math.tan(FOV * Math.PI / 360)));
    for (const s of Object.values(this.stories)) { s.camera.aspect = this.W / this.H; s.camera.updateProjectionMatrix(); if (s.post) { s.post.composer.setPixelRatio(this.dpr); s.post.composer.setSize(this.W, this.H); s.post.grade.uniforms.uAspect.value = this.W / this.H; } }
    this._frame(true);
  }

  // ------------------------------------------------------------ level setup
  setLevel(L, def) {
    this._disposeLevel();
    this.L = L; this.def = def;
    const scene = this.scene = new THREE.Scene();
    const hc = this.opts.highContrast, low = detail().name === 'low', tier = detail();
    if (!hc) scene.fog = new THREE.Fog(def.theme === 'station' ? '#e2bc9e' : '#f2cfa6', 26, 110);
    else scene.background = new THREE.Color('#f4efe4');
    this.level = buildLevel(L, def, { quality: this.opts.quality });
    scene.add(this.level.group);
    // soft image-based lighting, so metal, glass, hair and skin pick up gentle reflections
    if (tier.env && !hc) { scene.environment = this._envMap(); scene.environmentIntensity = .32; }
    this.env = buildEnvironment(scene, L.w, L.h, def.theme, hashStr(def.id), def.id === 'c1-10' ? '7:41' : '7:42');
    // lighting: warm low sun, sky fill, and a soft front fill so faces read
    scene.add(new THREE.HemisphereLight('#ffe7cc', '#7a7a5a', hc ? 1.6 : 1.05));
    const sun = this.sun = new THREE.DirectionalLight('#ffe0b5', hc ? 2.2 : 2.7);
    const cx = L.w / 2, cy = L.h / 2;
    sun.position.set(cx + 7, cy + 11, 12); sun.target.position.set(cx, cy, 0);
    sun.castShadow = !low; sun.shadow.mapSize.set(tier.shadow, tier.shadow); sun.shadow.bias = -.0003; sun.shadow.normalBias = .03; sun.shadow.radius = 4;
    const sc = sun.shadow.camera, ext = Math.max(L.w, L.h) * .75 + 4;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 60;
    scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight('#cfe0ff', .45); fill.position.set(cx - 8, cy + 3, 10); scene.add(fill);
    this.particles = new Particles(scene, detail().name);
    this.particles.setScale(this.H * this.dpr / (2 * Math.tan(FOV * Math.PI / 360)));
    this.post = low || hc ? null : makeComposer(this.gl, scene, this.camera, this.W, this.H);
    if (this.post) { this.post.composer.setPixelRatio(this.dpr); this.post.composer.setSize(this.W, this.H); this.post.grade.uniforms.uAspect.value = this.W / this.H; }
    // ambient occlusion only around the diorama, never on the sky or the distant town
    if (this.post?.ao) this.post.ao.setSceneClipBox(new THREE.Box3(new THREE.Vector3(-5, -4, -4), new THREE.Vector3(L.w + 5, L.h + 8, 7)));
    this.forecastLine = null; this.forecastRef = null; this.demoLine = null; this.marker = null; this.markerTile = null;
    this.camInit = false; this.pan = 0;
    this._emitT = 0;
    this.zoom = 0; this.introT = this.opts.reducedMotion ? 0 : 1.6;
    this._frame(true);
  }

  _envMap() {
    if (!this._env) {
      const pm = new THREE.PMREMGenerator(this.gl);
      this._env = pm.fromScene(new RoomEnvironment(), .04).texture;
      pm.dispose();
    }
    return this._env;
  }

  _disposeLevel() {
    for (const c of this.chars.values()) c.ch.dispose();
    this.chars.clear(); this.pending = [];
    if (this.scene) {
      this.scene.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
      this.scene = null;
    }
    if (this.post) { this.post.composer.dispose?.(); this.post = null; }
  }

  // ------------------------------------------------------------ camera
  _frame(snap) {
    if (!this.L) return;
    const L = this.L, indoor = this.level?.indoor;
    const roof = indoor ? Math.min(L.w * .3, 3) + .4 : .6;
    this.roofH = roof;
    const fitW = L.w + 1.2, fitH = L.h + roof + .6;
    const t = Math.tan(FOV * Math.PI / 360);
    const availH = Math.max(80, this.H - this.inset.top - this.inset.bottom), availW = Math.max(80, this.W - this.inset.left - this.inset.right);
    // overview: the whole room fits
    this.fitDist = Math.max((fitH / 2) / t * (this.H / availH), (fitW / 2) / (t * this.camera.aspect) * (this.W / availW));
    if (this.H / (2 * this.fitDist * t) < 30) this.fitDist = this.H / (2 * 30 * t);
    // close: about six tiles tall around Eli, never wider than the overview
    const tilePx = Math.max(58, Math.min(150, this.H / 6));
    this.closeDist = Math.min(this.fitDist, this.H / (2 * tilePx * t));
    this.wpp = 2 * t / this.H; // world units per pixel per unit of distance
    if (snap) this.camInit = false;
  }

  /** 0 = whole room, 1 = close on Eli. */
  setZoom(z) { this.zoomTarget = Math.max(0, Math.min(1, z)); }
  get zoomLevel() { return this.zoomTarget ?? 1; }

  _cameraUpdate(dt) {
    const reduced = this.opts.reducedMotion;
    const L = this.L, t = Math.tan(FOV * Math.PI / 360);
    // establishing shot at the start of a room, then dolly in
    if (this.introT > 0) this.introT -= dt;
    const want = this.introT > 0 ? 0 : (this.zoomTarget ?? 1);
    this.zoom = reduced ? want : this.zoom + (want - this.zoom) * Math.min(1, dt * (this.introT > 0 ? 8 : 2.2));
    let dist = this.fitDist + (this.closeDist - this.fitDist) * this.zoom;
    const p = this._actorWorld('p') || { x: L.w / 2, y: L.h / 2 };
    let fx = p.x + this.pan * this.wpp * dist, fy = p.y + .75;
    if (this.focusKey) {
      const f = this._actorWorld(this.focusKey);
      if (f) { fx = f.x + .25; fy = f.y + .7; dist = Math.min(dist, this.closeDist * .72, this.fitDist); }
    }
    // keep the frame inside the diorama, and keep the HUD from covering Eli
    const halfH = dist * t, halfW = halfH * this.camera.aspect;
    const cx = L.w / 2, cy = (L.h + this.roofH) / 2 - .1;
    const offY = (this.inset.top - this.inset.bottom) / 2 * this.wpp * dist;
    const clampAxis = (v, lo, hi, c) => lo > hi ? c : Math.max(lo, Math.min(hi, v));
    const look = new THREE.Vector3(
      clampAxis(fx, halfW - .7, L.w + .7 - halfW, cx),
      clampAxis(fy, halfH - .4, L.h + this.roofH - halfH, cy) + offY, 0);
    const pos = new THREE.Vector3(look.x, look.y + dist * .14, dist);
    const k = reduced || !this.camInit ? 1 : 1 - Math.exp(-dt * (this.focusKey ? 2.6 : 4));
    if (!this.camInit) { this.camPos.copy(pos); this.camLook.copy(look); this.camInit = true; }
    this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    if (this.shake > 0 && !reduced) { this.camera.position.x += (Math.random() - .5) * this.shake; this.camera.position.y += (Math.random() - .5) * this.shake; this.shake *= Math.exp(-dt * 12); }
    if (!reduced) this.camera.position.y += Math.sin(performance.now() / 2400) * .02;
    this.camera.lookAt(this.camLook);
    this.follow = this.zoom > .05;
  }

  /** A bouncing arrow over a tile, used by coaching. */
  setMarker(tile) {
    this.markerTile = tile || null;
    if (!this.scene) return;
    if (!this.marker) {
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.ConeGeometry(.16, .32, 20), new THREE.MeshStandardMaterial({ color: '#ffd25a', emissive: '#ffb020', emissiveIntensity: 1.8 }));
      m.rotation.x = Math.PI; g.add(m);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.32, .025, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffd25a', transparent: true, opacity: .8 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = -1.08; g.add(ring);
      this.marker = g;
    }
    if (this.marker.parent !== this.scene) this.scene.add(this.marker);
    this.marker.visible = !!tile;
  }
  /** Draw a gold path of what the first echo should do (the "Show me" hint). */
  showDemo(pts) {
    if (this.demoLine) { this.scene && this.scene.remove(this.demoLine); this.demoLine = null; }
    if (!pts || !this.scene) return;
    const v = pts.map(q => new THREE.Vector3(q.x + .5, this.L.h - 1 - q.y + .35, .4));
    const geo = new THREE.BufferGeometry().setFromPoints(v);
    const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: '#ffc94a', dashSize: .16, gapSize: .08, depthTest: false })); line.computeLineDistances(); line.renderOrder = 11;
    const g = new THREE.Group(); g.add(line);
    const end = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffc94a', depthTest: false })); end.position.copy(v.at(-1)); end.renderOrder = 11; g.add(end);
    this.scene.add(g); this.demoLine = g;
  }
  /** Which tile is under a point on the screen (CSS px within the canvas)? */
  screenToTile(sx, sy) {
    if (!this.L) return null;
    const ndc = new THREE.Vector2(sx / this.W * 2 - 1, -(sy / this.H) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit)) return null;
    const x = Math.floor(hit.x), y = this.L.h - 1 - Math.floor(hit.y);
    return (x < 0 || y < 0 || x >= this.L.w || y >= this.L.h) ? null : { x, y };
  }

  panBy(dx) { this.pan = Math.max(-this.W, Math.min(this.W, this.pan - dx)); }
  focus(key) { this.focusKey = key; }

  // ------------------------------------------------------------ state from the simulation
  setSnapshots(prev, cur, dur = 160) {
    this.pan = 0; this.introT = Math.min(this.introT || 0, 0);
    this.prev = prev; this.cur = cur; this.t0 = performance.now(); this.dur = this.opts.reducedMotion ? 60 : dur;
    this._diff(prev, cur);
  }
  snapTo(cur) {
    this.pan = 0;
    this.prev = cur; this.cur = cur; this.t0 = 0;
    for (const c of this.chars.values()) { c.ch.snap(); c.m = null; }
  }
  playRewind(history, done) {
    if (this.opts.reducedMotion || history.length < 2) { this.flash = 1; done(); return; }
    const step = Math.max(16, Math.min(45, 900 / history.length));
    this.rewinding = { history, i: history.length - 1, step, last: performance.now(), done, start: performance.now() };
    const p = this._actorWorld('p'); if (p && this.particles) this.particles.emit('blue', p.x, p.y + .5, .2, 40, { spread: .6, spreadY: .8 });
  }

  /** Translate simulation events into visual effects. */
  fx(events, before, after) {
    if (!this.particles || !this.level) return;
    const P = this.particles, L = this.L, tx = this.level.tx, ty = this.level.ty;
    const pl = after.actors.at(-1), pb = before.actors.at(-1);
    for (const e of events) {
      if (e.t === 'plate-down') L.plates.forEach((p, i) => { if (after.platesDown[i] && !before.platesDown[i]) P.emit('spark', tx(p.x), ty(p.y) + .12, .1, 14, { spread: .5, floor: ty(p.y) + .05 }); });
      if (e.t === 'door-open' || e.t === 'door-close') L.doors.forEach((d, i) => { if (after.doorsOpen[i] !== before.doorsOpen[i]) { P.emit('dust', tx(d.x), ty(d.y) + .05, .2, 14, { spread: .8, floor: ty(d.y) }); if (e.t === 'door-close') this.shake = Math.max(this.shake, .05); } });
      if (e.t === 'lever') L.levers.forEach((l, i) => { if (after.levers[i] !== before.levers[i]) P.emit('spark', tx(l.x), ty(l.y) + .5, .1, 10, { spread: .2 }); });
      if (e.t === 'push') this.level.objs.boxes.forEach((b, i) => { const a = after.boxes[i], q = before.boxes[i]; if (a.x !== q.x) { b.tilt.v += (a.x - q.x) * -4; P.emit('dust', tx(a.x), ty(a.y) + .05, .2, 8, { spread: .6, floor: ty(a.y) }); } });
      if (e.t === 'memory') {
        L.orbs.forEach(o => P.emit('blue', tx(o.x), ty(o.y) + .5, 0, 90, { spread: .3 }));
        this.flash = .8; this.shake = Math.max(this.shake, .05);
        L.ghosts.forEach((g, i) => { if (after.gsolid[i]) P.emit('blue', tx(g.x), ty(g.y) + .5, .3, 18, { spread: .9, spreadY: .9 }); else P.emit('bigdust', tx(g.x), ty(g.y) + .6, .3, 22, { spread: .9, spreadY: .6 }); });
      }
      if (e.t === 'fragment' && L.fragment) { P.emit('gold', tx(L.fragment.x), ty(L.fragment.y) + .5, 0, 70, { spread: .3 }); this.flash = .6; }
      if (e.t === 'win') {
        const c = this.chars.get('p'); c && c.ch.cheer();
        P.emit('gold', tx(pl.x), ty(pl.y) + .7, .2, 60, { spread: .6 });
        P.emit('confetti', tx(pl.x), ty(pl.y) + 1.4, .3, 70, { spread: 2, floor: ty(pl.y) }); P.emit('confetti2', tx(pl.x), ty(pl.y) + 1.4, .3, 70, { spread: 2, floor: ty(pl.y) });
        this.focusKey = 'p'; this.flash = .5;
      }
      if (e.t === 'bump' && e.who === 'player') this.shake = Math.max(this.shake, .02);
    }
    if (pl.x !== pb.x && pl.y === pb.y) P.emit('dust', tx(pl.x) - (pl.x - pb.x) * .3, ty(pl.y) + .03, .1, 3, { spread: .2, floor: ty(pl.y), up: .4 });
  }

  _diff(prev, cur) {
    if (!prev || !cur || !this.level) return;
    const at = this.t0 + this.dur;
    cur.actors.forEach(a => {
      const p = prev.actors.find(q => q.key === a.key);
      if (p && a.y > p.y && !a.climb) this.pending.push({ at, fn: () => { this.particles.emit('dust', a.x + .5, this.level.ty(a.y) + .03, .1, a.y - p.y > 1 ? 16 : 8, { spread: .5, floor: this.level.ty(a.y) }); if (a.kind === 'player' && a.y - p.y > 1) this.shake = .06; } });
    });
    cur.boxes.forEach((b, i) => {
      const q = prev.boxes[i];
      if (q && b.y > q.y) this.pending.push({ at, fn: () => { const ob = this.level.objs.boxes[i]; ob.sy.x = .7; ob.sy.v = 0; this.particles.emit('bigdust', b.x + .5, this.level.ty(b.y) + .05, .2, 26, { spread: .9, floor: this.level.ty(b.y) }); this.shake = .12; } });
    });
  }

  _actorWorld(key) {
    const s = this.cur; if (!s || !this.L) return null;
    const a = s.actors.find(q => q.key === key); if (!a) return null;
    const c = this.chars.get(key);
    if (c) return { x: c.ch.root.position.x, y: c.ch.root.position.y };
    return { x: a.x + .5, y: this.L.h - 1 - a.y };
  }

  /** Screen position (CSS px) of a point in tile coordinates, for HUD bubbles and tests. */
  tileScreen(tx, ty, lift = .5) {
    if (!this.L) return null;
    const v = new THREE.Vector3(tx + .5, this.L.h - 1 - ty + lift, 0).project(this.camera);
    return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H, tile: this.H / (2 * this.camera.position.distanceTo(this.camLook) * Math.tan(FOV * Math.PI / 360)) };
  }
  speakerScreen(key) {
    const c = this.chars.get(key); if (!c) return null;
    const v = c.ch.root.position.clone().add(new THREE.Vector3(0, 1.05, 0)).project(this.camera);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
    return { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H };
  }

  // ------------------------------------------------------------ per-frame
  render(now, view) {
    const dt = Math.min(.05, (now - this.last) / 1000); this.last = now;
    const reduced = this.opts.reducedMotion;
    if (view.mode === 'vignette') return this._story(view, dt, reduced);
    if (!this.scene || !this.cur) { this.gl.setClearColor('#2a2119'); this.gl.clear(); return; }
    const t = now / 1000;

    let prev = this.prev, cur = this.cur, k = 1;
    if (this.rewinding) {
      const R = this.rewinding;
      while (now - R.last >= R.step && R.i > 0) { R.i--; R.last += R.step; }
      cur = R.history[R.i]; prev = R.history[Math.min(R.history.length - 1, R.i + 1)];
      k = Math.min(1, (now - R.last) / R.step);
      if (R.i === 0 && now - R.last >= R.step) { const d = R.done; this.rewinding = null; this.flash = 1; d(); prev = this.prev; cur = this.cur; k = 1; }
    } else if (this.t0) k = Math.min(1, (now - this.t0) / this.dur);
    for (let i = this.pending.length - 1; i >= 0; i--) if (now >= this.pending[i].at) { this.pending[i].fn(); this.pending.splice(i, 1); }

    const L = this.L, lv = this.level, tx = lv.tx, ty = lv.ty;
    // circuitry
    L.plates.forEach((p, i) => lv.objs.plates[i].down = cur.platesDown[i]);
    L.doors.forEach((d, i) => lv.objs.doors[i].open = cur.doorsOpen[i]);
    L.levers.forEach((l, i) => lv.objs.levers[i].on = cur.levers[i]);
    lv.objs.wires.forEach(w => w.on = w.src.kind === 'plate' ? cur.platesDown[w.src.i] : cur.levers[w.src.i]);
    lv.objs.ghosts.forEach((g, i) => g.solid = cur.gsolid[i]);
    lv.objs.orbs.forEach(o => o.taken = cur.memory);
    if (lv.objs.fragment) { const taken = cur.fragmentTaken; lv.objs.fragment.taken = taken; lv.objs.fragment.g.visible = !taken; }
    // boxes, interpolated; falling uses gravity-like easing
    cur.boxes.forEach((b, i) => {
      const p = (prev && prev.boxes[i]) || b, kk = b.y > p.y ? k * k : ease(k);
      lv.objs.boxes[i].g.position.set(tx(p.x + (b.x - p.x) * kk), ty(p.y + (b.y - p.y) * kk), 0);
    });

    // characters
    const seen = new Set(), actorsW = [];
    for (const a of cur.actors) {
      seen.add(a.key);
      let c = this.chars.get(a.key);
      if (!c) {
        const look = a.kind === 'npc' ? a.name : 'eli';
        const ch = new Character(look, { ghost: a.kind === 'echo' });
        ch.attach(this.scene);
        let bd = null; if (a.kind === 'echo') { bd = badge(a.n); bd.position.y = 1.02; ch.root.add(bd); }
        c = { ch, bd }; this.chars.set(a.key, c);
        if (a.kind === 'echo' && this.particles) this.particles.emit('blue', a.x + .5, ty(a.y) + .5, .1, 30, { spread: .5, spreadY: .8 });
      }
      const p = (prev && prev.actors.find(q => q.key === a.key)) || a;
      const fall = a.y > p.y && !a.climb;
      // where the step says the actor should be now: steady speed for walking and climbing, gravity for falls
      const kk = fall ? k * k : k;
      const gx = p.x + (a.x - p.x) * kk, gy = p.y + (a.y - p.y) * kk;
      // a critically damped follower turns tile-by-tile steps into one continuous, organic motion:
      // it eases into the first step, carries speed through held keys, and settles softly at the end
      let m = c.m;
      if (!m || reduced || Math.abs(m.x - gx) > 1.6 || Math.abs(m.y - gy) > 1.6 || this.rewinding) m = c.m = { x: gx, y: gy, vx: 0, vy: 0 };
      else {
        // integrated in small sub-steps so it keeps real time even on a slow frame
        const w = 26, T = Math.min(dt, .12), n = Math.max(1, Math.ceil(T / (1 / 120))), h = T / n;
        for (let i = 0; i < n; i++) {
          m.vx += (w * w * (gx - m.x) - 2 * w * m.vx) * h; m.x += m.vx * h;
          m.vy += (w * w * (gy - m.y) - 2 * w * m.vy) * h; m.y += m.vy * h;
        }
      }
      const x = tx(m.x), y = ty(m.y);
      const zBase = a.kind === 'player' ? .06 : a.kind === 'echo' ? -.08 * a.n : -.12;
      const speed = Math.hypot(m.vx, m.vy);
      const moving = speed > .35 || (k < 1 && (a.x !== p.x || a.y !== p.y));
      const ladderAt = (qx, qy) => L.tiles[qy * L.w + qx] === 2;
      // on a ladder, or stepping on or off its top rung
      const climbing = !fall && (a.climb || ((ladderAt(a.x, a.y) || ladderAt(p.x, p.y)) && (p.y !== a.y || Math.abs(m.vy) > .3)));
      // on a ladder, step out in front of it (back to the camera, hands on the rungs); otherwise keep the usual depth
      const zT = climbing ? .47 + (a.kind === 'echo' ? .04 * a.n : 0) : zBase;
      c.z = c.z === undefined || reduced ? zT : c.z + (zT - c.z) * (1 - Math.exp(-dt * 12));
      c.ch.root.position.set(x, y, c.z);
      const pushing = moving && a.x !== p.x && prev && prev.boxes.some(b => b.x === a.x && b.y === a.y);
      c.ch.update(dt, { moving, dx: a.x - p.x, vx: m.vx, vy: m.vy, climb: climbing, falling: fall && k < 1, push: pushing, k, face: a.face, talking: this.focusKey === a.key && this.talking, reduced });
      if (c.bd) c.bd.material.opacity = a.done ? .45 : 1;
      actorsW.push({ x, y, moving, dx: a.x - p.x });
    }
    for (const [key, c] of this.chars) if (!seen.has(key)) { c.ch.dispose(); this.chars.delete(key); }

    // forecast of echo paths
    if (view.forecast !== this.forecastRef) this._buildForecast(view.forecast);

    lv.update(dt, t, actorsW, reduced);
    this.env.update(dt, t, actorsW, reduced);
    this._ambient(dt);
    this.particles.update(dt);
    if (this.marker && this.markerTile && this.marker.visible) { const m = this.markerTile; this.marker.position.set(m.x + .5, this.L.h - 1 - m.y + 1.25 + (reduced ? 0 : Math.abs(Math.sin(t * 3.2)) * .18), .3); this.marker.rotation.y = t * 1.5; }
    this._cameraUpdate(dt);

    if (this.post) {
      const g = this.post.grade.uniforms;
      const target = this.rewinding ? 1 : 0;
      g.uRewind.value += (target - g.uRewind.value) * Math.min(1, dt * 6);
      g.uTime.value = t; g.uFlash.value = this.flash || 0;
      this.flash = Math.max(0, (this.flash || 0) - dt * 2.5);
      this.post.composer.render(dt);
    } else this.gl.render(this.scene, this.camera);
  }

  _ambient(dt) {
    if (this.opts.reducedMotion) return;
    this._emitT += dt;
    for (const e of this.level.emitters) {
      const n = Math.floor(this._emitT * e.rate) - Math.floor((this._emitT - dt) * e.rate);
      for (let i = 0; i < n; i++) {
        if (e.area) { const [x, y, w, h] = e.area; this.particles.emit(e.type, x + Math.random() * w, y + Math.random() * h, (Math.random() - .5) * .9, 1, { up: .2 }); }
        else if (e.orb) { if (!this.cur?.memory) this.particles.emit('blue', e.x, e.y, e.z, 1, { spread: .5, spreadY: .5, up: .1 }); }
        else this.particles.emit(e.type, e.x, e.y, e.z, 1, { spread: .2, up: 1 });
      }
    }
  }

  _buildForecast(paths) {
    this.forecastRef = paths;
    if (this.forecastLine) { this.scene.remove(this.forecastLine); this.forecastLine.traverse(o => o.geometry && o.geometry.dispose()); this.forecastLine = null; }
    if (!paths || !paths.length) return;
    const g = new THREE.Group();
    const mat = new THREE.LineDashedMaterial({ color: '#5aa0ff', dashSize: .12, gapSize: .1, transparent: true, opacity: .85, depthTest: false });
    for (const p of paths) {
      if (p.pts.length < 2) continue;
      const pts = p.pts.map(q => new THREE.Vector3(q.x + .5, this.L.h - 1 - q.y + .3, .35));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, mat); line.computeLineDistances(); line.renderOrder = 9; g.add(line);
      const end = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#5aa0ff', transparent: true, opacity: .8, depthTest: false }));
      end.position.copy(pts.at(-1)); end.renderOrder = 9; g.add(end);
    }
    this.scene.add(g); this.forecastLine = g;
  }

  // ------------------------------------------------------------ story scenes and the menu
  _story(view, dt, reduced) {
    let s = this.stories[view.vignette];
    if (!s) {
      s = this.stories[view.vignette] = makeScene(view.vignette);
      s.camera.aspect = this.W / this.H; s.camera.updateProjectionMatrix();
      s.post = detail().name === 'low' ? null : makeComposer(this.gl, s.scene, s.camera, this.W, this.H);
      if (s.post) { s.post.composer.setPixelRatio(this.dpr); s.post.composer.setSize(this.W, this.H); s.post.grade.uniforms.uAspect.value = this.W / this.H; }
    }
    s.setSpeaker(this.storySpeaker);
    s.update(dt, reduced);
    if (s.post && detail().name !== 'low') {
      s.post.composer.render(dt);
    } else this.gl.render(s.scene, s.camera);
  }
}
