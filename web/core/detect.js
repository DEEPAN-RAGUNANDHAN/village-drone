// Finds yellow plants in a photo by colour, the way a farmer would: is this leaf green, or has it gone yellow?
import { PHOTO } from './crop.js';

export function detect(shot) {
  const { data, w, h, u, v } = shot, cells = new Map();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4; if (!data[k + 3]) continue;             // blacked out: not paid for, so not looked at
    const r = data[k], g = data[k + 1], b = data[k + 2], top = Math.max(r, g, b), d = top - Math.min(r, g, b);
    if (top < 40 || d / top < .38) continue;                          // shadow, or too pale: straw and dust
    const hue = 60 * (top === r ? (g - b) / d : top === g ? 2 + (b - r) / d : 4 + (r - g) / d);
    if (hue < 38 || hue > 160) continue;                              // soil
    const cu = Math.floor(u + (i + .5) * PHOTO.px - PHOTO.along / 2), cv = Math.floor(v + (j + .5) * PHOTO.px - PHOTO.across / 2), key = cu + ',' + cv;
    let c = cells.get(key); if (!c) cells.set(key, c = { u: cu, v: cv, leaf: 0, yellow: 0 });
    c.leaf++; if (hue < 77) c.yellow++;
  }
  return [...cells.values()].filter(c => c.yellow > 9 && c.yellow / c.leaf > .5).map(({ u, v }) => ({ u, v }));   // 1 m squares, by corner
}
