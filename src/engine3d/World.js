// Builds a 3D diorama for a level: textured walls and floors from the grid, a cut-away house or a street,
// sky, distant town, props, and the interactive pieces (plates, doors, levers, boxes, exit, memory fragment).
// Interactive pieces and decorations carry small physics models: springs, pendulums and verlet ropes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { detail, seg, applyRelief, reliefPlane } from './Detail.js';
import { pbr, solid, themeMaterials, clockFaceTexture, canvasTexture, CHANNEL_COLORS } from './Materials.js';

export const D = 0.6;            // half depth of a wall block
const UVS = 0.5;                 // texture repeats every 2 world units

class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  step(dt, t, k = 200, d = 12) { this.v += ((t - this.x) * k - this.v * d) * dt; this.x += this.v * dt; return this.x; }
}

export function rngFrom(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const box = (w, h, d, mat, x, y, z, parent, cast = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent && parent.add(m); return m; };
const rbox = (w, h, d, r, mat, x, y, z, parent) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg(3, 2), r), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent && parent.add(m); return m; };
const cyl = (rt, rb, h, mat, x, y, z, parent, sg = 20) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg(sg)), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent && parent.add(m); return m; };
const ball = (r, mat, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg(18), seg(12)), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent && parent.add(m); return m; };

/** Box with world-scaled UVs so textures tile at the same size on every surface. */
function texturedBox(w, h, d, mat, x, y, z, parent, scale = UVS) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const sx = ax > .5 ? d : w, sy = ay > .5 ? d : h;
    uv.setXY(i, uv.getX(i) * sx * scale, uv.getY(i) * sy * scale);
  }
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent && parent.add(m); return m;
}

function glyphShape(kind, s) {
  const sh = new THREE.Shape();
  if (kind === 'a') sh.absarc(0, 0, s, 0, Math.PI * 2, false);
  else if (kind === 'b') { sh.moveTo(0, s * 1.15); sh.lineTo(s * 1.1, -s * .8); sh.lineTo(-s * 1.1, -s * .8); sh.closePath(); }
  else { sh.moveTo(-s * .9, -s * .9); sh.lineTo(s * .9, -s * .9); sh.lineTo(s * .9, s * .9); sh.lineTo(-s * .9, s * .9); sh.closePath(); }
  return sh;
}
export function glyphMesh(ch, s, emissive = .25, inv = false) {
  const g = new THREE.ExtrudeGeometry(glyphShape(ch, s), { depth: .025, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 2 });
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: CHANNEL_COLORS[ch], roughness: .35, emissive: CHANNEL_COLORS[ch], emissiveIntensity: emissive }));
  m.castShadow = true;
  if (inv) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(s * 3, s * .32, .05), solid('#f5efe2', { roughness: .4 }));
    bar.rotation.z = -.8; bar.position.z = .025; m.add(bar);
  }
  return m;
}

function puzzleShape(s) {
  const sh = new THREE.Shape();
  sh.moveTo(-s, -s); sh.lineTo(-s * .3, -s); sh.absarc(0, -s, s * .3, Math.PI, 0, true); sh.lineTo(s, -s);
  sh.lineTo(s, -s * .3); sh.absarc(s, 0, s * .3, -Math.PI / 2, Math.PI / 2, false); sh.lineTo(s, s);
  sh.lineTo(s * .3, s); sh.absarc(0, s, s * .3, 0, Math.PI, false); sh.lineTo(-s, s);
  sh.lineTo(-s, s * .3); sh.absarc(-s, 0, s * .3, Math.PI / 2, -Math.PI / 2, true); sh.closePath();
  return sh;
}

