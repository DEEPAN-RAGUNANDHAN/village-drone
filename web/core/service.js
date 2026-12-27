// Runs the two drones: launch checks, flying, photos, spraying, going home to charge, and carrying on where they stopped.
import { dist, insideAny } from './geo.js';
import { ACRE, STATION, fieldOf, regionOf } from './village.js';
import { photo } from './crop.js';
import { detect } from './detect.js';
import { AAKASH, MEGHA, mayspray, scanPlan, sprayPlan } from './plan.js';
import { Bookings } from './bookings.js';

export const WIND = { spray: 3, fly: 8 };                              // m/s. Above the first Aakash waits, above the second Megha waits too
export const RESERVE = .2;                                            // battery that is never used for work
// Estimates for drones of this size, not measurements.
export const SPEC = {
  megha: { ...MEGHA, name: 'Megha', kg: 1.4, watts: 150, wh: 77 },
  aakash: { ...AAKASH, name: 'Aakash', kg: 15, watts: 1350, wh: 1000, tank: 10 },
};
const FULL_CHARGE = 1800;                                             // seconds from empty to full on the pad

class Drone {
  constructor(key) { Object.assign(this, { key, spec: SPEC[key], home: STATION[key], at: [...STATION[key]], z: 0, battery: 1, tank: 0, legs: [], state: 'ready', doing: 'Ready on its pad', cam: false, pump: false, trips: 0 }); }
  watts() { return this.spec.watts * ((this.spec.kg + this.tank) / this.spec.kg) ** 1.5; }       // hovering power grows with weight
  toHome() { return (dist(this.at, this.home) / this.spec.fast + (Math.abs(this.spec.travel - this.z) + this.spec.travel) / 2.5) * this.watts() / 3600 / this.spec.wh; }
}

export class Service {
  constructor({ seed = 1 } = {}) { Object.assign(this, { seed, bookings: new Bookings(), megha: new Drone('megha'), aakash: new Drone('aakash'), wind: 1.5, job: null, time: 0, log: [], shot: null }); }
  say(text) { this.log.push({ t: this.time, text }); }

  whyNot(id) {
    return this.bookings.whyLocked(id) || (this.job ? 'The drones are busy with another field.' : null) || (this.wind > WIND.fly ? 'The wind is too strong to fly.' : null);
  }
  send(id) {
    const why = this.whyNot(id); if (why) throw Error(why);
    const b = this.bookings.get(id), f = fieldOf(b.farmer), region = regionOf(f, b.parts), legs = scanPlan(f, region);
    b.status = 'scanning'; this.log = []; this.shot = null;
    this.job = { b, f, region, cells: new Map(), photos: 0, hidden: 0, sprayed: 0, litres: 0, since: 0, start: this.time, scan: legs.filter(l => l.cam).length, plan: null, breaches: 0 };
    this.fly(this.megha, legs); this.say(`Megha takes off for ${f.farmer}'s field`);
    return this.job;
  }
  fly(d, legs) { d.legs = legs.map(l => ({ ...l })); d.state = 'flying'; d.trips++; }

  // Go home now, remember the rest of the work, and come back to this exact spot.
  recall(d, why) {
    const T = d.spec.travel, v = d.spec.fast, rest = d.legs, here = [...d.at], z = d.z;
    if (rest[0].doing === 'Flying back' || rest[0].doing === 'Landing') return;
    d.back = { why, legs: [{ to: d.home, z: T, speed: v, doing: 'Taking off again' }, { to: here, z: T, speed: v, doing: 'Going back to where it stopped' }, ...(z < T ? [{ to: here, z, speed: v, doing: 'Going back to where it stopped' }] : []), ...rest] };
    d.legs = [{ to: here, z: T, speed: v, doing: why }, { to: d.home, z: T, speed: v, doing: why }, { to: d.home, z: 0, speed: v, doing: 'Landing to charge' }];
    this.say(`${d.spec.name}: ${why.toLowerCase()}`);
  }

  step(dt) { this.time += dt; this.drive(this.megha, dt); this.drive(this.aakash, dt); this.next(); }

