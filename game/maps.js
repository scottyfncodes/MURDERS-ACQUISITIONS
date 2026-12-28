// The rooms: where he sleeps, what hangs off the bed, what is lying around. Pure data plus the terrain it implies
// (height and walkability), shared by the simulation and the picture so the two can never disagree.

const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

// a sleeper is a set of joints [x, y, z]; limbs are capsules between them. block: too tall to fly over
function sleeper(o) {
  const s = o.s || 1, j = o.joints, parts = [];
  const limb = (id, a, b, r0, r1, block, flat) => parts.push({ id, a, b, r0: r0 * s, r1: r1 * s, block: !!block, flat: flat || 1 });
  limb('torso', j.chest, j.pelvis, 4.3, 3.7, true, 0.55);
  limb('head', j.head, j.head, 3.1, 3.1, true, 0.9);
  limb('neck', j.neck, j.neck2, 1.5, 1.5);
  for (const side of ['L', 'R']) {
    limb('arm1' + side, j['shoulder' + side], j['elbow' + side], 1.55, 1.25);
    limb('arm2' + side, j['elbow' + side], j['hand' + side], 1.25, 0.95);
    limb('leg1' + side, j['hip' + side], j['knee' + side], 2.2, 1.75, false, 0.75);
    limb('leg2' + side, j['knee' + side], j['foot' + side], 1.75, 1.2, false, 0.8);
  }
  return Object.assign({ shirt: '#f4f1ea', shorts: '#5a6cae', skin: '#e6a98e', hair: '#3b2a2c', face: [0, 1] }, o, { s, parts });
}
const mx = (W) => (p) => [W - p[0], ...p.slice(1)];

// ---------- The Couch: small, fast, lit by a television nobody turned off ----------
function couch() {
  const W = 76, H = 58, m = mx(W), Z = 2.0;
  const props = [], both = (p) => { props.push(p); const c = Object.assign({}, p, { x: W - p.x, rot: -(p.rot || 0) }); if (p.color2) c.color = p.color2; props.push(c); };
  both({ t: 'book', x: 26.5, y: 41, w: 6, d: 4, h: 1.5, rot: 0.35, color: '#b4553f', color2: '#3f7f86' });
  both({ t: 'can', x: 31.5, y: 32.5, r: 1.3, h: 3.4, color: '#c23b4a', color2: '#2f7fb8' });
  both({ t: 'sneaker', x: 5, y: 47.5, w: 7, d: 3, h: 2.6, rot: 1.25, color: '#e8e4d8' });
  both({ t: 'lego', x: 25, y: 52, w: 4, d: 2, h: 1.4, rot: -0.3, color: '#d9483b', color2: '#3b6bd9' });
  both({ t: 'lego', x: 29.6, y: 49.4, w: 2, d: 2, h: 1.4, rot: 0.5, color: '#f2b632', color2: '#46a85c' });
  both({ t: 'cushion', x: 9.5, y: 11, w: 6, d: 9, h: 2.4, z: Z, rot: 0.1, color: '#7d5fa8' });
  props.push({ t: 'pizza', x: 38, y: 50, w: 9, d: 9, h: 0.9, rot: 0.12, color: '#c79a62' });
  props.push({ t: 'controller', x: 38, y: 32.2, w: 4.6, d: 2.6, h: 1.1, rot: 0.2, color: '#22273f' });
  return {
    id: 'couch', name: 'The Couch', size: 'Small · 2 companies', W, H, mood: 'tv',
    blurb: 'He fell asleep in front of the television. Short flights, early fights.',
    platforms: [{ kind: 'couch', x0: 4, y0: 4, x1: 72, y1: 25, z: Z, edge: 1.4 }],
    walls: [{ x0: 0, y0: 0, x1: 76, y1: 4, h: 7, kind: 'couchback' }],
    sleepers: [sleeper({
      id: 'him', label: 'Male, 34, middle manager', face: [0.35, 0.94],
      joints: {
        head: [12.6, 13.5, Z + 2.4], neck: [15.6, 13.6, Z + 1.2], neck2: [18, 13.7, Z + 1.3], chest: [22.5, 13.5, Z + 1.7], pelvis: [36, 13.5, Z + 1.5],
        shoulderL: [21, 16.8, Z + 1.6], elbowL: [21.8, 23.5, Z + 1.5], handL: [22, 29.4, 0.9],
        shoulderR: [21, 10, Z + 1.8], elbowR: [27, 8.2, Z + 2], handR: [31.5, 12, Z + 5.2],
        hipL: [38, 15.4, Z + 1.5], kneeL: [48.5, 19, Z + 2.2], footL: [54, 29.4, 0.95],
        hipR: [38, 11.8, Z + 1.5], kneeR: [49, 10.8, Z + 1.6], footR: [61, 11.6, Z + 1.2],
      },
    })],
    blankets: [{ sleeper: 'him', x0: 35.5, y0: 6.5, x1: 54.5, y1: 20, color: '#4466b4' }],
    sites: [
      { name: 'Dangling hand', x: 22, y: 30.2, max: 9000 }, { name: 'Dangling foot', x: 54, y: 30.2, max: 9000 },
      { name: 'Left ear', x: 14.4, y: 18.6, max: 6500 }, { name: 'Right heel', x: 61.6, y: 15, max: 6500 },
      { name: 'Belly', x: 38, y: 19.8, max: 12000, rich: 1.5 },
    ],
    assets: [
      { t: 'phone', name: 'His phone', x: 38, y: 39.5 }, { t: 'remote', name: 'TV remote', x: 13.5, y: 52 }, { t: 'mug', name: 'Cold coffee', x: 62.5, y: 52 },
      { t: 'popcorn', name: 'Popcorn', x: 28, y: 22.6 }, { t: 'watch', name: 'His watch', x: 48, y: 23.6 },
    ],
    spiders: [{ x: 38, y: 42.5 }, { x: 28, y: 20.4, small: 1 }, { x: 47, y: 21.5, small: 1 }].slice(0, 1),
    starts: [{ x: 14, y: 39 }, { x: 62, y: 39 }],
    rugs: [{ kind: 'rect', x: 38, y: 42, w: 56, d: 27, color: '#5b3f72', trim: '#e0a052' }],
    props,
  };
}

