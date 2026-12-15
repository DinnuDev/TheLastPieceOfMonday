// Hand-drawn storybook art, produced in code: wobbly ink lines, flat painted fills, hatching, paper grain.
// Every random choice here uses a seeded generator, so a room looks the same every time it is drawn.
export const TS = 48;              // world units per tile
export const INK = '#2a2119';
export const PAPER = '#f4ead3';
export const CHANNEL = {
  a: { color: '#c4513a', glyph: 'circle', name: 'circle' },
  b: { color: '#2f73a8', glyph: 'triangle', name: 'triangle' },
  c: { color: '#5d8f3e', glyph: 'square', name: 'square' },
};

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------- Ink primitives ----------
export function wline(ctx, x1, y1, x2, y2, r, amp = 1.1, join = false) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const segs = Math.max(2, Math.round(len / 18));
  if (join) ctx.lineTo(x1, y1); else ctx.moveTo(x1 + (r() - .5) * amp, y1 + (r() - .5) * amp);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs, o = i === segs ? (r() - .5) * amp : (r() - .5) * amp * 2;
    ctx.lineTo(x1 + dx * t + nx * o, y1 + dy * t + ny * o);
  }
}
export function wrect(ctx, x, y, w, h, r, amp) {
  ctx.moveTo(x, y); wline(ctx, x, y, x + w, y, r, amp, true); wline(ctx, x + w, y, x + w, y + h, r, amp, true);
  wline(ctx, x + w, y + h, x, y + h, r, amp, true); wline(ctx, x, y + h, x, y, r, amp, true); ctx.closePath();
}
export function wcircle(ctx, cx, cy, rad, r, amp = 1) {
  const n = Math.max(10, Math.round(rad * 0.9));
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, rr = rad + (i === n ? 0 : (r() - .5) * amp);
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
}
function ink(ctx, w = 2.2, color = INK) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
function fillStroke(ctx, fill, w = 2.2, color = INK) { if (fill) { ctx.fillStyle = fill; ctx.fill(); } ink(ctx, w, color); ctx.stroke(); }

export function glyph(ctx, kind, x, y, s, color, inv = false) {
  ctx.beginPath();
  if (kind === 'circle') ctx.arc(x, y, s, 0, Math.PI * 2);
  else if (kind === 'triangle') { ctx.moveTo(x, y - s * 1.1); ctx.lineTo(x + s * 1.05, y + s * .8); ctx.lineTo(x - s * 1.05, y + s * .8); ctx.closePath(); }
  else { ctx.rect(x - s * .9, y - s * .9, s * 1.8, s * 1.8); }
  ctx.fillStyle = color; ctx.fill(); ink(ctx, 1.5); ctx.stroke();
  if (inv) { ctx.beginPath(); ctx.moveTo(x - s * 1.3, y + s * 1.3); ctx.lineTo(x + s * 1.3, y - s * 1.3); ink(ctx, 2.2, PAPER); ctx.stroke(); ink(ctx, 1.2); ctx.stroke(); }
}

// ---------- Paper grain ----------
let paperCanvas = null;
export function paperTexture() {
  if (paperCanvas) return paperCanvas;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), r = rng(7), img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (r() - .5) * 60;
    img.data[i] = v; img.data[i + 1] = v * .97; img.data[i + 2] = v * .9; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.globalAlpha = .18; g.strokeStyle = '#5a4630';
  for (let i = 0; i < 70; i++) { g.lineWidth = r() * .8 + .2; g.beginPath(); const x = r() * 256, y = r() * 256, a = r() * 6.28, l = 4 + r() * 14; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + .5) * l / 2, y + Math.sin(a + .5) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  paperCanvas = c;
  return c;
}

// ---------- Themes ----------
export const THEMES = {
  bedroom: { indoor: true, room: '#5f7d95', pattern: 'stars', wall: '#8b6d55', hatch: '#6a523f', surface: '#b5875a', floor: 'planks', roof: '#7a4636', sky: ['#f6dcae', '#f1c793', '#e9ad7f'] },
  hall: { indoor: true, room: '#a07d5c', pattern: 'stripes', wall: '#7e624c', hatch: '#5f4938', surface: '#a8794d', floor: 'planks', roof: '#7a4636', sky: ['#f6dcae', '#f1c793', '#e9ad7f'] },
  kitchen: { indoor: true, room: '#c7c08f', pattern: 'tiles', wall: '#7c6a57', hatch: '#5e5041', surface: '#d9ccb0', floor: 'lino', roof: '#7a4636', sky: ['#f6dcae', '#f1c793', '#e9ad7f'] },
  study: { indoor: true, room: '#8fa58a', pattern: 'stripes', wall: '#7e6a55', hatch: '#5f4938', surface: '#8a5f3e', floor: 'planks', roof: '#7a4636', sky: ['#f6dcae', '#f1c793', '#e9ad7f'] },
  attic: { indoor: true, room: '#a8835e', pattern: 'stripes', wall: '#8a6a4a', hatch: '#5f4938', surface: '#b5875a', floor: 'planks', roof: '#7a4636', sky: ['#f6dcae', '#f1c793', '#e9ad7f'] },
  cellar: { indoor: true, room: '#7d7066', pattern: 'tiles', wall: '#6a625a', hatch: '#4a443e', surface: '#8a8278', floor: 'cobbles', roof: '#7a4636', sky: ['#f6dcae', '#f1c793', '#e9ad7f'] },
  garden: { indoor: false, wall: '#7a5c40', hatch: '#5a4330', masonry: false, surface: '#7d9a48', floor: 'grass', sky: ['#f7dfb3', '#f3cc98', '#ecb685'] },
  street: { indoor: false, wall: '#9a8068', hatch: '#6f5a48', masonry: true, surface: '#a1998e', floor: 'cobbles', sky: ['#f6dcae', '#efc293', '#e3a47e'] },
  station: { indoor: false, wall: '#8a6e5a', hatch: '#634d3e', masonry: true, surface: '#8e7f6c', floor: 'boards', sky: ['#e8d3b5', '#dcb894', '#c99a7f'] },
};

