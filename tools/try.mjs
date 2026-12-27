// Runs every farmer's field through the whole service, without the 3D view, and writes the results.
import { mkdirSync, writeFileSync } from 'node:fs';
import { Service } from '../web/core/service.js';
import { FIELDS } from '../web/core/village.js';
import { yellowness } from '../web/core/crop.js';
import { insideAny } from '../web/core/geo.js';
import { mission } from '../web/core/ardupilot.js';
import { scanPlan } from '../web/core/plan.js';

const here = new URL('../docs/', import.meta.url), sum = { fields: 0, acres: 0, litres: 0, everywhere: 0, byHand: 0, breaches: 0, right: 0, wrong: 0, missed: 0, minutes: 0, trips: 0 };
mkdirSync(here, { recursive: true });
for (let seed = 1; seed <= 10; seed++) for (const f of FIELDS) {
  const s = new Service({ seed }), b = s.bookings.book({ farmer: f.id, parts: [0, 1, 2, 3, 4, 5], slot: '07:00' });
  s.bookings.pay(b.id, { ref: 'test-' + b.id, booking: b.id, amount: b.price }); s.send(b.id);
  for (let i = 0; i < 2e5 && s.job; i++) s.step(.25);
  const { cells, plan } = s.last, r = b.report, local = f.poly.map(f.ax.to), us = local.map(p => p[0]), vs = local.map(p => p[1]);
  sum.fields++; for (const k of ['acres', 'litres', 'everywhere', 'byHand', 'breaches', 'minutes']) sum[k] += r[k]; sum.trips += s.megha.trips + s.aakash.trips;
  for (let u = Math.floor(Math.min(...us)); u < Math.max(...us); u++) for (let v = Math.floor(Math.min(...vs)); v < Math.max(...vs); v++) {
    if (!insideAny([local], [u + .5, v + .5])) continue;
    const sick = yellowness(f, u + .5, v + .5, seed) > .5, seen = cells.has(u + ',' + v); if (sick && seen) sum.right++; else if (seen) sum.wrong++; else if (sick) sum.missed++;
  }
  if (seed === 1 && f.id === 3) { writeFileSync(new URL('megha-example.waypoints', here), mission(scanPlan(f, [f.poly]))); writeFileSync(new URL('aakash-example.waypoints', here), mission(plan.legs)); }
}
const out = { runs: sum.fields, minutesPerField: +(sum.minutes / sum.fields).toFixed(1), flightsPerField: +(sum.trips / sum.fields).toFixed(2), litresPerAcre: +(sum.litres / sum.acres).toFixed(2), litresPerAcreEverywhere: +(sum.everywhere / sum.acres).toFixed(2), lessSpray: +(100 * (1 - sum.litres / sum.everywhere)).toFixed(1), yellowFoundPercent: +(100 * sum.right / (sum.right + sum.missed)).toFixed(1), markedYellowAndReallyYellowPercent: +(100 * sum.right / (sum.right + sum.wrong)).toFixed(1), spotsLeftForHandPercent: +(100 * sum.byHand / (sum.right + sum.wrong)).toFixed(1), timesOutsidePaidArea: sum.breaches };
writeFileSync(new URL('results.json', here), JSON.stringify(out, null, 2) + '\n'); console.log(out);
