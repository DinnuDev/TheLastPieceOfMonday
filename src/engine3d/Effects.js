// Particles with simple physics (gravity, drag, wind, floor bounce) and the post-processing chain:
// bloom for glowing things, a colour grade with vignette, and a time-warp shader for rewinds.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { detail } from './Detail.js';

const VS = `
attribute float size; attribute float alpha; attribute vec3 pcolor;
varying float vA; varying vec3 vC;
uniform float uScale;
void main(){ vA = alpha; vC = pcolor; vec4 mv = modelViewMatrix * vec4(position,1.0);
  gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`;
const FS = `
varying float vA; varying vec3 vC;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC, vA * a); }`;

class ParticleSet {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    this.p = []; // live particles
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    this.geo = geo;
  }
  add(o) { if (this.p.length < this.max) this.p.push(o); else this.p[Math.floor(Math.random() * this.max)] = o; }
  update(dt, wind) {
    const P = this.p;
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i];
      q.life -= dt;
      if (q.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
      q.vy += q.g * dt;
      const drag = Math.exp(-q.drag * dt);
      q.vx = q.vx * drag + wind * q.wind * dt; q.vy *= drag; q.vz *= drag;
      if (q.sway) q.vx += Math.sin(q.life * 3 + q.seed) * q.sway * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.floor != null && q.y < q.floor) { q.y = q.floor; q.vy *= -q.bounce; q.vx *= .6; }
      q.s += q.grow * dt;
    }
    const n = Math.min(P.length, this.max);
    for (let i = 0; i < n; i++) {
      const q = P[i], f = q.life / q.max;
      this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z;
      this.col[i * 3] = q.r; this.col[i * 3 + 1] = q.gc; this.col[i * 3 + 2] = q.b;
      this.size[i] = q.s; this.alpha[i] = q.a * Math.min(1, f * 3) * Math.min(1, (1 - f) * 8 + .2);
    }
    for (let i = n; i < this.n; i++) this.alpha[i] = 0;
    this.n = Math.max(n, 1);
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'pcolor', 'size', 'alpha']) this.geo.attributes[k].needsUpdate = true;
  }
}

const PRESETS = {
  dust: { add: false, color: '#cdb99a', s: [.09, .2], v: [1.4, 1.2], g: -3.5, drag: 2.5, life: [.5, .9], grow: .12, a: .7, bounce: .2 },
  bigdust: { add: false, color: '#bfa784', s: [.15, .32], v: [2.4, 1.8], g: -3, drag: 2.2, life: [.7, 1.2], grow: .2, a: .75, bounce: .2 },
  spark: { add: true, color: '#ffcf6e', s: [.04, .08], v: [3, 3], g: -7, drag: 1, life: [.35, .7], grow: 0, a: 1, bounce: .4 },
  gold: { add: true, color: '#ffd77a', s: [.05, .12], v: [3.2, 3.2], g: -2, drag: 1.6, life: [.7, 1.4], grow: -.04, a: 1, bounce: .3 },
  blue: { add: true, color: '#7fb6ff', s: [.05, .13], v: [2.2, 2.2], g: .5, drag: 2, life: [.6, 1.2], grow: -.03, a: .9 },
  mote: { add: true, color: '#ffe8b8', s: [.025, .05], v: [.08, .08], g: .02, drag: .2, life: [4, 7], grow: 0, a: .55, wind: .1, sway: .05 },
  smoke: { add: false, color: '#c9c3bd', s: [.25, .45], v: [.15, .2], g: .45, drag: .4, life: [2.5, 4], grow: .35, a: .45, wind: .6 },
  confetti: { add: false, color: '#f2b33d', alt: '#2f7fc4', s: [.07, .12], v: [3.4, 5], g: -5, drag: 1.2, life: [1.6, 2.6], grow: 0, a: 1, wind: .3, sway: 2.4, bounce: .2 },
  confetti2: { add: false, color: '#d9553a', alt: '#5ea83f', s: [.07, .12], v: [3.4, 5], g: -5, drag: 1.2, life: [1.6, 2.6], grow: 0, a: 1, wind: .3, sway: 2.4, bounce: .2 },
  leaf: { add: false, color: '#d08a3a', alt: '#8aa84a', s: [.06, .1], v: [.4, .2], g: -.5, drag: 1.4, life: [5, 8], grow: 0, a: .95, wind: .8, sway: 1.2, bounce: 0 },
};