// ---------- Background: frozen morning over Larkhollow ----------
export function drawBackdrop(ctx, W, H, theme, seed, clockTime = '7:42', horizon = 0.62) {
  const th = THEMES[theme] || THEMES.street;
  const r = rng(seed);
  const bands = th.sky;
  const bh = H * horizon / bands.length;
  // Flat painted bands, each with a wavy brush edge, laid top to bottom.
  bands.forEach((c, i) => {
    ctx.fillStyle = c; ctx.beginPath();
    const y0 = i * bh;
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 40; x += 40) ctx.lineTo(x, i ? y0 + Math.sin(x * .013 + i) * 5 : 0);
    ctx.lineTo(W + 40, H); ctx.closePath(); ctx.fill();
  });
  // Frozen sun: halfway up, never moving.
  const sx = W * .72, sy = H * horizon * .52, sr = Math.min(W, H) * .07;
  ctx.globalAlpha = .35; ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(sx, sy, sr * 1.8, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1;
  ctx.beginPath(); wcircle(ctx, sx, sy, sr, r, 1.5); fillStroke(ctx, '#fbe7b0', 2, '#b9774d');
  // Clouds, drawn as ink-edged cut paper.
  for (let i = 0; i < 4; i++) {
    const cx = r() * W, cy = H * horizon * (.15 + r() * .45), cw = 60 + r() * 90;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) { const px = cx + (k - 1.5) * cw * .28, py = cy - Math.sin(k / 3 * Math.PI) * 14; ctx.moveTo(px + 22, py); ctx.arc(px, py, 18 + r() * 10, 0, Math.PI * 2); }
    ctx.fillStyle = '#fbf1dc'; ctx.fill();
  }
  // Two rows of rooftops, then the clock tower.
  const rows = [{ y: H * horizon - 10, c: '#b9a28f', hgt: 70 }, { y: H * horizon + 8, c: '#8f7c70', hgt: 95 }];
  rows.forEach((row, ri) => {
    let x = -20;
    ctx.fillStyle = row.c; ctx.beginPath(); ctx.moveTo(-20, H);
    while (x < W + 40) {
      const w = 40 + r() * 70, h = row.hgt * (.5 + r() * .6);
      ctx.lineTo(x, row.y - h * .55); ctx.lineTo(x + w / 2, row.y - h); ctx.lineTo(x + w, row.y - h * .55);
      if (r() < .45) { const cx = x + w * .7; ctx.lineTo(cx, row.y - h * .7); ctx.lineTo(cx, row.y - h * .95); ctx.lineTo(cx + 8, row.y - h * .95); ctx.lineTo(cx + 8, row.y - h * .62); }
      x += w;
    }
    ctx.lineTo(W + 40, H); ctx.closePath(); ctx.fill();
    if (ri === 0) {
      const tx = W * .28, ty = row.y, tw = 46;
      ctx.fillStyle = '#a48f7e'; ctx.fillRect(tx - tw / 2, ty - 190, tw, 200);
      ctx.beginPath(); ctx.moveTo(tx - tw / 2 - 6, ty - 190); ctx.lineTo(tx, ty - 240); ctx.lineTo(tx + tw / 2 + 6, ty - 190); ctx.fill();
      drawClockFace(ctx, tx, ty - 160, 17, clockTime, '#efe2c8', '#5b4a3c', r);
    }
  });
  // Windows on the near row, a few lit.
  ctx.fillStyle = '#e9c87f';
  for (let i = 0; i < 26; i++) { const x = r() * W, y = H * horizon + 8 - 20 - r() * 40; if (r() < .5) ctx.fillRect(x, y, 5, 7); }
}

export function drawClockFace(ctx, x, y, rad, time, face, handColor, r) {
  ctx.beginPath(); wcircle(ctx, x, y, rad, r || rng(3), .8); fillStroke(ctx, face, 1.8, handColor);
  const [hh, mm] = time.split(':').map(Number);
  const ma = (mm / 60) * Math.PI * 2 - Math.PI / 2, ha = ((hh % 12) / 12 + mm / 720) * Math.PI * 2 - Math.PI / 2;
  ink(ctx, 2, handColor); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ha) * rad * .5, y + Math.sin(ha) * rad * .5); ctx.stroke();
  ink(ctx, 1.4, handColor); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ma) * rad * .8, y + Math.sin(ma) * rad * .8); ctx.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * rad * .82, y + Math.sin(a) * rad * .82); ctx.lineTo(x + Math.cos(a) * rad * .92, y + Math.sin(a) * rad * .92); ink(ctx, 1, handColor); ctx.stroke(); }
}

