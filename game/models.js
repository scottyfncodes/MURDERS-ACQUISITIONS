// Every model in the game, built from primitives in code: household objects for buildings, mosquitoes with jobs for staff.
// Units face +X. One material draws everything; per-vertex data says what is team-coloured, what glows and what flaps.
import * as T from './vendor/three.min.js';
import { PALETTE as pal } from './config.js';

const V = new T.Vector3(), N = new T.Vector3(), Cc = new T.Color(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S1 = new T.Vector3(), NM = new T.Matrix3();
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.d = []; this.i = []; }
  // o: at [x,y,z], rot [x,y,z], scale, color, team (0..1), glow (0..1), wing (side), spin
  add(g, o) {
    o = o || {}; const at = o.at || [0, 0, 0], r = o.rot || [0, 0, 0], s = o.scale === undefined ? [1, 1, 1] : Array.isArray(o.scale) ? o.scale : [o.scale, o.scale, o.scale];
    M.compose(V.set(at[0], at[1], at[2]), Q.setFromEuler(E.set(r[0], r[1], r[2], o.order || 'YZX')), S1.set(s[0], s[1], s[2])); if (o.pre) M.premultiply(o.pre); NM.getNormalMatrix(M);
    const base = this.p.length / 3, P = g.attributes.position, Nn = g.attributes.normal, C = g.attributes.color; Cc.set(o.color || '#ffffff');
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(M); N.fromBufferAttribute(Nn, i).applyMatrix3(NM).normalize(); this.p.push(V.x, V.y, V.z); this.n.push(N.x, N.y, N.z);
      const k = C ? C.getX(i) : 1; this.c.push(Cc.r * k, Cc.g * k, Cc.b * k); this.d.push(o.team || 0, o.glow || 0, o.wing || 0, o.spin || 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(base + i); return this;
  }
  box(x, y, z, w, h, d, color, o) { return this.add(BOX, Object.assign({ at: [x, y + h / 2, z], scale: [w, h, d], color }, o)); }
  // chamfered box: the same diorama block with a catch of light on its edges
  rbox(x, y, z, w, h, d, r, color, o) { return this.add(chamfer(w, h, d, r), Object.assign({ at: [x, y + h / 2, z], color }, o)); }
  cyl(x, y, z, r0, r1, h, color, o) { return this.add(cylinder(r1, r0, h, (o && o.seg) || 20), Object.assign({ at: [x, y + h / 2, z], color }, o)); }
  ball(x, y, z, r, color, o) { return this.add(SPH, Object.assign({ at: [x, y, z], scale: r, color }, o)); }
  // a tube between two points
  rod(a, b, r0, r1, color, o) { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), m = new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1)); return this.add(cylinder(r1, r0, L, (o && o.seg) || 8), Object.assign({ color, pre: m }, o)); }
  build() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('aData', new T.Float32BufferAttribute(this.d, 4)); g.setIndex(this.i.length > 65535 * 1 && this.p.length / 3 > 65535 ? new T.BufferAttribute(new Uint32Array(this.i), 1) : new T.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const BOX = new T.BoxGeometry(1, 1, 1), SPH = new T.SphereGeometry(1, 16, 12), cylCache = {}, chCache = {};
const cylinder = (a, b, h, seg) => { const k = `${a}|${b}|${h}|${seg}`; return cylCache[k] || (cylCache[k] = new T.CylinderGeometry(a, b, h, seg)); };
function chamfer(w, h, d, r) {
  const k = `${w}|${h}|${d}|${r}`; if (chCache[k]) return chCache[k]; r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const s = new T.Shape(), a = w / 2 - r, b = d / 2 - r, R = r; s.moveTo(-a - R, -b); s.lineTo(-a - R, b); s.quadraticCurveTo(-a - R, b + R, -a, b + R); s.lineTo(a, b + R); s.quadraticCurveTo(a + R, b + R, a + R, b); s.lineTo(a + R, -b); s.quadraticCurveTo(a + R, -b - R, a, -b - R); s.lineTo(-a, -b - R); s.quadraticCurveTo(-a - R, -b - R, -a - R, -b);
  const bev = Math.min(R, 0.5 * R + 0.04), g = new T.ExtrudeGeometry(s, { depth: h - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2, curveSegments: 3 }); g.rotateX(-Math.PI / 2); g.translate(0, -h / 2 + bev, 0); return (chCache[k] = g);
}

const BODY = '#4a528a', BODY2 = '#2f3666', WING = '#dfe6ff', EYE = '#ffffff', INK = '#12162e';

// ---------- mosquitoes ----------
function mosquito(o) {
  const g = new Geo(), fat = o.fat || 1, long = o.long || 1;
  // abdomen: long and slender in the company's colour, darkening to the tail, with the tiger mosquito's thin white rings
  for (let i = 0; i < 6; i++) { const k = i / 5, r = (0.185 - 0.1 * k * k) * fat, x = -0.2 - k * 0.86 * long, y = -0.02 - k * k * 0.3, v = Math.round(255 * (1 - 0.5 * k)).toString(16).padStart(2, '0'); g.ball(x, y, 0, 1, `#${v}${v}${v}`, { scale: [0.15 * long, r, r * 1.05], team: 1, rot: [0, 0, 0.42 * k] }); if (i && i < 5) g.ball(x + 0.085 * long, y + 0.035 * k, 0, 1, '#f3f5ff', { scale: [0.022, r * 1.07, r * 1.12], rot: [0, 0, 0.42 * k] }); }
  g.ball(0.02, 0.03, 0, 1, o.suit || BODY, { scale: [0.27, 0.25 * Math.sqrt(fat), 0.25 * Math.sqrt(fat)] });
  g.ball(0.34, 0.1, 0, 0.2, BODY);
  for (const s of [-1, 1]) {
    g.ball(0.42, 0.19, s * 0.13, 0.128, EYE, { glow: 0.3 }); g.ball(0.505, 0.235, s * 0.14, 0.062, INK);
    g.add(SPH, { at: [0.385, 0.245, s * 0.13], scale: [0.12, 0.09, 0.128], color: '#4c558c', rot: [0, 0, 0.35] }); // unimpressed eyelids
    g.rod([0.45, 0.24, s * 0.05], [0.66, 0.42, s * 0.16], 0.014, 0.008, BODY2, { seg: 4 });
    // six long legs, knees arched above the body: the silhouette that says mosquito and not bee
    for (let i = 0; i < 3; i++) { const x = 0.14 - i * 0.13, kx = x + [0.34, 0.02, -0.42][i], kz = s * [0.42, 0.56, 0.44][i], ky = [0.24, 0.3, 0.44][i], fx = kx + [0.2, -0.02, -0.38][i], fz = kz + s * [0.16, 0.26, 0.16][i], fy = [-0.5, -0.52, -0.2][i]; g.rod([x, -0.06, s * 0.1], [kx, ky, kz], 0.026, 0.02, BODY2, { seg: 5 }); g.rod([kx, ky, kz], [fx, fy, fz], 0.02, 0.011, BODY2, { seg: 5 }); g.ball(kx, ky, kz, 0.032, '#f3f5ff'); }
    const w = o.wing || 1; g.add(WINGG, { at: [-0.02, 0.24, s * 0.08], rot: [0, s * 0.55, 0], scale: [0.92 * w, 1, s * 0.42 * w], color: WING, wing: s, glow: 0.1 });
  }
  g.rod([0.5, 0.06, 0], [0.5 + 0.62 * (o.nose || 1), -0.27 * (o.nose || 1), 0], 0.042, 0.01, '#aab1d6', { seg: 6 });
  return g;
}
const WINGG = (() => { const s = new T.Shape(); s.ellipse(-0.5, 0.42, 0.62, 0.42, 0, Math.PI * 2, 0.5); const g = new T.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 7 }); g.rotateX(-Math.PI / 2); g.scale(1, 1, -1); const i = g.index; if (i) { const a = i.array; for (let k = 0; k < a.length; k += 3) { const t = a[k]; a[k] = a[k + 1]; a[k + 1] = t; } } else { const p = g.attributes.position.array, n = p.length; for (let k = 0; k < n; k += 9) for (let j = 0; j < 3; j++) { const t = p[k + j]; p[k + j] = p[k + 3 + j]; p[k + 3 + j] = t; } } g.computeVertexNormals(); return g; })();

