// The 3D village. It only draws what the service says; it decides nothing.
import * as T from 'three';
import { FIELDS, HOUSES, POND, STATION, regionOf } from './core/village.js';
import { centre, inside, random } from './core/geo.js';
import { PHOTO, yellowness } from './core/crop.js';

const P = (x, y, h = 0) => new T.Vector3(x, h, -y);
const TOP = { Paddy: 1.25, Maize: 2.4, Groundnut: .95 }, small = Math.min(innerWidth, innerHeight) < 500;   // how tall each crop is drawn, and whether this is a phone
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .9, ...o });

// light both sides of a leaf the same way, so the undersides are not black
const thin = m => { const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; return m; };

function solid(tris, normals) {                                      // a mesh from a plain list of points, three per triangle
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(), 3));
  if (normals) g.setAttribute('normal', new T.Float32BufferAttribute(tris.map(() => normals).flat(), 3)); else g.computeVertexNormals();
  return g;
}
function leaves(n, h, w, lean) {                                     // a tuft of long leaves
  const t = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + (i % 2) * .4, c = Math.cos(a), s = Math.sin(a), at = (r, y, o) => [c * r - s * o, y, s * r + c * o]; t.push(at(.04, 0, -w), at(.04, 0, w), at(lean * .5, h * .7, w * .8), at(.04, 0, -w), at(lean * .5, h * .7, w * .8), at(lean * .5, h * .7, -w * .8), at(lean * .5, h * .7, -w * .8), at(lean * .5, h * .7, w * .8), at(lean, h * (i % 2 ? .86 : 1), 0)); }
  return solid(t, [0, 1, .15]);
}
function bush(h) { const g = new T.IcosahedronGeometry(1, small ? 0 : 1), p = g.attributes.position, r = random(5), seen = {}; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(), f = seen[k] ??= .8 + r() * .4; p.setXYZ(i, p.getX(i) * .72 * f, (p.getY(i) * .5 * f + .5) * h, p.getZ(i) * .72 * f); } g.computeVertexNormals(); return g; }