// ---------- Static room layer ----------
export function drawRoom(ctx, L, def, quality) {
  const th = THEMES[def.theme] || THEMES.street;
  const r = rng(hashStr(def.id));
  const W = L.w * TS, H = L.h * TS;
  const isWall = (x, y) => x < 0 || y < 0 || x >= L.w || y >= L.h || L.tiles[y * L.w + x] === 1;
  const hidden = (x, y) => !th.indoor && y === 0; // open sky above outdoor rooms
  const busy = new Set();
  const mark = p => p && busy.add(p.x + ',' + p.y);
  [L.start, L.exit, L.fragment, ...L.plates, ...L.doors, ...L.levers, ...L.boxes, ...L.npcStarts].forEach(mark);

  // Interior wall finish
  if (th.indoor) {
    ctx.fillStyle = th.room; ctx.fillRect(TS, TS, W - 2 * TS, H - 2 * TS);
    ctx.save(); ctx.beginPath(); ctx.rect(TS, TS, W - 2 * TS, H - 2 * TS); ctx.clip();
    ctx.globalAlpha = .22; ctx.strokeStyle = INK; ctx.fillStyle = INK;
    if (th.pattern === 'stripes') { for (let x = TS; x < W; x += 14) { ctx.fillRect(x, TS, 5, H); } }
    else if (th.pattern === 'tiles') { ctx.lineWidth = 1; for (let x = TS; x < W; x += 20) { ctx.beginPath(); ctx.moveTo(x, TS); ctx.lineTo(x, H); ctx.stroke(); } for (let y = TS; y < H; y += 20) { ctx.beginPath(); ctx.moveTo(TS, y); ctx.lineTo(W, y); ctx.stroke(); } }
    else { for (let i = 0; i < L.w * L.h * 1.2; i++) { const x = TS + r() * (W - 2 * TS), y = TS + r() * (H - 2 * TS); star(ctx, x, y, 2 + r() * 2); } }
    ctx.globalAlpha = 1; ctx.restore();
    // a skirting shadow under ceilings
    ctx.fillStyle = 'rgba(30,20,10,.12)'; ctx.fillRect(TS, TS, W - 2 * TS, 8);
  } else {
    drawStreetscape(ctx, L, def, th, r, isWall);
  }

  drawDecor(ctx, L, def, th, r, isWall, busy);

  // Wall masses
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    if (!isWall(x, y) || hidden(x, y)) continue;
    ctx.fillStyle = th.wall; ctx.fillRect(x * TS - .5, y * TS - .5, TS + 1, TS + 1);
  }
  ctx.globalAlpha = .55; ink(ctx, 1.2, th.hatch);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    if (!isWall(x, y) || hidden(x, y)) continue;
    ctx.beginPath();
    if (th.masonry) {
      for (let k = 1; k < 4; k++) wline(ctx, x * TS, y * TS + k * 12, x * TS + TS, y * TS + k * 12, r, .5);
      for (let k = 0; k < 4; k++) { const bx = x * TS + ((k % 2) ? 12 : 30) + (r() - .5) * 3; wline(ctx, bx, y * TS + k * 12, bx, y * TS + k * 12 + 12, r, .4); }
    } else for (let k = 0; k < 3; k++) { const px = x * TS + 6 + r() * (TS - 16), py = y * TS + 10 + r() * (TS - 18); wline(ctx, px, py, px + 7, py - 5, r, .6); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Exposed surfaces and ink edges
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    if (!isWall(x, y) || hidden(x, y)) continue;
    const X = x * TS, Y = y * TS;
    const open = (dx, dy) => !isWall(x + dx, y + dy) || hidden(x + dx, y + dy);
    if (open(0, -1) && y > 0) drawSurface(ctx, X, Y, th, r);
    ctx.beginPath();
    if (open(0, -1)) wline(ctx, X - 1, Y, X + TS + 1, Y, r);
    if (open(0, 1) && y < L.h - 1) wline(ctx, X - 1, Y + TS, X + TS + 1, Y + TS, r);
    if (open(-1, 0) && x > 0) wline(ctx, X, Y - 1, X, Y + TS + 1, r);
    if (open(1, 0) && x < L.w - 1) wline(ctx, X + TS, Y - 1, X + TS, Y + TS + 1, r);
    ink(ctx, 2.4); ctx.stroke();
  }
  // Ladders
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    if (L.tiles[y * L.w + x] !== 2) continue;
    const X = x * TS, Y = y * TS;
    ctx.beginPath(); wline(ctx, X + 11, Y - 2, X + 11, Y + TS + 2, r, .8); wline(ctx, X + TS - 11, Y - 2, X + TS - 11, Y + TS + 2, r, .8);
    for (let k = 0; k < 3; k++) wline(ctx, X + 11, Y + 8 + k * 16, X + TS - 11, Y + 8 + k * 16, r, .7);
    ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.restore();
    ink(ctx, 4.5, '#9a6b3f'); ctx.stroke(); ink(ctx, 1.6); ctx.stroke();
  }
}

function star(ctx, x, y, s) { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2, b = a + Math.PI / 5; ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); ctx.lineTo(x + Math.cos(b) * s * .45, y + Math.sin(b) * s * .45); } ctx.fill(); }

function drawSurface(ctx, X, Y, th, r) {
  ctx.fillStyle = th.surface; ctx.fillRect(X - .5, Y, TS + 1, 9);
  ink(ctx, 1, 'rgba(42,33,25,.55)'); ctx.beginPath();
  if (th.floor === 'planks' || th.floor === 'boards') { const off = r() * 24; wline(ctx, X + off, Y + 1, X + off, Y + 9, r, .4); wline(ctx, X, Y + 5, X + TS, Y + 5, r, .3); }
  else if (th.floor === 'lino') { for (let k = 0; k < 4; k++) { ctx.rect(X + k * 12 + 2, Y + 2, 5, 5); } }
  else if (th.floor === 'cobbles') { for (let k = 0; k < 4; k++) { ctx.moveTo(X + k * 12 + 10, Y + 5); ctx.ellipse(X + k * 12 + 6, Y + 5, 4.5, 3, 0, 0, 6.28); } }
  else if (th.floor === 'grass') {
    ctx.stroke(); ctx.beginPath();
    for (let k = 0; k < 6; k++) { const gx = X + r() * TS; ctx.moveTo(gx, Y + 2); ctx.lineTo(gx + (r() - .5) * 5, Y - 5 - r() * 4); }
    ink(ctx, 1.4, '#4f6b2a');
  }
  ctx.stroke();
}

function drawStreetscape(ctx, L, def, th, r, isWall) {
  const W = L.w * TS, H = L.h * TS;
  ctx.save(); ctx.beginPath(); ctx.rect(TS, 0, W - 2 * TS, H); ctx.clip();
  if (def.theme === 'garden') {
    // hedge line and a shed, low contrast
    ctx.fillStyle = '#93a868'; ctx.beginPath(); ctx.moveTo(TS, H);
    for (let x = TS; x <= W; x += 22) ctx.lineTo(x, H - TS * 1.9 - r() * 12);
    ctx.lineTo(W, H); ctx.fill();
    ctx.fillStyle = '#b68c63'; const sx = W * .55; ctx.fillRect(sx, H - TS * 2.6, TS * 1.6, TS * 1.6);
    ctx.beginPath(); ctx.moveTo(sx - 8, H - TS * 2.6); ctx.lineTo(sx + TS * .8, H - TS * 3.3); ctx.lineTo(sx + TS * 1.6 + 8, H - TS * 2.6); ctx.fillStyle = '#8e5a42'; ctx.fill();
    for (let i = 0; i < 9; i++) { const fx = TS + r() * (W - 2 * TS), fy = H - TS - 6 - r() * 8; ctx.fillStyle = ['#e8a33d', '#d9614a', '#f3e6c2'][i % 3]; ctx.beginPath(); ctx.arc(fx, fy, 3, 0, 6.28); ctx.fill(); }
  } else {
    // facades along the lane
    let x = TS - 10;
    while (x < W) {
      const w = TS * (2 + r() * 1.5), h = TS * (L.h - 1.2) * (.75 + r() * .3);
      const base = H - TS;
      ctx.fillStyle = def.theme === 'station' ? ['#b49b86', '#a88f7d'][Math.floor(r() * 2)] : ['#d8b99a', '#c7a58d', '#bfa995', '#d4bfa0'][Math.floor(r() * 4)];
      ctx.fillRect(x, base - h, w - 4, h);
      ctx.fillStyle = 'rgba(42,33,25,.18)';
      for (let wy = base - h + 18; wy < base - TS * .9; wy += 34) for (let wx = x + 10; wx < x + w - 24; wx += 26) ctx.fillRect(wx, wy, 12, 16);
      ctx.fillStyle = 'rgba(90,60,40,.35)'; ctx.fillRect(x + w / 2 - 8, base - 30, 16, 30);
      x += w;
    }
    if (def.theme === 'station') {
      ctx.fillStyle = 'rgba(60,45,35,.35)'; ctx.fillRect(TS, TS * .3, W - 2 * TS, 10);
      for (let px = TS * 2; px < W - TS; px += TS * 4) ctx.fillRect(px, TS * .3, 6, H);
    }
  }
  ctx.restore();
}