  drive(d, dt) {
    d.cam = d.pump = false;
    if (d.state === 'charging' || d.state === 'ready') {
      d.battery = Math.min(1, d.battery + dt / FULL_CHARGE);
      if (d.state === 'charging' && d.battery >= .95 && (d !== this.aakash || this.wind <= WIND.spray) && this.wind <= WIND.fly) { d.tank = d.need || 0; const { legs } = d.back; d.back = null; this.say(`${d.spec.name} is charged and goes back to work`); this.fly(d, legs); }
      return;
    }
    let left = dt;
    while (left > 1e-9 && d.legs.length) {
      const l = d.legs[0], flat = dist(d.at, l.to), up = l.z - d.z, need = Math.max(flat / l.speed, Math.abs(up) / 2.5);
      if (!d.back) {
        if (d.battery < d.toHome() + RESERVE) { this.recall(d, 'Battery is low, going home to charge'); continue; }
        if (l.pump && d.tank <= .001) { this.recall(d, 'Tank is empty, going home to refill'); continue; }
        if (d === this.aakash && this.wind > WIND.spray) { this.recall(d, 'Too windy to spray, going home to wait'); if (d.back) continue; }
      }
      const t = Math.min(left, need), k = need ? t / need : 1, from = d.at;
      d.at = [d.at[0] + (l.to[0] - d.at[0]) * k, d.at[1] + (l.to[1] - d.at[1]) * k]; d.z += up * k; d.doing = l.doing || 'Flying to the next row'; d.cam = !!l.cam; d.pump = !!l.pump;
      d.battery = Math.max(0, d.battery - d.watts() * t / 3600 / d.spec.wh); left -= t;
      if (l.cam) this.look(d, dist(from, d.at), k === 1 || need <= t);
      if (l.pump) this.spray(d, dist(from, d.at));
      if (need <= t + 1e-9) { d.legs.shift(); if (!d.legs.length) this.landed(d); }
    }
  }
  landed(d) {
    d.z = 0; d.cam = d.pump = false;
    if (d.back) { d.state = 'charging'; d.doing = d.back.why.startsWith('Too windy') ? 'Waiting for the wind to drop' : 'Charging'; } else { d.state = 'ready'; d.tank = 0; d.doing = 'Back on its pad, charging'; }
  }
  look(d, moved, end) {
    const j = this.job; j.since += moved;
    if (j.since < d.spec.every && !end && j.photos) return;
    j.since = 0; j.photos++; if (!insideAny(j.region, d.at) && !this.edge(d.at)) j.breaches++;
    const [u, v] = j.f.ax.to(d.at), shot = photo(j.f, j.region, u, v, this.seed), found = detect(shot); j.hidden += shot.hidden;
    for (const c of found) j.cells.set(c.u + ',' + c.v, c);
    this.shot = { ...shot, found, n: j.photos };
  }
  edge(p) { return [[.1, 0], [-.1, 0], [0, .1], [0, -.1]].some(([a, b]) => insideAny(this.job.region, [p[0] + a, p[1] + b])); }   // a row ends exactly on the border
  spray(d, moved) {
    const j = this.job, litres = Math.min(d.tank, moved * d.spec.row * d.spec.dose / 1000); d.tank -= litres; j.litres += litres; j.sprayed += moved;
    if ((!insideAny(j.region, d.at) && !this.edge(d.at)) || !mayspray(d.at)) j.breaches++;
  }
  next() {
    const j = this.job; if (!j) return;
    if (j.b.status === 'scanning' && this.megha.state === 'ready') {
      if (!j.plan) { j.plan = sprayPlan(j.f, j.region, [...j.cells.values()]); this.say(`Megha is back. ${j.cells.size} yellow spots found`); }
      if (!j.plan.legs.length) return this.finish();
      if (this.wind > WIND.spray) { if (this.aakash.doing !== 'Waiting for the wind to drop') { this.aakash.doing = 'Waiting for the wind to drop'; this.say('Aakash waits. It is too windy to spray'); } return; }
      this.aakash.need = this.aakash.tank = Math.min(SPEC.aakash.tank, j.plan.litres * 1.1); j.b.status = 'spraying'; this.fly(this.aakash, j.plan.legs); this.say('Aakash takes off to spray only the yellow spots');
    } else if (j.b.status === 'spraying' && this.aakash.state === 'ready') this.finish();
  }
  finish() {
    const j = this.job, b = j.b; b.status = 'done';
    b.report = { acres: b.acres, photos: j.photos, yellow: j.cells.size, litres: j.litres, everywhere: b.acres * ACRE * AAKASH.dose / 1000, byHand: j.plan.byHand.length, minutes: (this.time - j.start) / 60, breaches: j.breaches };
    this.say('Finished. Both drones are on their pads'); this.job = null; this.last = j;
  }
  drain(d) { if (d.state === 'flying' && !d.back) d.battery = Math.min(d.battery, d.toHome() + RESERVE + .004); }
}