// ---------- The Starfish: the standard bedroom, one sleeper, all four limbs on offer ----------
function starfish() {
  const W = 84, H = 70, Z = 1.6, props = [];
  const both = (p) => { props.push(p); const c = Object.assign({}, p, { x: W - p.x, rot: -(p.rot || 0) }); if (p.color2) c.color = p.color2; props.push(c); };
  both({ t: 'book', x: 5.5, y: 20.5, w: 7, d: 4.5, h: 1.6, rot: 0.15, color: '#3f7f86', color2: '#b4553f' });
  both({ t: 'book', x: 6, y: 20.2, w: 5.6, d: 3.8, h: 1.3, z: 1.6, rot: -0.2, color: '#d8a03f', color2: '#7d5fa8' });
  both({ t: 'dumbbell', x: 13.5, y: 47, w: 7, d: 2.8, h: 2.8, rot: 0.4, color: '#4b5478' });
  both({ t: 'can', x: 16.4, y: 14.5, r: 1.2, h: 3.2, color: '#46a85c', color2: '#c23b4a' });
  both({ t: 'lego', x: 5, y: 52, w: 4, d: 2, h: 1.4, rot: 0.3, color: '#f2b632', color2: '#d9483b' });
  both({ t: 'lego', x: 9, y: 53.6, w: 2, d: 2, h: 1.4, rot: -0.2, color: '#3b6bd9', color2: '#46a85c' });
  both({ t: 'pillow', x: 31, y: 13.4, w: 9, d: 8, h: 2.2, z: Z, rot: 0.12, color: '#eef0fa' });
  both({ t: 'sneaker', x: 33, y: 65.4, w: 7, d: 3, h: 2.6, rot: 0.15, color: '#e8e4d8' });
  props.push({ t: 'nightstand', x: 42, y: 2, w: 9, d: 5, h: 5.5, rot: 0, color: '#8a543b' });
  return {
    id: 'starfish', name: 'The Starfish', size: 'Medium · 2 companies', W, H, mood: 'moon',
    blurb: 'One sleeper, four limbs, and the neck in the middle that everybody wants.',
    platforms: [{ kind: 'mattress', x0: 20, y0: 7, x1: 64, y1: 61, z: Z, edge: 1.3 }], walls: [],
    sleepers: [sleeper({
      id: 'him', label: 'Male, 34, middle manager',
      joints: {
        head: [42, 13.2, Z + 2.4], neck: [42, 16.6, Z + 0.7], neck2: [42, 20.5, Z + 0.8], chest: [42, 26.4, Z + 1.5], pelvis: [42, 37.5, Z + 1.4],
        shoulderL: [37.6, 23.6, Z + 1.4], elbowL: [28.4, 23.4, Z + 1.0], handL: [19.6, 28.2, Z + 0.6],
        shoulderR: [46.4, 23.6, Z + 1.4], elbowR: [55.6, 23.4, Z + 1.0], handR: [64.4, 28.2, Z + 0.6],
        hipL: [39.8, 39.5, Z + 1.4], kneeL: [33.4, 48.6, Z + 1.5], footL: [27, 58.4, Z + 1.0],
        hipR: [44.2, 39.5, Z + 1.4], kneeR: [50.6, 48.6, Z + 1.5], footR: [57, 58.4, Z + 1.0],
      },
    })],
    blankets: [{ sleeper: 'him', x0: 27, y0: 33.5, x1: 57, y1: 50.5, color: '#4466b4' }],
    sites: [
      { name: 'Left hand', x: 18.4, y: 28.9, max: 9000 }, { name: 'Right hand', x: 65.6, y: 28.9, max: 9000 },
      { name: 'Left foot', x: 26.2, y: 59.8, max: 8000 }, { name: 'Right foot', x: 57.8, y: 59.8, max: 8000 },
      { name: 'Neck', x: 42, y: 18.4, max: 14000, rich: 1.5 },
    ],
    assets: [
      { t: 'phone', name: 'His phone', x: 42, y: 54.6 }, { t: 'mug', name: 'Cold coffee', x: 9.5, y: 11 }, { t: 'watch', name: 'His watch', x: 74.5, y: 11 },
      { t: 'sock', name: 'The good sock', x: 11, y: 61 }, { t: 'glasses', name: 'Reading glasses', x: 73, y: 61 },
    ],
    spiders: [{ x: 42, y: 57.5 }, { x: 25.5, y: 9.5 }, { x: 58.5, y: 9.5 }],
    starts: [{ x: 9.5, y: 32 }, { x: 74.5, y: 32 }],
    rugs: [{ kind: 'round', x: 9, y: 34, w: 24, d: 24, color: '#7a3f4c', trim: '#e0a052' }, { kind: 'round', x: 75, y: 34, w: 24, d: 24, color: '#2f5f6e', trim: '#e0c9a0' }],
    props,
  };
}