function drawDecor(ctx, L, def, th, r, isWall, busy) {
  const spots = [];
  for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
    if (isWall(x, y) || L.tiles[y * L.w + x] === 2 || busy.has(x + ',' + y)) continue;
    if (isWall(x, y + 1) && L.tiles[(y + 1) * L.w + x] === 1) spots.push({ x, y });
  }
  const items = {
    bedroom: ['bed', 'lamp', 'books', 'clock', 'plant', 'window'],
    hall: ['coats', 'frame', 'umbrella', 'window', 'plant'],
    kitchen: ['table', 'stool', 'pot', 'window', 'frame'],
    garden: ['flowers', 'pot', 'gnome'],
    street: ['post', 'bin', 'bench', 'lamppost'],
    station: ['bench', 'lamppost', 'suitcase', 'sign'],
  }[def.theme] || [];
  const used = {};
  ctx.save(); ctx.globalAlpha = .82;
  for (const s of spots) {
    if (r() > .34) continue;
    const kind = items[Math.floor(r() * items.length)];
    if (!kind) continue;
    const cap = ['bed', 'table', 'clock', 'sign', 'window'].includes(kind) ? 1 : 2;
    if ((used[kind] || 0) >= cap) continue;
    used[kind] = (used[kind] || 0) + 1;
    prop(ctx, kind, s.x * TS, s.y * TS, r);
  }
  ctx.restore();
}

function prop(ctx, kind, X, Y, r) {
  const B = Y + TS; // floor line
  ctx.beginPath();
  const soft = 'rgba(42,33,25,.7)';
  switch (kind) {
    case 'bed': ctx.rect(X + 2, B - 16, TS - 4, 12); fillStroke(ctx, '#d9d0bc', 1.5, soft); ctx.beginPath(); ctx.rect(X + 2, B - 22, 14, 8); fillStroke(ctx, '#f2ecdf', 1.2, soft); ctx.beginPath(); ctx.rect(X + 14, B - 18, TS - 16, 8); fillStroke(ctx, '#c46a4e', 1.2, soft); break;
    case 'lamp': ctx.moveTo(X + 24, B); ctx.lineTo(X + 24, B - 22); ink(ctx, 2, soft); ctx.stroke(); ctx.beginPath(); ctx.moveTo(X + 15, B - 22); ctx.lineTo(X + 33, B - 22); ctx.lineTo(X + 28, B - 33); ctx.lineTo(X + 20, B - 33); ctx.closePath(); fillStroke(ctx, '#e9c46a', 1.4, soft); break;
    case 'books': for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.rect(X + 12 + i * 6, B - 14 - (i % 2) * 4, 5, 14 + (i % 2) * 4); fillStroke(ctx, ['#8d5a4a', '#5a7a8c', '#c9a14a', '#6b8e5a'][i], 1, soft); } break;
    case 'clock': ctx.rect(X + 14, B - 18, 20, 18); fillStroke(ctx, '#c4513a', 1.4, soft); drawClockFace(ctx, X + 24, B - 9, 6, '7:42', '#f7efdf', INK, r); break;
    case 'plant': case 'pot': ctx.moveTo(X + 16, B - 12); ctx.lineTo(X + 32, B - 12); ctx.lineTo(X + 29, B); ctx.lineTo(X + 19, B); ctx.closePath(); fillStroke(ctx, '#b86b45', 1.4, soft); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(X + 24 + (i - 1.5) * 5, B - 18 - (i % 2) * 6, 4, 8, (i - 1.5) * .4, 0, 6.28); fillStroke(ctx, '#6d9150', 1, soft); } break;
    case 'window': { const wx = X + 6, wy = B - TS + 4; ctx.rect(wx, wy, 36, 28); fillStroke(ctx, '#f3d9a6', 2, soft); ctx.beginPath(); ctx.arc(wx + 26, wy + 11, 5, 0, 6.28); ctx.fillStyle = '#fbeab9'; ctx.fill(); ctx.beginPath(); ctx.moveTo(wx + 18, wy); ctx.lineTo(wx + 18, wy + 28); ctx.moveTo(wx, wy + 14); ctx.lineTo(wx + 36, wy + 14); ink(ctx, 1.6, soft); ctx.stroke(); break; }
    case 'frame': ctx.rect(X + 14, B - 40, 20, 16); fillStroke(ctx, '#e8dcc0', 1.8, '#8a6a3a'); ctx.beginPath(); ctx.arc(X + 24, B - 32, 4, 0, 6.28); fillStroke(ctx, '#9cb1c0', 1, soft); break;
    case 'coats': ctx.moveTo(X + 8, B - 38); ctx.lineTo(X + 40, B - 38); ink(ctx, 2, soft); ctx.stroke(); ctx.beginPath(); ctx.moveTo(X + 16, B - 38); ctx.lineTo(X + 10, B - 12); ctx.lineTo(X + 24, B - 12); ctx.closePath(); fillStroke(ctx, '#5a7a8c', 1.2, soft); ctx.beginPath(); ctx.moveTo(X + 32, B - 38); ctx.lineTo(X + 26, B - 16); ctx.lineTo(X + 40, B - 16); ctx.closePath(); fillStroke(ctx, '#c9a14a', 1.2, soft); break;
    case 'umbrella': ctx.moveTo(X + 24, B); ctx.lineTo(X + 24, B - 26); ctx.arc(X + 21, B - 26, 3, 0, Math.PI, true); ink(ctx, 2, '#3e5a6b'); ctx.stroke(); break;
    case 'table': ctx.rect(X + 2, B - 18, TS - 4, 4); fillStroke(ctx, '#a0714a', 1.4, soft); ctx.beginPath(); ctx.moveTo(X + 6, B - 14); ctx.lineTo(X + 6, B); ctx.moveTo(X + TS - 6, B - 14); ctx.lineTo(X + TS - 6, B); ink(ctx, 2, soft); ctx.stroke(); ctx.beginPath(); ctx.rect(X + 10, B - 21, 26, 3); fillStroke(ctx, '#d9c79a', 1, soft); break;
    case 'stool': ctx.rect(X + 16, B - 16, 16, 4); fillStroke(ctx, '#b0804f', 1.2, soft); ctx.beginPath(); ctx.moveTo(X + 18, B - 12); ctx.lineTo(X + 17, B); ctx.moveTo(X + 30, B - 12); ctx.lineTo(X + 31, B); ink(ctx, 2, soft); ctx.stroke(); break;
    case 'flowers': for (let i = 0; i < 5; i++) { const fx = X + 8 + i * 8; ctx.beginPath(); ctx.moveTo(fx, B); ctx.lineTo(fx + (r() - .5) * 4, B - 12 - r() * 8); ink(ctx, 1.2, '#4f6b2a'); ctx.stroke(); ctx.beginPath(); ctx.arc(fx, B - 16 - r() * 4, 3, 0, 6.28); ctx.fillStyle = ['#e8a33d', '#d9614a', '#f3e6c2'][i % 3]; ctx.fill(); } break;
    case 'gnome': ctx.moveTo(X + 24, B - 26); ctx.lineTo(X + 30, B - 12); ctx.lineTo(X + 18, B - 12); ctx.closePath(); fillStroke(ctx, '#c4513a', 1.2, soft); ctx.beginPath(); ctx.rect(X + 18, B - 12, 12, 12); fillStroke(ctx, '#5a7a8c', 1.2, soft); break;
    case 'post': ctx.rect(X + 18, B - 22, 14, 22); fillStroke(ctx, '#b84a3a', 1.4, soft); ctx.beginPath(); ctx.moveTo(X + 21, B - 16); ctx.lineTo(X + 29, B - 16); ink(ctx, 1.4, soft); ctx.stroke(); break;
    case 'bin': ctx.rect(X + 16, B - 18, 16, 18); fillStroke(ctx, '#6b7f6a', 1.4, soft); break;
    case 'bench': ctx.rect(X + 2, B - 14, TS - 4, 4); fillStroke(ctx, '#8a6a4a', 1.4, soft); ctx.beginPath(); ctx.moveTo(X + 6, B - 10); ctx.lineTo(X + 6, B); ctx.moveTo(X + TS - 6, B - 10); ctx.lineTo(X + TS - 6, B); ink(ctx, 2, soft); ctx.stroke(); break;
    case 'lamppost': ctx.moveTo(X + 24, B); ctx.lineTo(X + 24, B - TS * 1.5); ink(ctx, 3, '#3b3a3a'); ctx.stroke(); ctx.beginPath(); ctx.rect(X + 18, B - TS * 1.5 - 10, 12, 12); fillStroke(ctx, '#f1d58a', 1.4, soft); break;
    case 'suitcase': ctx.rect(X + 12, B - 16, 24, 16); fillStroke(ctx, '#9b5f3e', 1.4, soft); ctx.beginPath(); ctx.moveTo(X + 20, B - 16); ctx.lineTo(X + 20, B - 20); ctx.lineTo(X + 28, B - 20); ctx.lineTo(X + 28, B - 16); ink(ctx, 1.4, soft); ctx.stroke(); break;
    case 'sign': ctx.rect(X + 4, B - 40, 40, 14); fillStroke(ctx, '#2f4a5c', 1.4, soft); ctx.fillStyle = '#f4ead3'; ctx.font = '600 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('LARKHOLLOW', X + 24, B - 30); ctx.beginPath(); ctx.moveTo(X + 10, B - 26); ctx.lineTo(X + 10, B); ctx.moveTo(X + 38, B - 26); ctx.lineTo(X + 38, B); ink(ctx, 2, soft); ctx.stroke(); break;
  }
}

