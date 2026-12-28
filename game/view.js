// The picture: a sleeping giant in a dark bedroom, lit by the moon (or a television), and two companies at work on him.
// Reads the match and draws it; never changes it. World: sim (x, y) is (X, Z), height is Y.
import * as T from './vendor/three.min.js';
import { PALETTE as pal, UNITS, BUILDINGS, ITCH, ECON, ABILITIES } from './config.js';
import { terrain, platformZ, blanketZ, bodyZ } from './maps.js';

// cloth: the blanket's height field, relaxed a few times so it hangs off the body in folds instead of steps
function drape(map, b, nx, nz) {
  const n = nx + 1, at = (i, j) => [b.x0 + (i / nx) * (b.x1 - b.x0), b.y0 + (j / nz) * (b.y1 - b.y0)], body = [], bed = []; let H = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, y] = at(i, j); body.push(bodyZ(map, x, y)); bed.push(platformZ(map, x, y) + 0.05); H.push(Math.max(blanketZ(map, x, y) + 0.05, bed[bed.length - 1])); }
  const under = body.map((h, k) => { const i = k % n, j = (k / n) | 0; let m = h; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (i + a >= 0 && i + a <= nx && j + c >= 0 && j + c <= nz) m = Math.max(m, body[k + a + c * n]); return m > 0 ? m + 0.12 : 0; });
  for (let pass = 0; pass < 6; pass++) H = H.map((h, k) => { const i = k % n, j = (k / n) | 0; if (!i || !j || i === nx || j === nz) return h; const avg = (H[k] * 4 + (H[k - 1] + H[k + 1] + H[k - n] + H[k + n]) * 2 + H[k - n - 1] + H[k - n + 1] + H[k + n - 1] + H[k + n + 1]) / 16; return Math.max(avg, bed[k], pass < 4 ? under[k] : body[k] > 0 ? body[k] + 0.1 : 0); });
  return H;
}
import { canPlace, snap } from './sim.js';
import { Geo, unitGeo, buildingGeo, assetGeo, propGeo, shotGeo, dropGeo, handGeo, footGeo, UNIT_SCALE } from './models.js';

const HOVER = 0.92, RINGS = 20, YAW = Math.PI / 4, PITCH = 0.9, FOV = 26;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const col = (h) => new T.Color(h);

// ---------- the one material ----------
const U = { uFog: { value: null }, uMap: { value: new T.Vector2(1, 1) }, uTime: { value: 0 }, uRing: { value: [] }, uRingC: { value: [] }, uRingY: { value: new Float32Array(RINGS) }, uReveal: { value: 0 }, uFogC: { value: col('#070a1c') } };
for (let i = 0; i < RINGS; i++) { U.uRing.value.push(new T.Vector4(0, 0, 0, 0)); U.uRingC.value.push(new T.Vector4(1, 1, 1, 0)); }
const FOGFN = `
  uniform sampler2D uFog; uniform vec2 uMap; uniform float uTime; uniform float uReveal; uniform vec3 uFogC; varying vec3 vW;
  vec3 fogOfWar(vec3 c) { float f = max(uReveal, texture2D(uFog, vW.xz / uMap).r); float g = dot(c, vec3(.3, .5, .2)); vec3 dark = mix(vec3(g), c, .55) * vec3(.55, .62, 1.); vec3 un = mix(uFogC, dark, .17), ex = dark * .46; return f < .5 ? mix(un, ex, smoothstep(0., .5, f)) : mix(ex, c, smoothstep(.5, 1., f)); }`;
function patch(m, o) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uTime; ${o.data ? 'attribute vec4 aData; varying vec4 vD;' : ''} ${o.inst ? 'attribute vec3 iTeam; attribute vec4 iFx; varying vec3 vTeam; varying vec4 vFx; varying float vLy;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${o.data ? 'vD = aData;' : ''} ${o.inst ? 'vTeam = iTeam; vFx = iFx; vLy = position.y; if (aData.z != 0.) { transformed.y += abs(position.z) * sin(uTime * 48. + iFx.x) * .95; }' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vW = (modelMatrix * wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${FOGFN} ${o.data ? 'varying vec4 vD;' : ''} ${o.inst ? 'varying vec3 vTeam; varying vec4 vFx; varying float vLy;' : ''} ${o.ground ? `uniform vec4 uRing[${RINGS}]; uniform vec4 uRingC[${RINGS}]; uniform float uRingY[${RINGS}];` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${o.inst ? 'if (vLy > vFx.z) discard; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vTeam, vD.x);' : ''}`)
      .replace('#include <opaque_fragment>', `
      ${o.data ? 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.12, vD.y);' : ''}
      ${o.inst ? `float rim = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 2.6); float wing = step(.5, abs(vD.z)); rim *= 1. - wing; outgoingLight = mix(outgoingLight, mix(diffuseColor.rgb, vTeam * 1.05 + .1, .5) * .95, wing); outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.05, vD.x * .42); outgoingLight += (vTeam * .55 + .12) * rim * .5;
        outgoingLight = mix(outgoingLight, vec3(1., .9, .85), vFx.y); if (vFx.z < 50.) { float e = smoothstep(.22, 0., vFx.z - vLy); outgoingLight = mix(outgoingLight * .8 + vTeam * .08, vTeam * 1.3 + .15, e); }` : ''}
      ${o.ground ? `for (int i = 0; i < ${RINGS}; i++) { vec4 r = uRing[i], c = uRingC[i]; if (c.a <= 0. || abs(vW.y - uRingY[i]) > 2.8) continue; vec2 d = vW.xz - r.xy; float L = length(d); if (L > r.z + .3) continue; float w = .09 + r.z * .012, edge = smoothstep(w, w * .35, abs(L - r.z)); float a = atan(d.x, -d.y) / 6.28318 + .5; float on = step(a, fract(r.w * .99999) + (r.w >= 1. ? 1. : 0.)); float disc = smoothstep(r.z, r.z * .2, L); outgoingLight = mix(outgoingLight, c.rgb, c.a * (edge * mix(.22, 1., on) + disc * .10 * on)); }` : ''}
      outgoingLight = fogOfWar(outgoingLight);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => JSON.stringify(o); return m;
}
const MAT = { unit: patch(new T.MeshLambertMaterial({ vertexColors: true }), { data: 1, inst: 1 }), prop: patch(new T.MeshLambertMaterial({ vertexColors: true }), { data: 1, ground: 1 }) };
const groundMat = (o) => patch(new T.MeshLambertMaterial(o), { ground: 1 });

// ---------- instanced batches ----------
class Batch {
  constructor(geo, max, scene, shadow) {
    this.max = max; this.g = geo; this.iT = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.iF = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.iT.setUsage(T.DynamicDrawUsage); this.iF.setUsage(T.DynamicDrawUsage); geo.setAttribute('iTeam', this.iT); geo.setAttribute('iFx', this.iF);
    this.m = new T.InstancedMesh(geo, MAT.unit, max); this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.m.frustumCulled = false; this.m.castShadow = shadow !== false; this.m.receiveShadow = true; this.n = 0; scene.add(this.m);
  }
  push(mat, team, phase, flash, clip) { if (this.n >= this.max) return; const i = this.n++; this.m.setMatrixAt(i, mat); this.iT.setXYZ(i, team.r, team.g, team.b); this.iF.setXYZW(i, phase || 0, flash || 0, clip === undefined ? 99 : clip, 0); }
  flush() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) { this.m.instanceMatrix.needsUpdate = this.iT.needsUpdate = this.iF.needsUpdate = true; } this.n = 0; }
}
// flat, unlit instanced quads: selection rings, health bars, light pools
class Flat {
  constructor(max, frag, o) {
    this.max = max; const g = new T.PlaneGeometry(1, 1); if (!o.bill) g.rotateX(-Math.PI / 2); this.a = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const [k, v] of [['a', this.a], ['b', this.b], ['c', this.c]]) { v.setUsage(T.DynamicDrawUsage); g.setAttribute('i' + k, v); }
    const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: o.depth !== false, blending: o.add ? T.AdditiveBlending : T.NormalBlending, uniforms: U, vertexShader: `attribute vec4 ia, ib, ic; varying vec2 vU; varying vec4 vB, vC; varying vec3 vW; void main() { vU = uv; vB = ib; vC = ic; ${o.bill ? 'vec4 mv = viewMatrix * vec4(ia.xyz, 1.); vW = ia.xyz; mv.xy += position.xy * vec2(ia.w, ib.w); gl_Position = projectionMatrix * mv;' : 'vec3 p = position * ia.w + ia.xyz; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);'} }`, fragmentShader: `varying vec2 vU; varying vec4 vB, vC; ${FOGFN} void main() { ${frag}\n #include <colorspace_fragment>\n }` });
    this.m = new T.InstancedMesh(g, mat, max); this.m.frustumCulled = false; this.m.renderOrder = o.order || 5; this.n = 0;
  }
  push(x, y, z, s, b, c) { if (this.n >= this.max) return; const i = this.n++; this.a.setXYZW(i, x, y, z, s); this.b.setXYZW(i, b[0], b[1], b[2], b[3]); this.c.setXYZW(i, c[0], c[1], c[2], c[3]); }
  flush() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; this.n = 0; }
}
class Particles {
  constructor(max) {
    this.max = max; this.list = []; const g = new T.BufferGeometry(); this.p = new T.BufferAttribute(new Float32Array(max * 3), 3); this.c = new T.BufferAttribute(new Float32Array(max * 4), 4); this.s = new T.BufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('position', this.p); g.setAttribute('aC', this.c); g.setAttribute('aS', this.s);
    this.scale = { value: 600 }; const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: this.scale }, vertexShader: 'attribute vec4 aC; attribute vec2 aS; varying vec4 vC; varying float vK; uniform float uScale; void main() { vC = aC; vK = aS.y; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = aS.x * uScale / -mv.z; gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying vec4 vC; varying float vK; void main() { vec2 q = gl_PointCoord - .5; float d = length(q); float a = vK < .5 ? smoothstep(.5, .36, d) : vK < 1.5 ? smoothstep(.5, 0., d) : step(min(abs(q.x), abs(q.y)), .14) * step(max(abs(q.x), abs(q.y)), .46); if (a < .02) discard; gl_FragColor = vec4(vC.rgb, vC.a * a); \n #include <colorspace_fragment>\n }' });
    this.m = new T.Points(g, m); this.m.frustumCulled = false; this.m.renderOrder = 8;
  }
  add(o) { if (this.list.length < this.max) this.list.push(Object.assign({ t: 0, life: 0.6, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: 0.2, a: 1, kind: 0, grow: 0 }, o)); }
  step(dt) {
    let n = 0; const L = this.list; for (let i = 0; i < L.length; i++) { const q = L[i]; q.t += dt; if (q.t >= q.life) continue; if (q.t < 0) { L[n++] = q; continue; } const d = Math.exp(-q.drag * dt); q.vx *= d; q.vz *= d; q.vy = q.vy * d - q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.floor !== undefined && q.y < q.floor) { q.y = q.floor; q.vx *= 0.4; q.vz *= 0.4; q.vy = 0; } L[n++] = q; } L.length = n;
    for (let i = 0; i < n; i++) { const q = L[i], k = Math.max(0, q.t / q.life); this.p.setXYZ(i, q.x, q.y, q.z); this.c.setXYZW(i, q.c.r, q.c.g, q.c.b, q.t < 0 ? 0 : q.a * (1 - k * k)); this.s.setXY(i, q.size * (1 + q.grow * k), q.kind); } this.m.geometry.setDrawRange(0, n); this.m.visible = n > 0; if (n) this.p.needsUpdate = this.c.needsUpdate = this.s.needsUpdate = true;
  }
}