const hardHat = (g, c, t) => { g.add(new T.SphereGeometry(0.215, 14, 7, 0, 6.3, 0, Math.PI / 2), { at: [0.33, 0.2, 0], color: c, team: t }); g.cyl(0.36, 0.195, 0, 0.27, 0.26, 0.03, c, { team: t, seg: 14 }); g.box(0.33, 0.38, 0, 0.36, 0.045, 0.07, '#ffffff', { team: 0 }); };
const tie = (g, x) => { g.box(x || 0.2, -0.2, 0, 0.05, 0.2, 0.12, pal.accent, { rot: [0, 0, 0.35] }); g.ball((x || 0.2) + 0.02, 0.0, 0, 0.055, pal.accent); };

export function unitGeo(type) {
  let g;
  if (type === 'intern') { g = mosquito({ fat: 0.95, long: 0.85 }); hardHat(g, '#ffd23f', 0); g.box(0.1, -0.24, 0.0, 0.03, 0.14, 0.12, '#ffffff'); }
  else if (type === 'rep') { // headset, red tie, a proboscis like a lance
    g = mosquito({ fat: 0.82, long: 1.12, nose: 1.75, suit: '#f1eee6', wing: 1.1 }); tie(g); g.add(new T.TorusGeometry(0.21, 0.028, 6, 14, Math.PI), { at: [0.32, 0.14, 0], rot: [0, Math.PI / 2, 0], color: INK }); g.ball(0.33, 0.12, 0.21, 0.06, INK); g.ball(0.33, 0.12, -0.21, 0.06, INK);
    g.add(SPH, { at: [0.25, 0.29, 0], scale: [0.2, 0.08, 0.17], color: '#e8b23a' }); g.add(SPH, { at: [0.42, 0.32, 0], scale: [0.09, 0.07, 0.12], color: '#e8b23a' });
  } else if (type === 'litigator') { // the wig, the robe, the case file
    g = mosquito({ fat: 0.88, suit: '#1a1f3d' }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) g.ball(0.3 - i * 0.1, 0.24 - i * 0.12, s * (0.13 + i * 0.045), 0.1, '#f7f3e8'); for (let i = 0; i < 3; i++) g.ball(0.42 - i * 0.12, 0.32 + (i === 1 ? 0.03 : 0), 0, 0.12, '#f7f3e8');
    g.box(0.32, -0.26, 0.0, 0.32, 0.09, 0.4, '#fbfaf5', { rot: [0, 0, -0.1] }); g.box(0.32, -0.17, 0, 0.3, 0.02, 0.1, pal.accent, { rot: [0, 0, -0.1] }); g.box(0.24, -0.12, 0, 0.04, 0.16, 0.14, '#ffffff');
  } else if (type === 'manager') { // big, round, moustached, holding a coffee
    g = mosquito({ fat: 1.75, long: 0.95, nose: 0.75, suit: '#59628f', wing: 1.05 }); tie(g, 0.32); g.box(0.52, 0.0, 0, 0.07, 0.06, 0.3, '#5d4035'); g.add(SPH, { at: [0.24, 0.27, 0], scale: [0.17, 0.05, 0.2], color: '#5d4035' });
    g.cyl(0.42, -0.36, 0.34, 0.11, 0.13, 0.22, '#f4f1ea', { seg: 12 }); g.cyl(0.42, -0.15, 0.34, 0.105, 0.105, 0.015, '#4a2c1c', { seg: 12 }); g.box(-0.02, 0.2, 0, 0.3, 0.09, 0.62, '#ffffff', { team: 1 });
  } else if (type === 'hr') { // white coat, clipboard, a heart balloon you can spot across the room
    g = mosquito({ fat: 0.92, suit: '#fbfaf5' }); g.ball(0.26, 0.28, 0, 0.17, '#c9577a'); g.ball(0.1, 0.34, 0, 0.1, '#c9577a'); g.box(0.36, -0.28, 0.12, 0.04, 0.3, 0.24, '#d9a35c', { rot: [0, 0, -0.4] }); g.box(0.385, -0.26, 0.12, 0.02, 0.24, 0.19, '#ffffff', { rot: [0, 0, -0.4] });
    g.rod([-0.1, 0.1, 0], [-0.25, 0.85, 0], 0.012, 0.012, '#ffffff', { seg: 4 }); for (const s of [-1, 1]) g.add(SPH, { at: [-0.25, 1.05, s * 0.09], scale: [0.09, 0.15, 0.13], color: '#ff5d7c', glow: 0.35, rot: [s * 0.5, 0, 0] }); g.add(new T.ConeGeometry(0.17, 0.24, 10), { at: [-0.25, 0.9, 0], rot: [Math.PI, 0, 0], scale: [0.55, 1, 1.05], color: '#ff5d7c', glow: 0.35 });
  } else if (type === 'headhunter') { // fedora, trench coat, butterfly net
    g = mosquito({ fat: 0.9, long: 1.05, suit: '#b08a57', wing: 1.05 }); g.cyl(0.32, 0.23, 0, 0.3, 0.3, 0.025, '#6e4f34', { seg: 16 }); g.cyl(0.32, 0.24, 0, 0.18, 0.15, 0.17, '#6e4f34', { seg: 14 }); g.cyl(0.32, 0.25, 0, 0.186, 0.182, 0.045, '#ffffff', { team: 1, seg: 14 });
    g.rod([0.05, -0.1, 0.3], [0.85, 0.25, 0.42], 0.022, 0.022, '#8a5a3a', { seg: 6 }); g.add(new T.TorusGeometry(0.2, 0.02, 5, 16), { at: [1.02, 0.32, 0.445], rot: [0, 0.2, 1.2], color: '#d8dced' }); g.add(new T.ConeGeometry(0.19, 0.42, 12, 1, true), { at: [1.0, 0.1, 0.45], rot: [Math.PI, 0, 0], color: '#eef0fa' });
  } else if (type === 'liquidator') { // a syringe the size of its ambitions
    g = mosquito({ fat: 1.35, long: 0.8, nose: 0.5, suit: '#3b3f52', wing: 1.15 }); g.rod([-0.55, 0.42, 0], [0.5, 0.62, 0], 0.2, 0.2, '#e8f0ff', { seg: 14 }); g.rod([-0.42, 0.445, 0], [0.3, 0.582, 0], 0.212, 0.212, pal.blood, { seg: 14, glow: 0.4 }); g.rod([0.5, 0.62, 0], [0.68, 0.655, 0], 0.09, 0.07, '#9aa4c8', { seg: 8 }); g.rod([0.68, 0.655, 0], [1.25, 0.76, 0], 0.03, 0.012, '#d8dced', { seg: 6 }); g.rod([-0.55, 0.42, 0], [-0.85, 0.36, 0], 0.05, 0.05, '#9aa4c8', { seg: 8 }); g.rod([-0.85, 0.36, 0], [-0.9, 0.35, 0], 0.2, 0.2, '#ffffff', { team: 1, seg: 12 });
    g.box(0.34, 0.24, 0, 0.2, 0.08, 0.34, '#2a2d3c'); g.box(0.47, 0.13, 0, 0.05, 0.09, 0.3, '#ff8a1f', { glow: 0.3 });
  } else if (type === 'spider') {
    g = new Geo(); g.ball(-0.75, 0.32, 0, 1, '#2b2430', { scale: [0.86, 0.66, 0.72] }); g.ball(0.2, 0.16, 0, 1, '#3a3040', { scale: [0.46, 0.36, 0.42] }); for (const s of [-1, 1]) g.add(new T.ConeGeometry(0.17, 0.26, 4), { at: [-0.75 + s * 0.13, 0.95, 0], rot: [0, 0, s * Math.PI / 2], color: '#ff4d5e', glow: 0.5 });
    for (const [x, y, z, r] of [[0.58, 0.32, 0.12, 0.085], [0.58, 0.32, -0.12, 0.085], [0.52, 0.42, 0.24, 0.055], [0.52, 0.42, -0.24, 0.055]]) g.ball(x, y, z, r, '#ff5d6e', { glow: 0.9 });
    for (const s of [-1, 1]) { g.rod([0.6, 0.02, s * 0.12], [0.78, -0.2, s * 0.08], 0.05, 0.015, '#d9d2c8', { seg: 6 }); for (let i = 0; i < 4; i++) { const a = (0.95 - i * 0.62) * 1.05, kx = 0.15 + Math.cos(Math.PI / 2 - a) * 0.95 - 0.1 * i, kz = s * (0.95 - Math.abs(a) * 0.12), fx = kx + Math.sin(a) * 0.75, fz = s * (1.62 - Math.abs(a) * 0.3); g.rod([0.15 - i * 0.08, 0.15, s * 0.3], [kx, 0.85, kz], 0.075, 0.06, '#3a3040', { seg: 6 }); g.rod([kx, 0.85, kz], [fx, -0.55, fz], 0.055, 0.02, '#4b3d50', { seg: 6 }); g.ball(kx, 0.85, kz, 0.075, '#57465c'); } }
  } else { // the CEOs. Rhonda: beret, blazer, briefcase. Everyone else: a top hat, naturally
    const rh = type === 'ceo-ma'; g = mosquito({ fat: 1.12, long: 1.05, nose: 1.15, suit: rh ? '#d8374a' : '#20264a', wing: 1.2 }); g.box(0.14, -0.2, 0, 0.06, 0.24, 0.2, '#f4f1ea', { rot: [0, 0, 0.3] }); if (!rh) tie(g, 0.24);
    if (rh) { g.add(SPH, { at: [0.29, 0.3, 0.02], scale: [0.27, 0.085, 0.27], color: '#e8394c', rot: [0.15, 0, 0.12] }); g.ball(0.28, 0.4, 0.02, 0.04, '#e8394c'); g.box(0.05, -0.62, 0.0, 0.42, 0.3, 0.13, '#8a5a3a'); g.box(0.05, -0.47, 0, 0.44, 0.045, 0.14, '#ffc65c', { glow: 0.2 }); g.rod([0.0, -0.32, 0], [0.12, -0.32, 0], 0.025, 0.025, '#5d3a24'); for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; g.ball(0.24 + Math.cos(a) * 0.17, -0.02, Math.sin(a) * 0.2, 0.034, '#fbf6e8'); } }
    else { g.cyl(0.31, 0.24, 0, 0.29, 0.29, 0.025, INK, { seg: 18 }); g.cyl(0.31, 0.25, 0, 0.17, 0.19, 0.32, INK, { seg: 16 }); g.cyl(0.31, 0.27, 0, 0.178, 0.18, 0.07, '#ffffff', { team: 1, seg: 16 }); g.add(new T.TorusGeometry(0.1, 0.014, 6, 16), { at: [0.52, 0.18, 0.12], rot: [0, Math.PI / 2, 0], color: '#ffc65c', glow: 0.3 }); }
    g.add(new T.ConeGeometry(0.44, 0.95, 12, 1, true, -Math.PI / 2 - 1.1, 2.2), { at: [-0.36, 0.1, 0], rot: [0, 0, -1.25], color: '#ffffff', team: 1 }); // the cape
  }
  return g.build();
}
export const UNIT_SCALE = { intern: 0.98, rep: 1.02, litigator: 1.04, manager: 1.42, hr: 1.05, headhunter: 1.12, liquidator: 1.34, ceo: 1.42, spider: 1.25 };