export class World {
  constructor(canvas, names, service) {
    Object.assign(this, { canvas, names, s: service, mode: 'village', yaw: -.5, pitch: .72, far: 1, focus: null, t: 0, tags: [] });
    const R = this.R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    const S = this.S = new T.Scene(); this.cam = new T.PerspectiveCamera(38, 1, 1, 1600); this.look = P(0, 0); this.eye = new T.Vector3(0, 260, 300); this.ratio = Math.min(devicePixelRatio, 1.75);
    const sky = document.createElement('canvas'); sky.width = 2; sky.height = 256; const k = sky.getContext('2d'), g = k.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#7fb7d8'); g.addColorStop(.55, '#d9e9e2'); g.addColorStop(1, '#f3ead2'); k.fillStyle = g; k.fillRect(0, 0, 2, 256); S.background = new T.CanvasTexture(sky); S.background.colorSpace = T.SRGBColorSpace; S.fog = new T.Fog('#dfe9dc', 380, 1000);
    S.add(new T.HemisphereLight('#dcefff', '#7d7a4c', 1.5)); const sun = new T.DirectionalLight('#fff0cf', 3); sun.position.set(190, 210, 90); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 150, bottom: -150, near: 40, far: 560 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .4; S.add(sun);
    this.land(); this.fields(); this.homes(); this.station(); this.megha = this.quad(); this.aakash = this.hexa(); this.extras(); this.controls(); this.resize(); new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
  }
  add(geo, m, x = 0, y = 0, z = 0, to = this.S, shadow = true) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; to.add(o); return o; }

  land() {
    const k = document.createElement('canvas'), n = random(3); k.width = k.height = 512; const x = k.getContext('2d'); x.fillStyle = '#a9b46a'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { const a = n() * 512, b = n() * 512, s = 6 + n() * 34; x.fillStyle = ['#94a85618', '#c3bb7a1c', '#7f9a4a18', '#c8b07c16'][i % 4]; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { x.beginPath(); x.ellipse(a + dx, b + dy, s, s * .6, i, 0, 7); x.fill(); } }
    const grass = new T.CanvasTexture(k); grass.wrapS = grass.wrapT = T.RepeatWrapping; grass.repeat.set(20, 20); grass.colorSpace = T.SRGBColorSpace; grass.anisotropy = 4; this.add(new T.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), mat('#fff', { map: grass }), 0, -.12, 0, this.S, false);
    const road = mat('#c9a878'); this.add(new T.PlaneGeometry(470, 8).rotateX(-Math.PI / 2), road, 0, .02, 0, this.S, false); this.add(new T.PlaneGeometry(9, 230).rotateX(-Math.PI / 2), road, 0, .03, 0, this.S, false);
    this.water = this.add(new T.CircleGeometry(POND.r, 40).rotateX(-Math.PI / 2), mat('#4f9db0', { roughness: .12, metalness: .25 }), POND.at[0], .06, -POND.at[1], this.S, false); this.add(new T.RingGeometry(POND.r, POND.r + 1.8, 40).rotateX(-Math.PI / 2), mat('#b99a68'), POND.at[0], .05, -POND.at[1], this.S, false);
    const hill = mat('#8fae8c'), r = random(11); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + r() * .3, d = 620 + r() * 160; const o = this.add(new T.SphereGeometry(1, 20, 10), hill, Math.cos(a) * d, -20, Math.sin(a) * d, this.S, false); o.scale.set(130 + r() * 90, 60 + r() * 70, 110 + r() * 60); }
    // coconut palms
    const spots = []; while (spots.length < 46) { const x = (r() - .5) * 460, y = (r() - .5) * 260; if (FIELDS.every(f => !inside(f.poly, [x, y]) && f.poly.every(p => Math.hypot(p[0] - x, p[1] - y) > 6)) && Math.abs(y) > 9 && Math.hypot(x - POND.at[0], y - POND.at[1]) > 17 && Math.hypot(x, y + 24) > 24 && HOUSES.every(h => Math.hypot(h[0] - x, h[1] - y) > 9) && (Math.abs(x) < 34 || Math.abs(y) > 94 || Math.abs(x) > 188)) spots.push([x, y, .8 + r() * .5, r() * 6]); }
    const trunk = new T.InstancedMesh(new T.CylinderGeometry(.22, .42, 11, 6).translate(0, 5.5, 0), mat('#8a7258'), spots.length), frond = [];
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, c = Math.cos(a), s = Math.sin(a), at = (q, y, o) => [c * q - s * o, y, s * q + c * o]; frond.push(at(0, 11, -.1), at(0, 11, .1), at(2.4, 12, .75), at(0, 11, -.1), at(2.4, 12, .75), at(2.4, 12, -.75), at(2.4, 12, -.75), at(2.4, 12, .75), at(5.2, 9.6, 0)); }
    const top = new T.InstancedMesh(solid(frond, [0, 1, 0]), thin(mat('#4f8a3c', { side: 2 })), spots.length), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    spots.forEach(([x, y, sc, a], i) => { m.compose(P(x, y), q.setFromAxisAngle(up, a), new T.Vector3(sc, sc, sc)); trunk.setMatrixAt(i, m); top.setMatrixAt(i, m); }); trunk.castShadow = top.castShadow = true; this.S.add(trunk, top);
    // grass between the fields
    const tuft = new T.InstancedMesh(leaves(5, .9, .09, .6), thin(mat('#8fa24c', { side: 2 })), small ? 500 : 1500); let i = 0; while (i < tuft.count) { const x = (r() - .5) * 440, y = (r() - .5) * 250; if (Math.abs(y) < 5.5 || Math.abs(x) < 6 || Math.hypot(x, y + 24) < 20 || Math.hypot(x - POND.at[0], y - POND.at[1]) < 17 || FIELDS.some(f => inside(f.poly, [x, y]))) continue; const s = .6 + r() * .9; tuft.setMatrixAt(i++, m.compose(P(x, y), q.setFromAxisAngle(up, r() * 6), new T.Vector3(s, s, s))); } tuft.receiveShadow = true; this.S.add(tuft);
  }

  fields() {
    const wind = this.wind = { value: 0 }, clock = this.clock = { value: 0 }, m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), col = new T.Color();
    const crop = mat('#fff', { side: 2, roughness: .8 }); crop.onBeforeCompile = s => { s.uniforms.wd = wind; s.uniforms.ck = clock; s.vertexShader = 'uniform float wd,ck;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.21+instanceMatrix[3].z*.16;transformed.x+=sin(ck*2.1+ph)*wd*position.y*.09;\n#endif'); }; thin(crop);
    const shape = { Paddy: () => leaves(9, 1.6, .17, 1.05), Maize: () => leaves(7, 3, .16, 1), Groundnut: () => bush(.9) }, hue = { Paddy: [96, .5, .4], Maize: [104, .48, .33], Groundnut: [112, .46, .33], Chilli: [122, .5, .28], Cotton: [106, .34, .37], Tomato: [116, .46, .31], Brinjal: [134, .34, .31] };
    for (const f of FIELDS) {
      const sh = new T.Shape(f.poly.map(p => new T.Vector2(...p))); this.add(new T.ShapeGeometry(sh).rotateX(-Math.PI / 2), mat(f.crop === 'Paddy' ? '#7d6a45' : '#94703f'), 0, .04, 0, this.S, false);
      f.poly.forEach((a, i) => { const b = f.poly[(i + 1) % 4], d = Math.hypot(b[0] - a[0], b[1] - a[1]), o = this.add(new T.BoxGeometry(d + 1, .7, 1), mat('#b28d58'), (a[0] + b[0]) / 2, .2, -(a[1] + b[1]) / 2, this.S, false); o.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); });
      const loc = f.poly.map(f.ax.to), us = loc.map(p => p[0]), vs = loc.map(p => p[1]), r = random(f.id), at = [], gap = 1.9; for (let v = Math.min(...vs) + 1.2; v < Math.max(...vs) - .8; v += gap) for (let u = Math.min(...us) + 1.2; u < Math.max(...us) - .8; u += gap) { const p = [u + (r() - .5) * .5, v + (r() - .5) * .3]; if (inside(loc, p) && inside(loc, [p[0] + .9, p[1]]) && inside(loc, [p[0] - .9, p[1]])) at.push(p); }
      const mesh = new T.InstancedMesh((shape[f.crop] || (() => bush(1.5)))(), crop, at.length); mesh.receiveShadow = true; const [h, sa, li] = hue[f.crop];
      at.forEach(([u, v], i) => { const y = yellowness(f, u, v, this.s.seed), [x, w] = f.ax.from([u, v]), sc = .85 + r() * .35; m.compose(P(x, w, .1), q.setFromAxisAngle(up, r() * 6), new T.Vector3(sc, sc * (1 - y * .22), sc)); mesh.setMatrixAt(i, m); mesh.setColorAt(i, col.setHSL((h + (r() - .5) * 12 + (47 - h) * y) / 360, sa + (.95 - sa) * y, li + (r() - .5) * .05 + (.52 - li) * y)); }); this.S.add(mesh);
      this.tag(f.farmer, () => P(...centre(f.poly), 9), f);
    }
  }
  tag(text, at, f) { const e = document.createElement('span'); e.textContent = text; if (!f) e.className = 'st'; this.names.append(e); this.tags.push({ e, at, f }); }

  homes() {
    const paint = ['#f3e3b8', '#a9d3c4', '#eeb7a4', '#b9cfe8', '#f5d27a', '#dcd7ee', '#f3e3b8', '#a9d3c4'], roof = mat('#b5563a'), dark = mat('#4b3a2c');
    HOUSES.forEach(([x, y], i) => { const g = new T.Group(), w = 9 + i % 3 * 1.5, d = 7.5; g.position.copy(P(x, y)); g.rotation.y = (i * 37 % 40 - 20) * .012 + (i % 2 ? Math.PI / 2 : 0); this.S.add(g); this.add(new T.BoxGeometry(w, 4.2, d), mat(paint[i]), 0, 2.1, 0, g); const a = d / 2 + 1, b = w / 2 + .9, h = 3.2, A = [-b, 0, -a], B = [b, 0, -a], C = [b, 0, a], D = [-b, 0, a], E = [-b + 1.6, h, 0], F = [b - 1.6, h, 0]; this.add(solid([D, C, F, D, F, E, B, A, E, B, E, F, A, D, E, C, B, F]), roof, 0, 4.1, 0, g); this.add(new T.BoxGeometry(1.6, 2.8, .2), dark, -1.5, 1.4, d / 2 + .05, g); this.add(new T.BoxGeometry(1.5, 1.2, .2), dark, 2, 2.4, d / 2 + .05, g); });
  }
  station() {
    const [ax, ay] = STATION.megha, [bx] = STATION.aakash, mid = (ax + bx) / 2, grey = mat('#d8d6cb'), green = mat('#145c38'); this.pads = {};
    this.add(new T.BoxGeometry(30, .7, 17), grey, mid, .3, -ay, this.S);
    for (const k of ['megha', 'aakash']) { const [x, y] = STATION[k], r = k === 'megha' ? 3.6 : 4.8; this.add(new T.CylinderGeometry(r, r + .3, .4, 40), mat('#2b3a33'), x, .8, -y); this.pads[k] = this.add(new T.TorusGeometry(r - .35, .2, 8, 48).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: '#39d07a' }), x, 1.05, -y, this.S, false); }
    this.add(new T.BoxGeometry(5, 5, 5), green, mid + 12, 3, -ay + 4.5); this.add(new T.BoxGeometry(5.8, .4, 5.8), grey, mid + 12, 5.7, -ay + 4.5); this.add(new T.CylinderGeometry(1.7, 1.7, 4, 20), mat('#3c86d6', { roughness: .5 }), mid - 12, 2.6, -ay + 5);
    this.tag('Charging station', () => P(mid, ay, 14));
  }
  rotors(g, n, reach, size) { const blades = [], disc = new T.MeshBasicMaterial({ color: '#23302a', transparent: true, opacity: .2, depthWrite: false }), dark = mat('#26332c'); for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.283, x = Math.cos(a) * reach, z = Math.sin(a) * reach, arm = this.add(new T.BoxGeometry(reach, .13, .16), dark, x / 2, .1, z / 2, g); arm.rotation.y = -a; this.add(new T.CylinderGeometry(.13, .15, .3, 10), dark, x, .22, z, g); this.add(new T.CircleGeometry(size, 24).rotateX(-Math.PI / 2), disc, x, .42, z, g, false); const b = this.add(new T.BoxGeometry(size * 1.9, .03, .12), dark, x, .41, z, g, false); b.rotation.y = i; blades.push(b); } return blades; }
  quad() { const g = new T.Group(); this.S.add(g); g.scale.setScalar(2); g.blades = this.rotors(g, 4, 1.05, .52); this.add(new T.SphereGeometry(.42, 24, 14).scale(1.25, .55, .85), mat('#fff', { roughness: .35 }), 0, .16, 0, g); this.add(new T.SphereGeometry(.17, 16, 12), mat('#111', { roughness: .15 }), .1, -.16, 0, g); for (const s of [-1, 1]) this.add(new T.BoxGeometry(.9, .05, .06), mat('#26332c'), 0, -.4, s * .38, g); g.foot = .85; return g; }
  hexa() { const g = new T.Group(); this.S.add(g); g.scale.setScalar(2.1); g.blades = this.rotors(g, 6, 1.5, .62); this.add(new T.CylinderGeometry(.5, .56, .34, 6), mat('#ff8a1f', { roughness: .4 }), 0, .18, 0, g); this.add(new T.CylinderGeometry(.36, .3, .62, 18), mat('#cfe4f7', { roughness: .3, transparent: true, opacity: .75 }), 0, -.28, 0, g); g.mix = this.add(new T.CylinderGeometry(.32, .27, .56, 18).translate(0, .28, 0), mat('#2f7fe0'), 0, -.56, 0, g, false); this.add(new T.BoxGeometry(.08, .06, 2.1), mat('#26332c'), 0, -.55, 0, g); for (const s of [-1, 1]) { this.add(new T.BoxGeometry(.08, .9, .08), mat('#26332c'), .5, -.45, s * .5, g).rotation.x = s * .2; this.add(new T.BoxGeometry(.08, .9, .08), mat('#26332c'), -.5, -.45, s * .5, g).rotation.x = s * .2; } g.foot = 1.9; return g; }

  extras() {
    const beam = new T.BufferGeometry(); beam.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(54), 3)); this.beam = new T.Mesh(beam, new T.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: .3, side: 2, depthWrite: false })); this.beam.frustumCulled = false; this.S.add(this.beam);
    this.wall = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { c: { value: new T.Color('#ffc928') } }, vertexShader: 'varying float h;void main(){h=position.y/15.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying float h;void main(){gl_FragColor=vec4(c,mix(.4,0.,h)+(h<.05?.45:0.));\n#include <colorspace_fragment>\n}' })); this.wall.visible = false; this.S.add(this.wall);
    const c = this.paint = document.createElement('canvas'); c.width = c.height = 800; this.tex = new T.CanvasTexture(c); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4; this.sheet = new T.Mesh(new T.PlaneGeometry(100, 100).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false })); this.sheet.visible = false; this.S.add(this.sheet);
    const n = 260; this.drops = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3).fill(-50), 3)), new T.PointsMaterial({ color: '#e4f3ff', size: .42, transparent: true, opacity: .85, depthWrite: false })); this.drops.frustumCulled = false; this.drops.v = new Float32Array(n * 3); this.drops.i = 0; this.S.add(this.drops);
    const g = this.farmer = new T.Group(), skin = mat('#7c4f33'); this.S.add(g); g.scale.setScalar(2.7); this.add(new T.CylinderGeometry(.2, .27, .95, 12), mat('#fbfaf3'), 0, .48, 0, g); this.add(new T.CylinderGeometry(.23, .2, .6, 12), mat('#c8482f'), 0, 1.22, 0, g); this.add(new T.SphereGeometry(.17, 16, 12), skin, 0, 1.7, 0, g); this.add(new T.SphereGeometry(.2, 16, 10).scale(1, .62, 1), mat('#fbfaf3'), 0, 1.82, 0, g); this.add(new T.CylinderGeometry(.06, .055, .6, 8), skin, -.29, 1.2, 0, g); g.arm = new T.Group(); g.arm.position.set(.27, 1.46, 0); g.add(g.arm); this.add(new T.CylinderGeometry(.055, .06, .62, 8).translate(0, .3, 0), skin, 0, 0, 0, g.arm); g.visible = false;
  }

  // Show which part of which field is chosen. Yellow walls mean not paid, green walls mean paid.
  choose(f, parts = [], paid = false) {
    this.f = f; this.parts = parts; this.farmer.visible = !!f; this.wall.visible = !!f && parts.length > 0; this.tags.forEach(t => t.f && t.e.classList.toggle('on', t.f === f)); this.sheet.visible = !!f; this.wipe(); if (!f) { this.focus = null; return; }
    const [a, b] = f.poly, s = Math.sign(a[1]), gate = P(a[0] + (b[0] - a[0]) * .5, a[1] - s * 5); this.farmer.position.copy(gate); this.farmer.rotation.y = s > 0 ? .4 : 2.8; this.focus = P(...centre(f.poly));
    const seen = {}, key = p => p.map(v => v.toFixed(2)).join(); for (const p of regionOf(f, parts)) p.forEach((q, i) => { const r = p[(i + 1) % 4], k = [key(q), key(r)].sort().join('|'); seen[k] = seen[k] ? 0 : [q, r]; });
    const t = []; for (const e of Object.values(seen)) if (e) { const [q, r] = e, A = [q[0], .3, -q[1]], B = [r[0], .3, -r[1]], C = [r[0], 15, -r[1]], D = [q[0], 15, -q[1]]; t.push(A, B, C, A, C, D); }
    this.wall.geometry.dispose(); this.wall.geometry = t.length ? solid(t) : new T.BufferGeometry(); this.wall.geometry.computeBoundingSphere(); this.wall.material.uniforms.c.value.set(paid ? '#2fd07a' : '#ffb800');
    const c = centre(f.poly); this.org = [c[0] - 50, c[1] + 50]; this.sheet.position.copy(P(...c, TOP[f.crop] || 1.5));
  }
  wipe() { const k = this.paint.getContext('2d'); k.clearRect(0, 0, 800, 800); this.tex.needsUpdate = true; }
  px([x, y]) { return [(x - this.org[0]) * 8, (this.org[1] - y) * 8]; }
  within(draw) { const k = this.paint.getContext('2d'); k.save(); k.beginPath(); for (const p of regionOf(this.f, this.parts)) { p.forEach((q, i) => k[i ? 'lineTo' : 'moveTo'](...this.px(q))); k.closePath(); } k.clip(); draw(k); k.restore(); this.tex.needsUpdate = true; }
  photographed(shot) { this.within(k => { const { from } = this.f.ax, a = PHOTO.along / 2, b = PHOTO.across / 2; k.fillStyle = '#ffffff22'; k.beginPath(); [[-a, -b], [a, -b], [a, b], [-a, b]].forEach(([u, v], i) => k[i ? 'lineTo' : 'moveTo'](...this.px(from([shot.u + u, shot.v + v])))); k.fill(); k.fillStyle = '#e02f16'; for (const c of shot.found) { k.beginPath(); k.arc(...this.px(from([c.u + .5, c.v + .5])), 2.3, 0, 7); k.fill(); } }); }
  sprayed(a, b) { this.within(k => { k.strokeStyle = '#2f8dff66'; k.lineWidth = 32; k.beginPath(); k.moveTo(...this.px(a)); k.lineTo(...this.px(b)); k.stroke(); }); }

  controls() {
    const c = this.canvas, on = new Map(); let moved = 0, pinch = 0; const gap = () => { const [a, b] = [...on.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]); moved = on.size > 1 ? 99 : 0; if (on.size === 2) pinch = gap(); };
    c.onpointermove = e => { const p = on.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; on.set(e.pointerId, [e.clientX, e.clientY]); if (on.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 5) { this.yaw -= dx * .006; this.pitch = T.MathUtils.clamp(this.pitch + dy * .005, .16, 1.45); } } else if (on.size === 2) { const g = gap(); this.zoom(pinch / g); pinch = g; } };
    c.onpointerup = c.onpointercancel = e => { const had = on.delete(e.pointerId); if (had && moved < 6 && e.type === 'pointerup') this.tap(e); };
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
  }
  zoom(k) { this.far = T.MathUtils.clamp(this.far * k, .35, 1.7); }
  tap(e) { const b = this.canvas.getBoundingClientRect(), ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam); const p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3()); if (!p) return; const f = FIELDS.find(f => inside(f.poly, [p.x, -p.z])); if (f) this.onpick?.(f, f.plots.findIndex(q => inside(q, [p.x, -p.z]))); }
  resize() { const { clientWidth: w, clientHeight: h } = this.canvas.parentElement; if (!w || !h) return; this.R.setPixelRatio(this.ratio); this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.h = h; }

  drone(g, d, dt) {
    const on = d.state === 'flying', y = 1 + d.z + g.foot + (d.z > 0 ? Math.min(1, d.z / 2) * (d.key === 'aakash' ? 1.4 : 1) : 0), to = P(...d.at, y), v = to.clone().sub(g.position); g.position.copy(to);
    if (Math.hypot(v.x, v.z) > .02) { const a = Math.atan2(-v.z, v.x); let q = a - g.rotation.y; q -= Math.round(q / 6.2832) * 6.2832; g.rotation.y += q * Math.min(1, dt * 7); g.rotation.z += (-.13 - g.rotation.z) * Math.min(1, dt * 4); } else g.rotation.z *= .9;
    if (on) g.blades.forEach((b, i) => b.rotation.y += (i % 2 ? 1 : -1) * dt * 34); if (g.mix) g.mix.scale.y = Math.max(.02, d.tank / d.spec.tank);
    const c = this.pads[d.key].material.color; if (d.state === 'flying') c.set('#7b8a81'); else c.set(d.battery < .99 ? '#ffc928' : '#39d07a').multiplyScalar(d.battery < .99 && !still ? .75 + .25 * Math.sin(this.t * 6) : 1);
  }
  frame(dt) {
    this.t += dt; this.clock.value = still ? 0 : this.t; this.wind.value += ((this.s.wind > 3 ? 2.6 : 1) - this.wind.value) * Math.min(1, dt * 2);
    this.drone(this.megha, this.s.megha, dt); this.drone(this.aakash, this.s.aakash, dt);
    // the camera's view, from Megha down to the ground
    const b = this.beam, m = this.megha.position, f = this.f; b.visible = this.s.megha.cam && !!f;
    if (b.visible) { const [u, v] = f.ax.to(this.s.megha.at), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = f.ax.from([u + i * PHOTO.along / 2, v + j * PHOTO.across / 2]); return [p[0], TOP[f.crop] || 1.5, -p[1]]; }), a = [m.x, m.y - .5, m.z], t = []; for (let i = 0; i < 4; i++) t.push(a, q[i], q[(i + 1) % 4]); t.push(q[0], q[1], q[2], q[0], q[2], q[3]); b.geometry.attributes.position.array.set(t.flat()); b.geometry.attributes.position.needsUpdate = true; }
    // spray
    const D = this.drops, p = D.geometry.attributes.position.array, V = D.v, n = p.length / 3, k = this.aakash; if (this.s.aakash.pump) for (let i = 0; i < 7; i++) { const j = D.i = (D.i + 1) % n, o = (Math.random() - .5) * 4, a = k.rotation.y; p[j * 3] = k.position.x + Math.sin(a) * o; p[j * 3 + 1] = k.position.y - 1.1; p[j * 3 + 2] = k.position.z + Math.cos(a) * o; V[j * 3] = (Math.random() - .5) * 1.5; V[j * 3 + 1] = -4 - Math.random() * 2; V[j * 3 + 2] = (Math.random() - .5) * 1.5; }
    for (let j = 0; j < n; j++) if (p[j * 3 + 1] > .3) for (let i = 0; i < 3; i++) p[j * 3 + i] += V[j * 3 + i] * dt; else p[j * 3 + 1] = -50; D.geometry.attributes.position.needsUpdate = true;
    const g = this.farmer; g.arm.rotation.z = this.wave && !still ? -.5 + Math.sin(this.t * 7) * .45 : Math.PI - .15;
    // camera
    const follow = this.mode !== 'village', o = follow ? this[this.mode].position : this.focus || P(0, 0), wide = Math.max(1, 1.25 / this.cam.aspect), r = (follow ? this.mode === 'megha' ? 62 : 44 : this.focus ? 118 : 285) * this.far * wide, lag = 1 - Math.exp(-dt * (follow ? 5 : 2.6)); if (follow && !still) this.yaw += dt * .05;
    this.look.lerp(o, lag); this.dist = this.dist ? this.dist + (r - this.dist) * (1 - Math.exp(-dt * 2.6)) : r; const pitch = follow ? Math.min(this.pitch, .75) : this.pitch; this.eye.set(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch)).multiplyScalar(this.dist).add(this.look); this.cam.position.copy(this.eye); this.cam.lookAt(this.look); this.R.render(this.S, this.cam);
    const w = new T.Vector3(); for (const t of this.tags) { w.copy(t.at()).project(this.cam); const show = w.z < 1 && Math.abs(w.x) < 1.05 && Math.abs(w.y) < 1.05 && (!follow || t.f === f || !t.f); t.e.style.display = show ? '' : 'none'; if (show) t.e.style.transform = `translate(${((w.x + 1) * this.w / 2).toFixed(1)}px,${((1 - w.y) * this.h / 2).toFixed(1)}px) translate(-50%,-50%)`; }
  }
}