// ---------- Dynamic objects ----------
export function drawPlate(ctx, x, y, down, ch) {
  const X = x * TS, B = y * TS + TS, c = CHANNEL[ch];
  const h = down ? 3 : 6;
  ctx.beginPath(); ctx.rect(X + 7, B - h, TS - 14, h); fillStroke(ctx, down ? '#d6b25a' : '#b8913f', 1.8);
  glyph(ctx, c.glyph, X + TS / 2, B - h - 7, 4, c.color);
}

export function drawDoor(ctx, x, y, openness, ch, inv, r) {
  const X = x * TS, Y = y * TS, c = CHANNEL[ch];
  // frame
  ctx.beginPath(); ctx.rect(X + 5, Y + 2, TS - 10, TS - 2); ctx.fillStyle = 'rgba(42,33,25,.25)'; ctx.fill();
  ctx.beginPath(); wline(ctx, X + 5, Y + TS, X + 5, Y + 2, r, .6); wline(ctx, X + 5, Y + 2, X + TS - 5, Y + 2, r, .6); wline(ctx, X + TS - 5, Y + 2, X + TS - 5, Y + TS, r, .6); ink(ctx, 2.4); ctx.stroke();
  // panel slides up into the lintel
  const hgt = (TS - 6) * (1 - openness);
  if (hgt > 1) {
    ctx.beginPath(); ctx.rect(X + 8, Y + 4, TS - 16, hgt); fillStroke(ctx, '#9c6b45', 2);
    ink(ctx, 1, 'rgba(42,33,25,.5)'); ctx.beginPath(); for (let k = 1; k < 3; k++) { ctx.moveTo(X + 8 + k * (TS - 16) / 3, Y + 6); ctx.lineTo(X + 8 + k * (TS - 16) / 3, Y + 2 + hgt); } ctx.stroke();
  }
  ctx.beginPath(); ctx.rect(X + TS / 2 - 8, Y - 8, 16, 12); fillStroke(ctx, PAPER, 1.4);
  glyph(ctx, c.glyph, X + TS / 2, Y - 2, 3.6, c.color, inv);
  if (openness > .5) { ctx.save(); ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.rect(X + 8, Y + 6, TS - 16, TS - 8); ink(ctx, 1.2, 'rgba(42,33,25,.45)'); ctx.stroke(); ctx.restore(); }
}