// ------------------------------------------------------------------ the level
export function buildLevel(L, def, opts = {}) {
  const theme = def.theme;
  const M = themeMaterials(theme);
  const indoor = M.indoor;
  const W = L.w, H = L.h;
  const r = rngFrom(hashStr(def.id));
  const group = new THREE.Group();
  const tx = x => x + .5, ty = y => H - 1 - y;          // tile -> world (x centre, y bottom)
  const isWall = (x, y) => x < 0 || y < 0 || x >= W || y >= H || L.tiles[y * W + x] === 1;
  const vis = (x, y) => x >= 0 && y >= 0 && x < W && y < H && L.tiles[y * W + x] === 1 && !(!indoor && y === 0);

  // ---- merged wall geometry, one group per material ----
  const buckets = { wall: [], top: [], under: [] };
  // tp: taper at each corner (0 where another face meets this one, so relief never opens a crack); sub: subdivide for relief
  const quad = (b, p, n, uv, tp = [1, 1, 1, 1], sub = false) => buckets[b].push({ p, n, uv, tp, sub });
  const RS = detail().relief;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!vis(x, y)) continue;
    const X0 = x, X1 = x + 1, Y0 = ty(y), Y1 = Y0 + 1;
    const fu = (a, b) => [a * UVS, b * UVS];
    // front face: edges are open where the neighbour is not a wall (a side or top face starts there)
    const oL = !vis(x - 1, y), oR = !vis(x + 1, y), oT = !vis(x, y - 1), oB = !vis(x, y + 1);
    quad('wall', [[X0, Y0, D], [X1, Y0, D], [X1, Y1, D], [X0, Y1, D]], [0, 0, 1], [fu(X0, Y0), fu(X1, Y0), fu(X1, Y1), fu(X0, Y1)], [oL, oR, oB, oT], true);
    if (oT) quad('top', [[X0, Y1, D], [X1, Y1, D], [X1, Y1, -D], [X0, Y1, -D]], [0, 1, 0], [fu(X0, D), fu(X1, D), fu(X1, -D), fu(X0, -D)], [oL || vis(x - 1, y - 1), oR || vis(x + 1, y - 1), true, true], true);
    if (!vis(x, y + 1) && y < H - 1) quad('under', [[X0, Y0, -D], [X1, Y0, -D], [X1, Y0, D], [X0, Y0, D]], [0, -1, 0], [fu(X0, -D), fu(X1, -D), fu(X1, D), fu(X0, D)]);
    if (!vis(x - 1, y)) quad('wall', [[X0, Y0, -D], [X0, Y0, D], [X0, Y1, D], [X0, Y1, -D]], [-1, 0, 0], [fu(-D, Y0), fu(D, Y0), fu(D, Y1), fu(-D, Y1)]);
    if (!vis(x + 1, y)) quad('wall', [[X1, Y0, D], [X1, Y0, -D], [X1, Y1, -D], [X1, Y1, D]], [1, 0, 0], [fu(D, Y0), fu(-D, Y0), fu(-D, Y1), fu(D, Y1)]);
  }
  for (const [k, list] of Object.entries(buckets)) {
    if (!list.length) continue;
    const pos = [], nor = [], uv = [], idx = [], tap = [];
    const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const FADE = .1; // relief fades out over the last tenth of a tile before an open edge
    const sm = t => { t = Math.max(0, Math.min(1, t / FADE)); return t * t * (3 - 2 * t); };
    list.forEach(q => {
      // q.p corners: 0 = (u0,v0), 1 = (u1,v0), 2 = (u1,v1), 3 = (u0,v1); q.tp = [openU0, openU1, openV0, openV1]
      const n = q.sub && RS ? RS : 1, base = pos.length / 3;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const u = i / n, v = j / n;
        const a = lerp3(q.p[0], q.p[1], u), b = lerp3(q.p[3], q.p[2], u), p = lerp3(a, b, v);
        pos.push(...p); nor.push(...q.n);
        const ua = [q.uv[0][0] + (q.uv[1][0] - q.uv[0][0]) * u, q.uv[0][1] + (q.uv[1][1] - q.uv[0][1]) * u];
        const ub = [q.uv[3][0] + (q.uv[2][0] - q.uv[3][0]) * u, q.uv[3][1] + (q.uv[2][1] - q.uv[3][1]) * u];
        uv.push(ua[0] + (ub[0] - ua[0]) * v, ua[1] + (ub[1] - ua[1]) * v);
        let t = n === 1 ? 0 : 1;
        if (q.tp[0]) t = Math.min(t, sm(u)); if (q.tp[1]) t = Math.min(t, sm(1 - u));
        if (q.tp[2]) t = Math.min(t, sm(v)); if (q.tp[3]) t = Math.min(t, sm(1 - v));
        tap.push(t);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 2, d = a + n + 1;
        idx.push(a, b, c, a, c, d);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('taper', new THREE.Float32BufferAttribute(tap, 1));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, M[k]); mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    if (RS && k !== 'under') applyRelief(g, M[k]);
  }
  // cartoon trim along exposed floor edges
  const trimMat = indoor ? pbr('darkwood', { color: '#8d6a4c' }) : solid(theme === 'garden' ? '#5f7d36' : '#77706a', { roughness: .8 });
  for (let y = 0; y < H; y++) {
    let start = -1;
    for (let x = 0; x <= W; x++) {
      const edge = x < W && vis(x, y) && !vis(x, y - 1);
      if (edge && start < 0) start = x;
      if (!edge && start >= 0) { const len = x - start; const t = box(len, .07, .09, trimMat, start + len / 2, ty(y) + 1 - .02, D + .02, group); t.castShadow = false; start = -1; }
    }
  }

  // ---- back wall for interiors ----
  if (indoor && M.back) {
    const g = reliefPlane(W - 2, H - 2, UVS, detail().relief);
    const back = new THREE.Mesh(g, M.back); back.position.set(W / 2, H / 2, -D); back.receiveShadow = true; group.add(back);
    applyRelief(g, M.back);
    // skirting boards above each floor surface
    for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) if (!isWall(x, y) && isWall(x, y + 1)) box(1, .12, .03, pbr('darkwood', { color: '#d9c7ad' }), tx(x), ty(y) + .06, -D + .02, group, false);
  }

  // ---- ladders ----
  const ladderMat = pbr('darkwood', { color: '#b88d62' });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (L.tiles[y * W + x] !== 2) continue;
    const X = tx(x), Y = ty(y);
    [-.3, .3].forEach(o => cyl(.04, .04, 1.02, ladderMat, X + o, Y + .5, .25, group, 10));
    for (let k = 0; k < 4; k++) { const rung = cyl(.03, .03, .6, ladderMat, X, Y + .14 + k * .25, .25, group, 8); rung.rotation.z = Math.PI / 2; }
  }

  // ---- interactive pieces ----
  const objs = { plates: [], doors: [], levers: [], boxes: [], exit: null, fragment: null };
  const brass = pbr('brass', { metalness: .85, roughness: .9 });
  L.plates.forEach(p => {
    const g = new THREE.Group(); g.position.set(tx(p.x), ty(p.y), 0); group.add(g);
    box(.8, .05, .8, pbr('darkwood', { color: '#6c5a48' }), 0, .025, 0, g);
    const top = new THREE.Group(); g.add(top);
    const disc = cyl(.36, .38, .07, brass, 0, .08, 0, top, 32);
    const gl = glyphMesh(p.ch, .1, .2); gl.rotation.x = -Math.PI / 2; gl.position.set(0, .12, 0); top.add(gl);
    const ringMat = new THREE.MeshStandardMaterial({ color: CHANNEL_COLORS[p.ch], emissive: CHANNEL_COLORS[p.ch], emissiveIntensity: 0, transparent: true, opacity: .9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.37, .018, 8, 40), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = .1; top.add(ring);
    objs.plates.push({ g, top, ringMat, glyph: gl, s: new Spring(0), down: false });
  });
  const doorMats = [pbr('paintwood'), pbr('reddoor'), pbr('paintwood', { color: '#c9d8b0' })];
  L.doors.forEach((d, i) => {
    const g = new THREE.Group(); g.position.set(tx(d.x), ty(d.y), 0); group.add(g);
    const frame = pbr('darkwood', { color: '#7a5a40' });
    box(.1, 1, .5, frame, -.45, .5, 0, g); box(.1, 1, .5, frame, .45, .5, 0, g);
    const panel = rbox(.78, .96, .12, .03, doorMats['abc'.indexOf(d.ch)], 0, .48, 0, g);
    cyl(.035, .035, .05, brass, .26, .45, .08, panel, 12).rotation.x = Math.PI / 2;
    const plaque = rbox(.34, .26, .05, .03, solid('#f2ead8', { roughness: .5 }), 0, 1.18, D + .03, g);
    const gl = glyphMesh(d.ch, .075, .35, d.inv); gl.position.set(0, 0, .03); plaque.add(gl);
    objs.doors.push({ g, panel, s: new Spring(0), open: false, up: vis(d.x, d.y - 1) });
  });
  L.levers.forEach(l => {
    const g = new THREE.Group(); g.position.set(tx(l.x), ty(l.y), 0); group.add(g);
    rbox(.42, .16, .3, .04, pbr('stone', { color: '#9a958e' }), 0, .08, -.05, g);
    const pivot = new THREE.Group(); pivot.position.set(0, .14, -.05); g.add(pivot);
    cyl(.03, .03, .55, solid('#8c8a86', { metalness: .9, roughness: .3 }), 0, .27, 0, pivot, 10);
    const knob = ball(.07, new THREE.MeshStandardMaterial({ color: CHANNEL_COLORS[l.ch], roughness: .3, emissive: CHANNEL_COLORS[l.ch], emissiveIntensity: .2 }), 0, .56, 0, pivot);
    const gl = glyphMesh(l.ch, .06, .3); gl.position.set(0, .1, .11); g.add(gl);
    objs.levers.push({ g, pivot, knob, s: new Spring(-.55), on: false });
  });
  const cardboard = pbr('cardboard');
  L.boxes.forEach(b => {
    const g = new THREE.Group(); group.add(g);
    const m = rbox(.84, .84, .84, .06, cardboard, 0, .42, 0, g);
    objs.boxes.push({ g, mesh: m, sy: new Spring(1), tilt: new Spring(0) });
  });
  {
    const e = L.exit, g = new THREE.Group(); g.position.set(tx(e.x), ty(e.y), 0); group.add(g);
    const frame = pbr('darkwood', { color: '#6b4a32' });
    box(.12, 1, .4, frame, -.44, .5, -.1, g); box(.12, 1, .4, frame, .44, .5, -.1, g); box(1, .12, .4, frame, 0, .98, -.1, g);
    const glowMat = new THREE.MeshStandardMaterial({ color: '#fff1c8', emissive: '#ffd98a', emissiveIntensity: 2.6 });
    const glowP = new THREE.Mesh(new THREE.PlaneGeometry(.76, .92), glowMat); glowP.position.set(0, .48, -.28); g.add(glowP);
    const open = rbox(.74, .9, .06, .02, doorMats[0], 0, 0, 0); const hinge = new THREE.Group(); hinge.position.set(-.38, .46, -.05); hinge.add(open); open.position.x = .37; hinge.rotation.y = -1.9; g.add(hinge);
    const light = new THREE.PointLight('#ffcf80', 2.2, 4.5, 1.6); light.position.set(0, .6, .5); g.add(light);
    const coneMat = new THREE.MeshBasicMaterial({ color: '#ffe2a6', transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.35, .7, 1, 24, 1, true), coneMat); cone.rotation.x = Math.PI / 2; cone.position.set(0, .45, .25); g.add(cone);
    objs.exit = { g, glowMat, light, coneMat };
  }
  if (L.fragment) {
    const f = L.fragment, g = new THREE.Group(); g.position.set(tx(f.x), ty(f.y) + .5, 0); group.add(g);
    const geo = new THREE.ExtrudeGeometry(puzzleShape(.14), { depth: .05, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 3 }); geo.center();
    const piece = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#ffd27a', metalness: .9, roughness: .22, emissive: '#c88a1c', emissiveIntensity: .6 }));
    piece.castShadow = true; g.add(piece);
    const light = new THREE.PointLight('#ffcc66', 1.6, 2.5, 2); g.add(light);
    objs.fragment = { g, piece, light, taken: false };
  }

  // ---- wires: every plate and lever is visibly wired to the doors it controls ----
  objs.wires = [];
  const srcs = [...L.plates.map((p, i) => ({ ...p, kind: 'plate', i })), ...L.levers.map((l, i) => ({ ...l, kind: 'lever', i }))];
  const pulseGeo = new THREE.SphereGeometry(.05, 10, 8);
  srcs.forEach(src => {
    L.doors.filter(d => d.ch === src.ch).forEach(d => {
      const sx = tx(src.x), sy = ty(src.y) + (src.kind === 'lever' ? .12 : .04), dx = tx(d.x), dy = ty(d.y) + 1.12;
      const zb = -.5;
      const yTop = Math.min(H - 1.15, Math.max(sy, dy) + .55);
      const pts = [new THREE.Vector3(sx, sy, .05), new THREE.Vector3(sx, sy, zb), new THREE.Vector3(sx, (sy + yTop) / 2, zb), new THREE.Vector3(sx + Math.sign(dx - sx) * .25, yTop, zb),
        new THREE.Vector3(dx - Math.sign(dx - sx) * .25, yTop, zb), new THREE.Vector3(dx, (dy + yTop) / 2, zb), new THREE.Vector3(dx, dy, zb)];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', .2);
      const mat = new THREE.MeshStandardMaterial({ color: '#3b3430', roughness: .5, metalness: .3, emissive: CHANNEL_COLORS[src.ch], emissiveIntensity: .08 });
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, .028, 8, false), mat); mesh.castShadow = false; group.add(mesh);
      const pulses = [0, .5].map(o => { const m = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({ color: CHANNEL_COLORS[src.ch] })); m.visible = false; m.userData.o = o; group.add(m); return m; });
      objs.wires.push({ src, mat, curve, pulses, on: false, glow: 0, len: curve.getLength() });
    });
  });

  // ---- remembered (~) and forgotten (=) tiles, and memory orbs ----
  objs.ghosts = []; objs.orbs = [];
  L.ghosts.forEach(gt => {
    const g = new THREE.Group(); g.position.set(tx(gt.x), ty(gt.y), 0); group.add(g);
    const base = M[vis(gt.x, gt.y - 1) ? 'wall' : 'top'];
    const mat = base.clone(); mat.transparent = true; mat.opacity = 1;
    if (gt.kind === '=') { mat.color = new THREE.Color('#d9c7a8'); }
    mat.emissive = new THREE.Color(gt.kind === '~' ? '#3c78d8' : '#c8a46a'); mat.emissiveIntensity = 0;
    const solidM = new THREE.Mesh(new RoundedBoxGeometry(.98, .98, D * 2, 2, .04), mat); solidM.position.y = .5; solidM.castShadow = true; solidM.receiveShadow = true; g.add(solidM);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.96, .96, D * 2 - .02)),
      new THREE.LineDashedMaterial({ color: gt.kind === '~' ? '#7fb6ff' : '#e9d2a8', dashSize: .08, gapSize: .05, transparent: true, opacity: .9 }));
    edges.computeLineDistances(); edges.position.y = .5; g.add(edges);
    const fillM = new THREE.MeshBasicMaterial({ color: gt.kind === '~' ? '#7fb6ff' : '#e9d2a8', transparent: true, opacity: .1, depthWrite: false });
    const fill = new THREE.Mesh(new THREE.BoxGeometry(.96, .96, D * 2 - .02), fillM); fill.position.y = .5; g.add(fill);
    objs.ghosts.push({ g, mat, solidM, edges, fillM, kind: gt.kind, s: new Spring(gt.kind === '=' ? 1 : 0), solid: gt.kind === '=' });
  });
  L.orbs.forEach(o => {
    const g = new THREE.Group(); g.position.set(tx(o.x), ty(o.y) + .5, 0); group.add(g);
    const core = new THREE.Mesh(new THREE.SphereGeometry(.15, 32, 16), new THREE.MeshStandardMaterial({ color: '#dff0ff', emissive: '#6fb2ff', emissiveIntensity: 3, roughness: .1 }));
    g.add(core);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(.22, 32, 16), new THREE.MeshPhysicalMaterial({ color: '#bfe0ff', transparent: true, opacity: .25, roughness: 0, transmission: .6, thickness: .2 }));
    g.add(shell);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.3, .012, 8, 48), new THREE.MeshBasicMaterial({ color: '#9cc8ff', transparent: true, opacity: .8 }));
    g.add(ring);
    const light = new THREE.PointLight('#7fb6ff', 1.8, 3, 2); g.add(light);
    objs.orbs.push({ g, core, ring, light, taken: false });
  });

  // ---- decorations: props, hanging lamps (pendulums), bunting (verlet rope), house shell or street ----
  const busy = new Set([L.start, L.exit, L.fragment, ...L.plates, ...L.doors, ...L.levers, ...L.boxes, ...L.npcStarts].filter(Boolean).map(p => p.x + ',' + p.y));
  const lights = [];
  const pendulums = [];
  const decor = new THREE.Group(); group.add(decor);
  placeProps(decor, L, theme, r, busy, isWall, tx, ty, lights, pendulums);

  let bunting = null;
  const exterior = new THREE.Group(); group.add(exterior);
  if (indoor) buildHouseShell(exterior, W, H, r);
  else { buildStreetscape(exterior, W, H, theme, r); if (theme !== 'garden') bunting = makeBunting(exterior, -0.2, W + .2, H - .35, -.35, r); }

  // chimney / lamp emitter positions for particles
  const emitters = [];
  if (indoor) emitters.push({ type: 'smoke', x: W * .72 + .3, y: H + Math.min(W * .3, 3) * .75 + .9, z: 0, rate: 2.5 });
  if (indoor) emitters.push({ type: 'mote', area: [1, 1, W - 2, H - 2], rate: 3 });
  L.orbs.forEach(o => emitters.push({ type: 'blue', x: tx(o.x), y: ty(o.y) + .5, z: 0, rate: 4, orb: true }));
  if (!indoor) emitters.push({ type: theme === 'garden' ? 'leaf' : 'mote', area: [-2, 1, W + 4, H + 2], rate: theme === 'garden' ? 1.6 : 1.2 });

  function update(dt, t, actors, reduced) {
    // plates press with a spring, rings glow when held down
    objs.plates.forEach(p => { p.top.position.y = -p.s.step(dt, p.down ? .045 : 0, 400, 18); p.ringMat.emissiveIntensity += ((p.down ? 2.2 : 0) - p.ringMat.emissiveIntensity) * Math.min(1, dt * 10); p.glyph.material.emissiveIntensity = p.down ? 1.2 : .2; });
    objs.doors.forEach(d => { const y = d.s.step(dt, d.open ? .97 : 0, d.open ? 90 : 260, d.open ? 9 : 16); d.panel.position.y = .48 + (d.up ? y : -y); });
    objs.levers.forEach(l => { l.pivot.rotation.z = -l.s.step(dt, l.on ? .62 : -.62, 300, 14); l.knob.material.emissiveIntensity = l.on ? 1.1 : .2; });
    objs.boxes.forEach(b => { const sy = b.sy.step(dt, 1, 300, 10); b.mesh.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy)); b.mesh.position.y = .42 * sy; b.mesh.rotation.z = b.tilt.step(dt, 0, 160, 8); });
    if (objs.fragment && !objs.fragment.taken) { const f = objs.fragment; f.piece.rotation.y = reduced ? .4 : t * 1.6; f.piece.position.y = reduced ? 0 : Math.sin(t * 2.3) * .06; f.light.intensity = 1.4 + Math.sin(t * 3) * .3; }
    objs.wires.forEach(w => {
      w.glow += ((w.on ? 1 : 0) - w.glow) * Math.min(1, dt * 8);
      w.mat.emissiveIntensity = .08 + w.glow * 2.2;
      w.mat.color.setRGB(.23 + w.glow * .5, .2 + w.glow * .5, .19 + w.glow * .5);
      w.pulses.forEach(m => { m.visible = w.on && !reduced; if (m.visible) m.position.copy(w.curve.getPointAt(((t * 1.4 / Math.max(1, w.len)) + m.userData.o) % 1)); });
    });
    objs.ghosts.forEach(gh => {
      const v = Math.max(0, Math.min(1.15, gh.s.step(dt, gh.solid ? 1 : 0, 140, 11)));
      gh.mat.opacity = Math.min(1, v); gh.solidM.visible = v > .02;
      gh.solidM.scale.set(1, .6 + .4 * Math.min(1, v), 1);
      gh.mat.emissiveIntensity = gh.kind === '~' ? (1 - Math.min(1, v)) * 1.5 + .15 : .05;
      gh.edges.material.opacity = .25 + (1 - Math.min(1, v)) * .75; gh.fillM.opacity = (1 - Math.min(1, v)) * .14;
      if (!reduced) gh.edges.material.dashSize = .08 + Math.sin(t * 3 + gh.g.position.x) * .02;
    });
    objs.orbs.forEach(o => { o.g.visible = !o.taken; if (!o.taken && !reduced) { o.g.position.y += Math.sin(t * 2.4) * .002; o.ring.rotation.x = t * 1.3; o.ring.rotation.y = t * .9; o.core.material.emissiveIntensity = 2.6 + Math.sin(t * 4) * .5; } });
    if (objs.exit) { objs.exit.light.intensity = 2 + (reduced ? 0 : Math.sin(t * 2) * .35); objs.exit.coneMat.opacity = .13 + (reduced ? 0 : Math.sin(t * 1.7) * .03); }
    // pendulum lamps: nudged by anyone walking beneath them
    pendulums.forEach(p => {
      for (const a of actors) if (a.moving && Math.abs(a.x - p.x) < .7 && a.y < p.y && p.y - a.y < 2.2) p.w += (a.dx || 0) * 2.2 * dt * 10;
      p.w += (-9.8 / p.len * Math.sin(p.a) - p.w * .6) * dt; p.a += p.w * dt; p.pivot.rotation.z = p.a;
    });
    if (bunting && !reduced) bunting.update(dt, t);
    lights.forEach(l => { if (l.flicker && !reduced) l.light.intensity = l.base * (0.92 + Math.sin(t * 13 + l.seed) * .04 + Math.sin(t * 31 + l.seed) * .03); });
  }

  return { group, objs, emitters, update, tx, ty, indoor };
}

