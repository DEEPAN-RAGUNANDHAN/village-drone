// The crop: where it turns yellow, and what the camera sees from above.
import { inside, random, spans } from './geo.js';

const cache = new Map();
// Sick patches of a field, in the field's own axes. The same seed always gives the same patches.
export function patches(f, seed = 1) {
  const key = f.id + ':' + seed;
  if (!cache.has(key)) {
    const r = random(f.id * 7919 + seed * 104729), loc = f.poly.map(f.ax.to), us = loc.map(p => p[0]), vs = loc.map(p => p[1]);
    const u0 = Math.min(...us), v0 = Math.min(...vs), w = Math.max(...us) - u0, h = Math.max(...vs) - v0, out = [];
    while (out.length < 7) { const p = { u: u0 + r() * w, v: v0 + r() * h, r: 2.4 + r() * 3 }; if (inside(loc, [p.u, p.v]) && out.every(q => Math.hypot(q.u - p.u, q.v - p.v) > q.r + p.r + 4)) out.push(p); }
    cache.set(key, out);
  }
  return cache.get(key);
}
// 0 is a healthy green plant, 1 is fully yellow.
export function yellowness(f, u, v, seed = 1) {
  let y = 0;
  for (const p of patches(f, seed)) y = Math.max(y, Math.min(1, 1.5 * (1 - Math.hypot(u - p.u, v - p.v) / p.r)));
  return Math.max(0, y);
}

export const PHOTO = { along: 10.5, across: 14, px: .125 };           // metres on the ground, and metres per pixel
const noise = (a, b, k) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(k, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function hsv(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; return [f(5), f(3), f(1)]; }

// One photo looking straight down at (u, v). Anything outside the paid area is blacked out here, before any other code sees it.
export function photo(f, region, u, v, seed = 1) {
  const w = Math.round(PHOTO.along / PHOTO.px), h = Math.round(PHOTO.across / PHOTO.px), data = new Uint8ClampedArray(w * h * 4), local = region.map(p => p.map(f.ax.to));
  let hidden = 0;
  for (let j = 0; j < h; j++) {
   const pv = v + (j + .5) * PHOTO.px - PHOTO.across / 2, paid = spans(local, pv);
   for (let i = 0; i < w; i++) {
    const pu = u + (i + .5) * PHOTO.px - PHOTO.along / 2, k = (j * w + i) * 4;
    if (!paid.some(([a, b]) => pu >= a && pu <= b)) { hidden++; continue; }   // stays 0, 0, 0, 0
    const cu = Math.floor(pu), cv = Math.floor(pv), n = noise(cu, cv, 1), m = noise(cu, cv, 2);
    const dx = pu - cu - .5 - (n - .5) * .16, dy = pv - cv - .5 - (m - .5) * .16, d = Math.hypot(dx, dy), leaf = .43 + .06 * Math.sin(Math.atan2(dy, dx) * 5 + n * 6);
    const grain = noise(Math.floor(pu / PHOTO.px), Math.floor(pv / PHOTO.px), 3) - .5, cloud = .9 + .16 * Math.sin(pu * .11 + f.id) * Math.cos(pv * .09);
    let c;
    if (d < leaf) { const y = Math.min(1, Math.max(0, yellowness(f, cu + .5, cv + .5, seed) + (n - .5) * .14)); c = hsv(98 + n * 18 - y * (48 + n * 14), .62 + y * .2, (.42 + y * .42 + m * .08 + (leaf - d) * .25) * cloud + grain * .1); }
    else if (noise(cu * 3 + Math.floor(dx * 6), cv * 3 + Math.floor(dy * 6), 4) > .965) c = hsv(44, .24, .78 * cloud);   // dry straw: pale, not a sick leaf
    else c = hsv(26, .42, (.36 + m * .06) * cloud + grain * .09);
    data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
   }
  }
  return { data, w, h, u, v, hidden };
}
