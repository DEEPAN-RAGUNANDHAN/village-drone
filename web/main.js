// The booking app beside the village. All rules live in core/, this file only asks and shows.
import { FIELDS, acresOf, fieldOf } from './core/village.js';
import { SLOTS, priceOf } from './core/bookings.js';
import { SPEC, Service } from './core/service.js';
import { scanPlan } from './core/plan.js';
import { mission } from './core/ardupilot.js';
import { World } from './scene.js';

const $ = s => document.querySelector(s), page = $('#page'), s = new Service({ seed: 1 }), ALL = [0, 1, 2, 3, 4, 5];
let world; try { world = new World($('#c'), $('#names'), s); } catch { document.body.classList.add('flat'); }
let tab = 'book', step = 1, farmer = null, parts = new Set(), slot = null, open = null, ref = 1, speed = 8, base = 6 * 60 + 40, auto = true, links = [], lastLog = 0, seenShot = null, lastSpray = null;
const receipt = b => ({ ref: 'demo-' + ref++, booking: b.id, amount: b.price });      // stands in for a real payment service

// Other farmers who booked before you
for (const [f, p, t, paid] of [[2, [0, 1, 3, 4], '07:00', 1], [7, ALL, '09:00', 0], [5, [2], '16:00', 1]]) { const b = s.bookings.book({ farmer: f, parts: p, slot: t }); if (paid) s.bookings.pay(b.id, receipt(b)); }

const rs = n => '₹' + n.toLocaleString('en-IN'), ac = a => a.toFixed(2) + ' acre', litres = l => l < 1 ? Math.round(l * 1000) + ' ml' : l.toFixed(1) + ' litres';
const TAG = { 'not paid': ['Not paid', ''], paid: ['Paid', 'paid'], scanning: ['Flying', 'fly'], spraying: ['Flying', 'fly'], done: ['Done', 'done'], cancelled: ['Cancelled', ''] };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function map(f, chosen, live) {
  const xs = f.poly.map(p => p[0]), ys = f.poly.map(p => p[1]), x0 = Math.min(...xs) - 2, y1 = Math.max(...ys) + 2, w = Math.max(...xs) - x0 + 2, h = y1 - Math.min(...ys) + 2;
  return `<svg class="map" viewBox="0 0 ${w} ${h}" role="group" aria-label="${f.farmer}'s field in 6 parts">${f.plots.map((p, i) => { const q = p.map(([x, y]) => [(x - x0).toFixed(1), (y1 - y).toFixed(1)]), c = [q.reduce((a, b) => a + +b[0], 0) / 4, q.reduce((a, b) => a + +b[1], 0) / 4]; return `<polygon points="${q.join(' ')}" aria-checked="${chosen.has(i)}" aria-label="Part ${i + 1}" role="${live ? 'checkbox' : 'img'}" ${live ? `tabindex="0" data-do="part" data-v="${i}"` : ''}/><text x="${c[0]}" y="${c[1] + 2.5}">${i + 1}</text>`; }).join('')}</svg>`;
}
const back = n => `<p class="step"><span>Step ${n} of 4</span>${n > 1 ? '<button data-do="back">Back</button>' : ''}</p>`;