// ------------------------------------------------------------------ props
function placeProps(decor, L, theme, r, busy, isWall, tx, ty, lights, pendulums) {
  const W = L.w, H = L.h;
  const spots = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (isWall(x, y) || L.tiles[y * W + x] === 2 || busy.has(x + ',' + y)) continue;
    if (L.tiles[(y + 1) * W + x] === 1) spots.push({ x, y });
  }
  const kinds = {
    bedroom: ['bed', 'lamp', 'books', 'clock', 'plant', 'window', 'frame'],
    hall: ['coats', 'frame', 'plant', 'window', 'lamp', 'books'],
    kitchen: ['table', 'stool', 'fridge', 'window', 'plant', 'stove'],
    garden: ['flowers', 'gnome', 'can', 'flowers', 'bush'],
    street: ['postbox', 'bench', 'lamppost', 'bin', 'planter'],
    station: ['bench', 'lamppost', 'suitcase', 'sign', 'bench'],
    study: ['boxes', 'books', 'lamp', 'frame', 'boxes', 'table', 'window'],
    attic: ['boxes', 'suitcase', 'lamp', 'boxes', 'plant'],
    cellar: ['boxes', 'bin', 'suitcase', 'boxes'],
  }[theme] || [];
  const used = {};
  const z = -.38;
  for (const s of spots) {
    if (r() > .4) continue;
    const k = kinds[Math.floor(r() * kinds.length)];
    const cap = ['bed', 'clock', 'sign', 'fridge', 'stove', 'table'].includes(k) ? 1 : 2;
    if ((used[k] || 0) >= cap) continue;
    used[k] = (used[k] || 0) + 1;
    const g = new THREE.Group(); g.position.set(tx(s.x), ty(s.y), z); decor.add(g);
    PROPS[k] && PROPS[k](g, r, lights);
  }
  // hanging lamps under interior ceilings, which swing when someone passes
  if (THEMES_INDOOR.has(theme)) {
    const cands = [];
    for (let y = 1; y < H - 1; y++) for (let x = 2; x < W - 2; x++) if (!isWall(x, y) && isWall(x, y - 1) && L.tiles[(y - 1) * W + x] === 1 && !busy.has(x + ',' + y)) cands.push({ x, y });
    for (let i = 0; i < Math.min(2, cands.length); i++) {
      const c = cands.splice(Math.floor(r() * cands.length), 1)[0];
      const pivot = new THREE.Group(); pivot.position.set(tx(c.x), ty(c.y) + 1, -.05); decor.add(pivot);
      const len = .38;
      cyl(.008, .008, len, solid('#222', { roughness: .6 }), 0, -len / 2, 0, pivot, 6);
      const shade = cyl(.06, .16, .12, solid('#2f5d50', { roughness: .4, metalness: .4 }), 0, -len - .04, 0, pivot);
      const bulb = ball(.05, new THREE.MeshStandardMaterial({ color: '#fff4d0', emissive: '#ffd27a', emissiveIntensity: 3 }), 0, -len - .1, 0, pivot); bulb.castShadow = false;
      const light = new THREE.PointLight('#ffcf8a', .9, 3.5, 1.8); light.position.y = -len - .15; pivot.add(light);
      lights.push({ light, base: .9, flicker: true, seed: r() * 10 });
      pendulums.push({ pivot, x: tx(c.x), y: ty(c.y) + 1, len, a: (r() - .5) * .1, w: 0 });
    }
  }
}
const THEMES_INDOOR = new Set(['bedroom', 'hall', 'kitchen', 'study', 'attic', 'cellar']);