export class Particles {
  constructor(scene, quality) {
    const max = quality === 'low' ? 300 : 1400;
    this.soft = new ParticleSet(max, false); this.glow = new ParticleSet(max, true);
    scene.add(this.soft.points, this.glow.points);
    this.wind = 0; this.t = 0;
  }
  setScale(px) { this.soft.mat.uniforms.uScale.value = px; this.glow.mat.uniforms.uScale.value = px; }
  emit(type, x, y, z, count, o = {}) {
    const P = PRESETS[type]; if (!P) return;
    const col = new THREE.Color(o.color || P.color), alt = P.alt ? new THREE.Color(P.alt) : null;
    for (let i = 0; i < count; i++) {
      const c = alt && Math.random() < .5 ? alt : col;
      const ang = Math.random() * Math.PI * 2;
      const life = P.life[0] + Math.random() * (P.life[1] - P.life[0]);
      (P.add ? this.glow : this.soft).add({
        x: x + (o.spread || 0) * (Math.random() - .5), y: y + (o.spreadY || 0) * (Math.random() - .5), z: z + (o.spreadZ ?? .3) * (Math.random() - .5),
        vx: Math.cos(ang) * P.v[0] * Math.random() + (o.vx || 0), vy: (o.up ?? Math.random()) * P.v[1] + (o.vy || 0), vz: Math.sin(ang) * P.v[0] * .4 * Math.random(),
        g: P.g, drag: P.drag, life, max: life, s: P.s[0] + Math.random() * (P.s[1] - P.s[0]), grow: P.grow, a: P.a,
        r: c.r, gc: c.g, b: c.b, floor: o.floor, bounce: P.bounce || 0, wind: P.wind || 0, sway: P.sway || 0, seed: Math.random() * 10,
      });
    }
  }
  clear() { this.soft.p.length = 0; this.glow.p.length = 0; }
  update(dt) { this.t += dt; this.wind = Math.sin(this.t * .3) * .6 + .3; this.soft.update(dt, this.wind); this.glow.update(dt, this.wind); }
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uRewind: { value: 0 }, uTime: { value: 0 }, uVignette: { value: .32 }, uAspect: { value: 1.7 }, uFlash: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uRewind, uTime, uVignette, uAspect, uFlash; varying vec2 vUv;
    void main(){
      vec2 uv = vUv; vec2 c = uv - 0.5;
      // rewind: swirl toward the centre, radial smear, chromatic split
      float ang = uRewind * 0.35 * (1.0 - length(c) * 1.4) * sin(uTime * 3.0);
      uv = 0.5 + mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * c;
      vec3 col = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        float t = float(i) / 7.0 * uRewind * 0.06;
        vec2 u = uv - c * t;
        col += vec3(texture2D(tDiffuse, u + c * uRewind * 0.012).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u - c * uRewind * 0.012).b);
      }
      col /= 8.0;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 sepia = vec3(l * 1.08, l * 0.92, l * 0.72);
      col = mix(col, sepia, uRewind * 0.75);
      // gentle warm grade
      col = pow(col, vec3(0.97, 1.0, 1.04));
      // vignette
      vec2 v = c * vec2(uAspect, 1.0) / max(uAspect, 1.0);
      col *= mix(1.0, smoothstep(0.85, 0.2, length(v)), uVignette);
      col += uFlash * vec3(1.0, 0.95, 0.85);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function makeComposer(renderer, scene, camera, w, h) {
  const tier = detail();
  // Multisampled target so edges stay smooth through the post chain (WebGL 2).
  const samples = renderer.capabilities.isWebGL2 ? tier.msaa : 0;
  const rt = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null;
  if (tier.ao) {
    // Ground-truth ambient occlusion: soft contact shadows in corners, under ledges and where things touch.
    ao = new GTAOPass(scene, camera, w, h, undefined, { radius: .45, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false },
      { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    ao.blendIntensity = .85;
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), .38, .55, .82);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  return { composer, bloom, grade, ao };
}