// ---------- buildings: what a company under a bed can afford ----------
const WIN = '#ffd77a';
const windows = (g, x, z, y, w, axis, n, h) => { for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * (w / n), s = (w / n) * 0.62; if (axis === 'x') g.box(x + u, y, z, s, h, 0.05, WIN, { glow: 0.85 }); else g.box(x, y, z + u, 0.05, h, s, WIN, { glow: 0.85 }); } };
const block = (g, x, y, z, w, h, d, c, rows, o) => { g.rbox(x, y, z, w, h, d, 0.08, c, o); const n = Math.max(2, Math.round(w / 0.45)), m = Math.max(2, Math.round(d / 0.45)), rh = h / (rows || 1); for (let r = 0; r < (rows || 1); r++) { const wy = y + rh * (r + 0.34), hh = rh * 0.42; windows(g, x, z + d / 2 + 0.01, wy, w * 0.88, 'x', n, hh); windows(g, x + w / 2 + 0.01, z, wy, d * 0.88, 'z', m, hh); windows(g, x - w / 2 - 0.01, z, wy, d * 0.88, 'z', m, hh); } };
const flag = (g, x, y, z, h) => { g.rod([x, y, z], [x, y + h, z], 0.035, 0.03, '#d8dced', { seg: 6 }); g.box(x + 0.34, y + h - 0.42, z, 0.62, 0.36, 0.03, '#ffffff', { team: 1, glow: 0.12 }); g.ball(x, y + h, z, 0.06, pal.primary, { glow: 0.4 }); };
const roof = (g, x, y, z, w, d) => { g.rbox(x, y, z, w, 0.16, d, 0.06, '#ffffff', { team: 1 }); g.box(x, y + 0.16, z, w * 0.82, 0.03, d * 0.82, '#ffffff', { team: 0.75 }); };