const PROPS = {
  bed(g) {
    const wood = pbr('darkwood', { color: '#a07a58' });
    rbox(.94, .22, .5, .03, wood, 0, .14, 0, g);
    rbox(.88, .12, .46, .05, solid('#f1ece2', { roughness: .9 }), 0, .3, 0, g);
    rbox(.6, .1, .48, .05, pbr('knit', { color: '#d36d3f' }), .13, .37, .01, g);
    rbox(.24, .1, .34, .05, solid('#ffffff', { roughness: .95 }), -.32, .38, 0, g);
    box(.06, .5, .48, wood, -.47, .3, 0, g);
  },
  lamp(g, r, lights) {
    cyl(.09, .11, .04, pbr('brass', { metalness: .9 }), 0, .02, 0, g);
    cyl(.012, .012, .5, pbr('brass', { metalness: .9 }), 0, .27, 0, g, 8);
    const shade = cyl(.08, .15, .16, new THREE.MeshStandardMaterial({ color: '#f4dfae', emissive: '#ffc970', emissiveIntensity: 1.4, roughness: .8 }), 0, .56, 0, g);
    shade.castShadow = false;
    const l = new THREE.PointLight('#ffc77a', .8, 2.6, 1.8); l.position.set(0, .5, .15); g.add(l); lights.push({ light: l, base: .8, flicker: true, seed: r() * 9 });
  },
  books(g, r) {
    const cols = ['#8d4a3a', '#3f6a86', '#c9a14a', '#5f8a4a', '#6b4f8a'];
    for (let i = 0; i < 5; i++) { const h = .2 + r() * .1; const b = rbox(.06, h, .17, .01, solid(cols[i], { roughness: .7 }), -.15 + i * .07, h / 2, 0, g); b.rotation.z = i === 4 ? -.25 : 0; }
  },
  clock(g) {
    const body = cyl(.12, .12, .07, solid('#c4432e', { roughness: .3, metalness: .3 }), 0, .14, 0, g, 28); body.rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(.1, 32), new THREE.MeshStandardMaterial({ map: clockFaceTexture('7:42'), roughness: .3 })); face.position.set(0, .14, .036); g.add(face);
    [-1, 1].forEach(s => ball(.04, solid('#d6a43e', { metalness: .9, roughness: .25 }), s * .08, .26, 0, g));
    [-1, 1].forEach(s => cyl(.012, .012, .06, solid('#333'), s * .07, .03, 0, g, 6));
  },
  plant(g, r) {
    cyl(.1, .07, .16, solid('#b8643e', { roughness: .8 }), 0, .08, 0, g);
    const leaf = solid('#4f8a3c', { roughness: .55 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const l = ball(.06, leaf, Math.cos(a) * .07, .26 + r() * .1, Math.sin(a) * .05, g); l.scale.set(.6, 1.7, .4); l.rotation.z = Math.cos(a) * .6; }
  },
  window(g) {
    const fr = pbr('paintwood', { color: '#f5efe3' });
    const y = .58;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(.72, .5), new THREE.MeshStandardMaterial({ color: '#ffe8c0', emissive: '#ffcf8a', emissiveIntensity: 1.4 }));
    glass.position.set(0, y, -.2); g.add(glass);
    box(.8, .05, .06, fr, 0, y + .27, -.19, g); box(.8, .05, .06, fr, 0, y - .27, -.19, g); box(.05, .56, .06, fr, -.39, y, -.19, g); box(.05, .56, .06, fr, .39, y, -.19, g);
    box(.03, .5, .04, fr, 0, y, -.18, g); box(.72, .03, .04, fr, 0, y, -.18, g);
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(.75, 1.4), new THREE.MeshBasicMaterial({ color: '#ffe2a8', transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    shaft.position.set(.25, y - .5, .1); shaft.rotation.set(-1, 0, -.5); g.add(shaft);
  },
  frame(g, r) {
    const f = rbox(.36, .28, .04, .01, pbr('brass', { metalness: .8 }), 0, .7, -.18, g);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(.29, .21), solid(['#6f9cc0', '#c98f5a', '#7fa66a'][Math.floor(r() * 3)], { roughness: .9 })); art.position.set(0, .7, -.155); g.add(art);
  },
  coats(g) {
    const wood = pbr('darkwood'); cyl(.02, .02, .9, wood, 0, .45, 0, g, 8); cyl(.12, .14, .04, wood, 0, .02, 0, g);
    [['#3f6a86', -.12], ['#c9a14a', .12]].forEach(([c, x]) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .3, 6, 10), pbr('weave', { color: c })); m.position.set(x, .55, .05); m.castShadow = true; g.add(m); });
  },
  table(g) {
    const wood = pbr('wood', { color: '#c79a6b' });
    rbox(.9, .05, .5, .02, wood, 0, .52, 0, g);
    [[-.4, -.2], [.4, -.2], [-.4, .2], [.4, .2]].forEach(([x, z]) => box(.05, .5, .05, wood, x, .25, z, g));
    // the unfinished jigsaw on the kitchen table
    const jig = new THREE.Mesh(new THREE.PlaneGeometry(.6, .4), new THREE.MeshStandardMaterial({ map: jigsawTexture(), roughness: .7 })); jig.rotation.x = -Math.PI / 2; jig.position.set(0, .552, 0); g.add(jig);
  },
  stool(g) { const w = pbr('wood'); cyl(.14, .14, .04, w, 0, .4, 0, g); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const l = cyl(.015, .015, .4, w, a * .08, .2, b * .08, g, 6); l.rotation.set(b * .1, 0, -a * .1); }); },
  fridge(g) { rbox(.6, .95, .5, .08, solid('#e9e4d6', { roughness: .25 }), 0, .48, -.05, g); box(.03, .25, .03, solid('#999', { metalness: .9, roughness: .3 }), .24, .6, .21, g); },
  stove(g) { rbox(.6, .5, .5, .04, solid('#e6dccb', { roughness: .3 }), 0, .25, -.05, g); [-.14, .14].forEach(x => cyl(.09, .09, .02, solid('#222', { roughness: .5 }), x, .51, -.05, g)); const k = cyl(.12, .14, .16, solid('#c4432e', { roughness: .25, metalness: .3 }), -.14, .6, -.05, g); },
  flowers(g, r) {
    for (let i = 0; i < 6; i++) {
      const x = -.3 + i * .12, h = .25 + r() * .15;
      cyl(.008, .008, h, solid('#4f7d32'), x, h / 2, 0, g, 5);
      const c = ['#f2b33d', '#e2553f', '#f6ecd0', '#c76fb0'][i % 4];
      for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2; ball(.03, solid(c, { roughness: .6 }), x + Math.cos(a) * .035, h + Math.sin(a) * .035, .01, g); }
      ball(.02, solid('#7a4a1a'), x, h, .03, g);
    }
  },
  gnome(g) { cyl(.1, .13, .22, solid('#3f6a86', { roughness: .5 }), 0, .11, 0, g); ball(.08, solid('#f0c9a0'), 0, .28, 0, g); const hat = new THREE.Mesh(new THREE.ConeGeometry(.1, .25, 16), solid('#c4432e', { roughness: .4 })); hat.position.set(0, .45, 0); hat.castShadow = true; g.add(hat); ball(.07, solid('#f4f1ea', { roughness: .9 }), 0, .22, .06, g); },
  can(g) { cyl(.1, .12, .2, solid('#5f8fa0', { metalness: .6, roughness: .35 }), 0, .1, 0, g); const s = cyl(.02, .025, .25, solid('#5f8fa0', { metalness: .6, roughness: .35 }), .16, .2, 0, g, 8); s.rotation.z = -1; },
  bush(g, r) { const m = solid('#4e7f38', { roughness: .8 }); for (let i = 0; i < 6; i++) ball(.18 + r() * .08, m, (r() - .5) * .6, .2 + r() * .15, (r() - .5) * .2, g); },
  postbox(g) { cyl(.17, .17, .7, solid('#c4352a', { roughness: .3, metalness: .2 }), 0, .35, 0, g, 24); const top = new THREE.Mesh(new THREE.SphereGeometry(.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), solid('#c4352a', { roughness: .3, metalness: .2 })); top.position.y = .7; g.add(top); box(.18, .03, .02, solid('#222'), 0, .52, .17, g); },
  bench(g) {
    const wood = pbr('wood', { color: '#a87a52' }), iron = solid('#2e2e30', { metalness: .7, roughness: .4 });
    for (let i = 0; i < 3; i++) box(.9, .04, .09, wood, 0, .32, -.1 + i * .1, g);
    for (let i = 0; i < 2; i++) box(.9, .08, .03, wood, 0, .5 + i * .12, -.17, g);
    [-.38, .38].forEach(x => { box(.04, .32, .04, iron, x, .16, .08, g); box(.04, .6, .04, iron, x, .3, -.17, g); });
  },
  lamppost(g, r, lights) {
    const iron = solid('#26282b', { metalness: .7, roughness: .45 });
    cyl(.05, .07, 1.7, iron, 0, .85, 0, g, 12);
    rbox(.2, .26, .2, .03, new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf7a', emissiveIntensity: 2.2 }), 0, 1.82, 0, g);
    const capm = new THREE.Mesh(new THREE.ConeGeometry(.17, .12, 4), iron); capm.position.y = 2; capm.rotation.y = Math.PI / 4; g.add(capm);
    const l = new THREE.PointLight('#ffcf80', 1, 3.5, 1.8); l.position.set(0, 1.8, .3); g.add(l); lights.push({ light: l, base: 1, flicker: true, seed: r() * 9 });
  },
  bin(g) { cyl(.17, .15, .5, solid('#5c6b5a', { metalness: .4, roughness: .5 }), 0, .25, 0, g, 18); cyl(.19, .19, .04, solid('#4b574a', { metalness: .4 }), 0, .52, 0, g, 18); },
  planter(g, r) { rbox(.7, .3, .3, .03, pbr('wood', { color: '#8a6a4a' }), 0, .15, 0, g); PROPS.flowers(g, r); },
  boxes(g, r) {
    const cb = pbr('cardboard');
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) { const sz = .32 + r() * .14; const b = rbox(sz, sz * .8, sz, .02, cb, (r() - .5) * .3, sz * .4 + i * sz * .78, 0, g); b.rotation.y = (r() - .5) * .5; }
  },
  suitcase(g) { rbox(.5, .36, .18, .04, solid('#8a4f32', { roughness: .45 }), 0, .18, 0, g); box(.14, .03, .03, solid('#2b2b2b'), 0, .4, 0, g); [-.15, .15].forEach(x => box(.04, .37, .19, solid('#c9a14a', { metalness: .8, roughness: .3 }), x, .18, 0, g)); },
  sign(g) {
    const iron = solid('#26282b', { metalness: .7, roughness: .45 });
    [-.4, .4].forEach(x => cyl(.025, .025, 1.1, iron, x, .55, 0, g, 8));
    const t = canvasTexture(512, 128, (c, w, h) => { c.fillStyle = '#1f3a52'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f2e6c8'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#f2e6c8'; c.font = '700 64px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LARKHOLLOW', w / 2, h / 2 + 4); });
    const s = rbox(1, .26, .05, .02, new THREE.MeshStandardMaterial({ map: t, roughness: .5 }), 0, 1.0, 0, g);
  },
};

