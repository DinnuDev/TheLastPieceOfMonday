// Cartoon 3D characters built from primitives with textured fabrics, animated procedurally:
// walk with a hop, climb, fall-stretch and land-squash, push lean, idle breathing, blinking,
// looking around, talking mouths, a celebration jump, and a scarf simulated with verlet physics.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pbr, solid } from './Materials.js';
import { seg } from './Detail.js';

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

const cap = (r, len) => new THREE.CapsuleGeometry(r, len, seg(6), seg(14));
const sph = (r, ws = 20, hs = 14) => new THREE.SphereGeometry(r, seg(ws), seg(hs));
const torus = (r, t, rs = 10, ts = 24, arc) => new THREE.TorusGeometry(r, t, seg(rs), seg(ts), arc);
const IRIS = { eli: '#5a3a22', felix: '#3b2a1e', pruett: '#4f6f8f', gus: '#4a5a3a' };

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
      hair: G ? ghost() : solid(L.hair, { roughness: .55, physical: true, extra: { sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color('#fff1dc'), envMapIntensity: .5 } }),
      shoes: G ? ghost() : solid(L.shoes, { roughness: .35 }),
      eyeW: G ? ghost() : solid('#ffffff', { roughness: .15 }),
      pupil: G ? ghost() : solid('#1a120c', { roughness: .1 }),
      shine: solid('#ffffff', { emissive: '#ffffff', emissiveIntensity: 2 }),
      mouth: G ? ghost() : solid('#7a2a22', { roughness: .5 }),
      blush: solid('#ff8c7a', { transparent: true, opacity: .35 }),
      metal: G ? ghost() : solid('#c9b37a', { roughness: .25, metalness: .9 }),
      sole: G ? ghost() : solid('#2a1d16', { roughness: .8 }),
      iris: G ? ghost() : solid(IRIS[lookName] || '#4a3424', { roughness: .2, physical: true, extra: { clearcoat: 1, clearcoatRoughness: .05 } }),
      inner: G ? ghost() : solid('#e79a85', { roughness: .6 }),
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
      const shoe = mesh(sph(.085, 18, 12), m.shoes, 0, -.27, .03, g); shoe.scale.set(.9, .55, 1.35);
      mesh(new RoundedBoxGeometry(.135, .026, .21, seg(2, 1), .012), m.sole, 0, -.312, .035, g);
      const tongue = mesh(sph(.04, 12, 8), m.shoes, 0, -.235, .07, g); tongue.scale.set(1, .5, 1.1);
      if (!L.skirt) { const cuff = mesh(torus(.06, .016, 8, 22), m.legs, 0, -.205, 0, g); cuff.rotation.x = Math.PI / 2; }
      return g;
    });
    // torso
    this.torso = new THREE.Group(); this.torso.position.y = .28; this.rig.add(this.torso);
    const body = mesh(cap(.17, .15), m.coat, 0, .17, 0, this.torso); body.scale.set(1, 1, .82);
    if (!L.skirt) {
      // flared coat hem, pockets and a collar line
      const hemPts = [[.152, .1], [.17, .04], [.188, -.02], [.196, -.055], [.184, -.07], [.15, -.06]].map(([x, y]) => new THREE.Vector2(x, y));
      const hem = mesh(new THREE.LatheGeometry(hemPts, seg(28)), m.coat, 0, .02, 0, this.torso); hem.scale.set(1, 1, .84);
      if (!G && !L.faceless) [-1, 1].forEach(s => { const pk = mesh(new RoundedBoxGeometry(.075, .055, .02, seg(2, 1), .008), m.coat, s * .095, .06, .128, this.torso); pk.rotation.y = s * .45; });
    }
    if (L.skirt) { mesh(new THREE.CylinderGeometry(.16, .25, .28, seg(20), seg(3)), m.coat, 0, -.02, 0, this.torso); const hemS = mesh(torus(.245, .018, 8, 32), m.coat, 0, -.155, 0, this.torso); hemS.rotation.x = Math.PI / 2; }
    if (L.shawl) { const sh = mesh(torus(.17, .07, 12, 28), m.scarf, 0, .3, 0, this.torso); sh.rotation.x = Math.PI / 2; sh.scale.set(1.05, .85, 1); }
    // coat buttons
    if (!G && !L.faceless) [0.08, 0.17, 0.26].forEach(y => { const b = mesh(sph(.017, 10, 8), m.metal, 0, y, .145, this.torso); b.scale.z = .6; });
    // arms
    this.arms = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * .19, .29, 0); this.torso.add(g);
      const a = mesh(cap(.05, .15), m.coat, 0, -.1, 0, g); a.rotation.z = s * .08;
      const cuffA = mesh(torus(.048, .013, 8, 20), m.coat, 0, -.19, 0, g); cuffA.rotation.x = Math.PI / 2;
      const hand = mesh(sph(.056), m.skin, s * .015, -.225, 0, g); hand.scale.set(.95, 1.08, .82);
      const thumb = mesh(cap(.019, .03), m.skin, s * .005, -.205, .045, g); thumb.rotation.x = -.6;
      return g;
    });
    // scarf ring
    const ring = mesh(torus(.115, .05, 12, 30), m.scarf, 0, .34, 0, this.torso); ring.rotation.x = Math.PI / 2;
    // head
    this.head = new THREE.Group(); this.head.position.y = .38; this.torso.add(this.head);
    const skull = mesh(sph(.22, 32, 24), m.skin, 0, .2, 0, this.head); skull.scale.set(1, .97, .95);
    if (!L.faceless) {
      [-1, 1].forEach(s => { const ear = mesh(sph(.045, 14, 10), m.skin, s * .215, .19, -.01, this.head); ear.scale.set(.6, 1, .9);
        if (!G) { const inn = mesh(sph(.026, 10, 8), m.inner, s * .232, .19, -.005, this.head); inn.scale.set(.35, .9, .7); inn.castShadow = false; } });
      this.nose = mesh(sph(.03, 14, 10), m.skin, 0, .17, .215, this.head);
      this.eyes = [-1, 1].map(s => {
        const g = new THREE.Group(); g.position.set(s * .078, .225, .175); this.head.add(g);
        const w = mesh(sph(.052, 20, 14), m.eyeW, 0, 0, 0, g); w.scale.set(1, 1.18, .6);
        const ir = mesh(sph(.031, 16, 12), m.iris, 0, -.004, .027, g); ir.scale.set(1, 1.15, .6);
        const p = mesh(sph(.018, 12, 10), m.pupil, 0, -.004, .036, g); p.scale.set(1, 1.15, .5);
        mesh(sph(.01, 8, 6), m.shine, .012, .014, .046, g);
        mesh(sph(.005, 6, 4), m.shine, -.01, -.014, .044, g);
        // upper lid, so blinks close over the eye
        const lid = mesh(new THREE.SphereGeometry(.056, seg(18), seg(8), 0, Math.PI * 2, 0, Math.PI * .5), m.skin, 0, 0, 0, g); lid.scale.set(1.02, 1.2, .66); lid.rotation.x = -1.38; lid.castShadow = false;
        g.userData.lid = lid;
        return g;
      });
      this.brows = [-1, 1].map(s => { const b = mesh(cap(.012, .05), m.hair, s * .08, .3, .19, this.head); b.rotation.z = Math.PI / 2 + s * .12; return b; });
      this.mouth = mesh(torus(.04, .011, 6, 16, Math.PI), m.mouth, 0, .115, .2, this.head); this.mouth.rotation.z = Math.PI;
      this.mouthOpen = mesh(sph(.032, 16, 10), m.mouth, 0, .108, .195, this.head); this.mouthOpen.scale.set(1.2, .05, .4);
      if (!G) [-1, 1].forEach(s => { const c = mesh(sph(.035, 10, 8), m.blush, s * .125, .145, .18, this.head); c.scale.set(1, .6, .3); c.castShadow = false; });
      if (L.glasses) {
        [-1, 1].forEach(s => mesh(torus(.058, .009, 8, 28), m.metal, s * .078, .225, .205, this.head));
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
      // one smooth knitted ribbon, rebuilt along the simulated points every frame
      const S = this.tail.samples = seg(14, 8), rg = new THREE.BufferGeometry();
      const P = new Float32Array(S * 4 * 3), UV = new Float32Array(S * 4 * 2), I = [];
      for (let i = 0; i < S; i++) for (let k = 0; k < 4; k++) { UV[(i * 4 + k) * 2] = k / 3; UV[(i * 4 + k) * 2 + 1] = i / (S - 1) * 2; }
      for (let i = 0; i < S - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4, c = a + 4, d = b + 4; I.push(a, c, b, b, c, d); }
      I.push(0, 1, 2, 0, 2, 3); const e = (S - 1) * 4; I.push(e, e + 2, e + 1, e, e + 3, e + 2);
      rg.setAttribute('position', new THREE.BufferAttribute(P, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); rg.setIndex(I);
      const ribbon = new THREE.Mesh(rg, m.scarf); ribbon.castShadow = !G; ribbon.frustumCulled = false;
      this.tail.segs.push(ribbon); this.tail.ribbon = ribbon; this.tail.curve = new THREE.CatmullRomCurve3(this.tail.pts);
      this.tailAnchor = new THREE.Object3D(); this.tailAnchor.position.set(-.05, .33, -.1); this.torso.add(this.tailAnchor);
    }

    // animation state
    this.face = 1; this.yaw = new Spring(.55); this.sy = new Spring(1); this.lean = new Spring(0);
    this.phase = 0; this.cphase = 0; this.walkAmt = new Spring(0); this.climbAmt = new Spring(0); this.sway = new Spring(0); this.t = Math.random() * 10; this.blinkAt = 1 + Math.random() * 3; this.lookAt = 2 + Math.random() * 3; this.headYaw = new Spring(0);
    this.talk = 0; this.celebrate = 0; this.wasFalling = false;
  }

  _hair(L, m, mesh) {
    const h = this.head;
    if (L.hairStyle === 'messy') {
      const capm = mesh(new THREE.SphereGeometry(.235, seg(32), seg(18), 0, Math.PI * 2, 0, Math.PI * .52), m.hair, 0, .215, -.012, h); capm.rotation.x = -.25;
      // tufts all over, a fringe over the forehead and a few strays at the back
      const tufts = [[-.12, .4, .1, .5, .55], [-.03, .43, .12, .2, .6], [.07, .42, .11, -.2, .6], [.15, .37, .07, -.6, .5], [0, .38, -.12, 0, .3], [-.17, .33, -.05, .9, .4],
        [-.08, .43, .02, .45, .35], [.1, .42, -.02, -.5, .3], [.18, .31, -.08, -1.2, .2], [-.19, .3, -.1, 1.2, .2], [.05, .36, -.15, -.3, -.4], [-.06, .36, -.15, .3, -.4]];
      tufts.forEach(([x, y, z, rz, rx]) => { const c = mesh(new THREE.ConeGeometry(.07, .13, seg(14), seg(3)), m.hair, x, y - .015, z, h); c.rotation.set(rx, 0, rz); c.scale.set(1, 1, .8); });
      for (let i = 0; i < 6; i++) { const fx = -.13 + i * .052; const f = mesh(new THREE.ConeGeometry(.035, .1, seg(10)), m.hair, fx, .33 - Math.abs(fx) * .25, .18 - Math.abs(fx) * .35, h); f.rotation.set(2.3, 0, fx * 2.2); }
    } else if (L.hairStyle === 'curly') {
      for (let ring = 0; ring < 3; ring++) {
        const n = [18, 14, 8][ring], rr = [.175, .15, .09][ring], yy = [.33, .39, .44][ring];
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ring * .3; mesh(sph(.068 - ring * .008, 14, 10), m.hair, Math.cos(a) * rr, yy + Math.sin(i * 1.7) * .025, Math.sin(a) * rr * .9 - .02, h); }
      }
      mesh(sph(.1, 16, 12), m.hair, 0, .42, 0, h);
    } else if (L.hairStyle === 'bun') {
      mesh(new THREE.SphereGeometry(.232, seg(32), seg(18), 0, Math.PI * 2, 0, Math.PI * .5), m.hair, 0, .215, -.02, h);
      mesh(sph(.095, 18, 14), m.hair, 0, .42, -.12, h);
      const tie = mesh(torus(.075, .014, 8, 24), m.scarf, 0, .39, -.095, h); tie.rotation.x = 1.1;
      const pin = mesh(new THREE.CylinderGeometry(.006, .006, .22, seg(6)), m.metal, 0, .44, -.13, h); pin.rotation.z = 1.2;
    } else if (L.hairStyle === 'cap') {
      mesh(new THREE.CylinderGeometry(.21, .235, .1, seg(24)), m.coat, 0, .37, 0, h);
      const crown = mesh(new THREE.SphereGeometry(.212, seg(24), seg(8), 0, Math.PI * 2, 0, Math.PI * .5), m.coat, 0, .415, 0, h); crown.scale.y = .35;
      const brim = mesh(new RoundedBoxGeometry(.24, .02, .14, seg(2, 1), .009), m.coat, 0, .33, .2, h); brim.rotation.x = .15;
      mesh(new THREE.BoxGeometry(.08, .04, .01), m.metal, 0, .38, .225, h);
    } else if (L.hairStyle === 'tophat') {
      mesh(new THREE.CylinderGeometry(.17, .165, .34, seg(28)), m.hair, 0, .5, 0, h);
      const band = mesh(torus(.17, .012, 8, 32), m.scarf, 0, .38, 0, h); band.rotation.x = Math.PI / 2;
      const brimT = mesh(torus(.24, .03, 10, 40), m.hair, 0, .345, 0, h); brimT.rotation.x = Math.PI / 2; brimT.scale.set(1, 1, .35);
      mesh(new THREE.CylinderGeometry(.27, .27, .02, seg(32)), m.hair, 0, .34, 0, h);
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
    // facing: three-quarter view toward the camera; back view on ladders (turning the short way round)
    const cur = this.turn.rotation.y;
    const yawTarget = st.climb ? (cur < 0 ? -Math.PI : Math.PI) : this.face * .62;
    this.turn.rotation.y = r ? yawTarget : this.yaw.step(dt, yawTarget, 160, 18);

    // gait is driven by distance travelled, so feet match the ground and legs alternate stride by stride
    const vx = st.vx ?? (st.moving ? st.dx * 7 : 0), vy = st.vy ?? 0;
    const walking = !st.climb && !st.falling && Math.abs(vx) > .25;
    this.phase += Math.abs(vx) * dt * Math.PI;
    const wa = r ? (walking ? 1 : 0) : this.walkAmt.step(dt, walking ? 1 : 0, 220, 22);
    const sw = Math.sin(this.phase) * wa;
    const ca = r ? (st.climb ? 1 : 0) : this.climbAmt.step(dt, st.climb ? 1 : 0, 200, 22);
    if (st.climb) this.cphase += Math.abs(vy) * dt * Math.PI;

    // legs and arms
    if (st.climb || ca > .5) {
      // hand over hand: one arm reaches for the next rung while the opposite knee lifts
      const c = Math.sin(this.cphase);
      const reach = .38 * c;
      this.arms[0].rotation.set(-2.35 - reach, 0, -.1); this.arms[1].rotation.set(-2.35 + reach, 0, .1);
      this.legs[0].rotation.x = -.85 * Math.max(0, c) - .1; this.legs[1].rotation.x = -.85 * Math.max(0, -c) - .1;
      this.climbBob = Math.abs(c) * .035;
      this.squash.rotation.z = r ? 0 : this.sway.step(dt, c * .07, 120, 16);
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
    let hop = Math.abs(Math.sin(this.phase)) * .06 * wa + (st.climb ? this.climbBob || 0 : 0);
    if (this.celebrate > 0) { this.celebrate -= dt; hop = Math.abs(Math.sin(this.celebrate * 9)) * .35; }
    this.rig.position.y = hop;

    // lean into motion
    const leanT = st.push ? .32 : walking ? .06 + Math.min(.1, Math.abs(vx) * .012) : 0;
    if (!st.climb) this.squash.rotation.z = r ? 0 : this.sway.step(dt, walking ? Math.sin(this.phase) * .035 : 0, 120, 16);
    this.torso.rotation.x = r ? leanT : this.lean.step(dt, leanT, 120, 14);

    // face: blink, look around, talk, brows
    if (this.eyes) {
      this.blinkAt -= dt;
      let blink = 1;
      if (this.blinkAt < 0) { blink = Math.abs(this.blinkAt) < .08 ? .1 : 1; if (this.blinkAt < -.12) this.blinkAt = 2 + Math.random() * 3.5; }
      this.eyes.forEach(e => { const lid = e.userData.lid; if (lid) lid.rotation.x = -1.38 + (1 - blink) * 3.2; else e.scale.y = blink; });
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
    // sweep a flat knitted band (wide across the body, thin front to back) along the curve, tapering to the end
    const S = T.samples, P = T.ribbon.geometry.attributes.position, tan = new THREE.Vector3(), side = new THREE.Vector3(), nrm = new THREE.Vector3(), c = new THREE.Vector3();
    const up = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < S; i++) {
      const u = i / (S - 1); T.curve.getPointAt(u, c); T.curve.getTangentAt(u, tan);
      side.crossVectors(tan, up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); nrm.crossVectors(side, tan).normalize();
      const w = .04 * (1 - u * .3), th = .014;
      [[-w, -th], [w, -th], [w, th], [-w, th]].forEach(([a, b], k) => P.setXYZ(i * 4 + k, c.x + side.x * a + nrm.x * b, c.y + side.y * a + nrm.y * b, c.z + side.z * a + nrm.z * b));
    }
    P.needsUpdate = true; T.ribbon.geometry.computeVertexNormals();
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