export function buildingGeo(type) {
  const g = new Geo();
  if (type.startsWith('hq')) {
    const t = +type.slice(2) || 1; // a bottle cap, then a matchbox tower that grows a floor with every round of funding
    g.cyl(0, 0, 0, 1.92, 1.84, 0.42, '#c7463a', { seg: 40 }); for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832; g.box(Math.cos(a) * 1.88, 0, Math.sin(a) * 1.88, 0.2, 0.34, 0.24, '#a83a30', { rot: [0, -a, 0] }); } g.cyl(0, 0.42, 0, 1.68, 1.68, 0.03, '#e0d9c8', { seg: 40 }); g.add(new T.TorusGeometry(1.66, 0.09, 8, 40), { at: [0, 0.44, 0], rot: [Math.PI / 2, 0, 0], color: '#ffffff', team: 1 });
    block(g, -0.15, 0.44, -0.2, 2.3, 1.35, 1.9, '#7d88bd', 2); let y = 1.79; roof(g, -0.15, y, -0.2, 2.5, 2.1);
    block(g, -0.35, y + 0.18, -0.3, 1.5, 1.0, 1.3, '#8d98cc', 1); y += 1.18; if (t >= 2) { block(g, -0.35, y, -0.3, 1.2, 0.8, 1.0, '#98a3d6', 1); y += 0.8; block(g, 1.12, 0.44, 0.72, 0.8, 2.1, 0.8, '#6f7ab0', 3); roof(g, 1.12, 2.54, 0.72, 0.95, 0.95); } if (t >= 3) { block(g, -0.35, y, -0.3, 1.1, 0.8, 0.9, '#a5b0e2', 1); y += 0.8; }
    roof(g, -0.35, y, -0.3, 1.38, 1.18); if (t >= 3) { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; g.add(new T.ConeGeometry(0.1, 0.42, 5), { at: [-0.35 + Math.cos(a) * 0.36, y + 0.42, -0.3 + Math.sin(a) * 0.36], color: '#ffc65c', glow: 0.5 }); } g.cyl(-0.35, y + 0.14, -0.3, 0.44, 0.44, 0.16, '#ffc65c', { glow: 0.45 }); }
    flag(g, -0.85, y + 0.1, -0.72, 1.15); g.box(0.0, 0.44, 0.95, 0.62, 0.62, 0.4, '#5d6796'); g.box(0.0, 0.46, 1.16, 0.36, 0.48, 0.02, WIN, { glow: 0.9 }); g.rbox(0.0, 1.06, 1.05, 0.85, 0.08, 0.75, 0.02, '#ffffff', { team: 1 });
    g.rod([-1.25, 0.44, 0.95], [-1.25, 0.9, 0.95], 0.05, 0.05, '#8a90b8'); g.box(-1.25, 0.86, 0.95, 0.62, 0.4, 0.06, '#1c2242', { rot: [0, 0.5, 0] }); g.box(-1.235, 0.92, 0.985, 0.5, 0.28, 0.03, '#ffffff', { team: 1, glow: 0.55, rot: [0, 0.5, 0] });
  } else if (type === 'pool') { // a saucer of standing water
    g.cyl(0, 0, 0, 0.6, 0.95, 0.22, '#e6e9f6', { seg: 32 }); g.add(new T.TorusGeometry(0.93, 0.06, 8, 32), { at: [0, 0.23, 0], rot: [Math.PI / 2, 0, 0], color: '#ffffff', team: 1 }); g.cyl(0, 0.2, 0, 0.86, 0.88, 0.03, pal.water, { seg: 32, glow: 0.28 }); g.add(new T.TorusGeometry(0.5, 0.015, 5, 24), { at: [0.1, 0.24, 0.1], rot: [Math.PI / 2, 0, 0], color: '#bff0f8', glow: 0.4 });
    for (const [x, z, r] of [[-0.3, 0.2, 0.15], [0.05, 0.38, 0.12], [0.35, -0.05, 0.16], [-0.05, -0.32, 0.13], [-0.5, -0.18, 0.11], [0.42, 0.36, 0.1]]) g.add(SPH, { at: [x, 0.3, z], scale: [r, r * 1.3, r], color: pal.egg, glow: 0.12 });
    g.rod([0.72, 0.2, -0.62], [0.72, 1.0, -0.62], 0.03, 0.03, '#d8dced'); g.add(new T.ConeGeometry(0.42, 0.24, 10), { at: [0.72, 1.05, -0.62], color: '#ffffff', team: 1 });
  } else if (type === 'bank') { // a jar with hoops, and a level you can read from across the room
    g.cyl(0, 0, 0, 0.92, 0.88, 0.16, '#4b568a', { seg: 28 }); g.cyl(0, 0.16, 0, 0.74, 0.74, 1.05, pal.blood, { seg: 28, glow: 0.3 }); g.cyl(0, 1.2, 0, 0.74, 0.74, 0.42, '#c9d6f5', { seg: 28 }); for (const y of [0.3, 0.86, 1.42]) g.add(new T.TorusGeometry(0.755, 0.045, 6, 32), { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], color: '#8a94c4' });
    g.cyl(0, 1.6, 0, 0.82, 0.76, 0.18, '#ffffff', { team: 1, seg: 28 }); g.cyl(0, 1.78, 0, 0.3, 0.26, 0.12, '#d8dced', { seg: 16 }); for (const s of [0.5, 2.6, 4.7]) g.box(Math.cos(s) * 0.78, 0.16, Math.sin(s) * 0.78, 0.1, 1.42, 0.1, '#6c77ab', { rot: [0, -s, 0] }); g.rod([0.6, 0.35, 0.62], [0.98, 0.35, 0.98], 0.08, 0.08, pal.pipe); g.ball(0.98, 0.3, 0.98, 0.12, pal.pipe);
  } else if (type === 'bullpen') { // shoebox, open plan
    g.rbox(0, 0, 0, 2.85, 0.14, 2.85, 0.05, '#4b568a'); block(g, 0, 0.14, 0, 2.5, 0.95, 2.4, '#7682b8', 1); roof(g, 0, 1.09, 0, 2.75, 2.65); g.box(0, 1.27, 0, 2.0, 0.02, 1.9, '#2a3059'); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j += 2) { g.box(i * 0.62, 1.28, j * 0.42, 0.42, 0.13, 0.26, '#c79a62'); g.box(i * 0.62, 1.41, j * 0.42, 0.18, 0.14, 0.04, '#9fd0ff', { glow: 0.8 }); g.box(i * 0.62, 1.28, 0, 0.46, 0.2, 0.05, '#d8dced'); }
    g.rbox(0.0, 0.14, 1.32, 0.8, 0.72, 0.3, 0.05, '#5d6796'); g.box(0, 0.16, 1.49, 0.5, 0.56, 0.02, WIN, { glow: 0.95 }); flag(g, -1.15, 1.2, -1.1, 1.0); g.cyl(1.0, 1.1, -0.95, 0.2, 0.18, 0.42, '#8a94c4', { seg: 12 });
  } else if (type === 'booth') { // a pencil tower and a spotlight
    g.rbox(0, 0, 0, 1.6, 0.18, 1.6, 0.05, '#4b568a'); for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) { g.rod([x * 1.25, 0.15, z * 1.25], [x * 0.8, 1.55, z * 0.8], 0.09, 0.09, '#e8b23a', { seg: 6 }); } g.box(0, 0.75, 0, 0.95, 0.06, 0.95, '#c79a62'); g.rbox(0, 1.5, 0, 1.3, 0.14, 1.3, 0.04, '#6c77ab'); g.rbox(0, 1.64, 0, 1.05, 0.34, 1.05, 0.05, '#7d88bd'); windows(g, 0, 0.53, 1.72, 0.9, 'x', 3, 0.18); windows(g, 0.53, 0, 1.72, 0.9, 'z', 3, 0.18);
    g.add(new T.ConeGeometry(0.95, 0.42, 4), { at: [0, 2.42, 0], rot: [0, Math.PI / 4, 0], color: '#ffffff', team: 1 }); for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) g.rod([x, 1.95, z], [x, 2.25, z], 0.035, 0.035, '#d8dced'); g.ball(0, 2.68, 0, 0.09, pal.accent, { glow: 0.9 });
  } else if (type === 'lab') { // glassware
    g.rbox(0, 0, 0, 2.85, 0.14, 2.85, 0.05, '#4b568a'); block(g, -0.3, 0.14, -0.35, 2.0, 0.75, 1.9, '#dfe5f8', 1); roof(g, -0.3, 0.89, -0.35, 2.15, 2.05); g.cyl(-0.35, 1.07, -0.4, 0.72, 0.16, 0.95, '#bfe9f2', { seg: 24, glow: 0.12 }); g.cyl(-0.35, 1.08, -0.4, 0.74, 0.46, 0.42, '#5fe08a', { seg: 24, glow: 0.65 }); g.cyl(-0.35, 2.0, -0.4, 0.17, 0.17, 0.34, '#dfeefc', { seg: 14 }); g.add(new T.TorusGeometry(0.18, 0.035, 6, 16), { at: [-0.35, 2.34, -0.4], rot: [Math.PI / 2, 0, 0], color: '#ffffff' });
    for (let i = 0; i < 3; i++) { g.cyl(-0.65 + i * 0.5, 0.14, 1.1, 0.14, 0.14, 0.8, '#dfeefc', { seg: 12 }); g.cyl(-0.65 + i * 0.5, 0.14, 1.1, 0.15, 0.15, 0.3 + i * 0.14, [pal.blood, '#d582ff', '#46cdf5'][i], { seg: 12, glow: 0.6 }); } g.box(-0.15, 0.62, 1.1, 1.5, 0.06, 0.36, '#c79a62'); g.cyl(1.08, 0.14, 0.7, 0.24, 0.24, 1.5, '#8a94c4', { seg: 14 }); g.cyl(1.08, 1.6, 0.7, 0.3, 0.3, 0.12, '#ffffff', { team: 1, seg: 14 }); flag(g, 1.05, 0.14, -1.05, 1.9);
  } else if (type === 'corner') { // a stack of books with a glass corner
    g.rbox(0, 0, 0, 2.85, 0.14, 2.85, 0.05, '#4b568a'); const cs = ['#6c4f9c', '#3f7f86', '#b4553f']; let y = 0.14; for (let i = 0; i < 3; i++) { const w = 2.35 - i * 0.12, a = [0.05, -0.06, 0.04][i]; g.rbox(0, y, 0, w, 0.5, w * 0.96, 0.05, cs[i], { rot: [0, a, 0] }); g.box(0.06, y + 0.08, 0.04, w * 0.985, 0.34, w * 0.97, '#f1eadb', { rot: [0, a, 0] }); g.box(-w / 2 + 0.02, y, 0, 0.1, 0.5, w * 0.9, cs[i], { rot: [0, a, 0] }); y += 0.5; }
    block(g, 0.1, y, 0.1, 1.75, 0.85, 1.75, '#8d98cc', 1); g.box(0.78, y + 0.12, 0.78, 0.5, 0.62, 0.5, '#bfe2ff', { glow: 0.75 }); y += 0.85; roof(g, 0.1, y, 0.1, 1.95, 1.95); g.rbox(0.1, y + 0.18, 0.1, 0.9, 0.35, 0.6, 0.05, '#5d6796'); flag(g, -0.55, y + 0.1, -0.5, 1.05); g.cyl(0.55, y + 0.18, -0.4, 0.09, 0.09, 0.3, '#c79a62', { seg: 8 }); g.ball(0.55, y + 0.6, -0.4, 0.22, '#5fae62');
  }
  return g.build();
}