function jigsawTexture() {
  return canvasTexture(512, 340, (g, w, h) => {
    g.fillStyle = '#7a9a5a'; g.fillRect(0, 0, w, h);
    const cols = ['#c9a37a', '#8fb0c8', '#d9c09a', '#7a8f5a', '#b88a6a'];
    for (let i = 0; i < 120; i++) { g.fillStyle = cols[i % 5]; g.fillRect((i * 53) % w, (i * 37) % h, 40, 30); }
    g.strokeStyle = 'rgba(40,30,20,.35)'; g.lineWidth = 2;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#3b2c20'; g.fillRect(320, 128, 32, 32); // the missing piece
  });
}

// ------------------------------------------------------------------ house shell, street, rope physics
function buildHouseShell(g, W, H, r) {
  const roofH = Math.min(W * .3, 3);
  const shape = new THREE.Shape(); shape.moveTo(-.45, 0); shape.lineTo(W / 2, roofH); shape.lineTo(W + .45, 0); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .5, uv.getY(i) * .5);
  const roof = new THREE.Mesh(geo, pbr('roof')); roof.position.set(0, H, -1.1); roof.castShadow = true; roof.receiveShadow = true; g.add(roof);
  texturedBox(.55, 1.2, .55, pbr('brick'), W * .72 + .3, H + roofH * .75 + .3, 0, g);
  box(.65, .1, .65, pbr('stone'), W * .72 + .3, H + roofH * .75 + .92, 0, g);
  const win = new THREE.Mesh(new THREE.CircleGeometry(Math.min(.38, roofH * .18), 32), new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffc970', emissiveIntensity: 1.3 }));
  win.position.set(W / 2, H + roofH * .4, 1.11); g.add(win);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(.38, roofH * .18), .05, 10, 32), pbr('darkwood')); ring.position.copy(win.position); g.add(ring);
  // garden in front of and around the house
  const hedge = solid('#4e7f38', { roughness: .85 });
  for (let i = 0; i < 10; i++) { const x = i < 5 ? -1.6 - i * .9 : W + 1.4 + (i - 5) * .9; ball(.5 + r() * .3, hedge, x, 1.2, -1 + r() * 1.5, g); }
}