export function drawLever(ctx, x, y, angle, ch) {
  const X = x * TS + TS / 2, B = y * TS + TS, c = CHANNEL[ch];
  ctx.beginPath(); ctx.moveTo(X - 12, B); ctx.quadraticCurveTo(X, B - 14, X + 12, B); ctx.closePath(); fillStroke(ctx, '#6c6a64', 2);
  const a = -Math.PI / 2 + angle;
  const hx = X + Math.cos(a) * 24, hy = B - 6 + Math.sin(a) * 24;
  ctx.beginPath(); ctx.moveTo(X, B - 6); ctx.lineTo(hx, hy); ink(ctx, 4.5, INK); ctx.stroke(); ink(ctx, 2.4, '#a0a09a'); ctx.stroke();
  glyph(ctx, c.glyph, hx, hy, 5, c.color);
}

export function drawBox(ctx, px, py, r) {
  const X = px * TS, Y = py * TS;
  ctx.beginPath(); wrect(ctx, X + 4, Y + 6, TS - 8, TS - 6, r, .9); fillStroke(ctx, '#c79b68', 2.2);
  ctx.beginPath(); wline(ctx, X + TS / 2, Y + 6, X + TS / 2, Y + TS, r, .5); ink(ctx, 5, 'rgba(234,214,170,.9)'); ctx.stroke();
  ctx.beginPath(); wline(ctx, X + 8, Y + 14, X + 18, Y + 14, r, .4); ink(ctx, 1.2, 'rgba(42,33,25,.6)'); ctx.stroke();
  ctx.font = '700 7px sans-serif'; ctx.fillStyle = 'rgba(42,33,25,.55)'; ctx.textAlign = 'left'; ctx.fillText('FRAGILE', X + 8, Y + TS - 8);
}

export function drawExit(ctx, x, y, t, still) {
  const X = x * TS, Y = y * TS;
  const pulse = still ? .5 : .5 + Math.sin(t * 2.2) * .5;
  ctx.save(); ctx.globalAlpha = .25 + pulse * .2; ctx.fillStyle = '#ffe3a1';
  ctx.beginPath(); ctx.moveTo(X + 10, Y + TS); ctx.lineTo(X - 10, Y + TS); ctx.lineTo(X + 8, Y - 8); ctx.lineTo(X + TS - 8, Y - 8); ctx.lineTo(X + TS + 10, Y + TS); ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.moveTo(X + 8, Y + TS); ctx.lineTo(X + 8, Y + 12); ctx.quadraticCurveTo(X + TS / 2, Y - 4, X + TS - 8, Y + 12); ctx.lineTo(X + TS - 8, Y + TS); fillStroke(ctx, '#ffe7ad', 2.4);
  ctx.beginPath(); ctx.moveTo(X + 13, Y + TS); ctx.lineTo(X + 13, Y + 15); ctx.quadraticCurveTo(X + TS / 2, Y + 3, X + TS - 13, Y + 15); ctx.lineTo(X + TS - 13, Y + TS); ctx.fillStyle = '#fff6dc'; ctx.fill();
}

export function puzzlePath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx - s * .25, cy - s); ctx.arc(cx, cy - s, s * .3, Math.PI, 0); ctx.lineTo(cx + s, cy - s);
  ctx.lineTo(cx + s, cy - s * .25); ctx.arc(cx + s, cy, s * .3, -Math.PI / 2, Math.PI / 2); ctx.lineTo(cx + s, cy + s);
  ctx.lineTo(cx - s, cy + s); ctx.lineTo(cx - s, cy + s * .25); ctx.arc(cx - s, cy, s * .3, Math.PI / 2, -Math.PI / 2, true); ctx.closePath();
}

export function drawFragment(ctx, x, y, t, still) {
  const cx = x * TS + TS / 2, cy = y * TS + TS / 2 - 4 + (still ? 0 : Math.sin(t * 2.6) * 3);
  ctx.save(); ctx.globalAlpha = .35; ctx.fillStyle = '#ffe7a3'; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 6.29); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(still ? .2 : Math.sin(t * 1.3) * .25); puzzlePath(ctx, 0, 0, 8); fillStroke(ctx, '#f6e7c4', 2, '#a7782f'); ctx.restore();
}

// ---------- People ----------
export const LOOKS = {
  eli: { coat: '#d9773f', scarf: '#2f6f8f', skin: '#f0c9a0', hair: '#3a2a22', hairStyle: 'messy', legs: '#3d4256' },
  felix: { coat: '#6b8e4e', scarf: '#e0b84a', skin: '#8a5a3c', hair: '#1f1712', hairStyle: 'curly', legs: '#4a3d34', glasses: true },
  pruett: { coat: '#7d5a8c', scarf: '#d8c3e0', skin: '#efd2b8', hair: '#d9d4cc', hairStyle: 'bun', legs: '#5a4a5e', glasses: true, skirt: true },
  gus: { coat: '#2f4a5c', scarf: '#b84a3a', skin: '#e3b48f', hair: '#8a8580', hairStyle: 'cap', legs: '#283a48', mustache: true },
  echo: { coat: 'rgba(58,110,165,.35)', scarf: 'rgba(58,110,165,.6)', skin: 'rgba(214,230,244,.55)', hair: 'rgba(40,74,120,.65)', hairStyle: 'messy', legs: 'rgba(40,74,120,.6)', ink: '#2c5a8c' },
};

