// Level of detail for the 3D view: how finely curved shapes are tessellated, how much real surface relief
// walls and floors get, how much grass is grown, and which post effects run. Chosen from the Graphics setting;
// "auto" picks Ultra on computers and High on phones and tablets.
import * as THREE from 'three';

const TIERS = {
  low:    { name: 'low',    seg: .7,  relief: 0,  grass: 0,    ao: false, msaa: 0, smaa: false, shadow: 1024, env: false, dpr: 1 },
  high:   { name: 'high',   seg: 1.6, relief: 8,  grass: 2200, ao: false, msaa: 4, smaa: false, shadow: 2048, env: true,  dpr: 2 },
  ultra:  { name: 'ultra',  seg: 2.2, relief: 16, grass: 6000, ao: true,  msaa: 4, smaa: false, shadow: 4096, env: true,  dpr: 2 },
};

let current = TIERS.high;

export function resolveQuality(q) {
  if (q === 'auto' || !TIERS[q]) {
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const mem = navigator.deviceMemory || 8;
    q = !coarse && mem >= 4 ? 'ultra' : 'high';
  }
  return q;
}

export function setDetail(q) { current = TIERS[resolveQuality(q)]; return current; }
export function detail() { return current; }

/** Segment count for a curved shape, scaled by the detail tier. */
export function seg(n, min = 3) { return Math.max(min, Math.round(n * current.seg)); }

// ------------------------------------------------------------------ height maps
const heights = new Map();
/** Loads assets/textures/<name>_height.png into a byte array (cached). Resolves null if unavailable. */
export function heightMap(name) {
  if (heights.has(name)) return heights.get(name);
  const p = new Promise(res => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(c.width * c.height);
        for (let i = 0; i < out.length; i++) out[i] = d[i * 4];
        res({ w: c.width, h: c.height, data: out });
      } catch { res(null); }
    };
    img.onerror = () => res(null);
    img.src = `assets/textures/${name}_height.png`;
  });
  heights.set(name, p);
  return p;
}

/** Bilinear, wrapping sample of a height map at texture coordinates (u, v), 0..1. */
export function sampleHeight(hm, u, v) {
  const x = ((u % 1) + 1) % 1 * hm.w - .5, y = (1 - (((v % 1) + 1) % 1)) * hm.h - .5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (i, j) => hm.data[((j + hm.h) % hm.h) * hm.w + ((i + hm.w) % hm.w)];
  const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
  const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
  return (a + (b - a) * fy) / 255;
}

/** How far each surface type stands out, in world units. */
export const RELIEF = { brick: .055, stationbrick: .05, stone: .075, cobble: .06, roof: .05, wood: .014, darkwood: .014, paintwood: .012,
  plaster: .018, plasterwarm: .018, tile: .022, grass: .045, soil: .05, wallpaper_blue: .004, wallpaper_stripe: .004 };

/**
 * Pushes a geometry's vertices along their normals by the material's height map, once it has loaded.
 * A 'taper' attribute (0..1), if present, fades the relief to nothing where surfaces meet at corners.
 */
export function applyRelief(geo, mat) {
  const name = mat?.userData?.tex;
  if (!name || !current.relief) return;
  const amt = RELIEF[name] ?? .02;
  const rep = mat.map?.repeat?.x || 1;
  heightMap(name).then(hm => {
    if (!hm || !geo.attributes.position) return;
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, tp = geo.attributes.taper;
    for (let i = 0; i < pos.count; i++) {
      const t = tp ? tp.getX(i) : 1; if (t <= 0) continue;
      const h = (sampleHeight(hm, uv.getX(i) * rep, uv.getY(i) * rep) - .5) * amt * t;
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * h, pos.getY(i) + nor.getY(i) * h, pos.getZ(i) + nor.getZ(i) * h);
    }
    pos.needsUpdate = true;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    geo.userData.relief = true;
  });
}

/** A flat plane subdivided for relief, with world-scaled UVs. */
export function reliefPlane(w, h, uvScale, segsPerUnit = current.relief) {
  const sx = Math.max(1, Math.round(w * segsPerUnit / 2)), sy = Math.max(1, Math.round(h * segsPerUnit / 2));
  const g = new THREE.PlaneGeometry(w, h, sx, sy);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * uvScale, uv.getY(i) * h * uvScale);
  return g;
}