const SCREENS = {
  book() {
    const f = farmer && fieldOf(farmer), a = f ? acresOf(f, [...parts]) : 0;
    if (step === 1) return `${back(1)}<h2 tabindex="-1">Who is booking?</h2><p class="dim">Choose a farmer, or tap a field in the village.</p><div class="pick">${FIELDS.map(f => `<button data-do="farmer" data-v="${f.id}" aria-pressed="${farmer === f.id}"><b>${f.farmer}</b><span>${f.crop}, ${ac(f.acres)}</span></button>`).join('')}</div>`;
    if (step === 2) return `${back(2)}<h2 tabindex="-1">Which part of ${f.farmer}'s field?</h2><p class="dim">Tap the parts that need help. The drones work only there.</p>${map(f, parts, true)}<p><b>${parts.size ? `${plural(parts.size, 'part')}, ${ac(a)}` : 'No part chosen yet'}</b></p><button class="alt" data-do="whole">${parts.size === 6 ? 'Clear all parts' : 'Choose the whole field'}</button><button class="go" data-do="next" ${parts.size ? '' : 'disabled'}>Choose a time</button>`;
    if (step === 3) return `${back(3)}<h2 tabindex="-1">When should they come?</h2><p class="dim">One pair of drones serves the whole village, so each time goes to one farmer.</p><div class="pick">${SLOTS.map(t => `<button data-do="slot" data-v="${t}" ${s.bookings.taken(t) ? 'disabled' : ''}><b>${t}</b><span>${s.bookings.taken(t) ? 'Taken' : 'Free'}</span></button>`).join('')}</div>`;
    return `${back(4)}<h2 tabindex="-1">Pay to unlock the drones</h2><dl><div><dt>Farmer</dt><dd>${f.farmer}</dd></div><div><dt>Area</dt><dd>${parts.size === 6 ? 'Whole field' : 'Part ' + [...parts].sort().map(i => i + 1).join(', ')}, ${ac(a)}</dd></div><div><dt>Time</dt><dd>${slot}</dd></div><div class="sum"><dt>To pay</dt><dd>${rs(priceOf(a))}</dd></div></dl><button class="go" data-do="paynew">Pay ${rs(priceOf(a))} (demo)</button><button class="alt" data-do="later">Book now, pay later</button><p class="note">This is a demo payment with an example price. No money moves.</p>`;
  },
  today() {
    if (open) return SCREENS.one(s.bookings.get(open));
    return `<h2 tabindex="-1">Today's bookings</h2><p class="dim">Choose a farmer to see the area they booked.</p><ul class="list">${s.bookings.list.map(b => `<li><button data-do="open" data-v="${b.id}"><time>${b.slot}</time><span><b>${fieldOf(b.farmer).farmer}</b><small>${ac(b.acres)}, ${fieldOf(b.farmer).crop.toLowerCase()}</small></span><span class="tag ${TAG[b.status][1]}">${TAG[b.status][0]}</span></button></li>`).join('')}</ul><button class="go" data-do="new">Book for another farmer</button>`;
  },
  one(b) {
    const f = fieldOf(b.farmer), top = `<p class="step"><span>${b.slot}, ${ac(b.acres)}</span><button data-do="list">All bookings</button></p><h2 tabindex="-1">${f.farmer}, ${f.crop.toLowerCase()}</h2>`;
    if (b.status === 'scanning' || b.status === 'spraying') return SCREENS.fly(b, f);
    if (b.status === 'done') return SCREENS.done(b, f);
    if (b.status === 'cancelled') return top + `<p class="note">This booking was cancelled, so ${b.slot} is free again.${b.receipt ? ` ${rs(b.price)} goes back to ${f.farmer} (demo).` : ''}</p>`;
    const why = s.whyNot(b.id);
    return `${top}${map(f, new Set(b.parts), false)}${b.status === 'not paid' ? `<p class="note lock"><b>Locked.</b> The drones cannot take off until this is paid.</p><button class="go" data-do="pay">Pay ${rs(b.price)} (demo)</button><button class="go" disabled>Send the drones</button>` : `<p class="note ok"><b>Paid ${rs(b.price)}.</b> ${why || 'The drones are unlocked for this area only.'}</p><button class="go" data-do="send" ${why ? 'disabled' : ''}>Send the drones</button>`}<button class="alt" data-do="cancel">Cancel this booking</button>`;
  },
  fly(b, f) {
    return `<h2 tabindex="-1">Working on ${f.farmer}'s field</h2><p class="dim" id="log" aria-hidden="true"></p><div class="two">${['megha', 'aakash'].map(k => `<div class="card" id="k-${k}"><h3>${SPEC[k].name}</h3><p class="do"></p><p>Battery <b class="bt"></b></p><div class="bar"><i class="bb"></i></div>${k === 'aakash' ? '<p>Tank <b class="tk"></b></p><div class="bar"><i class="mix"></i></div>' : '<p>Yellow spots <b class="yl">0</b></p>'}</div>`).join('')}</div><figure><canvas id="shot" width="112" height="84" role="img" aria-label="Megha's latest photo"></canvas><figcaption id="cap">Megha's camera is off until it reaches the paid area.</figcaption></figure><div class="try"><button data-do="drain">Drain the battery</button><button data-do="wind" aria-pressed="${s.wind > 3}">Strong wind</button><div class="speed" role="group" aria-label="Speed">${[1, 8, 20].map(x => `<button data-do="speed" data-v="${x}" aria-pressed="${speed === x}">${x === 1 ? 'Real speed' : x + 'x faster'}</button>`).join('')}</div></div>`;
  },
  done(b, f) {
    const r = b.report; return `<h2 tabindex="-1">${f.farmer}'s field is done</h2><p class="dim">Megha found the yellow plants${r.litres ? ' and Aakash sprayed them' : ''}. Both drones are back and charging.</p><dl><div><dt>Area checked</dt><dd>${ac(r.acres)}</dd></div><div><dt>Yellow spots found</dt><dd>${r.yellow}</dd></div><div><dt>Spray used</dt><dd>${litres(r.litres)}</dd></div><div><dt>Spraying everything would use</dt><dd>${litres(r.everywhere)}</dd></div><div><dt>Time taken, charging included</dt><dd>${Math.max(1, Math.round(r.minutes))} min</dd></div><div><dt>Neighbours' land in the photos</dt><dd>Blacked out</dd></div></dl>${r.byHand ? `<p class="note">${plural(r.byHand, 'yellow spot')} too close to the border, a house or the pond ${r.byHand === 1 ? 'was' : 'were'} left to spray by hand.</p>` : ''}<button class="go" data-do="new">Book for another farmer</button><button class="alt" data-do="list">Today's bookings</button>${links.map(([n, u]) => `<a class="alt" href="${u}" download="${n}">Flight plan: ${n.startsWith('megha') ? 'Megha' : 'Aakash'}</a>`).join('')}<p class="dim" style="margin-top:12px">The plans open in Mission Planner. They use an example place, so set your own before any real flight.</p>`;
  },
  how() {
    return `<h2 tabindex="-1">One pair of drones for the whole village</h2><ol class="how"><li><b>Book.</b> A farmer picks their name, the part of their field and a free time.</li><li><b>Pay.</b> The drones stay locked until that booking is paid.</li><li><b>Megha looks.</b> It flies rows over the paid area and takes photos. Anything outside is blacked out before the computer checks the photo.</li><li><b>Yellow plants are marked.</b> Each photo is checked leaf by leaf for yellow.</li><li><b>Aakash sprays.</b> Its pump runs only over the yellow spots, never near the pond or houses.</li><li><b>Both go home to charge.</b> If a battery runs low halfway, the drone charges and then carries on from the same spot.</li></ol><p class="note">This is a working simulator, not real drones. The village, names and prices are made up. A real flight needs approval, a trained pilot and the rules on the pesticide label.</p><p class="note">Drones are drawn larger than life so you can see them. Charging is shown much faster than it is.</p><p><a href="https://github.com/DEEPAN-RAGUNANDHAN/village-drone" target="_blank" rel="noopener">See the code on GitHub</a></p>`;
  },
};
function show(focus = true) {
  page.innerHTML = SCREENS[tab](); if (focus) { page.scrollTop = 0; page.querySelector('h2')?.focus({ preventScroll: true }); } seenShot = null;
  document.querySelectorAll('nav button').forEach(b => b.dataset.t === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (s.job) return;                                                   // the 3D view stays on the field being worked on
  const b = tab === 'today' && open ? s.bookings.get(open) : null;
  if (b?.status === 'done') return; if (b) world?.choose(fieldOf(b.farmer), b.parts, b.status === 'paid'); else if (tab === 'book' && farmer && step > 1) world?.choose(fieldOf(farmer), [...parts]); else world?.choose(null);
}
const say = t => { $('#live').textContent = t; };
function camera(m, mine) { if (mine) auto = false; if (world) { if (world.mode !== m) world.far = 1; world.mode = m; } document.querySelectorAll('#cams button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === m)); }

const DO = {
  farmer(v) { farmer = +v; parts = new Set(); step = 2; }, back() { step--; }, next() { step = 3; }, slot(v) { slot = v; step = 4; },
  part(v) { parts.has(+v) ? parts.delete(+v) : parts.add(+v); return 'stay'; }, whole() { parts = new Set(parts.size === 6 ? [] : ALL); return 'stay'; },
  later() { open = s.bookings.book({ farmer, parts: [...parts], slot }).id; tab = 'today'; fresh(); }, paynew() { DO.later(); DO.pay(); },
  pay() { const b = s.bookings.get(open); s.bookings.pay(b.id, receipt(b)); say('Paid. The drones are unlocked.'); }, cancel() { s.bookings.cancel(open); }, open(v) { open = +v; }, list() { open = null; tab = 'today'; }, new() { tab = 'book'; open = null; fresh(); camera('village'); world && (world.wave = false); },
  send() { const b = s.bookings.get(open), f = fieldOf(b.farmer); s.send(open); base = +b.slot.slice(0, 2) * 60; lastLog = 0; lastSpray = null; auto = true; world?.choose(f, b.parts, true); if (world) world.wave = false; camera('megha'); },
  drain() { const d = s.aakash.state === 'flying' ? s.aakash : s.megha; s.drain(d); return 'none'; }, wind() { s.wind = s.wind > 3 ? 1.5 : 5; return 'stay'; }, speed(v) { speed = +v; return 'stay'; },
};
function fresh() { step = 1; farmer = null; parts = new Set(); slot = null; }
function act(e) {
  const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; const { do: k, v } = b.dataset;
  try { const r = DO[k](v); if (r === 'none') return; const top = page.scrollTop; show(r !== 'stay'); if (r === 'stay') { page.scrollTop = top; page.querySelector(`[data-do="${k}"]${v === undefined ? '' : `[data-v="${v}"]`}`)?.focus({ preventScroll: true }); } } catch (err) { say(err.message); show(false); page.insertAdjacentHTML('afterbegin', `<p class="note lock">${err.message}</p>`); }
}
page.addEventListener('click', act); page.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.tagName === 'polygon') { e.preventDefault(); act(e); } });
document.querySelectorAll('nav button').forEach(b => b.onclick = () => { tab = b.dataset.t; if (tab === 'today') open = s.job ? s.job.b.id : null; show(); });
document.querySelectorAll('#cams button').forEach(b => b.onclick = () => camera(b.dataset.c, true));
if (world) world.onpick = (f, part) => { if (s.job || tab !== 'book' || step > 2) return; if (step === 2 && f.id === farmer && part >= 0) { DO.part(part); show(false); } else { DO.farmer(f.id); show(false); } };