export function drawPerson(ctx, x, y, look, o = {}) {
  const face = o.face || 1, ph = o.phase || 0, walk = o.walking ? 1 : 0, s = o.scale || 1, inkC = look.ink || INK;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  if (o.ghost) ctx.setLineDash([4, 3]);
  const bob = walk ? Math.abs(Math.sin(ph)) * -2 : (o.breathe || 0);
  // legs
  const sw = Math.sin(ph) * 5 * walk;
  ctx.beginPath();
  if (look.skirt) { ctx.moveTo(-9, -14); ctx.lineTo(9, -14); ctx.lineTo(10, -4); ctx.lineTo(-10, -4); ctx.closePath(); ctx.fillStyle = look.legs; ctx.fill(); ink(ctx, 1.8, inkC); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(-4 + sw * .4, 0); ctx.moveTo(4, -4); ctx.lineTo(4 - sw * .4, 0); }
  else if (o.climb) { const c = Math.sin(ph) * 4; ctx.moveTo(-4, -13); ctx.lineTo(-5, -2 + c); ctx.moveTo(4, -13); ctx.lineTo(5, -2 - c); }
  else { ctx.moveTo(-3, -13); ctx.lineTo(-3 + sw, 0); ctx.moveTo(3, -13); ctx.lineTo(3 - sw, 0); }
  ink(ctx, 4, inkC); ctx.stroke(); ink(ctx, 2.2, look.legs); ctx.stroke();
  ctx.translate(0, bob);
  // body
  ctx.beginPath(); ctx.moveTo(-8, -13); ctx.quadraticCurveTo(-10, -26, -5, -29); ctx.lineTo(5, -29); ctx.quadraticCurveTo(10, -26, 8, -13); ctx.closePath();
  if (look.shawl || look.skirt) { ctx.fillStyle = look.coat; } fillStroke(ctx, look.coat, 2, inkC);
  // arms
  ctx.beginPath();
  if (o.climb) { const c = Math.sin(ph) * 4; ctx.moveTo(-6, -26); ctx.lineTo(-9, -37 - c); ctx.moveTo(6, -26); ctx.lineTo(9, -37 + c); }
  else if (o.push) { ctx.moveTo(face * 3, -24); ctx.lineTo(face * 13, -21); }
  else { ctx.moveTo(-7, -25); ctx.lineTo(-9 - sw * .5, -15); ctx.moveTo(7, -25); ctx.lineTo(9 + sw * .5, -15); }
  ink(ctx, 3.2, inkC); ctx.stroke(); ink(ctx, 1.6, look.coat); ctx.stroke();
  // scarf
  ctx.beginPath(); ctx.moveTo(-6, -29); ctx.lineTo(6, -29); ctx.lineTo(6, -26); ctx.lineTo(-6, -26); ctx.closePath(); fillStroke(ctx, look.scarf, 1.4, inkC);
  if (!o.climb) { const fl = walk ? Math.sin(ph * 2) * 2 : 0; ctx.beginPath(); ctx.moveTo(-face * 4, -27); ctx.lineTo(-face * 12, -24 + fl); ctx.lineTo(-face * 11, -20 + fl); ctx.lineTo(-face * 3, -25); ctx.closePath(); fillStroke(ctx, look.scarf, 1.2, inkC); }
  // head
  ctx.beginPath(); ctx.arc(0, -37, 8, 0, 6.29); fillStroke(ctx, look.skin, 2, inkC);
  ctx.beginPath(); ctx.fillStyle = look.hair;
  if (look.hairStyle === 'curly') { for (let i = 0; i < 6; i++) { ctx.moveTo(-7 + i * 2.8 + 3, -43); ctx.arc(-7 + i * 2.8, -43 + (i % 2), 3.3, 0, 6.29); } ctx.fill(); }
  else if (look.hairStyle === 'bun') { ctx.arc(0, -40, 8, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); ctx.beginPath(); ctx.arc(-face * 6, -45, 4, 0, 6.29); fillStroke(ctx, look.hair, 1.4, inkC); }
  else if (look.hairStyle === 'cap') { ctx.arc(0, -40, 8.5, Math.PI, 0); ctx.closePath(); ctx.fillStyle = look.coat; ctx.fill(); ink(ctx, 1.6, inkC); ctx.stroke(); ctx.beginPath(); ctx.rect(face > 0 ? 0 : -11, -41, 11, 3); fillStroke(ctx, look.coat, 1.4, inkC); }
  else { ctx.moveTo(-8, -38); ctx.quadraticCurveTo(-9, -47, 0, -46); ctx.quadraticCurveTo(9, -47, 8, -39); ctx.lineTo(4, -42); ctx.lineTo(1, -39); ctx.lineTo(-2, -42); ctx.lineTo(-5, -39); ctx.closePath(); ctx.fill(); ink(ctx, 1.4, inkC); ctx.stroke(); }
  if (!o.climb) {
    ctx.fillStyle = inkC; ctx.beginPath(); ctx.arc(face * 3.4, -37.5, 1.3, 0, 6.29); ctx.fill();
    if (look.glasses) { ctx.beginPath(); ctx.arc(face * 3.4, -37.5, 3, 0, 6.29); ink(ctx, 1, inkC); ctx.stroke(); }
    if (look.mustache) { ctx.beginPath(); ctx.moveTo(face * 1, -33.5); ctx.quadraticCurveTo(face * 4, -35, face * 7, -33); ink(ctx, 2, look.hair); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(face * 2, -33); ctx.lineTo(face * 5, -33.3); ink(ctx, 1, inkC); ctx.stroke();
  }
  ctx.restore();
}

// ---------- Portraits for dialogue ----------
export function drawPortrait(canvas, who) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  const r = rng(hashStr(who || 'x'));
  g.save(); g.beginPath(); wcircle(g, w / 2, h / 2, w * .46, r, 2); g.fillStyle = who === 'lamplighter' ? '#3c3a46' : '#ead9b5'; g.fill(); ink(g, 2.5); g.stroke(); g.clip();
  if (LOOKS[who]) drawPerson(g, w / 2, h * 1.18, LOOKS[who], { face: 1, scale: w / 34 });
  else if (who === 'watch') { drawClockFace(g, w / 2, h / 2 + 4, w * .27, '7:42', '#f7edd5', INK, r); g.beginPath(); g.arc(w / 2, h / 2 - w * .3, w * .06, 0, 6.29); ink(g, 3, '#b08a3e'); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2 + 4, w * .31, 0, 6.29); ink(g, 4, '#b08a3e'); g.stroke(); }
  else if (who === 'note') { g.save(); g.translate(w / 2, h / 2); g.rotate(-.12); g.fillStyle = '#fffaf0'; g.fillRect(-w * .26, -h * .3, w * .52, h * .6); ink(g, 1.5); g.strokeRect(-w * .26, -h * .3, w * .52, h * .6); g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(-w * .19, -h * .18 + i * h * .09); g.lineTo(w * .19 - r() * w * .1, -h * .18 + i * h * .09); } ink(g, 1.4, '#3f5b8a'); g.stroke(); g.restore(); }
  else if (who === 'lamplighter') { g.fillStyle = '#16141a'; g.beginPath(); g.moveTo(w * .3, h); g.lineTo(w * .38, h * .45); g.lineTo(w * .62, h * .45); g.lineTo(w * .7, h); g.fill(); g.beginPath(); g.arc(w / 2, h * .38, w * .12, 0, 6.29); g.fill(); g.fillRect(w * .36, h * .2, w * .28, h * .05); g.fillRect(w * .41, h * .02, w * .18, h * .2); g.fillStyle = '#f2c66b'; g.beginPath(); g.arc(w * .78, h * .2, w * .04, 0, 6.29); g.fill(); g.beginPath(); g.moveTo(w * .62, h * .6); g.lineTo(w * .78, h * .22); ink(g, 2, '#16141a'); g.stroke(); }
  g.restore();
}

