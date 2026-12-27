// Turns a booked area into flight legs for the two drones. The camera and the pump are only ever on inside that area.
import { dist, insideAny, spans } from './geo.js';
import { HOUSES, POND, STATION } from './village.js';

export const MEGHA = { travel: 25, work: 12, fast: 9, slow: 6, row: 10, every: 7 };            // heights in m, speeds in m/s
export const AAKASH = { travel: 15, work: 2, fast: 6, slow: 2, row: 4, dose: 2.5 };            // dose in ml per square metre (10 litres an acre)
export const KEEP_OFF = { water: 12, house: 15 };                                              // no spraying closer than this, in m

export const mayspray = p => dist(p, POND.at) > POND.r + KEEP_OFF.water && HOUSES.every(h => dist(p, h) > KEEP_OFF.house);
const length = (legs, from) => legs.reduce((s, l) => { const d = dist(from, l.to); from = l.to; return s + d; }, 0);

// Fly the stretches row by row, there and back like a plough, starting from whichever corner makes the shortest trip.
function plough(rows, f, home, on, D, tall) {
  let best;
  for (const up of [0, 1]) for (const flip of [0, 1]) {
    const legs = []; let dir = flip;
    for (const { v, s } of up ? [...rows].reverse() : rows) {
      if (!s.length) continue;
      for (const [a, b] of dir ? [...s].reverse().map(([a, b]) => [b, a]) : s) legs.push({ to: f.ax.from([a, v]), z: D.work + tall, speed: D.fast }, { to: f.ax.from([b, v]), z: D.work + tall, speed: D.slow, ...on });
      dir ^= 1;
    }
    if (!legs.length) return [];
    const trip = length([...legs, { to: home }], home);
    if (!best || trip < best.trip) best = { trip, legs };
  }
  return best.legs;
}
const trip = (work, home, D) => !work.length ? [] : [
  { to: home, z: D.travel, speed: D.fast, doing: 'Taking off' }, { to: work[0].to, z: D.travel, speed: D.fast, doing: 'Flying to the field' }, ...work,
  { to: work.at(-1).to, z: D.travel, speed: D.fast, doing: 'Leaving the field' }, { to: home, z: D.travel, speed: D.fast, doing: 'Flying back' }, { to: home, z: 0, speed: D.fast, doing: 'Landing' }];

// Megha: rows across the whole booked area, close enough together that the photos overlap.
export function scanPlan(f, region) {
  const local = region.map(p => p.map(f.ax.to)), vs = local.flat().map(p => p[1]), v0 = Math.min(...vs), v1 = Math.max(...vs), n = Math.ceil((v1 - v0) / MEGHA.row), rows = [];
  for (let i = 0; i < n; i++) { const v = v0 + (i + .5) * (v1 - v0) / n; rows.push({ v, s: spans(local, v) }); }
  return trip(plough(rows, f, STATION.megha, { cam: true, doing: 'Taking photos' }, MEGHA, 0), STATION.megha, MEGHA);
}

// Aakash: 4 m wide passes, only over the yellow plants. A pass stays off when any part of its width would leave the booked area.
export function sprayPlan(f, region, cells) {
  const local = region.map(p => p.map(f.ax.to)), vs = local.flat().map(p => p[1]), us = local.flat().map(p => p[0]), v0 = Math.min(...vs), v1 = Math.max(...vs), W = AAKASH.row, step = .5;
  const n = Math.ceil((v1 - v0) / W), u0 = Math.min(...us), count = Math.ceil((Math.max(...us) - u0) / step), rows = [], done = new Set();
  for (let r = 0; r < n; r++) {
    const v = n === 1 ? (v0 + v1) / 2 : v0 + W / 2 + r * (v1 - v0 - W) / (n - 1), near = cells.filter(c => Math.abs(c.v + .5 - v) <= W / 2);
    const ok = u => [-W / 2, 0, W / 2].every(d => { const q = [u, v + d]; return insideAny(local, q) && mayspray(f.ax.from(q)); });
    const on = Array.from({ length: count + 1 }, (_, i) => { const u = u0 + i * step; return near.some(c => Math.abs(c.u + .5 - u) <= 1.5) && ok(u); });
    // fill short gaps, so the pump does not stutter
    for (let i = 0; i < on.length; i++) if (on[i] && !on[i + 1]) { let j = i + 1; while (j < on.length && !on[j]) j++; if (j < on.length && (j - i) * step <= 3) { let clear = true; for (let k = i + 1; k < j; k++) clear &&= ok(u0 + k * step); if (clear) on.fill(true, i, j); } }
    const s = [];
    for (let i = 0; i < on.length; i++) if (on[i]) { let j = i; while (on[j + 1]) j++; if (j > i) { s.push([u0 + i * step, u0 + j * step]); near.forEach(c => { if (c.u + .5 >= u0 + i * step - .5 && c.u + .5 <= u0 + j * step + .5) done.add(c.u + ',' + c.v); }); } i = j; }
    rows.push({ v, s });
  }
  const legs = trip(plough(rows, f, STATION.aakash, { pump: true, doing: 'Spraying' }, AAKASH, f.tall), STATION.aakash, AAKASH);
  const metres = rows.reduce((t, { s }) => t + s.reduce((m, [a, b]) => m + b - a, 0), 0);
  return { legs, litres: metres * W * AAKASH.dose / 1000, byHand: cells.filter(c => !done.has(c.u + ',' + c.v)) };
}
export const minutes = (legs, home) => { let p = home, z = 0, t = 0; for (const l of legs) { t += Math.max(dist(p, l.to) / l.speed, Math.abs(l.z - z) / 2.5); p = l.to; z = l.z; } return t / 60; };