function update() {
  const m = base + (s.job ? (s.time - s.job.start) / 60 : 0); $('#clock').textContent = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0'); $('#windt').textContent = `Wind ${s.wind} m/s, ${s.wind > 3 ? 'too strong to spray' : 'calm'}`;
  if (!s.job || !$('#k-megha')) return; const log = s.log.at(-1); $('#log').textContent = log ? log.text + '.' : '';
  for (const k of ['megha', 'aakash']) { const d = s[k], c = $('#k-' + k), q = z => c.querySelector(z); c.classList.toggle('on', d.state === 'flying'); q('.do').textContent = d.doing; q('.bt').textContent = Math.round(d.battery * 100) + '%'; q('.bb').style.transform = `scaleX(${d.battery})`; q('.bb').classList.toggle('low', d.battery < .3); if (k === 'aakash') { q('.tk').textContent = litres(d.tank); q('.mix').style.transform = `scaleX(${d.need ? Math.min(1, d.tank / d.need) : 0})`; } else q('.yl').textContent = s.job.cells.size; }
  const p = s.shot; if (p && p !== seenShot) {
    seenShot = p; const c = $('#shot'), k = c.getContext('2d'), i = document.createElement('canvas'); i.width = p.w; i.height = p.h; i.getContext('2d').putImageData(new ImageData(p.data, p.w, p.h), 0, 0); c.width = 448; c.height = 336; k.fillStyle = '#0c140f'; k.fillRect(0, 0, 448, 336); k.imageSmoothingEnabled = false; k.translate(0, 336); k.rotate(-Math.PI / 2); k.scale(4, 4); k.drawImage(i, 0, 0);
    k.strokeStyle = '#ff3b1f'; k.lineWidth = .7; for (const o of p.found) k.strokeRect((o.u - p.u + 5.25) * 8, (o.v - p.v + 7) * 8, 8, 8); $('#cap').textContent = `Photo ${p.n}: ${p.found.length ? plural(p.found.length, 'yellow spot') + ' marked in red' : 'all green'}.${p.hidden ? ' Black is outside the paid area.' : ''}`;
  }
}
let last = performance.now(), tick = 0, shotDrawn = null;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now; const job = s.job;
  const resting = [s.megha, s.aakash].some(d => d.state === 'charging') && ![s.megha, s.aakash].some(d => d.state === 'flying'), waiting = resting && !(s.wind > 3 && s.aakash.state === 'charging' && s.aakash.battery >= .95);
  let left = dt * speed * (waiting ? 60 : 1); while (left > 1e-6) { const t = Math.min(.2, left); s.step(t); left -= t; if (s.shot && s.shot !== shotDrawn && s.job) { shotDrawn = s.shot; world?.photographed(s.shot); } const a = s.aakash; if (a.pump) { if (lastSpray) world?.sprayed(lastSpray, a.at); lastSpray = [...a.at]; } else lastSpray = null; }
  if (auto && s.job) { if (s.job.b.status === 'spraying' && world?.mode === 'megha') camera('aakash'); }
  if (s.log.length !== lastLog && s.log.length) { lastLog = s.log.length; say(s.log.at(-1).text); }
  if (job && !s.job) {                                                // just finished
    links.forEach(l => URL.revokeObjectURL(l[1])); links = [['megha.waypoints', scanPlan(job.f, job.region), 7], ['aakash.waypoints', job.plan.legs, 7]].filter(l => l[1].length).map(([n, legs, every]) => [n, URL.createObjectURL(new Blob([mission(legs, { every })], { type: 'text/plain' }))]);
    base += Math.ceil(job.b.report.minutes); if (world) world.wave = true; if (auto) camera('village'); if (tab === 'today') { open = job.b.id; show(); }
  }
  world?.frame(dt); if (now - tick > 160) { tick = now; update(); }
}
show(false); update(); requestAnimationFrame(loop); window.demo = { s, world };
