// Cartoon 3D characters built from primitives with textured fabrics, animated procedurally:
// walk with a hop, climb, fall-stretch and land-squash, push lean, idle breathing, blinking,
// looking around, talking mouths, a celebration jump, and a scarf simulated with verlet physics.
import * as THREE from 'three';
import { pbr, solid } from './Materials.js';

export const LOOKS = {
  eli: { coat: '#d8692e', scarf: '#2d7f9a', skin: '#f2c49c', hair: '#3b2418', hairStyle: 'messy', legs: '#3d4a66', shoes: '#4a2d1f', scarfTail: true },
  felix: { coat: '#6f9a45', scarf: '#e2b43c', skin: '#8d5a3b', hair: '#1c1410', hairStyle: 'curly', legs: '#4a3a30', shoes: '#2b2b2b', glasses: true, scarfTail: false },
  pruett: { coat: '#7b4f8e', scarf: '#d9c6e6', skin: '#f0d2ba', hair: '#d8d3cc', hairStyle: 'bun', legs: '#5a4a5e', shoes: '#3b2a2a', glasses: true, skirt: true, shawl: true },
  gus: { coat: '#2b4a63', scarf: '#b6402f', skin: '#e3b08a', hair: '#8f8a84', hairStyle: 'cap', legs: '#23384a', shoes: '#1d1d1d', mustache: true, scarfTail: false },
  lamplighter: { coat: '#1b1a22', scarf: '#1b1a22', skin: '#2b2a33', hair: '#111', hairStyle: 'tophat', legs: '#15141a', shoes: '#0d0d0d', faceless: true, scarfTail: false },
};

class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  step(dt, target, k = 220, d = 14) { const a = (target - this.x) * k - this.v * d; this.v += a * dt; this.x += this.v * dt; return this.x; }
  kick(v) { this.v += v; }
}

let ghostMat = null;
function ghost() {
  if (!ghostMat) ghostMat = new THREE.MeshStandardMaterial({ color: 0x7fb7ff, emissive: 0x2d6fe0, emissiveIntensity: 1.1, transparent: true, opacity: .46, depthWrite: false, roughness: .3 });
  return ghostMat;
}

const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);
const sph = (r, ws = 20, hs = 14) => new THREE.SphereGeometry(r, ws, hs);

export class Character {
  constructor(lookName, opts = {}) {
    const L = LOOKS[lookName] || LOOKS.eli;
    this.look = L; this.isGhost = !!opts.ghost; this.name = lookName;
    const G = this.isGhost;
    const m = {
      coat: G ? ghost() : pbr('knit', { color: L.coat, normalScale: 1.2 }),
      scarf: G ? ghost() : pbr('knit', { color: L.scarf, normalScale: 1.4 }),
      legs: G ? ghost() : pbr('weave', { color: L.legs }),
      skin: G ? ghost() : solid(L.skin, { roughness: .58, physical: true, extra: { sheen: .4, sheenColor: new THREE.Color('#ffb59a') } }),
      hair: G ? ghost() : solid(L.hair, { roughness: .45, physical: true, extra: { sheen: 1, sheenRoughness: .4, sheenColor: new THREE.Color('#ffffff') } }),
      shoes: G ? ghost() : solid(L.shoes, { roughness: .35 }),
      eyeW: G ? ghost() : solid('#ffffff', { roughness: .15 }),
      pupil: G ? ghost() : solid('#1a120c', { roughness: .1 }),
      shine: solid('#ffffff', { emissive: '#ffffff', emissiveIntensity: 2 }),
      mouth: G ? ghost() : solid('#7a2a22', { roughness: .5 }),
      blush: solid('#ff8c7a', { transparent: true, opacity: .35 }),
      metal: G ? ghost() : solid('#c9b37a', { roughness: .25, metalness: .9 }),
    };
    this.m = m;
    const mesh = (geo, mat, x = 0, y = 0, z = 0, parent) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = !G; o.receiveShadow = !G; (parent || this.rig).add(o); return o; };