// ---------- King Size: two hosts, up to three companies ----------
function kingsize() {
  const W = 104, H = 82, Z = 1.6, m = mx(W), props = [];
  const both = (p) => { props.push(p); const c = Object.assign({}, p, { x: W - p.x, rot: -(p.rot || 0) }); if (p.color2) c.color = p.color2; props.push(c); };
  both({ t: 'book', x: 6, y: 22, w: 7, d: 4.5, h: 1.6, rot: 0.2, color: '#b4553f', color2: '#3f7f86' });
  both({ t: 'dumbbell', x: 14, y: 50, w: 7, d: 2.8, h: 2.8, rot: 0.5, color: '#4b5478' });
  both({ t: 'can', x: 17.5, y: 15, r: 1.3, h: 3.4, color: '#c23b4a', color2: '#2f7fb8' });
  both({ t: 'lego', x: 33, y: 73, w: 4, d: 2, h: 1.4, rot: 0.3, color: '#f2b632', color2: '#d9483b' });
  both({ t: 'lego', x: 36.6, y: 75.6, w: 2, d: 2, h: 1.4, rot: -0.3, color: '#3b6bd9', color2: '#46a85c' });
  both({ t: 'pillow', x: 28, y: 13.2, w: 8, d: 7.4, h: 2.1, z: Z, rot: 0.14, color: '#eef0fa' });
  both({ t: 'sneaker', x: 19, y: 69, w: 7, d: 3, h: 2.6, rot: 0.3, color: '#e8e4d8' });
  const J = {
    head: [38, 14.6, Z + 2.4], neck: [38, 18, Z + 0.7], neck2: [38, 21.8, Z + 0.8], chest: [38, 27.6, Z + 1.5], pelvis: [38, 38.8, Z + 1.4],
    shoulderL: [33.6, 24.8, Z + 1.4], elbowL: [26, 26.4, Z + 1.0], handL: [18.4, 31, Z + 0.6],
    shoulderR: [42.2, 24.4, Z + 1.4], elbowR: [47.4, 19.4, Z + 1.0], handR: [46.2, 11.6, Z + 0.7],
    hipL: [35.8, 41, Z + 1.4], kneeL: [31.4, 51, Z + 1.5], footL: [27.4, 61.4, Z + 1.0],
    hipR: [40.2, 41, Z + 1.4], kneeR: [43, 52, Z + 1.5], footR: [44, 63, Z + 1.0],
  }, J2 = {};
  for (const k of Object.keys(J)) { const o = k.endsWith('L') ? k.slice(0, -1) + 'R' : k.endsWith('R') ? k.slice(0, -1) + 'L' : k; J2[o] = m(J[k]); }
  return {
    id: 'kingsize', name: 'King Size', size: 'Large · 2 or 3 companies', W, H, mood: 'moon',
    blurb: 'Two sleepers, eight bites, and one side of the bed that is always occupied.',
    platforms: [{ kind: 'mattress', x0: 20, y0: 7, x1: 84, y1: 64, z: Z, edge: 1.3 }], walls: [],
    sleepers: [
      sleeper({ id: 'him', label: 'Male, 34, middle manager', joints: J }),
      sleeper({ id: 'her', label: 'Female, 36, night nurse', joints: J2, shirt: '#e58ba0', shorts: '#6f4b86', skin: '#c98a68', hair: '#2a1c22', bun: true }),
    ],
    blankets: [{ sleeper: 'him', x0: 26.5, y0: 35, x1: 77.5, y1: 53, color: '#4466b4' }],
    sites: [
      { name: 'His left hand', x: 17.2, y: 31.8, max: 9000 }, { name: 'Her right hand', x: 86.8, y: 31.8, max: 9000 },
      { name: 'His left foot', x: 26.6, y: 62.8, max: 8000 }, { name: 'Her right foot', x: 77.4, y: 62.8, max: 8000 },
      { name: 'His right foot', x: 44.2, y: 64.6, max: 9000 }, { name: 'Her left foot', x: 59.8, y: 64.6, max: 8000 },
      { name: 'His neck', x: 38, y: 19.8, max: 14000, rich: 1.5 }, { name: 'Her neck', x: 66, y: 19.8, max: 14000, rich: 1.5 },
    ],
    assets: [
      { t: 'phone', name: 'The shared charger', x: 52, y: 31 }, { t: 'clock', name: 'Alarm clock', x: 52, y: 8.6 }, { t: 'watch', name: 'His watch', x: 9, y: 11 }, { t: 'glasses', name: 'Reading glasses', x: 95, y: 11 },
      { t: 'sock', name: 'The good sock', x: 9, y: 66 }, { t: 'mug', name: 'Cold coffee', x: 95, y: 66 }, { t: 'remote', name: 'TV remote', x: 52, y: 57 },
    ],
    spiders: [{ x: 52, y: 34 }, { x: 52, y: 11.5 }, { x: 24, y: 9.8 }, { x: 80, y: 9.8 }],
    starts: [{ x: 9, y: 35 }, { x: 95, y: 35 }, { x: 52, y: 74 }],
    rugs: [{ kind: 'round', x: 9, y: 37, w: 25, d: 25, color: '#7a3f4c', trim: '#e0a052' }, { kind: 'round', x: 95, y: 37, w: 25, d: 25, color: '#2f5f6e', trim: '#e0c9a0' }, { kind: 'rect', x: 52, y: 74, w: 28, d: 12, color: '#4c5a34', trim: '#d9c98a' }],
    props,
  };
}