// ---------- the room's assets, and what is lying around ----------
export function assetGeo(t) {
  const g = new Geo();
  if (t === 'phone') { g.rbox(0, 0.05, 0, 3.4, 0.26, 1.75, 0.16, '#1b2036'); g.box(0, 0.31, 0, 3.05, 0.02, 1.5, '#a9c8ff', { glow: 0.95 }); g.box(-0.9, 0.33, 0, 0.75, 0.015, 1.1, '#eef4ff', { glow: 1 }); g.box(0.45, 0.33, -0.3, 1.5, 0.015, 0.16, '#5f86d8', { glow: 0.7 }); g.box(0.45, 0.33, 0.02, 1.5, 0.015, 0.16, '#5f86d8', { glow: 0.7 }); g.box(0.2, 0.33, 0.34, 1.0, 0.015, 0.16, '#5f86d8', { glow: 0.7 }); }
  else if (t === 'mug') { g.cyl(0, 0, 0, 0.78, 0.86, 1.55, '#d85f4a', { seg: 28 }); g.cyl(0, 1.48, 0, 0.77, 0.77, 0.08, '#3c2418', { seg: 28 }); g.add(new T.TorusGeometry(0.42, 0.11, 8, 20), { at: [0.95, 0.8, 0], color: '#d85f4a' }); g.cyl(0, 0.55, 0, 0.835, 0.845, 0.4, '#f6efe2', { seg: 28 }); }
  else if (t === 'watch') { g.cyl(0, 0.05, 0, 0.88, 0.84, 0.3, '#d9b25c', { seg: 28 }); g.cyl(0, 0.34, 0, 0.7, 0.7, 0.03, '#f6f2e6', { seg: 28, glow: 0.25 }); g.box(0.2, 0.38, 0, 0.42, 0.02, 0.06, INK); g.box(0, 0.38, 0.17, 0.06, 0.02, 0.36, INK); for (const s of [-1, 1]) { g.rbox(s * 1.35, 0.03, 0, 1.15, 0.13, 0.72, 0.05, '#7a4a2f'); g.rbox(s * 2.2, 0.03, s * 0.08, 0.8, 0.12, 0.66, 0.05, '#6b3f27', { rot: [0, s * 0.15, 0] }); } }
  else if (t === 'remote') { g.rbox(0, 0, 0, 3.7, 0.42, 1.05, 0.14, '#262b45'); g.cyl(-1.35, 0.42, 0, 0.18, 0.18, 0.08, pal.accent, { seg: 12, glow: 0.7 }); for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) g.box(-0.7 + i * 0.44, 0.42, j * 0.28, 0.28, 0.07, 0.18, '#8a94c4'); g.cyl(1.3, 0.42, 0, 0.32, 0.32, 0.07, '#6c77ab', { seg: 18 }); }
  else if (t === 'popcorn') { g.cyl(0, 0, 0, 0.85, 1.2, 0.8, '#e2ddd2', { seg: 26 }); for (let i = 0; i < 5; i++) { const a = i * 1.256; g.box(Math.cos(a) * 1.02, 0.05, Math.sin(a) * 1.02, 0.12, 0.72, 0.42, pal.accent, { rot: [0, -a, -0.35] }); } for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 1.0; g.ball(Math.cos(a) * r, 0.86 + 0.22 * (1 - r) + (i % 3) * 0.05, Math.sin(a) * r, 0.2, i % 4 ? '#fff4cf' : '#ffdd8a'); } }
  else if (t === 'sock') { g.rbox(0.5, 0, 0, 2.6, 0.55, 1.2, 0.24, '#5fae8a'); g.rbox(-0.95, 0, 0.85, 1.25, 0.55, 2.4, 0.24, '#5fae8a'); g.rbox(-0.95, 0.02, 1.85, 1.32, 0.56, 0.5, 0.2, '#f4f1ea'); g.rbox(1.55, 0.02, 0, 0.72, 0.55, 1.16, 0.22, '#f4f1ea'); for (let i = 0; i < 2; i++) g.rbox(-0.95, 0.03, 0.55 + i * 0.5, 1.28, 0.56, 0.2, 0.08, '#f4f1ea'); }
  else if (t === 'glasses') { for (const s of [-1, 1]) { g.add(new T.TorusGeometry(0.72, 0.1, 8, 26), { at: [0, 0.4, s * 0.95], rot: [Math.PI / 2 - 0.25, 0, 0], color: '#2f3558' }); g.cyl(0, 0.36, s * 0.95, 0.66, 0.66, 0.03, '#cfe4ff', { seg: 22, glow: 0.22 }); g.rod([0, 0.42, s * 1.66], [2.3, 0.12, s * 1.45], 0.07, 0.06, '#2f3558'); } g.rod([0, 0.46, -0.28], [0, 0.46, 0.28], 0.07, 0.07, '#2f3558'); }
  else { g.rbox(0, 0, 0, 2.4, 1.3, 1.2, 0.18, '#b5342f'); g.box(0, 0.28, 0.61, 1.9, 0.72, 0.03, '#1a0f14'); for (const [x, on] of [[-0.62, 1], [-0.25, 1], [0.25, 1], [0.62, 1]]) { g.box(x, 0.38, 0.63, 0.24, 0.5, 0.02, '#ff5d5d', { glow: 1 * on }); g.box(x, 0.48, 0.642, 0.1, 0.3, 0.02, '#1a0f14'); } g.ball(0, 0.5, 0.64, 0.05, '#ff5d5d', { glow: 1 }); g.cyl(0, 1.3, 0, 0.3, 0.26, 0.16, '#f4f1ea', { seg: 14 }); }
  return g;
}
export function propGeo(g, p) {
  const o = { rot: [0, -(p.rot || 0), 0] }, y = p.z || 0, c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), at = (u, v) => [p.x + u * c - v * s, p.y + u * s + v * c];
  const rb = (u, yy, v, w, h, d, r, col, x) => { const q = at(u, v); g.rbox(q[0], y + yy, q[1], w, h, d, r, col, Object.assign({}, o, x)); }, bx = (u, yy, v, w, h, d, col, x) => { const q = at(u, v); g.box(q[0], y + yy, q[1], w, h, d, col, Object.assign({}, o, x)); }, cy = (u, yy, v, r0, r1, h, col, x) => { const q = at(u, v); g.cyl(q[0], y + yy, q[1], r0, r1, h, col, x); };
  if (p.t === 'book') { rb(0, 0, 0, p.w, p.h, p.d, 0.09, p.color); bx(0.1, p.h * 0.14, 0.09, p.w - 0.02, p.h * 0.72, p.d - 0.1, '#efe7d6'); bx(-p.w / 2 + 0.1, 0.01, 0, 0.24, p.h, p.d, p.color); bx(0, p.h, 0, p.w * 0.62, 0.02, p.d * 0.1, '#f2d9a0'); bx(0, p.h, -p.d * 0.2, p.w * 0.4, 0.02, p.d * 0.05, '#f2d9a0'); for (let i = 1; i < 4; i++) bx(0.12, p.h * (0.14 + 0.18 * i), 0.1, p.w, 0.02, p.d - 0.08, '#cfc4ac'); }
  else if (p.t === 'can') { cy(0, 0, 0, p.r * 0.86, p.r, 0.25, '#b9c0d8', { seg: 28 }); cy(0, 0.25, 0, p.r, p.r, p.h - 0.55, p.color, { seg: 28 }); cy(0, 0.9, 0, p.r * 1.006, p.r * 1.006, 0.5, '#f4f1ea', { seg: 28 }); cy(0, p.h - 0.3, 0, p.r, p.r * 0.84, 0.25, '#b9c0d8', { seg: 28 }); cy(0, p.h - 0.05, 0, p.r * 0.8, p.r * 0.8, 0.03, '#8a94b8', { seg: 28 }); bx(0.2, p.h - 0.02, 0, 0.5, 0.05, 0.3, '#dfe4f4'); }
  else if (p.t === 'lego') { rb(0, 0, 0, p.w, p.h, p.d, 0.06, p.color); for (let i = 0; i < p.w; i++) for (let j = 0; j < p.d; j++) cy(i - p.w / 2 + 0.5, p.h, j - p.d / 2 + 0.5, 0.3, 0.3, 0.22, p.color, { seg: 14 }); }
  else if (p.t === 'dumbbell') { const m = p.h / 2; const a = at(-p.w / 2 + 1, 0), b = at(p.w / 2 - 1, 0); g.rod([a[0], m, a[1]], [b[0], m, b[1]], 0.34, 0.34, '#c3c9df', { seg: 14 }); for (const e of [-1, 1]) for (const [u, r, w] of [[p.w / 2 - 0.5, 1.38, 0.75], [p.w / 2 - 1.3, 1.12, 0.6]]) { const q = at(e * (u - w / 2), 0), q2 = at(e * (u + w / 2), 0); g.rod([q[0], m, q[1]], [q2[0], m, q2[1]], r, r, u > p.w / 2 - 1 ? p.color : '#39406a', { seg: 24 }); } }
  else if (p.t === 'sneaker') { // red canvas, white rubber, laces undone: he did not plan to fall asleep
    const L = p.w, D = p.d, R2 = '#c8404a'; rb(0, 0, 0, L, 0.55, D * 0.94, 0.26, '#f4f1ea'); rb(0, 0.28, 0, L * 1.005, 0.1, D * 0.95, 0.05, pal.accent); rb(-L * 0.24, 0.5, 0, L * 0.46, 1.95, D * 0.8, 0.5, R2); rb(L * 0.06, 0.5, 0, L * 0.56, 1.25, D * 0.8, 0.55, R2); rb(L * 0.35, 0.45, 0, L * 0.28, 0.85, D * 0.84, 0.4, '#f4f1ea'); rb(-L * 0.24, 2.36, 0, L * 0.34, 0.14, D * 0.52, 0.05, '#2a1a2c'); rb(-L * 0.02, 1.6, 0, L * 0.3, 0.3, D * 0.36, 0.12, '#e8707a', { rot: [0, -(p.rot || 0), 0] }); for (let i = 0; i < 4; i++) bx(L * (-0.09 + i * 0.075), 1.86 - i * 0.055, 0, 0.14, 0.1, D * 0.5, '#fbfaf5'); const q = at(-L * 0.24, D * 0.41); g.cyl(q[0], y + 1.1, q[1], 0.42, 0.42, 0.02, '#fbfaf5', { rot: [Math.PI / 2, 0, 0], order: 'XYZ', seg: 18 }); }
  else if (p.t === 'pizza') { rb(0, 0, 0, p.w, p.h, p.d, 0.08, p.color); bx(0, p.h, 0, p.w * 0.94, 0.03, p.d * 0.94, '#b58850'); cy(0, p.h + 0.02, 0, p.w * 0.4, p.w * 0.4, 0.02, '#d8453b', { seg: 36 }); cy(0, p.h + 0.04, 0, p.w * 0.33, p.w * 0.33, 0.02, '#f3e3c0', { seg: 36 }); bx(0, p.h + 0.06, -0.5, p.w * 0.45, 0.02, 0.6, '#d8453b'); bx(0, p.h + 0.06, 0.5, p.w * 0.36, 0.02, 0.36, '#d8453b'); for (const e of [-1, 1]) bx(e * p.w * 0.38, p.h * 0.3, p.d / 2 + 0.01, 0.7, 0.35, 0.03, '#a77a44'); }
  else if (p.t === 'controller') { rb(0, 0.25, 0, p.w * 0.72, 0.7, p.d * 0.72, 0.28, p.color); for (const e of [-1, 1]) { rb(e * p.w * 0.36, 0.05, 0.3, p.w * 0.27, 0.85, p.d * 0.95, 0.34, p.color); cy(e * 0.75, 0.95, 0.35, 0.3, 0.34, 0.22, '#3d4568', { seg: 16 }); } for (const [u, v, col] of [[1.55, -0.45, '#5fe08a'], [1.85, -0.15, pal.accent], [1.25, -0.15, '#46cdf5'], [1.55, 0.12, pal.primary]]) cy(u, 0.92, v, 0.14, 0.13, 0.12, col, { seg: 10, glow: 0.4 }); bx(-1.55, 0.92, -0.15, 0.55, 0.1, 0.18, '#8a94c4'); bx(-1.55, 0.92, -0.15, 0.18, 0.1, 0.55, '#8a94c4'); }
  else if (p.t === 'pillow') { rb(0, 0, 0, p.w, p.h, p.d, 0.95, p.color); rb(0, p.h * 0.28, 0, p.w * 1.03, p.h * 0.3, p.d * 1.03, 0.4, '#d9dff2'); }
  else if (p.t === 'cushion') { rb(0, 0, 0, p.w, p.h, p.d, 0.9, p.color); rb(0, p.h * 0.32, 0, p.w * 1.03, p.h * 0.25, p.d * 1.03, 0.35, '#e0a052'); const q = at(0, 0); g.ball(q[0], y + p.h, q[1], 0.22, '#e0a052'); }
  else if (p.t === 'nightstand') { rb(0, 0, 0, p.w, p.h, p.d, 0.14, p.color); rb(0, p.h, 0, p.w + 0.5, 0.35, p.d + 0.5, 0.12, '#a0664a'); for (const yy of [0.8, 3.0]) { bx(0, yy, p.d / 2 + 0.02, p.w * 0.84, 1.8, 0.05, '#774732'); const q = at(0, p.d / 2 + 0.16); g.ball(q[0], yy + 0.9, q[1], 0.24, pal.primary); }
    cy(1.9, p.h + 0.35, -0.2, 0.9, 0.75, 0.25, '#e2ddd2', { seg: 24 }); cy(1.9, p.h + 0.6, -0.2, 0.16, 0.16, 2.0, '#d9b25c', { seg: 10 }); cy(1.9, p.h + 2.3, -0.2, 1.55, 1.05, 1.7, '#ffd9a0', { seg: 28, glow: 0.75 }); rb(-2.1, p.h + 0.35, 0.2, 2.1, 1.0, 1.0, 0.12, '#1c2242'); bx(-2.1, p.h + 0.6, 0.72, 1.7, 0.5, 0.03, '#ff5d5d', { glow: 0.9 }); }
}
export function shotGeo(kind) { const g = new Geo(); if (kind === 'paper') { g.box(0, -0.02, 0, 0.36, 0.03, 0.26, '#ffffff', { glow: 0.55 }); g.box(0.02, 0.012, 0, 0.24, 0.012, 0.03, pal.accent); } else if (kind === 'card') { g.box(0, -0.02, 0, 0.3, 0.035, 0.18, '#ffc65c', { glow: 0.7 }); } else { g.ball(0, 0, 0, 0.3, pal.blood, { glow: 0.5 }); g.ball(-0.24, 0, 0, 0.18, pal.blood, { glow: 0.5 }); } return g.build(); }
export function dropGeo() { const g = new Geo(); g.ball(0, -0.42, 0, 0.17, pal.blood, { glow: 0.4 }); g.add(new T.ConeGeometry(0.13, 0.24, 10), { at: [0, -0.26, 0], color: pal.blood, glow: 0.4 }); return g.build(); }
// a hand, palm down, fingers toward +X; and a foot, sole toward +X, toes up
export function handGeo(skin) { const g = new Geo(); g.rbox(0.25, -0.42, 0, 1.9, 0.85, 1.95, 0.36, skin); for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.47, L = [1.15, 1.45, 1.35, 1.0][i]; g.rod([1.05, 0, z], [1.2 + L * 0.55, 0.06, z * 1.08], 0.25, 0.23, skin, { seg: 10 }); g.rod([1.2 + L * 0.55, 0.06, z * 1.08], [1.15 + L, -0.12, z * 1.1], 0.23, 0.2, skin, { seg: 10 }); g.ball(1.2 + L * 0.55, 0.06, z * 1.08, 0.235, skin); g.ball(1.15 + L, -0.12, z * 1.1, 0.2, skin); g.box(1.2 + L, 0.02, z * 1.1, 0.2, 0.06, 0.2, '#f4c8b4'); } g.rod([-0.1, -0.05, 0.85], [0.75, -0.12, 1.5], 0.3, 0.24, skin, { seg: 10 }); g.ball(0.75, -0.12, 1.5, 0.24, skin); return g; }
export function footGeo(skin) { const g = new Geo(); g.ball(0, 0.0, 0, 1, skin, { scale: [1.15, 1.05, 1.02] }); g.rod([0.1, -0.1, 0], [0.55, 2.0, 0], 1.0, 0.92, skin, { seg: 16 }); for (let i = 0; i < 5; i++) g.ball(0.62 - Math.abs(i - 1) * 0.05, 2.35 - i * 0.13, (i - 2) * 0.4, i === 0 ? 0.36 : 0.26, skin); return g; }
export { cylinder, SPH };