    this.root = new THREE.Group();
    this.turn = new THREE.Group(); this.root.add(this.turn);
    this.squash = new THREE.Group(); this.turn.add(this.squash);
    this.rig = new THREE.Group(); this.rig.scale.setScalar(.82); this.squash.add(this.rig);

    // legs
    this.legs = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * .085, .3, 0); this.rig.add(g);
      if (!L.skirt) mesh(cap(.062, .14), m.legs, 0, -.13, 0, g); else mesh(cap(.045, .14), m.skin, 0, -.13, 0, g);
      const shoe = mesh(new THREE.SphereGeometry(.085, 16, 10), m.shoes, 0, -.27, .03, g); shoe.scale.set(.9, .55, 1.35);
      return g;
    });
    // torso
    this.torso = new THREE.Group(); this.torso.position.y = .28; this.rig.add(this.torso);
    const body = mesh(cap(.17, .15), m.coat, 0, .17, 0, this.torso); body.scale.set(1, 1, .82);
    if (L.skirt) { mesh(new THREE.CylinderGeometry(.16, .25, .28, 20), m.coat, 0, -.02, 0, this.torso); }
    if (L.shawl) { const sh = mesh(new THREE.TorusGeometry(.17, .07, 10, 24), m.scarf, 0, .3, 0, this.torso); sh.rotation.x = Math.PI / 2; sh.scale.set(1.05, .85, 1); }
    // coat buttons
    if (!G && !L.faceless) [0.08, 0.17, 0.26].forEach(y => mesh(sph(.017, 8, 6), m.metal, 0, y, .145, this.torso));
    // arms
    this.arms = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * .19, .29, 0); this.torso.add(g);
      const a = mesh(cap(.05, .15), m.coat, 0, -.1, 0, g); a.rotation.z = s * .08;
      mesh(sph(.058), m.skin, s * .015, -.22, 0, g);
      return g;
    });
    // scarf ring
    const ring = mesh(new THREE.TorusGeometry(.115, .05, 10, 22), m.scarf, 0, .34, 0, this.torso); ring.rotation.x = Math.PI / 2;
    // head
    this.head = new THREE.Group(); this.head.position.y = .38; this.torso.add(this.head);
    const skull = mesh(sph(.22, 28, 20), m.skin, 0, .2, 0, this.head); skull.scale.set(1, .97, .95);
    if (!L.faceless) {
      [-1, 1].forEach(s => mesh(sph(.045, 10, 8), m.skin, s * .215, .19, -.01, this.head));
      this.nose = mesh(sph(.03, 12, 8), m.skin, 0, .17, .215, this.head);
      this.eyes = [-1, 1].map(s => {
        const g = new THREE.Group(); g.position.set(s * .078, .225, .175); this.head.add(g);
        const w = mesh(sph(.052, 16, 12), m.eyeW, 0, 0, 0, g); w.scale.set(1, 1.18, .6);
        const p = mesh(sph(.03, 12, 10), m.pupil, 0, -.004, .03, g); p.scale.set(1, 1.15, .6);
        mesh(sph(.01, 6, 4), m.shine, .012, .014, .05, g);
        return g;
      });
      this.brows = [-1, 1].map(s => { const b = mesh(cap(.012, .05), m.hair, s * .08, .3, .19, this.head); b.rotation.z = Math.PI / 2 + s * .12; return b; });
      this.mouth = mesh(new THREE.TorusGeometry(.04, .011, 6, 14, Math.PI), m.mouth, 0, .115, .2, this.head); this.mouth.rotation.z = Math.PI;
      this.mouthOpen = mesh(sph(.032, 12, 8), m.mouth, 0, .108, .195, this.head); this.mouthOpen.scale.set(1.2, .05, .4);
      if (!G) [-1, 1].forEach(s => { const c = mesh(sph(.035, 10, 8), m.blush, s * .125, .145, .18, this.head); c.scale.set(1, .6, .3); c.castShadow = false; });
      if (L.glasses) {
        [-1, 1].forEach(s => mesh(new THREE.TorusGeometry(.058, .009, 8, 20), m.metal, s * .078, .225, .205, this.head));
        mesh(new THREE.BoxGeometry(.05, .01, .01), m.metal, 0, .23, .21, this.head);
      }
      if (L.mustache) [-1, 1].forEach(s => { const mu = mesh(sph(.045, 12, 8), m.hair, s * .04, .14, .205, this.head); mu.scale.set(1.2, .45, .5); mu.rotation.z = s * .3; });
    }
    this._hair(L, m, mesh);

    // the scarf tail, simulated
    this.tail = null;
    if (L.scarfTail) {
      this.tail = { pts: [], prev: [], segs: [] };
      for (let i = 0; i < 6; i++) { this.tail.pts.push(new THREE.Vector3()); this.tail.prev.push(new THREE.Vector3()); }
      const geo = new THREE.BoxGeometry(.075, .075, .03);
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(geo, m.scarf); s.castShadow = !G; this.tail.segs.push(s); }
      this.tailAnchor = new THREE.Object3D(); this.tailAnchor.position.set(-.05, .33, -.1); this.torso.add(this.tailAnchor);
    }

    // animation state
    this.face = 1; this.yaw = new Spring(.55); this.sy = new Spring(1); this.lean = new Spring(0);
    this.phase = 0; this.t = Math.random() * 10; this.blinkAt = 1 + Math.random() * 3; this.lookAt = 2 + Math.random() * 3; this.headYaw = new Spring(0);
    this.talk = 0; this.celebrate = 0; this.wasFalling = false;
  }

  _hair(L, m, mesh) {
    const h = this.head;
    if (L.hairStyle === 'messy') {
      const capm = mesh(new THREE.SphereGeometry(.235, 28, 16, 0, Math.PI * 2, 0, Math.PI * .52), m.hair, 0, .215, -.012, h); capm.rotation.x = -.25;
      [[-.12, .4, .1, .5], [-.03, .43, .12, .2], [.07, .42, .11, -.2], [.15, .37, .07, -.6], [0, .38, -.12, 0], [-.17, .33, -.05, .9]].forEach(([x, y, z, rz]) => {
        const c = mesh(new THREE.ConeGeometry(.065, .16, 10), m.hair, x, y, z, h); c.rotation.set(.5, 0, rz);
      });
    } else if (L.hairStyle === 'curly') {
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; mesh(sph(.075, 12, 8), m.hair, Math.cos(a) * .17, .34 + Math.sin(i * 1.7) * .03, Math.sin(a) * .15 - .02, h); }
      mesh(sph(.11, 14, 10), m.hair, 0, .4, 0, h);
    } else if (L.hairStyle === 'bun') {
      mesh(new THREE.SphereGeometry(.232, 28, 16, 0, Math.PI * 2, 0, Math.PI * .5), m.hair, 0, .215, -.02, h);
      mesh(sph(.095, 16, 12), m.hair, 0, .42, -.12, h);
    } else if (L.hairStyle === 'cap') {
      mesh(new THREE.CylinderGeometry(.21, .235, .1, 24), m.coat, 0, .37, 0, h);
      const brim = mesh(new THREE.BoxGeometry(.24, .02, .14), m.coat, 0, .33, .2, h); brim.rotation.x = .15;
      mesh(new THREE.BoxGeometry(.08, .04, .01), m.metal, 0, .38, .225, h);
    } else if (L.hairStyle === 'tophat') {
      mesh(new THREE.CylinderGeometry(.17, .17, .34, 24), m.hair, 0, .5, 0, h);
      mesh(new THREE.CylinderGeometry(.3, .3, .025, 28), m.hair, 0, .34, 0, h);
    }
  }

  /** Scarf segments live in world space; add them to the scene that holds the character. */
  attach(scene) {
    this.scene = scene; scene.add(this.root);
    if (this.tail) { this.tail.segs.forEach(s => scene.add(s)); this._tailReset = true; }
  }
  dispose() {
    this.root.parent && this.root.parent.remove(this.root);
    if (this.tail) this.tail.segs.forEach(s => s.parent && s.parent.remove(s));
  }

  /**
   * Advance the animation.
   * st: { moving, dx, dy, climb, falling, push, k, face, talking, reduced }
   */
  update(dt, st) {
    dt = Math.min(dt, .05);
    this.t += dt;
    const r = st.reduced;
    if (st.face) this.face = st.face;
    // facing: three-quarter view toward the camera; back view on ladders
    const yawTarget = st.climb ? Math.PI : this.face * .62;
    this.turn.rotation.y = r ? yawTarget : this.yaw.step(dt, yawTarget, 160, 18);

    const walking = st.moving && !st.climb && !st.falling && Math.abs(st.dx) > 0;
    if (walking) this.phase = (st.k || 0) * Math.PI; else this.phase *= .85;
    const sw = Math.sin(this.phase) * (walking ? 1 : 0);

    // legs and arms
    if (st.climb) {
      const c = Math.sin(this.t * 10) * (st.moving ? 1 : .15);
      this.legs[0].rotation.x = -.5 * c; this.legs[1].rotation.x = .5 * c;
      this.arms[0].rotation.set(0, 0, 0); this.arms[1].rotation.set(0, 0, 0);
      this.arms[0].rotation.x = -2.6 + c * .5; this.arms[1].rotation.x = -2.6 - c * .5;
    } else if (st.falling) {
      this.legs[0].rotation.x = .4; this.legs[1].rotation.x = -.3;
      this.arms[0].rotation.set(0, 0, -2.4 + Math.sin(this.t * 30) * .3); this.arms[1].rotation.set(0, 0, 2.4 - Math.sin(this.t * 30 + 1) * .3);
    } else if (st.push) {
      this.legs[0].rotation.x = .5 * sw; this.legs[1].rotation.x = -.5 * sw;
      this.arms[0].rotation.set(-1.4, 0, 0); this.arms[1].rotation.set(-1.4, 0, 0);
    } else if (this.celebrate > 0) {
      const c = this.celebrate;
      this.arms[0].rotation.set(0, 0, -2.7 + Math.sin(this.t * 18) * .25); this.arms[1].rotation.set(0, 0, 2.7 - Math.sin(this.t * 18) * .25);
      this.legs[0].rotation.x = .3 * Math.sin(c * 6); this.legs[1].rotation.x = -.3 * Math.sin(c * 6);
    } else {
      this.legs[0].rotation.x = .75 * sw; this.legs[1].rotation.x = -.75 * sw;
      const idleArm = r ? 0 : Math.sin(this.t * 1.6) * .04;
      this.arms[0].rotation.set(-.7 * sw, 0, -.12 - idleArm); this.arms[1].rotation.set(.7 * sw, 0, .12 + idleArm);
    }

    // squash & stretch with a spring
    if (st.falling) { this.sy.x = Math.max(this.sy.x, 1.12); this.wasFalling = true; }
    else if (this.wasFalling) { this.wasFalling = false; this.sy.x = .72; this.sy.v = 0; }
    let syT = 1 + (r ? 0 : Math.sin(this.t * 2.2) * .012);
    const sy = r ? 1 : this.sy.step(dt, syT, 260, 11);
    this.squash.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));

    // hop while walking, jump when celebrating
    let hop = walking ? Math.abs(Math.sin(this.phase)) * .07 : 0;
    if (this.celebrate > 0) { this.celebrate -= dt; hop = Math.abs(Math.sin(this.celebrate * 9)) * .35; }
    this.rig.position.y = hop;

    // lean into motion
    const leanT = st.push ? .32 : walking ? .12 : 0;
    this.squash.rotation.z = 0;
    this.torso.rotation.x = r ? leanT : this.lean.step(dt, leanT, 120, 14);

    // face: blink, look around, talk, brows
    if (this.eyes) {
      this.blinkAt -= dt;
      let blink = 1;
      if (this.blinkAt < 0) { blink = Math.abs(this.blinkAt) < .08 ? .1 : 1; if (this.blinkAt < -.12) this.blinkAt = 2 + Math.random() * 3.5; }
      this.eyes.forEach(e => e.scale.y = blink);
      this.lookAt -= dt;
      if (this.lookAt < 0) { this.lookTarget = (Math.random() - .5) * .8; this.lookAt = 2 + Math.random() * 4; }
      this.head.rotation.y = this.headYaw.step(dt, st.moving ? 0 : (this.lookTarget || 0), 60, 10);
      this.head.rotation.z = st.talking ? Math.sin(this.t * 3) * .06 : 0;
      const open = st.talking ? Math.max(0, Math.sin(this.t * 17) * .5 + Math.sin(this.t * 7.3) * .5) : 0;
      this.mouthOpen.scale.y = .05 + open * .9;
      this.mouth.visible = open < .2;
      const surprise = st.falling || this.celebrate > 0 ? .03 : 0;
      this.brows.forEach(b => b.position.y = .3 + surprise + (st.talking ? Math.sin(this.t * 5) * .008 : 0));
    }

    this._tail(dt, st);
  }

  _tail(dt, st) {
    if (!this.tail || !this.scene) return;
    this.root.updateMatrixWorld(true);
    const anchor = new THREE.Vector3(); this.tailAnchor.getWorldPosition(anchor);
    const T = this.tail, seg = .075;
    if (this._tailReset) { T.pts.forEach((p, i) => { p.copy(anchor).add(new THREE.Vector3(-this.face * i * seg, -i * .02, -.05)); T.prev[i].copy(p); }); this._tailReset = false; }
    const g = -9.8 * dt * dt, wind = Math.sin(this.t * 1.3) * .0006 - this.face * .0004;
    for (let i = 1; i < T.pts.length; i++) {
      const p = T.pts[i], q = T.prev[i];
      const vx = (p.x - q.x) * .94, vy = (p.y - q.y) * .94, vz = (p.z - q.z) * .94;
      q.copy(p);
      p.x += vx + wind; p.y += vy + g; p.z += vz - .0004;
    }
    for (let it = 0; it < 4; it++) {
      T.pts[0].copy(anchor);
      for (let i = 1; i < T.pts.length; i++) {
        const a = T.pts[i - 1], b = T.pts[i];
        const d = b.clone().sub(a), l = d.length() || 1e-5;
        const corr = d.multiplyScalar((l - seg) / l);
        if (i === 1) b.sub(corr); else { a.addScaledVector(corr, .5); b.addScaledVector(corr, -.5); }
        if (b.z < -.25) b.z = -.25; // keep it in front of the back wall
      }
    }
    for (let i = 0; i < T.segs.length; i++) {
      const a = T.pts[i], b = T.pts[i + 1], s = T.segs[i];
      s.position.copy(a).add(b).multiplyScalar(.5);
      s.lookAt(b); s.rotateX(Math.PI / 2);
      s.scale.set(1 - i * .08, 1, 1);
    }
  }

  /** Teleport (after an undo or rewind) without the scarf whipping across the screen. */
  snap() { this._tailReset = true; this.sy.x = 1; this.sy.v = 0; }
  cheer() { this.celebrate = 1.2; }
}

/** A floating numbered badge for echoes. */
export function badge(n) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2c5fb0'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fill();
  g.strokeStyle = '#d8e8ff'; g.lineWidth = 8; g.stroke();
  g.fillStyle = '#fff'; g.font = '800 70px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(.26, .26, 1); s.renderOrder = 10;
  return s;
}