// ---------- Full-screen story vignettes ----------
export function drawVignette(ctx, W, H, kind, t, still) {
  const r = rng(hashStr(kind));
  if (kind === 'clock') {
    ctx.fillStyle = '#5f7d95'; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = .2; ctx.fillStyle = INK; for (let i = 0; i < 160; i++) star(ctx, r() * W, r() * H, 2 + r() * 2); ctx.globalAlpha = 1;
    // window with the frozen sun
    const wx = W * .62, wy = H * .12, ww = Math.min(W * .3, 260), wh = ww * .8;
    ctx.beginPath(); wrect(ctx, wx, wy, ww, wh, r, 2); ctx.save(); ctx.clip(); drawBackdrop(ctx, W, H, 'bedroom', 3, '7:42', .9); ctx.restore(); ink(ctx, 6, '#e8dcc0'); ctx.stroke(); ink(ctx, 2.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ink(ctx, 4, '#e8dcc0'); ctx.stroke();
    // bedside table and the clock
    const ty = H * .72; ctx.fillStyle = '#8b6d55'; ctx.fillRect(0, ty, W, H - ty); ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(W, ty); ink(ctx, 3); ctx.stroke();
    const cx = W * .34, cr = Math.min(W, H) * .17, cy = ty - cr * .95;
    ctx.beginPath(); wcircle(ctx, cx - cr * .6, cy - cr * .85, cr * .28, r, 1); wcircle(ctx, cx + cr * .6, cy - cr * .85, cr * .28, r, 1); fillStroke(ctx, '#d6a64a', 3);
    ctx.beginPath(); wcircle(ctx, cx, cy, cr * 1.1, r, 2); fillStroke(ctx, '#c4513a', 3.5);
    const shiver = still ? 0 : Math.sin(t * 40) * .02;
    drawClockFace(ctx, cx, cy, cr * .85, '7:42', '#f7efdf', INK, r);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI * 1.45 + shiver); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cr * .78, 0); ink(ctx, 1.5, '#c4513a'); ctx.stroke(); ctx.restore();
  } else if (kind === 'town') {
    drawBackdrop(ctx, W, H, 'street', 5, '7:42', .74);
    // drifting paper clouds
    for (let i = 0; i < 3; i++) {
      const cx = ((still ? 0 : t * (6 + i * 3)) + i * W * .4 + 80) % (W + 240) - 120, cy = H * (.12 + i * .09);
      ctx.beginPath(); for (let k = 0; k < 4; k++) { const px = cx + (k - 1.5) * 34, py = cy - Math.sin(k / 3 * Math.PI) * 12; ctx.moveTo(px + 24, py); ctx.arc(px, py, 20, 0, 6.29); }
      ctx.fillStyle = '#fbf1dc'; ctx.fill();
    }
    // hill in the foreground with Eli, watch in hand
    const hy = H * .8;
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, hy + 20); ctx.quadraticCurveTo(W * .3, hy - 40, W * .62, hy + 6); ctx.quadraticCurveTo(W * .85, hy + 30, W, hy + 10); ctx.lineTo(W, H); ctx.closePath();
    fillStroke(ctx, '#7d9a48', 3);
    const s = Math.min(W, H) / 240, ex = W > H ? W * .7 : W * .74, ey = hy - (W > H ? 2 : 6);
    drawPerson(ctx, ex, ey, LOOKS.eli, { face: 1, scale: s, breathe: still ? 0 : Math.sin(t * 2) * .6 });
    const glow = still ? .5 : .5 + Math.sin(t * 2.4) * .3;
    ctx.save(); ctx.globalAlpha = glow * .5; ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(ex + 13 * s, ey - 16 * s, 10 * s, 0, 6.29); ctx.fill(); ctx.restore();
    drawClockFace(ctx, ex + 13 * s, ey - 16 * s, 4 * s, '7:42', '#f7efdf', INK, r);
  } else if (kind === 'station') {
    drawBackdrop(ctx, W, H, 'station', 11, '7:41', .7);
    const py = H * .74; ctx.fillStyle = '#5f5853'; ctx.fillRect(0, py, W, H - py); ctx.fillStyle = '#8e7f6c'; ctx.fillRect(0, py, W, 14); ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ink(ctx, 3); ctx.stroke();
    // canopy and the station clock
    ctx.fillStyle = '#3e4a52'; ctx.fillRect(0, H * .12, W * .55, 16); for (let x = W * .05; x < W * .55; x += W * .16) ctx.fillRect(x, H * .12, 8, py - H * .12);
    drawClockFace(ctx, W * .28, H * .25, Math.min(W, H) * .07, '7:42', '#f7efdf', INK, r);
    // Gus, Eli and Felix on the platform
    const s = Math.min(W, H) / 260;
    drawPerson(ctx, W * .18, py, LOOKS.gus, { face: 1, scale: s * 1.05 });
    drawPerson(ctx, W * .34, py, LOOKS.eli, { face: 1, scale: s });
    drawPerson(ctx, W * .42, py, LOOKS.felix, { face: 1, scale: s });
    // the lamplighter, far right, putting a lamp out
    const lx = W * .82; ctx.beginPath(); ctx.moveTo(lx + 30 * s, py); ctx.lineTo(lx + 30 * s, py - 90 * s); ink(ctx, 3 * s, '#2b2b2b'); ctx.stroke();
    ctx.fillStyle = '#16141a'; ctx.beginPath(); ctx.moveTo(lx - 10 * s, py); ctx.lineTo(lx - 6 * s, py - 40 * s); ctx.lineTo(lx + 6 * s, py - 40 * s); ctx.lineTo(lx + 10 * s, py); ctx.fill();
    ctx.beginPath(); ctx.arc(lx, py - 46 * s, 6 * s, 0, 6.29); ctx.fill(); ctx.fillRect(lx - 7 * s, py - 66 * s, 14 * s, 16 * s);
    ctx.beginPath(); ctx.moveTo(lx + 4 * s, py - 34 * s); ctx.lineTo(lx + 28 * s, py - 92 * s); ink(ctx, 2 * s, '#16141a'); ctx.stroke();
    ctx.fillStyle = 'rgba(40,36,48,.75)'; ctx.fillRect(lx + 24 * s, py - 100 * s, 12 * s, 12 * s);
  }
}
