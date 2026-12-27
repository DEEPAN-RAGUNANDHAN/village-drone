// Small geometry helpers. Points are [x, y] in metres, x to the east, y to the north.
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const area = p => Math.abs(p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0)) / 2;
export const centre = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function inside(p, [x, y]) {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
export const insideAny = (polys, q) => polys.some(p => inside(p, q));

// A field's own axes: u runs along its road side, v runs across it.
export function axes([a, b]) {
  const d = dist(a, b), c = (b[0] - a[0]) / d, s = (b[1] - a[1]) / d;
  return {
    angle: Math.atan2(s, c),
    to: ([x, y]) => [(x - a[0]) * c + (y - a[1]) * s, -(x - a[0]) * s + (y - a[1]) * c],
    from: ([u, v]) => [a[0] + u * c - v * s, a[1] + u * s + v * c],
  };
}

// Where the line at height v crosses a set of polygons, as joined-up [from, to] stretches.
export function spans(polys, v) {
  const out = [];
  for (const p of polys) {
    const xs = [];
    p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; if (ay > v !== by > v) xs.push(ax + (bx - ax) * (v - ay) / (by - ay)); });
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  }
  out.sort((m, n) => m[0] - n[0]);
  const joined = [];
  for (const s of out) { const last = joined.at(-1); if (last && s[0] - last[1] < .05) last[1] = Math.max(last[1], s[1]); else joined.push([...s]); }
  return joined;
}

// The same random numbers every time for the same seed.
export function random(seed) {
  let s = seed >>> 0;
  return () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
