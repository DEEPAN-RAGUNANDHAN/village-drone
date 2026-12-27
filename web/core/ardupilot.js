// Writes a flight as a mission file that Mission Planner and other ArduPilot tools can open.
import { HOME } from './village.js';

const CMD = { waypoint: 16, home: 20, takeoff: 22, speed: 178, camera: 206, sprayer: 216 };
export const place = ([x, y], home = HOME) => [home.lat + y / 111320, home.lon + x / (111320 * Math.cos(home.lat * Math.PI / 180))];

export function mission(legs, { every = 7, home = HOME } = {}) {
  const rows = []; let cam = false, pump = false, speed = 0;
  const add = (cmd, p = [], at = [0, 0], alt = 0) => rows.push([rows.length, rows.length ? 0 : 1, rows.length ? 3 : 0, cmd, ...[0, 1, 2, 3].map(i => (p[i] || 0).toFixed(6)), at[0].toFixed(7), at[1].toFixed(7), alt.toFixed(2), 1].join('\t'));
  add(CMD.waypoint, [], [home.lat, home.lon], home.alt);
  legs.forEach((l, i) => {
    if (!i) return add(CMD.takeoff, [], [0, 0], l.z);
    if (l.z === 0) return;                                            // the return command lands it
    if (!!l.cam !== cam) add(CMD.camera, [(cam = !!l.cam) ? every : 0]);
    if (!!l.pump !== pump) add(CMD.sprayer, [(pump = !!l.pump) ? 1 : 0]);
    if (l.speed !== speed) add(CMD.speed, [1, speed = l.speed, -1]);
    add(CMD.waypoint, [], place(l.to, home), l.z);
  });
  add(CMD.home);
  return 'QGC WPL 110\n' + rows.join('\n') + '\n';
}