function buildStreetscape(g, W, H, theme, r) {
  const mats = theme === 'station' ? [pbr('stationbrick'), pbr('plaster', { color: '#cbb8a2' })] : theme === 'garden' ? [pbr('plaster', { color: '#e6d6c0' }), pbr('plasterwarm')] : [pbr('plaster', { color: '#e6d1b8' }), pbr('plasterwarm'), pbr('brick'), pbr('plaster', { color: '#d9c9e0' })];
  let x = -6;
  const zb = theme === 'garden' ? -3.2 : -2.2;
  while (x < W + 6) {
    const w = 2.4 + r() * 1.6, h = 2.5 + r() * (theme === 'garden' ? 1 : 2.5);
    const body = texturedBox(w - .15, h, 2, mats[Math.floor(r() * mats.length)], x + w / 2, 1 + h / 2, zb - 1, g);
    const shape = new THREE.Shape(); shape.moveTo(-w / 2 - .1, 0); shape.lineTo(0, .9 + r() * .5); shape.lineTo(w / 2 + .1, 0); shape.closePath();
    const rg = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
    const uv = rg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .5, uv.getY(i) * .5);
    const roof = new THREE.Mesh(rg, pbr('roof')); roof.position.set(x + w / 2, 1 + h, zb - 2.1); roof.castShadow = true; g.add(roof);
    // windows: warm-lit or dark, with sills
    for (let wy = 1.9; wy < h; wy += 1.1) for (let wx = x + .5; wx < x + w - .6; wx += .9) {
      const lit = r() < .45;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(.42, .55), new THREE.MeshStandardMaterial({ color: lit ? '#ffe7b0' : '#3b4a5a', emissive: lit ? '#ffbf66' : '#000', emissiveIntensity: lit ? 1.1 : 0, roughness: .2, metalness: lit ? 0 : .3 }));
      pane.position.set(wx + .2, wy, zb + .01); g.add(pane);
      box(.5, .05, .1, pbr('stone', { color: '#d8d0c4' }), wx + .2, wy - .3, zb + .05, g, false);
    }
    rbox(.5, .9, .08, .03, pbr('paintwood', { color: ['#ffffff', '#f3c6b0', '#c9e0d0'][Math.floor(r() * 3)] }), x + w / 2, 1.45, zb + .02, g);
    x += w;
  }
  if (theme === 'station') {
    const iron = solid('#2b3a44', { metalness: .6, roughness: .45 });
    for (let px = 1; px < W; px += 4) cyl(.07, .07, H + .5, iron, px, (H + .5) / 2 + .5, -1.1, g, 12);
    const canopy = texturedBox(W + 2, .12, 2, pbr('roof', { color: '#8aa0b0' }), W / 2, H + .9, -.5, g);
    canopy.rotation.x = .12;
  }
  // trees in the middle distance, which sway
  const leaf = [solid('#5a8a3a', { roughness: .8 }), solid('#6f9a42', { roughness: .8 }), solid('#4a7a36', { roughness: .8 })];
  for (let i = 0; i < 6; i++) {
    const t = new THREE.Group(); t.position.set(-4 + r() * (W + 8), 1, -6 - r() * 4); g.add(t);
    cyl(.12, .18, 2, pbr('darkwood', { color: '#6a4a30' }), 0, 1, 0, t, 10);
    for (let k = 0; k < 5; k++) ball(.7 + r() * .4, leaf[k % 3], (r() - .5) * 1.2, 2.2 + r() * .9, (r() - .5) * .8, t);
    t.userData.sway = r() * 6;
  }
}