// ---------- painted surfaces ----------
function canvasTex(w, h, fn, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; } return t; }
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const boards = (mood) => canvasTex(1024, 1024, (x, w, h) => {
  const base = mood === 'tv' ? [60, 58, 92] : [54, 61, 102]; x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, w, h); const n = 8, bh = h / n; seed = 11;
  for (let i = 0; i < n; i++) { const off = rnd() * w; for (let j = -1; j < 3; j++) { const k = 0.86 + rnd() * 0.24, x0 = off + j * w * 0.5 - w * 0.5; x.fillStyle = `rgb(${base.map((v) => Math.min(255, v * k) | 0)})`; x.fillRect(x0, i * bh, w * 0.5 - 2, bh - 3); x.globalAlpha = 0.1; x.strokeStyle = '#0c1130'; x.lineWidth = 1.5; for (let g = 0; g < 7; g++) { const y = i * bh + rnd() * bh; x.beginPath(); x.moveTo(x0, y); for (let s = 0; s <= 8; s++) x.lineTo(x0 + (s / 8) * w * 0.5, y + Math.sin(s * 1.3 + g) * 3 + (rnd() - 0.5) * 3); x.stroke(); } x.globalAlpha = 1; x.fillStyle = 'rgba(8,11,34,.55)'; x.fillRect(x0 + w * 0.5 - 2, i * bh, 2, bh); } x.fillStyle = 'rgba(8,11,34,.6)'; x.fillRect(0, (i + 1) * bh - 3, w, 3); }
}, true);
const rugTex = (r) => canvasTex(512, 512, (x, w, h) => {
  const round = r.kind === 'round', c = w / 2; x.clearRect(0, 0, w, h); x.fillStyle = r.color;
  if (round) { x.beginPath(); x.arc(c, c, c - 3, 0, 7); x.fill(); x.strokeStyle = r.trim; for (const [k, lw] of [[0.93, 8], [0.86, 3], [0.55, 5], [0.24, 4]]) { x.lineWidth = lw; x.beginPath(); x.arc(c, c, c * k, 0, 7); x.stroke(); } x.fillStyle = r.trim; for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; x.save(); x.translate(c + Math.cos(a) * c * 0.7, c + Math.sin(a) * c * 0.7); x.rotate(a); x.globalAlpha = 0.75; x.beginPath(); x.moveTo(22, 0); x.lineTo(0, 9); x.lineTo(-22, 0); x.lineTo(0, -9); x.fill(); x.restore(); } }
  else { x.fillRect(0, 0, w, h); x.strokeStyle = r.trim; x.lineWidth = 7; x.strokeRect(22, 34, w - 44, h - 68); x.lineWidth = 2.5; x.strokeRect(36, 56, w - 72, h - 112); x.fillStyle = r.trim; x.globalAlpha = 0.7; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const px = 74 + i * 45.5, py = 110 + j * 97; x.beginPath(); x.moveTo(px + 13, py); x.lineTo(px, py + 22); x.lineTo(px - 13, py); x.lineTo(px, py - 22); x.fill(); } }
  x.globalAlpha = 0.09; seed = 5; for (let i = 0; i < 5200; i++) { x.fillStyle = rnd() > 0.5 ? '#fff' : '#000'; const a = rnd() * w, b = rnd() * h; if (!round || Math.hypot(a - c, b - c) < c - 4) x.fillRect(a, b, 2, 2); }
});

// a fitted sheet: pinstripes, and the creases of somebody who does not iron
const sheetTex = () => canvasTex(1024, 1024, (x, w, h) => {
  x.fillStyle = '#c4c8dc'; x.fillRect(0, 0, w, h); for (let i = 0; i < 44; i++) { x.fillStyle = i % 4 ? 'rgba(120,134,184,.13)' : 'rgba(96,112,176,.26)'; x.fillRect((i + 0.5) * (w / 44), 0, i % 4 ? 2 : 4, h); } seed = 23; x.lineCap = 'round'; x.filter = 'blur(5px)';
  for (let i = 0; i < 46; i++) { const cx = w * (0.18 + rnd() * 0.64), cy = h * (0.05 + rnd() * 0.9), a = Math.atan2(cy - h * 0.45, cx - w / 2) + (rnd() - 0.5) * 0.9, L = 50 + rnd() * 130; for (const [o, c] of [[0, 'rgba(70,80,130,.24)'], [7, 'rgba(255,255,255,.26)']]) { x.strokeStyle = c; x.lineWidth = 6 + rnd() * 5; x.beginPath(); x.moveTo(cx + o, cy + o); x.quadraticCurveTo(cx + Math.cos(a) * L * 0.5 + 12 + o, cy + Math.sin(a) * L * 0.5 - 12 + o, cx + Math.cos(a) * L + o, cy + Math.sin(a) * L + o); x.stroke(); } }
});