export const MAPS = { couch: couch(), starfish: starfish(), kingsize: kingsize() };
export const MAP_ORDER = ['couch', 'starfish', 'kingsize'];

// ---------- terrain implied by a map ----------
function capsuleTop(p, x, y) {
  const ax = p.a[0], ay = p.a[1], dx = p.b[0] - ax, dy = p.b[1] - ay, L = dx * dx + dy * dy;
  const k = L > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
  const r = lerp(p.r0, p.r1, k), d = Math.hypot(x - ax - dx * k, y - ay - dy * k);
  if (d >= r) return -1;
  return lerp(p.a[2], p.b[2], k) + Math.sqrt(r * r - d * d) * p.flat;
}
function platformZ(map, x, y) {
  let z = 0;
  for (const p of map.platforms) {
    const e = Math.min(x - p.x0, p.x1 - x, y - p.y0, p.y1 - y);
    if (e > -p.edge * 0.5) z = Math.max(z, p.z * smooth((e + p.edge * 0.5) / p.edge));
  }
  return z;
}
function bodyZ(map, x, y) { let z = -1; for (const s of map.sleepers) for (const p of s.parts) z = Math.max(z, capsuleTop(p, x, y)); return z; }
function blanketZ(map, x, y) {
  let z = -1;
  for (const b of map.blankets || []) {
    const e = Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y); if (e <= 0) continue;
    let sum = 0, n = 0, top = 0; // draped: the average and the peak of what is underneath
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const h = Math.max(platformZ(map, x + i * 0.9, y + j * 0.9), bodyZ(map, x + i * 0.9, y + j * 0.9)); sum += h; n++; top = Math.max(top, h); }
    const base = platformZ(map, x, y), drape = lerp(sum / n, top, 0.55) + 0.18 + 0.13 * Math.sin(x * 0.9 + Math.sin(y * 0.7) * 1.3) + 0.09 * Math.sin(y * 1.3 - x * 0.35);
    const here = bodyZ(map, x, y), lay = lerp(base, drape, smooth(e / 1.1)); z = Math.max(z, here > 0 ? Math.max(lay, here + 0.42) : lay);
  }
  return z;
}
export function groundZ(map, x, y) { return Math.max(platformZ(map, x, y), bodyZ(map, x, y), blanketZ(map, x, y)); }
export { platformZ, blanketZ, bodyZ };