/** A string of bunting across the top of the street: a verlet rope with hanging flags, moved by wind. */
function makeBunting(g, x0, x1, y, z, r) {
  const n = 18, pts = [], prev = [], flags = [];
  const cols = ['#d9553a', '#f2b33d', '#2f7fc4', '#5ea83f', '#f6ecd0'];
  for (let i = 0; i < n; i++) { const t = i / (n - 1); const p = new THREE.Vector3(x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * .25, z); pts.push(p); prev.push(p.clone()); }
  const seg = (x1 - x0) / (n - 1) * 1.02;
  const ropeGeo = new THREE.BufferGeometry().setFromPoints(pts);
  const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: '#3b2c20' })); g.add(rope);
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.12, 0, 0, .12, 0, 0, 0, -.26, 0], 3)); tri.computeVertexNormals();
  for (let i = 1; i < n - 1; i++) { const f = new THREE.Mesh(tri, new THREE.MeshStandardMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide, roughness: .8 })); f.castShadow = true; g.add(f); flags.push(f); }
  let t0 = r() * 10;
  return {
    update(dt, t) {
      dt = Math.min(dt, .033);
      const wind = (Math.sin(t * .7 + t0) * .5 + .5) * .6;
      for (let i = 1; i < n - 1; i++) {
        const p = pts[i], q = prev[i];
        const vx = (p.x - q.x) * .97, vy = (p.y - q.y) * .97, vz = (p.z - q.z) * .97;
        q.copy(p); p.x += vx; p.y += vy - 9.8 * dt * dt; p.z += vz + wind * .002 * Math.sin(t * 3 + i);
      }
      for (let it = 0; it < 6; it++) for (let i = 1; i < n; i++) {
        const a = pts[i - 1], b = pts[i], d = b.clone().sub(a), l = d.length(), c = d.multiplyScalar((l - seg) / l * .5);
        if (i - 1 > 0) a.add(c); if (i < n - 1) b.sub(c);
      }
      ropeGeo.setFromPoints(pts);
      flags.forEach((f, k) => { const p = pts[k + 1]; f.position.copy(p); f.rotation.x = Math.sin(t * 4 + k) * .35 * wind; });
    },
  };
}