export class View {
  constructor(canvas) {
    this.canvas = canvas; this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.outputColorSpace = T.SRGBColorSpace; this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap; this.r.setClearColor('#070a1c');
    this.cam = new T.PerspectiveCamera(FOV, 1, 4, 400); this.focus = { x: 20, y: 20 }; this.to = { x: 20, y: 20 }; this.zoom = 26; this.zoomTo = 26; this.shake = 0; this.quality = 2; this.reduced = false; this.vs = new Map(); this.corpses = []; this.rings = []; this.ghosts = new Map(); this.time = 0; this.yaw = YAW; this.pitch = PITCH; this.size();
  }
  size() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.quality > 1 ? 2 : this.quality > 0 ? 1.5 : 1)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  setQuality(q) { if (q === this.quality) return; this.quality = q; this.r.shadowMap.enabled = q > 0; if (this.sun) this.sun.castShadow = q > 0; for (const m of [MAT.unit, MAT.prop]) m.needsUpdate = true; if (this.scene) this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); this.size(); }

  load(G, me) {
    this.G = G; this.me = me; const map = G.map; this.map = map; this.ter = terrain(map); this.vs.clear(); this.corpses.length = 0; this.rings.length = 0; this.ghosts.clear();
    if (this.scene) { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); if (this.sun.shadow.map) this.sun.shadow.map.dispose(); this.fogTex.dispose(); } const s = (this.scene = new T.Scene());
    this.fog = new Uint8Array(map.W * map.H); this.fogF = new Float32Array(map.W * map.H); this.fogTex = new T.DataTexture(this.fog, map.W, map.H, T.RedFormat, T.UnsignedByteType); this.fogTex.magFilter = this.fogTex.minFilter = T.LinearFilter; this.fogTex.unpackAlignment = 1; this.fogTex.needsUpdate = true; U.uFog.value = this.fogTex; U.uMap.value.set(map.W, map.H); U.uReveal.value = 0;
    const tv = map.mood === 'tv'; this.hemi = new T.HemisphereLight(tv ? '#a59ccf' : '#a3afdc', tv ? '#4a3340' : '#453d55', tv ? 1.65 : 1.5); this.sun = new T.DirectionalLight(tv ? '#ffdcb8' : '#e6e8f6', tv ? 2.3 : 2.15); this.sunDir = new T.Vector3(tv ? -0.35 : -0.62, 1, tv ? 0.42 : 0.12).normalize(); this.sun.castShadow = this.quality > 0; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; const sc = this.sun.shadow.camera; sc.near = 10; sc.far = 160; s.add(this.hemi, this.sun, this.sun.target);
    if (tv) { this.tv = new T.DirectionalLight('#6fa8ff', 1.1); this.tv.position.set(0.25, 0.55, 1); s.add(this.tv); } else this.tv = null;
    this.room(s, map); this.people(s, map);
    const w = (this.assetsG = []); map.assets.forEach((a) => { const m = new T.Mesh(assetGeo(a.t).build(), MAT.prop); m.position.set(a.x, this.ter.heightAt(a.x, a.y), a.y); m.rotation.y = 0.5 + a.x * 0.13; m.castShadow = m.receiveShadow = true; s.add(m); w.push(m); });
    // staff and buildings
    this.units = {}; for (const t of Object.keys(UNITS)) if (t !== 'ceo') this.units[t] = new Batch(unitGeo(t), t === 'spider' ? 12 : 130, s); this.units['ceo-ma'] = new Batch(unitGeo('ceo-ma'), 4, s); this.units['ceo-x'] = new Batch(unitGeo('ceo-x'), 6, s);
    this.blds = {}; this.bh = {}; for (const t of ['hq1', 'hq2', 'hq3', 'pool', 'bank', 'bullpen', 'booth', 'lab', 'corner']) { const g = buildingGeo(t); this.bh[t] = g.boundingBox.max.y; this.blds[t] = new Batch(g, t.startsWith('hq') ? 12 : 60, s); }
    this.shots = { paper: new Batch(shotGeo('paper'), 200, s, false), card: new Batch(shotGeo('card'), 60, s, false), blob: new Batch(shotGeo('blob'), 40, s, false) }; this.drops = new Batch(dropGeo(), 200, s, false);
    { const g = new Geo(); g.rod([0, 0, 0], [0, 3.1, 0], 0.07, 0.06, '#e6e9f6', { seg: 8 }); g.ball(0, 3.15, 0, 0.15, pal.primary, { glow: 0.5 }); g.box(0.72, 2.0, 0, 1.35, 0.9, 0.05, '#ffffff', { team: 1, glow: 0.35 }); g.box(0.72, 2.36, 0.03, 0.8, 0.14, 0.03, INKC); g.cyl(0, 0, 0, 0.3, 0.2, 0.12, '#8a94c4', { seg: 14 }); this.flags = new Batch(g.build(), 12, s); }
    { const g = new Geo(); g.add(new T.ConeGeometry(0.34, 0.6, 14), { at: [0, 0.62, 0], color: pal.blood, glow: 0.75 }); g.ball(0, 0.28, 0, 0.36, pal.blood, { glow: 0.75 }); this.marks = new Batch(g.build(), 12, s, false); }
    // ghost for placing
    this.ghostM = new T.MeshBasicMaterial({ color: '#7dffb0', transparent: true, opacity: 0.5, depthWrite: false }); this.ghost = new T.Mesh(new T.BoxGeometry(1, 1, 1), this.ghostM); this.ghost.visible = false; s.add(this.ghost); this.ghostG = {}; this.ghostRange = 0;
    this.pools = new Flat(80, 'float d = length(vU - .5) * 2.; float f = max(uReveal, texture2D(uFog, vW.xz / uMap).r); gl_FragColor = vec4(vC.rgb, vC.a * pow(max(0., 1. - d), 1.8) * smoothstep(.45, 1., f));', { add: true, order: 1 });
    this.sel = new Flat(260, 'float d = length(vU - .5) * 2.; float w = fwidth(d); float e = smoothstep(1., 1. - w * 1.5, d) * smoothstep(vB.x - w, vB.x + w * .5, d); float i = (1. - smoothstep(0., 1., d)) * vB.y; float a = max(e, i) * vC.a; if (a < .01) discard; gl_FragColor = vec4(vC.rgb, a);', { order: 2 });
    this.bars = new Flat(320, 'vec2 q = vU; float b = step(.06, q.x) * step(q.x, .94) * step(.24, q.y) * step(q.y, .76); vec3 c = mix(vec3(.02, .03, .09), vC.rgb, b * step((q.x - .06) / .88, vB.x)); if (b > 0. && (q.x - .06) / .88 > vB.x) c = vec3(.13, .15, .3); if (vB.y > 0. && b > 0.) c *= mix(1., .55, step(.93, fract((q.x - .06) / .88 * vB.y))); gl_FragColor = vec4(c, vC.a);', { bill: true, depth: false, order: 9 });
    this.icons = new Flat(120, 'vec2 q = (vU - .5) * 2.; float a = 0.; if (vB.x < 1.5) { float y = q.y * .5 + .5; for (int i = 0; i < 2; i++) { if (float(i) >= vB.x) break; float yy = q.y + .45 - float(i) * .7 + abs(q.x) * .7 - .45; a = max(a, step(abs(yy), .2) * step(abs(q.x), .8)); } } else { for (int i = 0; i < 2; i++) { float yy = q.y - float(i) * .7 + .55 - abs(q.x) * -.6 - .2; a = max(a, step(abs(yy), .2) * step(abs(q.x), .8)); } } if (a < .5) discard; gl_FragColor = vec4(vC.rgb, vC.a);', { bill: true, depth: false, order: 10 });
    this.fx = new Particles(this.quality > 1 ? 900 : 500); s.add(this.pools.m, this.sel.m, this.bars.m, this.icons.m, this.fx.m);
    this.rally = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.75, depthTest: false })); this.rally.frustumCulled = false; this.rally.renderOrder = 7; s.add(this.rally);
    this.teams = G.players.map((p) => col(p.company.color)); this.neutral = col('#c9c2d8'); this.white = col('#ffffff');
    const st = G.players[me] ? G.players[me].start : { x: map.W / 2, y: map.H / 2 }; this.look(st.x, st.y, true); this.time = 0;
  }

  room(s, map) {
    const { W, H } = map, tex = boards(map.mood); tex.repeat.set(5, 5); const pad = 46, fg = new T.PlaneGeometry(W + pad * 2, H + pad * 2); fg.rotateX(-Math.PI / 2); const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((W + pad * 2) / 110), uv.getY(i) * ((H + pad * 2) / 110)); const floor = new T.Mesh(fg, groundMat({ map: tex })); floor.position.set(W / 2, 0, H / 2); floor.receiveShadow = true; s.add(floor);
    for (const r of map.rugs || []) { const g = new T.PlaneGeometry(r.w, r.d); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, groundMat({ map: rugTex(r), transparent: true, alphaTest: 0.5 })); m.position.set(r.x, 0.05, r.y); m.receiveShadow = true; s.add(m); }
    const g = new Geo(), big = new Geo();
    // two walls with a skirting board: a room, not a void
    big.box(W / 2, 0, -1.2, W + 60, 30, 1, '#2a3264'); big.box(-1.2, 0, H / 2, 1, 30, H + 60, '#252c5a'); g.rbox(W / 2, 0, -0.45, W + 60, 2.6, 0.6, 0.12, '#cdd3ea'); g.rbox(-0.45, 0, H / 2, 0.6, 2.6, H + 60, 0.12, '#cdd3ea'); g.box(W * 0.3, 3.6, -0.68, 2.4, 1.7, 0.12, '#e6e9f6'); for (const e of [-0.5, 0.5]) for (const k of [-0.16, 0.16]) g.box(W * 0.3 + e + k, 4.2, -0.6, 0.09, 0.42, 0.05, '#2a3059');
    for (const p of map.platforms) {
      const w = p.x1 - p.x0, d = p.y1 - p.y0, cx = (p.x0 + p.x1) / 2, cy = (p.y0 + p.y1) / 2;
      if (p.kind === 'mattress') { g.rbox(cx, 0, cy, w, p.z * 0.42, d, 0.4, '#7f88ad'); g.rbox(cx, p.z * 0.36, cy, w + 0.1, p.z * 0.64, d + 0.1, 0.5, '#c4c8dc'); for (let i = 0; i < 9; i++) { const x = p.x0 + 3 + (i / 8) * (w - 6); g.box(x, p.z * 0.52, p.y1 + 0.04, 0.12, p.z * 0.3, 0.08, '#9aa2c2'); } const sh = new T.Mesh(new T.PlaneGeometry(w - 1.2, d - 1.2).rotateX(-Math.PI / 2), groundMat({ map: sheetTex() })); sh.position.set(cx, p.z + 0.012, cy); sh.receiveShadow = true; s.add(sh); }
      else { g.rbox(cx, 0, cy, w, p.z * 0.72, d, 0.35, '#74415a'); const n = 3; for (let i = 0; i < n; i++) g.rbox(p.x0 + (w / n) * (i + 0.5), p.z * 0.5, cy + 0.3, w / n - 0.14, p.z * 0.5, d + 0.4, 0.5, '#9a5a72'); g.rbox(cx, 0, 2.6, w + 3, 8.4, 3.4, 0.9, '#74415a'); for (let i = 0; i < n; i++) g.rbox(p.x0 + (w / n) * (i + 0.5), p.z, 4.3, w / n - 0.2, 5.6, 1.5, 0.7, '#8b4f68'); }
    }
    for (const p of map.props) propGeo(g, p);
    const mk = (q, cast) => { const m = new T.Mesh(q.build(), MAT.prop); m.castShadow = cast; m.receiveShadow = true; s.add(m); return m; }; mk(g, true); mk(big, false);
    // moonlight through a window that is somewhere behind you
    if (map.mood !== 'tv') { const m = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: canvasTex(256, 256, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#7f94d8'; x.filter = 'blur(4px)'; for (const [a, b] of [[14, 14], [134, 14], [14, 134], [134, 134]]) x.fillRect(a, b, 108, 108); }), blending: T.AdditiveBlending, transparent: true, opacity: 0.2, depthWrite: false })); m.scale.set(26, 1, 20); m.position.set(W * 0.5, 0.09, H + 2); m.rotation.y = 0.35; s.add(m); }
  }

  // ---------- portraits: the real models, photographed for the staff directory ----------
  portraits(list) {
    const N = 256, D = 128, k = N / D, rt = new T.WebGLRenderTarget(N, N), sc = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 60), px = new Uint8Array(N * N * 4), out = {}, rev = U.uReveal.value; U.uReveal.value = 1; sc.add(new T.HemisphereLight('#cdd6ff', '#6a5a78', 2.1)); const L = new T.DirectionalLight('#fff2dc', 2.6); L.position.set(3, 5, 3.5); sc.add(L); this.r.setClearColor('#000000', 0);
    for (const [name, group, key, color] of list) {
      const b = this[group][key], home = b.m.parent, g = b.g.boundingBox; b.push(M0.identity(), col(color), 0, 0, 99); b.flush(); sc.add(b.m);
      if (group === 'units') { const f = key === 'spider' ? 2.7 : 1.36, c = key === 'spider' ? [0, 0.1, 0] : [0.2, 0.17, 0]; cam.position.set(c[0] + 3.3 * f, c[1] + 1.35 * f, c[2] + 2.3 * f); cam.lookAt(c[0], c[1], c[2]); }
      else { const h = g.max.y, r = Math.max(g.max.x, g.max.z, h * 0.62), f = r * 3.25; cam.position.set(f * 0.72, h * 0.45 + f * 0.66, f * 0.92); cam.lookAt(0, h * 0.44, 0); }
      this.r.setRenderTarget(rt); this.r.clear(); this.r.render(sc, cam); this.r.readRenderTargetPixels(rt, 0, 0, N, N, px); if (home) home.add(b.m);
      const c = document.createElement('canvas'); c.width = c.height = D; const x = c.getContext('2d'), im = x.createImageData(D, D), toS = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
      for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { let R = 0, G = 0, B = 0, A = 0; for (let q = 0; q < k; q++) for (let w = 0; w < k; w++) { const o = ((N - 1 - (j * k + q)) * N + i * k + w) * 4, a = px[o + 3]; R += px[o] * a; G += px[o + 1] * a; B += px[o + 2] * a; A += a; } const o = (j * D + i) * 4; if (A) { im.data[o] = toS(R / A / 255); im.data[o + 1] = toS(G / A / 255); im.data[o + 2] = toS(B / A / 255); im.data[o + 3] = A / (k * k); } }
      x.putImageData(im, 0, 0); out[name] = c.toDataURL();
    }
    this.r.setRenderTarget(null); this.r.setClearColor('#070a1c', 1); rt.dispose(); U.uReveal.value = rev; return out;
  }

  // ---------- the host ----------
  people(s, map) {
    this.hosts = map.sleepers.map((d) => {
      const g = new Geo(), H = { d, arms: {}, grp: new T.Group() }, J = d.joints, V3 = (a) => new T.Vector3(a[0], a[2], a[1]); s.add(H.grp);
      const limb = (G2, a, b, r0, r1, c, flat) => { const A = V3(a), B = V3(b), q = new Geo(); q.rod([A.x, A.y, A.z], [B.x, B.y, B.z], r0, r1, c, { seg: 22 }); q.ball(A.x, A.y, A.z, r0, c); q.ball(B.x, B.y, B.z, r1, c); if (flat !== 1) for (let i = 1; i < q.p.length; i += 3) { const px = q.p[i - 1], pz = q.p[i + 1], dx = B.x - A.x, dz = B.z - A.z, L = dx * dx + dz * dz || 1, k = clamp(((px - A.x) * dx + (pz - A.z) * dz) / L, 0, 1), ax = lerp(A.y, B.y, k); q.p[i] = ax + (q.p[i] - ax) * flat; } const base = G2.p.length / 3; for (const k of ['p', 'n', 'c', 'd']) for (const v of q[k]) G2[k].push(v); for (const v of q.i) G2.i.push(v + base); };
      for (const p of d.parts) { if (p.id === 'head' || p.id.startsWith('arm')) continue; const leg = p.id.startsWith('leg'), c = p.id === 'torso' ? d.shirt : p.id === 'neck' ? d.skin : d.skin; limb(g, p.a, p.b, p.r0, p.r1, c, p.flat); if (p.id.startsWith('leg1')) { const m = [lerp(p.a[0], p.b[0], 0.62), lerp(p.a[1], p.b[1], 0.62), lerp(p.a[2], p.b[2], 0.62)]; limb(g, p.a, m, p.r0 * 1.03, p.r0 * 1.0, d.shorts, p.flat); } if (leg && p.id.startsWith('leg2')) { const A = V3(p.a), B = V3(p.b), dir = B.clone().sub(A).normalize(), f = footGeo(d.skin); this.merge(g, f, new T.Matrix4().compose(B, new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), dir.y < -0.35 ? new T.Vector3(dir.x, dir.y * 0.6, dir.z).normalize() : new T.Vector3(dir.x, 0.05, dir.z).normalize()), new T.Vector3(1.12, 1.12, 1.12))); } }
      // a stripe or two on the shirt, and where it ends
      { const A = V3(J.chest), B = V3(J.pelvis); for (let i = 0; i < 6; i++) { const k = i / 5.2, q = new Geo(), r = lerp(4.33, 3.75, k); q.add(new T.TorusGeometry(r - 0.02, 0.1, 5, 44), { at: [0, 0, 0], color: i === 5 ? d.shorts : '#8fa0d8' }); const dir = B.clone().sub(A).normalize(), P = A.clone().lerp(B, k); this.merge(g, q, new T.Matrix4().compose(P, new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir), new T.Vector3(1, 1, 1)), (x, y, z) => [x, P.y + (y - P.y) * 0.55, z]); } }
      const body = new T.Mesh(g.build(), MAT.prop); body.castShadow = body.receiveShadow = true; H.body = body; H.baseY = V3(J.chest).y - 2; H.grp.add(body);
      this.head(H, d, V3);
      for (const sd of ['L', 'R']) {
        const mk = (q) => { const m = new T.Mesh(q.build(), MAT.prop); m.castShadow = m.receiveShadow = true; H.grp.add(m); return m; }; const sl = new Geo(); sl.cyl(0, -0.5, 0, 1.6, 1.3, 1, d.skin, { seg: 20 }); const sl2 = new Geo(); sl2.cyl(0, -0.5, 0, 1.28, 0.98, 1, d.skin, { seg: 20 }); const cuff = new Geo(); cuff.cyl(0, -0.5, 0, 1.78, 1.66, 1, d.shirt, { seg: 20 }); const jb = new Geo(); jb.ball(0, 0, 0, 1.29, d.skin); const sh = new Geo(); sh.ball(0, 0, 0, 1.8, d.shirt);
        const a = { S: V3(J['shoulder' + sd]), E: V3(J['elbow' + sd]), W: V3(J['hand' + sd]), m1: mk(sl), m2: mk(sl2), cuff: mk(cuff), el: mk(jb), sh: mk(sh), hand: mk(handGeo(d.skin)), side: sd, busy: null }; a.rest = { E: a.E.clone(), W: a.W.clone(), dir: a.W.clone().sub(a.E).normalize() }; if (a.rest.dir.y > -0.45) { a.rest.dir.y = 0; a.rest.dir.normalize(); } H.arms[sd] = a; this.poseArm(a, a.E, a.W, a.rest.dir, 1);
      }
      return H;
    });
    for (const b of map.blankets || []) {
      const st = 0.4, nx = Math.ceil((b.x1 - b.x0) / st), nz = Math.ceil((b.y1 - b.y0) / st), P = [], C = [], I = [], H = drape(map, b, nx, nz), c0 = col(b.color), c1 = col('#5b7cc8'), c2 = col('#e8ecf8'); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = b.x0 + (i / nx) * (b.x1 - b.x0), y = b.y0 + (j / nz) * (b.y1 - b.y0), h = H[j * (nx + 1) + i]; P.push(x, h, y); const v = (y - b.y0) / (b.y1 - b.y0), u = (x - b.x0) / (b.x1 - b.x0), hem = map.id === 'couch' ? u < 0.07 : v < 0.09; const c = hem ? c2 : Math.floor(u * 14) % 2 ^ Math.floor(v * 9) % 2 ? c0 : c0.clone().lerp(c1, 0.55); C.push(c.r, c.g, c.b); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T.Mesh(g, groundMat({ vertexColors: true })); m.castShadow = m.receiveShadow = true; s.add(m);
    }
  }
  merge(g, q, mat, warp) { const base = g.p.length / 3, v = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(mat); for (let i = 0; i < q.p.length; i += 3) { v.set(q.p[i], q.p[i + 1], q.p[i + 2]).applyMatrix4(mat); const w = warp ? warp(v.x, v.y, v.z) : [v.x, v.y, v.z]; g.p.push(...w); v.set(q.n[i], q.n[i + 1], q.n[i + 2]).applyMatrix3(nm).normalize(); g.n.push(v.x, v.y, v.z); g.c.push(q.c[i], q.c[i + 1], q.c[i + 2]); } for (const x of q.d) g.d.push(x); for (const x of q.i) g.i.push(x + base); }
  head(H, d, V3) { // face up, chin toward +X, asleep with the mouth open
    const g = new Geo(), r = 3.05, dark = '#7a4a3c'; g.ball(0, 0, 0, 1, d.skin, { scale: [r * 1.06, r * 0.93, r * 0.94] }); g.ball(r * 0.62, -0.1, 0, 1, d.skin, { scale: [r * 0.5, r * 0.62, r * 0.66] });
    for (const s of [-1, 1]) { g.ball(-0.1, -0.1, s * r * 0.95, 1, d.skin, { scale: [0.62, 0.55, 0.32] }); g.add(new T.TorusGeometry(0.46, 0.085, 6, 16, Math.PI), { at: [0.02, r * 0.9, s * 1.12], rot: [Math.PI / 2 + s * 0.28, 0, -Math.PI / 2], color: '#3b2a2c', order: 'XYZ' }); g.add(new T.CapsuleGeometry(0.13, 0.8, 4, 8), { at: [-0.78, r * 0.92, s * 1.14], rot: [Math.PI / 2 + s * 0.32, 0, 0], color: d.hair }); g.ball(0.75, r * 0.76, s * 1.35, 1, '#e88f80', { scale: [0.42, 0.14, 0.42] }); }
    g.ball(0.72, r * 0.96, 0, 1, d.skin, { scale: [0.58, 0.52, 0.4] }); g.ball(0.98, r * 1.04, 0, 0.36, '#e9a48c'); g.ball(1.75, r * 0.8, 0, 1, '#4a1620', { scale: [0.38, 0.2, 0.58] }); g.add(new T.TorusGeometry(0.52, 0.12, 6, 20), { at: [1.75, r * 0.83, 0], rot: [Math.PI / 2, 0, 0.0], scale: [0.72, 1.1, 1], color: '#c9736b' }); g.box(1.52, r * 0.82, 0, 0.12, 0.12, 0.62, '#ffffff');
    // hair: a cap over the crown, thinning with seniority
    g.add(new T.SphereGeometry(1, 22, 12, 0, 6.3, 0, 1.45), { at: [-0.42, 0.02, 0], rot: [0, 0, 1.18], scale: [r * 1.0, r * 1.06, r * 1.02], color: d.hair }); for (let i = 0; i < 7; i++) { const a = -1.1 + i * 0.37; g.add(new T.ConeGeometry(0.5, 1.5, 7), { at: [-1.75 + Math.cos(a) * 0.25, r * 0.72 - Math.abs(a) * 0.55, Math.sin(a) * 1.9], rot: [a * 0.5, 0, -1.05], color: d.hair }); } if (d.bun) { g.ball(-r * 1.28, -0.2, 0, 1.25, d.hair); g.add(new T.TorusGeometry(0.86, 0.17, 8, 18), { at: [-r * 1.02, -0.1, 0], rot: [0, Math.PI / 2, 0], color: pal.accent }); }
    const m = new T.Mesh(g.build(), MAT.prop), h = V3(d.joints.head), c = V3(d.joints.chest), a = Math.atan2(c.z - h.z, c.x - h.x); m.position.copy(h); m.rotation.y = -a; m.rotation.order = 'YXZ'; m.rotation.x = 0.0; m.castShadow = m.receiveShadow = true; H.head = m; H.headAt = h; H.chin = a; H.grp.add(m); void dark;
    const z = canvasTex(64, 64, (x) => { x.font = '56px "Alfa Slab One", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#dfe5ff'; x.fillText('Z', 32, 36); }); H.z = [0, 1, 2].map(() => { const q = new T.Sprite(new T.SpriteMaterial({ map: z, transparent: true, depthWrite: false })); this.scene.add(q); return q; });
  }
  poseArm(a, E, W, dir, scale) {
    const up = new T.Vector3(0, 1, 0), seg = (m, A, B, k0, k1) => { const d = B.clone().sub(A), L = d.length() || 0.01, P = A.clone().lerp(B, (k0 + k1) / 2); m.position.copy(P); m.quaternion.setFromUnitVectors(up, d.normalize()); m.scale.set(1, L * (k1 - k0), 1); };
    seg(a.m1, a.S, E, 0, 1); seg(a.m2, E, W, 0, 1); seg(a.cuff, a.S, E, 0, 0.42); a.el.position.copy(E); a.sh.position.copy(a.S); a.hand.position.copy(W); const yaw = Math.atan2(-dir.z, dir.x), pit = Math.asin(clamp(dir.y, -1, 1)); a.hand.rotation.set(0, yaw, pit, 'YZX'); a.hand.scale.setScalar(scale || 1);
  }
  armFor(h) { // whichever hand can reach that is not the one being bitten
    let best = null, bs = 1e9; for (const H of this.hosts) for (const a of Object.values(H.arms)) { if (a.busy && a.busy !== h) continue; const own = Math.hypot(a.rest.W.x - h.x, a.rest.W.z - h.y), reach = Math.hypot(a.S.x - h.x, a.S.z - h.y), s = reach + (own < 4.5 ? 100 : 0); if (s < bs) { bs = s; best = a; } } return best;
  }
  slapArms(t) {
    for (const h of this.G.hands) if (!h.arm) { h.arm = this.armFor(h); if (h.arm) h.arm.busy = h; }
    for (const H of this.hosts) for (const a of Object.values(H.arms)) {
      const h = a.busy; if (!h) continue; if (!this.G.hands.includes(h)) { a.busy = null; this.poseArm(a, a.rest.E, a.rest.W, a.rest.dir, 1); continue; }
      const gy = this.ter.heightAt(h.x, h.y), over = new T.Vector3(h.x, gy + 11, h.y), down = new T.Vector3(h.x, gy + 0.9, h.y), T0 = h.telegraph, W = new T.Vector3(); let sc = 1.45;
      if (h.t < T0 - 0.14) { const k = smooth(h.t / (T0 * 0.62)); W.copy(a.rest.W).lerp(over, k); W.y += Math.sin(k * Math.PI) * 4 + (k >= 1 ? Math.sin(h.t * 34) * 0.22 + (h.t - T0 * 0.62) * 1.6 : 0); sc = lerp(1, 1.45, k); }
      else if (h.t < T0) W.copy(over).lerp(down, Math.pow((h.t - T0 + 0.14) / 0.14, 2)); else if (h.t < T0 + 0.75) { W.copy(down); W.y += 0.15 * Math.sin((h.t - T0) * 20) * Math.exp(-(h.t - T0) * 5); } else { const k = smooth((h.t - T0 - 0.75) / 1.4); W.copy(down).lerp(a.rest.W, k); W.y += Math.sin(k * Math.PI) * 4; sc = lerp(1.45, 1, k); }
      const flat = new T.Vector3(W.x - a.S.x, 0, W.z - a.S.z).normalize(), E = a.S.clone().lerp(W, 0.48); E.y = Math.max(a.S.y, W.y) * 0.75 + 4.2; const settle = clamp((h.t - T0 - 0.75) / 1.4, 0, 1), rise = clamp(h.t / (T0 * 0.62), 0, 1), k = h.t < T0 ? rise : 1 - settle; E.lerp(a.rest.E, 1 - smooth(k)); this.poseArm(a, E, W, a.rest.dir.clone().lerp(flat, smooth(k)).normalize(), sc);
    }
    void t;
  }

  // ---------- camera ----------
  look(x, y, now) { this.to.x = x; this.to.y = y; this.clampCam(); if (now) { this.focus.x = this.to.x; this.focus.y = this.to.y; } }
  clampCam() { const m = 3; this.to.x = clamp(this.to.x, m, this.map.W - m); this.to.y = clamp(this.to.y, m, this.map.H - m); }
  pan(dx, dy) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.to.x += dx * c + dy * s; this.to.y += -dx * s + dy * c; this.clampCam(); } // dx right, dy down, in tiles
  get perPx() { return this.span / Math.min(this.w, this.h * 1.5); }
  get span() { return this.zoom; }
  zoomBy(k, sx, sy) { const a = sx === undefined ? null : this.ground(sx, sy); this.zoomTo = clamp(this.zoomTo * k, 13, 62); if (a) { const f = 1 - this.zoomTo / this.zoom; if (Math.abs(f) > 0.001) { this.to.x += (a.x - this.focus.x) * f * 0.9; this.to.y += (a.y - this.focus.y) * f * 0.9; this.clampCam(); } } }
  placeCam(dt) {
    const k = 1 - Math.exp(-dt * 13); this.focus.x += (this.to.x - this.focus.x) * k; this.focus.y += (this.to.y - this.focus.y) * k; this.zoom += (this.zoomTo - this.zoom) * (1 - Math.exp(-dt * 9)); this.shake *= Math.exp(-dt * 7);
    // zoom is how many tiles fit across the shorter useful side
    const vis = this.zoom * 0.72, vert = this.h < this.w * 0.8 ? vis : (this.zoom * 0.8 * this.h) / this.w, D = vert / 2 / Math.tan((FOV * Math.PI) / 360), sh = this.reduced ? 0 : this.shake, sx = Math.sin(this.time * 71) * sh, sy = Math.cos(this.time * 57) * sh; const fy = 0.8;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch); this.cam.position.set(this.focus.x + Math.sin(this.yaw) * cp * D + sx, fy + sp * D, this.focus.y + Math.cos(this.yaw) * cp * D + sy); this.cam.lookAt(this.focus.x + sx, fy, this.focus.y + sy); this.cam.near = Math.max(2, D * 0.25); this.cam.far = D * 3 + 60; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const ext = clamp(this.zoom * 0.85, 16, 48), c = this.sun.shadow.camera, tx = (ext * 2) / 2048; c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.updateProjectionMatrix(); const fx = Math.round(this.focus.x / tx / 8) * tx * 8, fz = Math.round(this.focus.y / tx / 8) * tx * 8; this.sun.target.position.set(fx, 0, fz); this.sun.position.set(fx, 0, fz).addScaledVector(this.sunDir, 70); this.sun.target.updateMatrixWorld();
  }
  ray(sx, sy) { const v = new T.Vector3((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.cam); return v.sub(this.cam.position).normalize(); }
  ground(sx, sy, free) { const d = this.ray(sx, sy), o = this.cam.position; let h = 0, x = 0, y = 0; for (let i = 0; i < 5; i++) { const t = (h - o.y) / d.y; x = o.x + d.x * t; y = o.z + d.z * t; h = h * 0.4 + 0.6 * this.ter.heightAt(clamp(x, 0, this.map.W), clamp(y, 0, this.map.H)); } return free ? { x, y } : { x: clamp(x, 0.5, this.map.W - 0.5), y: clamp(y, 0.5, this.map.H - 0.5) }; }
  project(x, h, y) { const v = P0.set(x, h, y).project(this.cam); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, in: v.z < 1 }; }
  unitPos(u) { const v = this.vs.get(u.id); return v ? { x: v.x, y: v.z, h: v.y } : { x: u.x, y: u.y, h: HOVER }; }
  screenOf(u) { const p = this.unitPos(u); return this.project(p.x, p.h, p.y); }
  pxPerTile() { const a = this.project(this.focus.x, 0, this.focus.y), b = this.project(this.focus.x + Math.cos(this.yaw), 0, this.focus.y - Math.sin(this.yaw)); return Math.hypot(a.x - b.x, a.y - b.y); }
  visible(e) { if (this.me < 0 || U.uReveal.value > 0.5) return true; return e.owner === this.me || this.G.players[this.me].vis[(e.y | 0) * this.map.W + (e.x | 0)] === 2; }
  // what is under the pointer: units first (nearest on screen), then buildings by footprint, then bites and assets
  pick(sx, sy, slop) {
    const G = this.G, ppt = this.pxPerTile(); let best = null, bs = 1e9; for (const u of G.units) { if (u.dead || !this.visible(u)) continue; const p = this.screenOf(u), d = Math.hypot(p.x - sx, p.y - sy), r = Math.max(slop || 14, u.r * ppt * 1.5); if (d < r && d - u.r * 6 < bs) { bs = d - u.r * 6; best = u; } } if (best) return best;
    const g = this.ground(sx, sy); for (const b of G.buildings) { if (b.dead || !(this.visible(b) || this.ghosts.has(b.id))) continue; const h = b.size / 2 + 0.15; if (Math.abs(g.x - b.x) < h && Math.abs(g.y - b.y) < h) return b; const top = this.project(b.x, this.ter.heightAt(b.x, b.y) + 1.1, b.y); if (Math.hypot(top.x - sx, top.y - sy) < b.size * ppt * 0.36) return b; }
    let q = null, qd = 2.5; for (const s of [...G.sites, ...G.assets]) { const d = Math.hypot(s.x - g.x, s.y - g.y); if (d < qd) { qd = d; q = s; } const m = this.project(s.x, this.ter.heightAt(s.x, s.y) + 1.4, s.y); if (Math.hypot(m.x - sx, m.y - sy) < Math.max(24, ppt * 1.1)) return s; } return q;
  }

  // ---------- effects ----------
  burst(x, y, h, c, n, o) { o = o || {}; const cc = typeof c === 'string' ? col(c) : c; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = (o.speed || 3) * (0.4 + Math.random() * 0.8); this.fx.add({ x, y: h, z: y, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: (o.up === undefined ? 3 : o.up) * (0.4 + Math.random()), g: o.g === undefined ? 9 : o.g, drag: o.drag || 1.5, size: (o.size || 0.2) * (0.6 + Math.random() * 0.8), life: (o.life || 0.6) * (0.7 + Math.random() * 0.6), c: cc, kind: o.kind || 0, a: o.a || 1, grow: o.grow || 0, floor: o.floor }); } }
  ring(x, y, r0, r1, c, life, a) { this.rings.push({ x, y, r0, r1, c: typeof c === 'string' ? col(c) : c, life: life || 0.5, a: a || 0.9, t: 0 }); }
  onEvent(e) {
    const G = this.G, ter = this.ter, at = (x, y) => ter.heightAt(x, y); const seen = (o) => this.visible(o);
    switch (e.type) {
      case 'death': case 'quit': { if (!seen({ x: e.x, y: e.y, owner: e.u.owner })) break; const v = this.vs.get(e.u.id); this.corpses.push({ u: e.u, t: 0, x: v ? v.x : e.x, y: v ? v.y : 1, z: v ? v.z : e.y, vx: (e.u.vx || 0) * 0.3 + (Math.random() - 0.5) * 1.5, vz: (e.u.vy || 0) * 0.3 + (Math.random() - 0.5) * 1.5, vy: e.by === 'hand' ? 0 : 2.2, spin: (Math.random() - 0.5) * 12, squash: e.by === 'hand' }); const big = e.u.r > 0.6; this.burst(e.x, e.y, at(e.x, e.y) + 0.9, pal.blood, big ? 18 : 9, { speed: 3.4, size: big ? 0.3 : 0.22, floor: at(e.x, e.y) + 0.08, life: 0.9 }); if (UNITS[e.u.type].creep) this.burst(e.x, e.y, 1.2, '#ffd77a', 26, { up: 6, size: 0.24 }); break; }
      case 'bite': if (seen(e.t)) { const h = e.t.kind === 'building' ? 0.9 : 0.8, k = e.t.kind === 'building' ? (e.u.r + e.t.size / 2) / Math.max(0.1, Math.hypot(e.u.x - e.t.x, e.u.y - e.t.y)) : 0.6, x = lerp(e.u.x, e.t.x, e.t.kind === 'building' ? 0.35 : k), y = lerp(e.u.y, e.t.y, e.t.kind === 'building' ? 0.35 : k); this.burst(x, y, at(x, y) + h, e.t.kind === 'building' ? '#ffd9a0' : pal.blood, UNITS[e.u.type].splash ? 7 : 3, { speed: 2.4, size: 0.15, life: 0.35 }); if (UNITS[e.u.type].splash && e.u.type === 'manager') this.ring(e.t.x, e.t.y, 0.4, UNITS.manager.splash, '#ffe9c0', 0.28, 0.5); } break;
      case 'land': if (seen({ x: e.x, y: e.y, owner: -9 })) { if (e.kind === 'blob') { this.burst(e.x, e.y, at(e.x, e.y) + 0.5, pal.blood, 34, { speed: 5.5, up: 5, size: 0.34, life: 0.8, floor: at(e.x, e.y) + 0.08 }); this.ring(e.x, e.y, 0.4, e.splash * 1.3, '#ff8f7a', 0.4); this.shake = Math.max(this.shake, 0.07); } else this.burst(e.x, e.y, at(e.x, e.y) + 0.8, e.kind === 'card' ? '#ffc65c' : '#ffffff', 4, { speed: 2, size: 0.14, life: 0.3, g: 4 }); } break;
      case 'deliver': if (e.p === this.me) { const p = e.b; this.burst(p.x, p.y, at(p.x, p.y) + (p.type === 'bank' ? 1.9 : 1.2), pal.blood, 3, { speed: 1, up: 2.4, size: 0.18, life: 0.45, g: 5 }); } break;
      case 'built': if (seen(e.b)) { this.ring(e.b.x, e.b.y, e.b.size * 0.3, e.b.size * 1.1, this.teams[e.p], 0.6); this.burst(e.b.x, e.b.y, 0.6, '#ffe7b0', 22, { speed: 4, size: 0.2, up: 4 }); } break;
      case 'placed': if (seen(e.b)) this.burst(e.b.x, e.b.y, at(e.b.x, e.b.y) + 0.2, '#c9d1f5', 12, { speed: 3, up: 1, size: 0.4, kind: 1, g: 0, life: 0.6, a: 0.5, grow: 1 }); break;
      case 'razed': if (seen({ x: e.x, y: e.y, owner: e.b.owner })) { const h = at(e.x, e.y); this.burst(e.x, e.y, h + 0.8, '#aab4dc', 34, { speed: 5, up: 6, size: 0.36, life: 1.1, floor: h + 0.1 }); this.burst(e.x, e.y, h + 0.8, this.teams[e.b.owner], 18, { speed: 5, up: 7, size: 0.3, life: 1.1, floor: h + 0.1 }); this.burst(e.x, e.y, h + 0.5, '#8a94c4', 20, { speed: 2.6, up: 1.5, size: 1.2, kind: 1, g: -0.5, life: 1.6, a: 0.45, grow: 1.4 }); this.ring(e.x, e.y, 0.5, e.b.size * 1.5, '#ffc65c', 0.6); this.shake = Math.max(this.shake, 0.22); } break;
      case 'hand': break;
      case 'slap': { this.shake = Math.max(this.shake, Math.hypot(e.x - this.focus.x, e.y - this.focus.y) < this.zoom ? 0.55 : 0.12); const h = at(e.x, e.y); this.ring(e.x, e.y, 0.6, ITCH.radius * 1.9, '#ffffff', 0.5); this.ring(e.x, e.y, 0.3, ITCH.radius * 1.25, pal.accent, 0.8); this.burst(e.x, e.y, h + 0.3, '#e9ecff', 34, { speed: 8, up: 1.4, size: 0.9, kind: 1, g: 0, life: 0.8, a: 0.55, grow: 1.6 }); break; }
      case 'ability': if (e.a === 'townhall') { this.ring(e.x, e.y, 0.5, ABILITIES.townhall.radius, this.teams[e.p], 0.8); this.ring(e.x, e.y, 0.5, ABILITIES.townhall.radius * 0.7, '#ffffff', 0.6, 0.6); this.burst(e.x, e.y, at(e.x, e.y) + 1, '#ffe08a', 30, { speed: 6, up: 5, size: 0.22, life: 0.9 }); } else if (e.a === 'layoffs') { this.ring(e.x, e.y, ABILITIES.layoffs.radius, 0.6, pal.accent, 0.35); this.ring(e.x, e.y, 0.4, ABILITIES.layoffs.radius * 1.1, '#ff8f7a', 0.6); for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * ABILITIES.layoffs.radius, x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r; this.fx.add({ x, z: y, y: at(x, y) + 3 + Math.random() * 3, vy: -5, vx: 0, vz: 0, g: 6, size: 0.32, life: 0.7, c: i % 3 ? this.white : col(pal.accent), floor: at(x, y) + 0.1, t: -Math.random() * 0.15 }); } this.shake = Math.max(this.shake, 0.18); } else { this.ring(e.x, e.y, 2.4, 0.3, '#ffc65c', 0.5); this.burst(e.x, e.y, at(e.x, e.y) + 1.2, '#ffc65c', 24, { speed: 3, up: 5, size: 0.24, life: 0.9 }); } break;
      case 'promoted': if (e.p === this.me) this.burst(e.u.x, e.u.y, at(e.u.x, e.u.y) + 1.3, '#ffd23f', 14, { speed: 2.2, up: 4, size: 0.2 }); break;
      case 'asset': { const a = e.a; this.ring(a.x, a.y, 0.5, ECON.captureRadius * 1.3, this.teams[e.p], 0.8); this.burst(a.x, a.y, at(a.x, a.y) + 1, this.teams[e.p], 26, { speed: 4, up: 6, size: 0.24, life: 1 }); break; }
      case 'sip': if (seen(e.u) && Math.random() < 0.5) this.burst(e.u.x, e.u.y, at(e.u.x, e.u.y) + 0.35, pal.blood, 2, { speed: 0.8, up: 1.5, size: 0.14, life: 0.4 }); break;
      case 'hired': if (seen(e.u)) this.burst(e.u.x, e.u.y, 1, '#ffffff', 6, { speed: 1.8, up: 2, size: 0.15 }); break;
      case 'scatter': break;
      default:
    }
  }
  orderMark(x, y, kind) { const c = kind === 'attack' || kind === 'amove' ? pal.accent : kind === 'harvest' ? '#ff8f7a' : kind === 'repair' ? '#ffc65c' : '#7dffb0'; this.ring(x, y, 1.15, 0.15, c, 0.42, 1); }

  // ---------- a frame ----------
  draw(dt, alpha, ui) {
    const G = this.G; this.time += dt; const t = this.time; U.uTime.value = t; this.placeCam(dt); const me = G.players[this.me], ter = this.ter;
    if (this.tv) { const f = 0.75 + 0.25 * Math.sin(t * 2.1) * Math.sin(t * 5.3) + (Math.sin(t * 0.7) > 0.85 ? 0.3 : 0); this.tv.intensity = this.reduced ? 1.1 : 1.35 * f; this.tv.color.setHSL(0.58 + 0.08 * Math.sin(t * 0.33), 0.75, 0.68); }
    // fog of war, eased so edges glide
    if (me) { const v = me.vis, F = this.fogF, B = this.fog, k = 1 - Math.exp(-dt * 6); for (let i = 0; i < v.length; i++) { const w = v[i] === 2 ? 255 : v[i] === 1 ? 127 : 0, d = w - F[i]; if (d > 0.5 || d < -0.5) { F[i] += d * k; B[i] = F[i]; } } this.fogTex.needsUpdate = true; } U.uReveal.value += ((ui.reveal || !me ? 1 : 0) - U.uReveal.value) * Math.min(1, dt * 1.6);
    // staff
    const live = new Set(), sel = ui.selection || new Set(), Mx = M0;
    for (const u of G.units) {
      live.add(u.id); let v = this.vs.get(u.id); const x = lerp(u.px, u.x, alpha), z = lerp(u.py, u.y, alpha), d = UNITS[u.type]; if (!v) { v = { x, z, y: ter.heightAt(x, z) + HOVER, face: u.face, ph: Math.random() * 6, lean: 0, hp: u.hp, flash: 0, bar: 0 }; this.vs.set(u.id, v); }
      v.x = x; v.z = z; const crawl = u.type === 'spider', bite = u.st === 'bite', low = crawl ? 0.62 * UNIT_SCALE.spider : bite ? 0.42 : HOVER + (u.r > 0.6 ? 0.25 : 0), wantY = ter.heightAt(x, z) + low + (crawl ? Math.abs(Math.sin(t * 9 + v.ph)) * (Math.hypot(u.vx, u.vy) > 0.4 ? 0.12 : 0) : Math.sin(t * 2.6 + v.ph) * 0.09); v.y += (wantY - v.y) * Math.min(1, dt * 10);
      let da = u.face - v.face; da = Math.atan2(Math.sin(da), Math.cos(da)); v.face += da * Math.min(1, dt * 12); const sp = Math.hypot(u.vx, u.vy); v.lean += ((bite ? -0.55 : -Math.min(0.32, sp * 0.055)) - v.lean) * Math.min(1, dt * 8); if (u.hp < v.hp - 0.5) { v.flash = 1; v.bar = 3; } v.hp = u.hp; v.flash = Math.max(0, v.flash - dt * 6); v.bar -= dt;
      if (!this.visible(u)) continue; const swing = u.swing !== undefined ? clamp(1 - (G.t - u.swing) / 0.22, 0, 1) : 0, s = UNIT_SCALE[u.type] * (u.rank ? 1 + u.rank * 0.05 : 1), lunge = swing * 0.42;
      Q0.setFromEuler(E0.set(0, -v.face, v.lean - swing * 0.35, 'YZX')); const px = x + Math.cos(v.face) * lunge, pz = z + Math.sin(v.face) * lunge; Mx.compose(P0.set(px, v.y, pz), Q0, S0.setScalar(s)); const team = u.owner < 0 ? this.neutral : this.teams[u.owner], key = u.type === 'ceo' ? (G.players[u.owner].company.id === 'ma' ? 'ceo-ma' : 'ceo-x') : u.type; this.units[key].push(Mx, team, v.ph * 7, v.flash * 0.5, 99);
      if (u.carry > 0) this.drops.push(Mx, team, 0, 0, 99);
      if (u.buff > G.t && Math.random() < dt * 6) this.fx.add({ x, y: v.y + 0.4, z, vy: 1.6, size: 0.2, life: 0.5, c: col('#ffe08a'), kind: 2 });
      if (u.healing === G.t || (u.healing && G.t - u.healing < 0.1)) { const w = G.byId.get(u.target); if (w && Math.random() < dt * 26) { const wv = this.vs.get(w.id); if (wv) this.fx.add({ x, y: v.y + 0.3, z, vx: (wv.x - x) / 0.35, vy: (wv.y - v.y) / 0.35, vz: (wv.z - z) / 0.35, size: 0.26, life: 0.35, c: col('#ff8fb0'), kind: 2 }); if (Math.random() < dt * 14 && wv) this.fx.add({ x: wv.x + (Math.random() - 0.5) * 0.6, y: wv.y + 0.4, z: wv.z, vy: 1.4, size: 0.24, life: 0.6, c: col('#7dffb0'), kind: 2 }); } }
      if (u.working && G.t - u.working < 0.1 && Math.random() < dt * 5) this.burst(x + Math.cos(u.face) * 0.7, z + Math.sin(u.face) * 0.7, v.y - 0.2, '#ffd77a', 2, { speed: 1.6, size: 0.13, life: 0.3 });
      const on = sel.has(u.id), gy = ter.heightAt(x, z) + 0.12, mine = u.owner === this.me; if (on || ui.hover === u.id) { const c = mine ? SELC : ENEMYC; this.sel.push(x, gy, z, u.r * 2.9, [0.86, on ? 0.35 : 0.12, 0, 0], [c.r, c.g, c.b, on ? 1 : 0.6]); } else if (u.owner >= 0) { const c = team; this.sel.push(x, gy, z, u.r * 2.3, [0.9, 0.5, 0, 0], [c.r, c.g, c.b, 0.42]); }
      if (on || v.bar > 0 || (ui.hover === u.id) || (u.type === 'spider' && u.hp < u.maxhp)) { const k = u.hp / u.maxhp, c = mine ? (k > 0.5 ? HPG : k > 0.25 ? HPY : HPR) : HPR; this.bars.push(x, v.y + 0.75 + u.r * 0.7, z, 0.9 + u.r * 0.9, [k, Math.round(u.maxhp / 50) > 1 ? Math.min(12, u.maxhp / 50) : 0, 0, 0.2], [c.r, c.g, c.b, 0.95]); }
      if (u.rank) this.icons.push(x - 0.62 - u.r * 0.45, v.y + 0.75 + u.r * 0.7, z, 0.26, [u.rank, 0, 0, 0.32], [1, 0.72, 0.13, 1]);
    }
    if (this.vs.size > live.size + 40) for (const id of this.vs.keys()) if (!live.has(id)) this.vs.delete(id);
    // the departed tumble, then are escorted from the premises
    for (const c of this.corpses) { c.t += dt; const gy = ter.heightAt(c.x, c.z) + 0.16; c.vy -= 13 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; if (c.y < gy) { c.y = gy; c.vx *= 0.8; c.vz *= 0.8; c.vy = 0; c.spin *= 0.8; c.down = 1; } c.rot = (c.rot || 0) + c.spin * dt; const k = clamp((1.9 - c.t) / 0.5, 0, 1), s = UNIT_SCALE[c.u.type] * k; Q0.setFromEuler(E0.set(c.down ? Math.PI * 0.94 : c.rot, c.rot + c.u.face, 0, 'YXZ')); M0.compose(P0.set(c.x, c.y, c.z), Q0, S0.set(s, c.squash ? s * 0.18 : s, s)); const key = c.u.type === 'ceo' ? (G.players[c.u.owner].company.id === 'ma' ? 'ceo-ma' : 'ceo-x') : c.u.type; this.units[key].push(M0, c.u.owner < 0 ? this.neutral : this.teams[c.u.owner].clone().multiplyScalar(0.55), 0, 0, 99); } this.corpses = this.corpses.filter((c) => c.t < 1.9);
    // buildings: seen ones stay on the map as you last saw them
    const drawB = (b, ghost) => { const p = G.players[b.owner], key = b.type === 'hq' ? 'hq' + (ghost ? b.tier : p.tier) : b.type, gy = ter.heightAt(b.x, b.y), v = b.v || (b.v = { hp: b.hp, flash: 0, bar: 0, pop: 0 }); if (!ghost) { if (b.hp < v.hp - 0.5) { v.flash = Math.max(v.flash, 0.6); v.bar = 3; } v.hp = b.hp; v.flash = Math.max(0, v.flash - dt * 5); v.bar -= dt; v.pop += dt; } const busy = b.queue && b.queue.length && b.queue[0].started ? Math.sin(t * 7) * 0.012 : 0, k = 1 + (v.pop < 0.3 ? Math.sin((v.pop / 0.3) * Math.PI) * 0.08 : 0); M0.compose(P0.set(b.x, gy, b.y), Q0.setFromEuler(E0.set(0, b.type === 'booth' ? 0 : 0, 0)), S0.set((b.size / BASE[b.type]) * k, (b.size / BASE[b.type]) * (1 + busy) * k, (b.size / BASE[b.type]) * k)); this.blds[key].push(M0, this.teams[b.owner], 0, v.flash * 0.35, b.done ? 99 : 0.15 + b.prog * this.bh[key]); if (b.done && !ghost) this.pools.push(b.x, gy + 0.07, b.y, b.size * 2.9, [0, 0, 0, 0], [1, 0.72, 0.32, 0.34]); };
    for (const b of G.buildings) {
      const vis = this.visible(b); if (vis) { drawB(b); if (b.owner !== this.me) this.ghosts.set(b.id, { type: b.type, owner: b.owner, x: b.x, y: b.y, size: b.size, done: b.done, prog: b.prog, id: b.id, tier: G.players[b.owner].tier, v: b.v }); }
      if (b.owner === this.me && b.hp < b.maxhp * 0.5 && Math.random() < dt * 5) this.fx.add({ x: b.x + (Math.random() - 0.5) * b.size * 0.5, z: b.y + (Math.random() - 0.5) * b.size * 0.5, y: 1.6, vy: 1.8, size: 0.7, grow: 1.5, kind: 1, life: 1.2, c: col('#30344e'), a: 0.55 });
      const on = sel.has(b.id), hov = ui.hover === b.id; if (vis && (on || hov)) { const c = b.owner === this.me ? SELC : ENEMYC; this.sel.push(b.x, ter.heightAt(b.x, b.y) + 0.1, b.y, b.size * 1.52, [0.94, on ? 0.2 : 0.06, 0, 0], [c.r, c.g, c.b, on ? 1 : 0.55]); }
      if (vis && (on || hov || b.v.bar > 0 || !b.done)) { const k = b.done ? b.hp / b.maxhp : b.prog, c = !b.done ? HPB : b.owner === this.me ? (k > 0.5 ? HPG : k > 0.25 ? HPY : HPR) : HPR; this.bars.push(b.x, ter.heightAt(b.x, b.y) + this.bh[b.type === 'hq' ? 'hq1' : b.type] + 0.7, b.y, b.size * 0.95, [k, 0, 0, 0.26], [c.r, c.g, c.b, 0.95]); }
      if (b.owner === this.me && b.done && b.queue.length && b.queue[0].started) { const q = b.queue[0]; this.bars.push(b.x, ter.heightAt(b.x, b.y) + this.bh[b.type === 'hq' ? 'hq1' : b.type] + 0.36, b.y, b.size * 0.7, [q.t / q.time, 0, 0, 0.17], [HPB.r, HPB.g, HPB.b, 0.95]); }
    }
    for (const [id, g] of this.ghosts) { const b = G.byId.get(id); if (b && this.visible(b)) continue; if (!b && this.visible(g)) { this.ghosts.delete(id); continue; } drawB(g, true); }
    // projectiles
    for (const s of G.shots) { const x = lerp(s.px, s.x, alpha), z = lerp(s.py, s.y, alpha), k = clamp(s.t / s.dur, 0, 1); if (!this.visible({ x, y: z, owner: -9 })) continue; const h0 = (s.by.kind === 'building' ? 1.9 : 0.95) + ter.heightAt(s.sx, s.sy), h1 = ter.heightAt(s.tx, s.ty) + 0.85, y = lerp(h0, h1, k) + (s.lob ? Math.sin(k * Math.PI) * 5 : Math.sin(k * Math.PI) * 0.35); Q0.setFromEuler(E0.set(0, -Math.atan2(s.ty - s.sy, s.tx - s.sx), s.lob ? 0 : t * 14, 'YXZ')); M0.compose(P0.set(x, y, z), Q0, S0.setScalar(s.lob ? 1.3 : 1.05)); this.shots[s.kind].push(M0, this.teams[s.by.owner] || this.neutral); if (s.lob ? Math.random() < dt * 40 : Math.random() < dt * 14) this.fx.add({ x, y, z, size: s.lob ? 0.26 : 0.13, life: 0.3, c: s.lob ? col(pal.blood) : this.teams[s.by.owner] || this.white, a: 0.7 }); }
    // bites and assets: rings on whatever is underneath, a marker above
    let r = 0; const ring = (x, y, rad, prog, c, a) => { if (r < RINGS) { U.uRing.value[r].set(x, y, rad, prog); U.uRingY.value[r] = ter.heightAt(x, y); U.uRingC.value[r].set(c.r, c.g, c.b, a); r++; } };
    for (const h of G.hands) if (!h.hit) { const k = clamp(h.t / h.telegraph, 0, 1); ring(h.x, h.y, ITCH.radius, 1, DANGER, 0.55 + 0.45 * Math.sin(t * 22)); ring(h.x, h.y, ITCH.radius * k, 1, DANGER, 0.8); }
    for (const s of G.sites) { const hot = s.itch / 100, gy = ter.heightAt(s.x, s.y), dry = s.amount < 40; ring(s.x, s.y, 2.15, hot > 0.02 ? hot : 0.001, hot > 0.7 ? (Math.sin(t * 9) > 0 ? DANGER : HPY) : BLOODC, dry ? 0.25 : 0.62); M0.compose(P0.set(s.x, gy + 2.5 + Math.sin(t * 2 + s.i) * 0.14, s.y), Q0.setFromEuler(E0.set(0, t * 1.2, 0)), S0.setScalar(dry ? 0.5 : s.rich > 1 ? 1.4 : 1)); this.marks.push(M0, this.white); }
    G.assets.forEach((a) => { const c = a.owner >= 0 ? this.teams[a.owner] : a.by >= 0 && a.cap > 0 ? this.teams[a.by] : this.neutral; ring(a.x, a.y, ECON.captureRadius, a.owner >= 0 && a.cap >= 1 ? 1 : a.cap, c, a.owner >= 0 ? 0.6 : 0.5); if (a.owner >= 0) { M0.compose(P0.set(a.x - 1.6, ter.heightAt(a.x, a.y), a.y - 1.6), Q0.setFromEuler(E0.set(0, 0.75 + Math.sin(t * 2 + a.x) * 0.1, 0)), S0.setScalar(1)); this.flags.push(M0, this.teams[a.owner]); } });
    for (; r < RINGS; r++) U.uRingC.value[r].w = 0;
    for (const q of this.rings) { q.t += dt; const k = clamp(q.t / q.life, 0, 1), e = 1 - (1 - k) * (1 - k), R = lerp(q.r0, q.r1, e); this.sel.push(q.x, ter.heightAt(q.x, q.y) + 0.35, q.y, R * 2, [Math.max(0, 1 - 0.22 / Math.max(0.3, R)), 0.12, 0, 0], [q.c.r, q.c.g, q.c.b, q.a * (1 - k)]); } this.rings = this.rings.filter((q) => q.t < q.life);
    this.overlay(ui, t); this.slapArms(t);
    // he breathes, he dreams
    this.hosts.forEach((H, i) => { const br = this.reduced ? 0 : Math.sin(t * 1.25 + i * 1.7); H.body.scale.y = 1 + br * 0.022; H.body.position.y = -H.baseY * br * 0.022; H.head.rotation.x = br * 0.012; H.z.forEach((q, j) => { const k = (t * 0.22 + j / 3 + i * 0.4) % 1, s = 1.1 + k * 1.9; q.position.set(H.headAt.x - 1.5 + k * 1.2 + Math.sin(k * 7) * 0.5, H.headAt.y + 3.6 + k * 6, H.headAt.z - 0.8 * k); q.scale.set(s, s, 1); q.material.opacity = Math.sin(k * Math.PI) * 0.85; }); });
    for (const b of Object.values(this.units)) b.flush(); for (const b of Object.values(this.blds)) b.flush(); for (const b of Object.values(this.shots)) b.flush(); this.drops.flush(); this.flags.flush(); this.marks.flush(); this.pools.flush(); this.sel.flush(); this.bars.flush(); this.icons.flush(); this.fx.scale.value = (this.h * this.r.getPixelRatio()) / (2 * Math.tan((FOV * Math.PI) / 360)); this.fx.step(dt); this.r.render(this.scene, this.cam);
  }
  overlay(ui, t) {
    const G = this.G, pl = ui.placing; this.ghost.visible = false; if (pl && pl.x !== undefined) { const s = snap(pl.type, pl.x, pl.y), ok = canPlace(G, pl.type, s.x, s.y, this.me), key = pl.type === 'hq' ? 'hq1' : pl.type; if (!this.ghostG[key]) this.ghostG[key] = this.blds[key].g; this.ghost.geometry = this.ghostG[key]; this.ghostM.color.set(ok ? '#7dffb0' : '#ff5d6e'); this.ghostM.opacity = 0.42 + Math.sin(t * 6) * 0.08; const gy = this.ter.heightAt(s.x, s.y), k = BUILDINGS[pl.type].size / BASE[pl.type]; this.ghost.position.set(s.x, gy + 0.05, s.y); this.ghost.scale.setScalar(k); this.ghost.visible = true; const c = ok ? SELC : ENEMYC; this.sel.push(s.x, gy + 0.12, s.y, BUILDINGS[pl.type].size * 1.5, [0.93, 0.3, 0, 0], [c.r, c.g, c.b, 0.9]); if (BUILDINGS[pl.type].attack) this.sel.push(s.x, gy + 0.3, s.y, (BUILDINGS[pl.type].attack.range + 1) * 2, [0.985, 0.05, 0, 0], [c.r, c.g, c.b, 0.6]); if (BUILDINGS[pl.type].dropoff) for (const q of G.sites) if (Math.hypot(q.x - s.x, q.y - s.y) < 12) this.sel.push(q.x, this.ter.heightAt(q.x, q.y) + 0.5, q.y, 4.6, [0.9, 0.2, 0, 0], [1, 0.45, 0.4, 0.8]); }
    if (ui.casting && ui.casting.x !== undefined) { const A = ABILITIES[ui.casting.a], u = G.byId.get(ui.casting.id); if (u) { const p = this.unitPos(u); this.sel.push(p.x, this.ter.heightAt(p.x, p.y) + 0.2, p.y, A.range * 2, [0.985, 0.03, 0, 0], [1, 0.78, 0.36, 0.5]); if (A.radius) this.sel.push(ui.casting.x, this.ter.heightAt(ui.casting.x, ui.casting.y) + 0.3, ui.casting.y, A.radius * 2, [0.95, 0.35, 0, 0], [0.93, 0.27, 0.33, 0.9]); } }
    const pts = []; for (const id of ui.selection || []) { const b = G.byId.get(id); if (b && b.kind === 'building' && b.owner === this.me && b.rally) { pts.push(b.x, this.ter.heightAt(b.x, b.y) + 0.6, b.y, b.rally.x, this.ter.heightAt(b.rally.x, b.rally.y) + 0.4, b.rally.y); this.sel.push(b.rally.x, this.ter.heightAt(b.rally.x, b.rally.y) + 0.2, b.rally.y, 1.4 + Math.sin(t * 5) * 0.15, [0.7, 0.4, 0, 0], [1, 0.88, 0.5, 0.9]); } } this.rally.visible = pts.length > 0; if (pts.length) this.rally.geometry.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  }
}
const INKC = '#1c2242', BASE = { hq: 4, pool: 2.1, bank: 2.0, bullpen: 3, booth: 1.8, lab: 3, corner: 3 };
const P0 = new T.Vector3(), Q0 = new T.Quaternion(), E0 = new T.Euler(), S0 = new T.Vector3(), M0 = new T.Matrix4();
const SELC = col('#7dffb0'), ENEMYC = col('#ff4d5e'), HPG = col('#5fe08a'), HPY = col('#ffc65c'), HPR = col('#ff4d5e'), HPB = col('#8fc4ff'), DANGER = col('#ff2f45'), BLOODC = col('#ff6a78');
