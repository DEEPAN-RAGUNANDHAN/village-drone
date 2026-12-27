import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, STATION, regionOf } from '../web/core/village.js';
import { Service, RESERVE } from '../web/core/service.js';
import { AAKASH, mayspray, scanPlan, sprayPlan } from '../web/core/plan.js';
import { photo, yellowness, PHOTO } from '../web/core/crop.js';
import { detect } from '../web/core/detect.js';
import { dist, insideAny, spans } from '../web/core/geo.js';
import { mission } from '../web/core/ardupilot.js';

const start = (farmer, parts, seed = 1) => { const s = new Service({ seed }), b = s.bookings.book({ farmer, parts, slot: '07:00' }); s.bookings.pay(b.id, { ref: 'x', booking: b.id, amount: b.price }); s.send(b.id); return { s, b }; };
const close = (region, p) => insideAny(region, p) || [[.1, 0], [-.1, 0], [0, .1], [0, -.1]].some(([a, b]) => insideAny(region, [p[0] + a, p[1] + b]));
// fly to the end, checking every quarter second
function finish(s, each = () => {}) { let i = 0; while (s.job) { s.step(.25); each(); if (++i > 1e5) throw Error('never finished'); } }

test('camera and pump only work inside the booked part, for every field and an odd selection', () => {
  for (const f of FIELDS) for (const parts of [[0, 1, 2, 3, 4, 5], [2], [0, 5]]) {
    const { s, b } = start(f.id, parts), region = regionOf(f, parts); let cam = 0;
    finish(s, () => { if (s.megha.cam) { cam++; assert.ok(close(region, s.megha.at), `${f.farmer}: camera on outside`); } if (s.aakash.pump) { assert.ok(close(region, s.aakash.at), `${f.farmer}: pump on outside`); assert.ok(mayspray(s.aakash.at)); } assert.ok(!s.megha.pump && !s.aakash.cam); });
    assert.ok(cam > 0); assert.equal(b.report.breaches, 0); assert.equal(b.status, 'done');
    for (const d of [s.megha, s.aakash]) { assert.ok(dist(d.at, STATION[d.key]) < .01); assert.equal(d.z, 0); assert.ok(d.battery > RESERVE * .5); }
  }
});
test('the whole 4 m spray width stays inside the booked part and away from the pond', () => {
  for (const f of FIELDS) {
    const region = regionOf(f, [1, 4]), local = region.map(p => p.map(f.ax.to)), all = []; for (let u = 0; u < 75; u++) for (let v = -80; v < 80; v++) if (insideAny(local, [u + .5, v + .5])) all.push({ u, v });
    let from = STATION.aakash;
    for (const l of sprayPlan(f, region, all).legs) { if (l.pump) { const [a, b] = [f.ax.to(from), f.ax.to(l.to)]; for (let k = 0; k <= 20; k++) for (const w of [-AAKASH.row / 2 + .01, AAKASH.row / 2 - .01]) { const q = f.ax.from([a[0] + (b[0] - a[0]) * k / 20, a[1] + w]); assert.ok(close(region, q), f.farmer); assert.ok(mayspray(q)); } } from = l.to; }
  }
});
test('the scan covers the whole booked area', () => {
  for (const f of FIELDS) {
    const region = [f.poly], local = [f.poly.map(f.ax.to)], rows = scanPlan(f, region).filter(l => l.cam).map(l => f.ax.to(l.to)[1]), vs = local[0].map(p => p[1]);
    for (let v = Math.min(...vs) + .2; v < Math.max(...vs); v += .5) if (spans(local, v).length) assert.ok(rows.some(r => Math.abs(r - v) <= PHOTO.across / 2), `${f.farmer}: gap at ${v}`);
  }
});
test('a neighbour never appears in a photo', () => {
  const f = FIELDS[1], region = regionOf(f, [0]), local = region.map(p => p.map(f.ax.to)), [u, v] = local[0][1], p = photo(f, region, u, v); let seen = 0;
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (p.data[(j * p.w + i) * 4 + 3]) { seen++; assert.ok(insideAny(local, [u + (i + .5) * PHOTO.px - PHOTO.along / 2, v + (j + .5) * PHOTO.px - PHOTO.across / 2])); } else assert.equal(p.data[(j * p.w + i) * 4], 0);
  assert.ok(seen > 0 && p.hidden > 0); assert.equal(seen + p.hidden, p.w * p.h);
});
test('yellow plants are found and green ones are left alone', () => {
  let right = 0, wrong = 0, missed = 0;
  for (const f of FIELDS.slice(0, 4)) { const { s } = start(f.id, [0, 1, 2, 3, 4, 5], 77), j = s.job; finish(s); const local = [f.poly.map(f.ax.to)]; for (let u = 0; u < 75; u++) for (let v = -80; v < 80; v++) { if (!insideAny(local, [u + .5, v + .5])) continue; const sick = yellowness(f, u + .5, v + .5, 77) > .5, seen = j.cells.has(u + ',' + v); if (sick && seen) right++; else if (seen) wrong++; else if (sick) missed++; } }
  assert.ok(right / (right + missed) > .85, 'found ' + right / (right + missed)); assert.ok(right / (right + wrong) > .95);
  const grey = { data: new Uint8ClampedArray(84 * 112 * 4).fill(128), w: 84, h: 112, u: 0, v: 0 }; assert.equal(detect(grey).length, 0);
});
test('a low battery sends each drone home, and it finishes the job afterwards', () => {
  const plain = start(3, [0, 1, 2, 3, 4, 5]); finish(plain.s);
  const { s, b } = start(3, [0, 1, 2, 3, 4, 5]), hit = {}; let lowest = 1;
  finish(s, () => { for (const d of [s.megha, s.aakash]) { if (!hit[d.key] && (d.cam || d.pump) && s.job && (d === s.megha ? s.job.photos > 15 : s.job.litres > .1)) { hit[d.key] = 1; s.drain(d); } lowest = Math.min(lowest, d.battery); } });
  assert.equal(s.megha.trips, 2); assert.equal(s.aakash.trips, 2); assert.ok(lowest > .1, 'lowest battery ' + lowest);
  assert.equal(b.report.yellow, plain.b.report.yellow); assert.ok(Math.abs(b.report.litres - plain.b.report.litres) < .02);
});
test('wind keeps the sprayer on the ground, and brings it home when it rises', () => {
  const { s, b } = start(6, [0, 1, 2, 3, 4, 5]); s.wind = 5;
  for (let i = 0; i < 8000; i++) { s.step(.25); assert.ok(!s.aakash.pump); }
  assert.equal(b.status, 'scanning'); assert.equal(s.aakash.state, 'ready'); s.wind = 1;
  while (!s.aakash.pump) s.step(.25);
  s.wind = 5; s.step(.25); for (let i = 0; i < 8000; i++) { s.step(.25); assert.ok(!s.aakash.pump); } assert.equal(s.aakash.z, 0);
  s.wind = 1; finish(s); assert.equal(b.status, 'done');
  const w = new Service(), c = w.bookings.book({ farmer: 1, parts: [0], slot: '06:00' }); w.bookings.pay(c.id, { ref: 'x', booking: c.id, amount: c.price }); w.wind = 12; assert.throws(() => w.send(c.id), /wind/);
});
test('a healthy field is scanned but not sprayed', () => { const f = FIELDS[0], p = sprayPlan(f, [f.poly], []); assert.equal(p.legs.length, 0); assert.equal(p.litres, 0); });
test('mission files switch the camera and pump off again and end with a return', () => {
  const f = FIELDS[2], text = mission(scanPlan(f, [f.poly])), rows = text.trim().split('\n').slice(1).map(r => r.split('\t').map(Number));
  assert.ok(text.startsWith('QGC WPL 110\n')); rows.forEach((r, i) => { assert.equal(r.length, 12); assert.equal(r[0], i); });
  const cam = rows.filter(r => r[3] === 206).map(r => r[4]); assert.ok(cam.length > 1); assert.equal(cam.at(-1), 0); assert.equal(rows.at(-1)[3], 20); assert.equal(rows[1][3], 22);
});