// ------------------------------------------------------------------ sky, ground, far town, clouds
export function buildEnvironment(scene, W, H, theme, seed, clockTime = '7:42') {
  const r = rngFrom(seed);
  const env = new THREE.Group(); scene.add(env);
  const warm = theme === 'station' ? ['#9bb4cf', '#f2c9a2', '#e8a57c'] : ['#8fb6dc', '#f6d5a8', '#f0b083'];
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(warm[0]) }, mid: { value: new THREE.Color(warm[1]) }, bot: { value: new THREE.Color(warm[2]) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, mid, bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(bot, mid, smoothstep(-0.1, 0.08, h)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat); sky.position.set(W / 2, 0, 0); env.add(sky);
  // frozen sun with a halo
  const sunTex = canvasTexture(256, 256, (g, w) => { const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(.25, 'rgba(255,236,180,1)'); gr.addColorStop(.32, 'rgba(255,214,150,.55)'); gr.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, depthWrite: false, fog: false, transparent: true, color: new THREE.Color(1.6, 1.4, 1.1) }));
  sun.position.set(W * .5 + 40, 30, -160); sun.scale.set(70, 70, 1); env.add(sun);
  // ground
  const gm = theme === 'street' || theme === 'station' ? pbr('cobble') : pbr('grass');
  const gg = new THREE.PlaneGeometry(400, 200); const uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 200, uv.getY(i) * 100);
  const ground = new THREE.Mesh(gg, gm); ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, .985, -98); ground.receiveShadow = true; env.add(ground);
  const front = texturedBox(400, 6, 6, pbr('soil'), W / 2, -2.02, 3.6, env); front.castShadow = false;
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(400, 6), pbr('grass', { repeat: 1 })); const lu = lawn.geometry.attributes.uv; for (let i = 0; i < lu.count; i++) lu.setXY(i, lu.getX(i) * 200, lu.getY(i) * 3);
  lawn.rotation.x = -Math.PI / 2; lawn.position.set(W / 2, .975, 3.6); lawn.receiveShadow = true; env.add(lawn);
  // far town: rows of houses fading into the haze, and the clock tower
  const houseMats = [solid('#c9a991', { roughness: .9 }), solid('#b8957f', { roughness: .9 }), solid('#d4bba0', { roughness: .9 }), solid('#a98b7a', { roughness: .9 })];
  const roofMat = solid('#8a4a3a', { roughness: .8 });
  const winMat = new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffb850', emissiveIntensity: 1.5 });
  for (let row = 0; row < 2; row++) {
    let x = -40;
    while (x < W + 40) {
      const w = 3 + r() * 4, h = 3 + r() * 5, z = -24 - row * 14 - r() * 4;
      box(w, h, 3, houseMats[Math.floor(r() * 4)], x + w / 2, 1 + h / 2, z, env, false).receiveShadow = false;
      const sh = new THREE.Shape(); sh.moveTo(-w / 2 - .2, 0); sh.lineTo(0, 1.2 + r()); sh.lineTo(w / 2 + .2, 0); sh.closePath();
      const rm = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 3.2, bevelEnabled: false }), roofMat); rm.position.set(x + w / 2, 1 + h, z - 1.6); env.add(rm);
      if (r() < .6) { const wm = new THREE.Mesh(new THREE.PlaneGeometry(.5, .7), winMat); wm.position.set(x + w / 2 + (r() - .5) * w * .5, 1 + h * .6, z + 1.51); env.add(wm); }
      x += w + .4;
    }
  }
  const tower = new THREE.Group(); tower.position.set(W * .3, 1, -20); env.add(tower);
  texturedBox(3, 13, 3, pbr('stationbrick'), 0, 6.5, 0, tower);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4, 4), pbr('roof', { color: '#8aa0b0' })); spire.position.y = 15; spire.rotation.y = Math.PI / 4; tower.add(spire);
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.1, 40), new THREE.MeshStandardMaterial({ map: clockFaceTexture(clockTime), roughness: .4, emissive: '#fff3d8', emissiveIntensity: .25 })); face.position.set(0, 10.5, 1.52); tower.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.12, .09, 10, 40), solid('#c9a14a', { metalness: .9, roughness: .3 })); rim.position.copy(face.position); tower.add(rim);
  // puffy clouds that drift
  const clouds = [];
  const cm = new THREE.MeshStandardMaterial({ color: '#fff8ee', roughness: 1, emissive: '#ffd9b0', emissiveIntensity: .25 });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group(); c.position.set(-30 + r() * (W + 60), 14 + r() * 10, -55 - r() * 30); env.add(c);
    for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(1.6 + r() * 1.4, seg(16), seg(12)), cm); b.position.set((k - 2.5) * 1.6, Math.sin(k / 5 * Math.PI) * 1.2, (r() - .5)); b.scale.y = .75; c.add(b); }
    clouds.push({ g: c, v: .15 + r() * .25 });
  }
  // grass tufts in front of the scene, which sway and bend away from people
  const tufts = theme === 'street' || theme === 'station' ? null : makeTufts(env, W, r);
  const trees = [];
  scene.traverse(o => { if (o.userData && o.userData.sway != null) trees.push(o); });
  return {
    env,
    update(dt, t, actors, reduced) {
      if (reduced) return;
      clouds.forEach(c => { c.g.position.x += c.v * dt; if (c.g.position.x > W + 40) c.g.position.x = -40; });
      trees.forEach(tr => { tr.rotation.z = Math.sin(t * .8 + tr.userData.sway) * .025; });
      tufts && tufts.update(t, actors);
    },
  };
}

function bladeGeometry() {
  // a curved, tapering blade of grass, a few segments tall, bent forward so it catches the light
  const segs = Math.max(2, seg(3)), w = .028, h = .3, pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, half = w * (1 - t * .92) / 2, bend = t * t * .08;
    pos.push(-half, t * h, bend, half, t * h, bend); uv.push(0, t, 1, t);
  }
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeTufts(env, W, r) {
  const blade = bladeGeometry();
  const count = detail().grass || 520;
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .65, side: THREE.DoubleSide });
  // darker at the root, lit at the tip
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = uv.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.45, 1.15, vH);');
  };
  const mesh = new THREE.InstancedMesh(blade, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const data = [];
  for (let i = 0; i < count; i++) {
    // blades grow in little clumps along the lawn in front of the diorama
    const x = -4 + r() * (W + 8), z = .72 + Math.pow(r(), 1.4) * 2.6, s = .55 + r() * .9;
    data.push({ x, z, s, ph: r() * 6, lean: (r() - .5) * .35, yaw: (r() - .5) * 2.4 });
    mesh.setColorAt(i, new THREE.Color().setHSL(.2 + r() * .09, .42 + r() * .15, .3 + r() * .14));
  }
  // the blades move every frame, so the bounds computed from their first pose would wrongly cull them
  mesh.frustumCulled = false;
  mesh.castShadow = false; mesh.receiveShadow = true; env.add(mesh);
  // a few wildflowers among the grass
  const nf = Math.round(count * .03), fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.032, 1), solid('#ffffff', { roughness: .5 }), nf);
  const fcols = ['#f4f0e6', '#f2c94c', '#e98fa3', '#b79be8'];
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < nf; i++) {
    const x = -4 + r() * (W + 8), z = 1 + r() * 2.2, s = .7 + r() * .6;
    m4.makeScale(s, s * .6, s).setPosition(x, .98 + .2 * s, z); fl.setMatrixAt(i, m4); fl.setColorAt(i, new THREE.Color(fcols[Math.floor(r() * 4)]));
  }
  if (nf) env.add(fl);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const api = {
    update(t, actors) {
      for (let i = 0; i < count; i++) {
        const d = data[i];
        let bend = Math.sin(t * 1.6 + d.ph + d.x * .4) * .14 + d.lean;
        for (const a of actors) { const dx = d.x - a.x; if (a.y < 1.6 && Math.abs(dx) < .7 && d.z < 1.6) bend += Math.sign(dx) * (.7 - Math.abs(dx)) * 1.3; }
        e.set(0, d.yaw, -bend); q.setFromEuler(e); p.set(d.x, .98, d.z); sc.set(d.s, d.s, d.s);
        m.compose(p, q, sc); mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
  // pose every blade now: with reduced motion the per-frame update never runs
  api.update(0, []);
  return api;
}
