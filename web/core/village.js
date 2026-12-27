// The example village: eight fields, one charging station. Names are made up. Distances are in metres.
import { area, axes, lerp } from './geo.js';

export const ACRE = 4046.86;
export const STATION = { megha: [-6, -24], aakash: [6, -24] };       // the two charging pads
export const POND = { at: [19, -70], r: 14 };
export const HOUSES = [[-22, 24], [-9, 40], [12, 28], [24, 46], [-24, 58], [6, 62], [-26, -48], [-20, -72]];
export const HOME = { lat: 12.5, lon: 79.9, alt: 60 };                // example place. Change it before using a flight plan

const field = (id, farmer, crop, tall, poly) => ({ id, farmer, crop, tall, poly, acres: area(poly) / ACRE, ax: axes(poly), plots: plots(poly) });

// Every field is split into 6 parts, so a farmer can book only the part that needs help.
function plots([a, b, c, d]) {
  const at = (s, t) => lerp(lerp(a, b, s), lerp(d, c, s), t), out = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) out.push([at(i / 3, j / 2), at((i + 1) / 3, j / 2), at((i + 1) / 3, (j + 1) / 2), at(i / 3, (j + 1) / 2)]);
  return out;
}

export const FIELDS = [
  field(1, 'Murugan', 'Paddy', .7, [[-180, 16], [-112, 14], [-110, 84], [-176, 90]]),
  field(2, 'Selvi', 'Groundnut', .4, [[-104, 14], [-38, 13], [-42, 80], [-102, 84]]),
  field(3, 'Kannan', 'Chilli', .8, [[36, 13], [104, 15], [106, 86], [40, 78]]),
  field(4, 'Lakshmi', 'Cotton', 1, [[112, 15], [178, 13], [182, 88], [114, 87]]),
  field(5, 'Arumugam', 'Maize', 1.8, [[-178, -14], [-110, -15], [-108, -86], [-180, -82]]),
  field(6, 'Meena', 'Tomato', .8, [[-102, -15], [-40, -14], [-38, -76], [-100, -86]]),
  field(7, 'Raja', 'Paddy', .7, [[40, -14], [102, -14], [100, -88], [42, -80]]),
  field(8, 'Valli', 'Brinjal', .8, [[110, -14], [180, -15], [176, -84], [108, -88]]),
];
export const fieldOf = id => FIELDS.find(f => f.id === id);
export const acresOf = (f, parts) => parts.reduce((s, i) => s + area(f.plots[i]), 0) / ACRE;
export const regionOf = (f, parts) => parts.map(i => f.plots[i]);