function inProp(p, x, y, pad) {
  pad = pad || 0;
  const dx = x - p.x, dy = y - p.y; if (p.r) return Math.hypot(dx, dy) < p.r + pad;
  const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), u = dx * c + dy * s, v = -dx * s + dy * c;
  return Math.abs(u) < p.w / 2 + pad && Math.abs(v) < p.d / 2 + pad;
}

// one-tile grid: solid (nobody flies through), nobuild (a limb, a slope, a bite), and the height to hover above
const cache = {};
export function terrain(map) {
  if (cache[map.id]) return cache[map.id];
  const { W, H } = map, solid = new Uint8Array(W * H), nobuild = new Uint8Array(W * H), hi = 2, hw = W * hi + 1, hh = H * hi + 1, z = new Float32Array(hw * hh);
  for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) z[j * hw + i] = groundZ(map, i / hi, j / hi);
  const heightAt = (x, y) => {
    const u = Math.max(0, Math.min(hw - 1.001, x * hi)), v = Math.max(0, Math.min(hh - 1.001, y * hi)), i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * hw + i;
    return (z[k] * (1 - fu) + z[k + 1] * fu) * (1 - fv) + (z[k + hw] * (1 - fu) + z[k + hw + 1] * fu) * fv;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cx = x + 0.5, cy = y + 0.5, c = y * W + x;
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) solid[c] = 1;
    for (const w of map.walls) if (cx > w.x0 && cx < w.x1 && cy > w.y0 && cy < w.y1) solid[c] = 1;
    for (const p of map.props) if (inProp(p, cx, cy, 0.15)) solid[c] = 1;
    for (const s of map.sleepers) for (const p of s.parts) if (p.block && capsuleTop(p, cx, cy) > 0) solid[c] = 1;
    let lo = Infinity, top = -Infinity; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const h = heightAt(x + a, y + b); lo = Math.min(lo, h); top = Math.max(top, h); }
    if (solid[c] || top - lo > 0.35 || bodyZ(map, cx, cy) > 0 || blanketZ(map, cx, cy) > 0) nobuild[c] = 1;
    for (const s of map.sites) if (Math.hypot(cx - s.x, cy - s.y) < 2.6) nobuild[c] = 1;
    for (const a of map.assets) if (Math.hypot(cx - a.x, cy - a.y) < 2.6) nobuild[c] = 1;
  }
  return (cache[map.id] = { W, H, solid, nobuild, heightAt });
}
