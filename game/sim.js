// The match: pure state and rules. No DOM, no drawing, no wall clock, so it runs the same in a browser and in Node.
// Everything a player or an AI does goes through issue(); everything the picture and the sound need comes out in G.events.
import { ECON, ITCH, UNITS, BUILDINGS, TECHS, ABILITIES, COMPANIES, DIFFICULTY } from './config.js';
import { MAPS, terrain } from './maps.js';
import { FIRST, LAST } from './names.js';

export const DT = 1 / 20;
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- setup ----------
export function createGame(o) {
  const map = MAPS[o.map], ter = terrain(map), n = map.W * map.H;
  const G = {
    map, ter, W: map.W, H: map.H, t: 0, tick: 0, rand: mulberry(o.seed || 1), nextId: 1, over: null, events: [], night: o.night || ECON.nightSeconds,
    solid: Uint8Array.from(ter.solid), navVersion: 0, fields: new Map(), byId: new Map(), units: [], buildings: [], shots: [], hands: [], memorial: [],
    players: [], sites: [], assets: [], hash: new Map(),
  };
  map.sites.forEach((s, i) => { const e = { id: G.nextId++, kind: 'site', i, name: s.name, x: s.x, y: s.y, amount: s.max, max: s.max, rich: s.rich || 1, itch: 0, calm: 0, blocked: 0, biters: 0, claimed: 0 }; G.sites.push(e); G.byId.set(e.id, e); });
  map.assets.forEach((s, i) => { const e = { id: G.nextId++, kind: 'asset', i, t: s.t, name: s.name, x: s.x, y: s.y, owner: -1, cap: 0, by: -1, contested: false }; G.assets.push(e); G.byId.set(e.id, e); });
  G.takeoverNeed = Math.round(G.assets.length * ECON.takeoverShare);
  const st = Object.assign({ blood: ECON.startBlood, shares: ECON.startShares, interns: ECON.startInterns }, o.start || {});
  o.players.forEach((q, i) => {
    const ai = q.ai ? Object.assign({ id: q.ai }, DIFFICULTY[q.ai]) : null;
    const p = {
      i, company: COMPANIES[q.company], ai, blood: st.blood, shares: st.shares, tier: 1, techs: new Set(), mods: { dmg: 1, armor: 0, hp: 1, speed: 1, carry: 1, itch: 1, income: ai ? ai.income : 1 },
      used: 0, cap: 0, alive: true, takeover: 0, assets: 0, valuation: 0, vis: new Uint8Array(n), start: map.starts[q.start !== undefined ? q.start : i], ceoDead: false,
      stats: { banked: 0, spent: 0, hired: 0, lost: 0, kills: 0, buildings: 0, razed: 0, swatted: 0, poached: 0 }, history: [],
    };
    G.players.push(p);
    const hq = addBuilding(G, 'hq', i, p.start.x, p.start.y, true), c = { x: G.W / 2, y: G.H / 2 }, a = Math.atan2(c.y - hq.y, c.x - hq.x);
    for (let k = 0; k < st.interns; k++) { const u = addUnit(G, 'intern', i, hq.x + Math.cos(a) * 3.4 + (k % 3) - 1, hq.y + Math.sin(a) * 3.4 + (k / 3 | 0) - 0.5); order(G, u, { type: 'harvest', site: nearestSite(G, u, p) }); }
    addUnit(G, 'ceo', i, hq.x + Math.cos(a + 0.7) * 4, hq.y + Math.sin(a + 0.7) * 4);
  });
  for (const s of map.spiders) { const u = addUnit(G, 'spider', -1, s.x, s.y); u.home = { x: s.x, y: s.y }; }
  recount(G); for (const p of G.players) { updateVision(G, p); p.valuation = valuation(G, p.i); } G.events.length = 0;
  return G;
}

const emit = (G, type, o) => { G.events.push(Object.assign({ type }, o)); };
const player = (G, i) => (i >= 0 ? G.players[i] : null);
export const def = (e) => (e.kind === 'unit' ? UNITS[e.type] : BUILDINGS[e.type]);

function addUnit(G, type, owner, x, y) {
  const d = UNITS[type], p = player(G, owner), hp = d.hp * (p ? p.mods.hp : 1);
  const u = {
    id: G.nextId++, kind: 'unit', type, owner, x, y, px: x, py: y, vx: 0, vy: 0, face: G.rand() * 6.28, hp, maxhp: hp, cd: G.rand() * 0.3, order: null, queue: [], target: 0, guard: null, carry: 0, st: '', stT: 0,
    buff: 0, slow: 0, abil: {}, born: G.t, r: d.r, direct: true, navT: 0, wx: x, wy: y, stuck: 0, lastD: 1e9, xp: 0, rank: 0, hitT: -9, name: '', dead: false,
  };
  if (type === 'ceo') u.name = p.company.ceo; else if (owner >= 0) u.name = FIRST[(G.rand() * FIRST.length) | 0] + ' ' + LAST[(G.rand() * LAST.length) | 0];
  unstick(G, u); u.px = u.x; u.py = u.y; G.units.push(u); G.byId.set(u.id, u); return u;
}
function addBuilding(G, type, owner, x, y, done) {
  const d = BUILDINGS[type], b = { id: G.nextId++, kind: 'building', type, owner, x, y, px: x, py: y, size: d.size, r: d.size / 2, hp: done ? d.hp : d.hp * 0.1, maxhp: d.hp, done: !!done, prog: done ? 1 : 0, queue: [], rally: null, cd: 0, target: 0, builders: 0, seen: 0, hitT: -9, dead: false, face: 0 };
  G.buildings.push(b); G.byId.set(b.id, b); footprint(b, (c) => { G.solid[c] = 1; }, G); G.navVersion++; G.fields.clear();
  for (const u of G.units) unstick(G, u);
  return b;
}
function footprint(b, fn, G) { const h = b.size / 2, x0 = Math.round(b.x - h), y0 = Math.round(b.y - h); for (let y = y0; y < y0 + b.size; y++) for (let x = x0; x < x0 + b.size; x++) if (x >= 0 && y >= 0 && x < G.W && y < G.H) fn(y * G.W + x, x, y); }
export const snap = (type, x, y) => { const s = BUILDINGS[type].size, h = s / 2; return { x: Math.round(x - h) + h, y: Math.round(y - h) + h }; };
export function canPlace(G, type, x, y, p) {
  const s = snap(type, x, y); let ok = true, seen = true; const vis = p !== undefined ? G.players[p].vis : null;
  footprint({ x: s.x, y: s.y, size: BUILDINGS[type].size }, (c) => { if (G.solid[c] || G.ter.nobuild[c]) ok = false; if (vis && !vis[c]) seen = false; }, G);
  if (s.x < 2 || s.y < 2 || s.x > G.W - 2 || s.y > G.H - 2) ok = false;
  // a one-tile gap between buildings, so nobody walls themselves in
  if (ok) for (const b of G.buildings) if (!b.dead && Math.max(Math.abs(b.x - s.x) - (b.size + BUILDINGS[type].size) / 2, Math.abs(b.y - s.y) - (b.size + BUILDINGS[type].size) / 2) < 0.9) { ok = false; break; }
  return ok && seen;
}

function recount(G) {
  for (const p of G.players) { p.used = 0; p.cap = 0; p.assets = 0; }
  for (const u of G.units) if (u.owner >= 0) G.players[u.owner].used += UNITS[u.type].hc;
  for (const b of G.buildings) { const p = G.players[b.owner]; if (b.done) p.cap += BUILDINGS[b.type].headcount || 0; if (b.queue.length && b.queue[0].paid && b.queue[0].kind === 'unit' && b.queue[0].started) p.used += UNITS[b.queue[0].id].hc; }
  for (const a of G.assets) if (a.owner >= 0) G.players[a.owner].assets++;
  for (const p of G.players) p.cap = Math.min(p.cap, ECON.headcountMax);
}

// ---------- requirements ----------
export function has(G, p, type) { return G.buildings.some((b) => b.owner === p && b.type === type && b.done); }
export function lockReason(G, pi, kind, id) {
  const p = G.players[pi];
  if (kind === 'unit') {
    const d = UNITS[id]; if ((d.tier || 1) > p.tier) return d.tier === 3 ? 'Needs an IPO' : 'Needs Series B';
    if (id === 'ceo') { if (G.units.some((u) => u.owner === pi && u.type === 'ceo') || G.buildings.some((b) => b.owner === pi && b.queue.some((q) => q.id === 'ceo'))) return 'Already in charge'; }
    return '';
  }
  if (kind === 'building') { const d = BUILDINGS[id]; if ((d.tier || 1) > p.tier) return 'Needs Series B'; for (const r of d.needs || []) if (!has(G, pi, r)) return `Needs a ${BUILDINGS[r].name}`; return ''; }
  const t = TECHS[id]; if (p.techs.has(id)) return 'Done'; if (G.buildings.some((b) => b.owner === pi && b.queue.some((q) => q.id === id))) return 'In progress';
  for (const r of t.req || []) if (!p.techs.has(r)) return `Needs ${TECHS[r].name}`; if ((t.minTier || 1) > p.tier) return t.minTier === 3 ? 'Needs an IPO' : 'Needs Series B'; for (const r of t.needs || []) if (!has(G, pi, r)) return `Needs a ${BUILDINGS[r].name}`;
  return '';
}
const pay = (p, d) => { if (p.blood < d.cost || p.shares < (d.shares || 0)) return false; p.blood -= d.cost; p.shares -= d.shares || 0; p.stats.spent += d.cost; return true; };
const refund = (p, d, k) => { p.blood += d.cost * k; p.shares += (d.shares || 0) * k; };
const deny = (G, p, why) => { emit(G, 'deny', { p, why }); return false; };
function payOr(G, pi, d) { const p = G.players[pi]; if (p.blood < d.cost) return deny(G, pi, 'blood'); if (p.shares < (d.shares || 0)) return deny(G, pi, 'shares'); return pay(p, d); }

// ---------- commands ----------
const own = (G, p, ids) => ids.map((i) => G.byId.get(i)).filter((u) => u && !u.dead && u.kind === 'unit' && u.owner === p);
function order(G, u, o, queue) {
  if (!o) { u.order = null; u.queue.length = 0; return; }
  if (queue && u.order) { if (u.queue.length < 12) u.queue.push(o); return; }
  if (!queue) u.queue.length = 0;
  start(G, u, o);
}
function start(G, u, o) {
  u.order = o; u.target = 0; u.stuck = 0; u.lastD = 1e9; u.navT = 0; u.guard = null;
  if (o && o.type === 'harvest') { u.st = u.carry > 0 ? 'haul' : 'go'; u.job = o.site; } else u.st = '';
}
function next(G, u) { const o = u.queue.shift(); if (o) start(G, u, o); else { u.order = null; u.st = ''; u.guard = { x: u.x, y: u.y }; } }

// a group keeps its shape: nearest units take the nearest slots of a loose grid, fast melee in front
function slots(G, us, x, y) {
  const n = us.length; if (n === 1) return [[x, y]];
  let cx = 0, cy = 0, r = 0; for (const u of us) { cx += u.x / n; cy += u.y / n; r = Math.max(r, u.r); }
  const a = Math.atan2(y - cy, x - cx), gap = 0.62 + r * 1.15, cols = Math.ceil(Math.sqrt(n * 1.7)), out = [];
  const rankOf = (u) => { const d = UNITS[u.type]; return d.worker ? 3 : d.range > 2 ? 2 : u.type === 'manager' ? 0 : 1; };
  const sorted = us.map((u, i) => [u, i]).sort((p, q) => rankOf(p[0]) - rankOf(q[0]) || (-(p[0].x - cx) * Math.sin(a) + (p[0].y - cy) * Math.cos(a)) - (-(q[0].x - cx) * Math.sin(a) + (q[0].y - cy) * Math.cos(a)));
  sorted.forEach(([, i], k) => {
    const row = (k / cols) | 0, inRow = Math.min(cols, n - row * cols), col = (k % cols) - (inRow - 1) / 2, f = -row * gap + (Math.ceil(n / cols) - 1) * gap * 0.5, s = col * gap;
    let tx = x + Math.cos(a) * f - Math.sin(a) * s, ty = y + Math.sin(a) * f + Math.cos(a) * s; if (solidAt(G, tx, ty)) { tx = x; ty = y; } out[i] = [tx, ty];
  });
  return out;
}

export function issue(G, c) {
  if (G.over) return false;
  const p = c.p, P = G.players[p]; if (!P || !P.alive) return false;
  const us = c.ids ? own(G, p, c.ids) : [];
  switch (c.type) {
    case 'move': case 'amove': case 'patrol': {
      if (!us.length) return false; const s = slots(G, us, c.x, c.y);
      us.forEach((u, i) => order(G, u, c.type === 'patrol' ? { type: 'patrol', x: s[i][0], y: s[i][1], x2: u.x, y2: u.y } : { type: c.type === 'amove' && UNITS[u.type].worker && !c.force ? 'move' : c.type, x: s[i][0], y: s[i][1] }, c.queue)); return true;
    }
    case 'attack': { const t = G.byId.get(c.target); if (!t || t.dead) return false; for (const u of us) order(G, u, UNITS[u.type].heal ? { type: 'amove', x: t.x, y: t.y } : { type: 'attack', target: t.id }, c.queue); return us.length > 0; }
    case 'follow': { const t = G.byId.get(c.target); if (!t || t.dead) return false; for (const u of us) if (u !== t) order(G, u, { type: 'follow', target: t.id }, c.queue); return true; }
    case 'harvest': { const s = G.byId.get(c.site); if (!s) return false; for (const u of us) if (UNITS[u.type].worker) order(G, u, { type: 'harvest', site: s }, c.queue); return true; }
    case 'repair': { const t = G.byId.get(c.target); if (!t || t.dead || t.owner !== p) return false; for (const u of us) if (UNITS[u.type].worker) order(G, u, { type: 'work', target: t.id }, c.queue); return true; }
    case 'return': for (const u of us) if (u.carry > 0) { start(G, u, { type: 'harvest', site: u.job || nearestSite(G, u, P) }); } return true;
    case 'stop': for (const u of us) { order(G, u, null); u.st = ''; u.guard = { x: u.x, y: u.y }; } return true;
    case 'hold': for (const u of us) order(G, u, { type: 'hold' }); return true;
    case 'build': {
      const d = BUILDINGS[c.b], ws = us.filter((u) => UNITS[u.type].worker); if (!ws.length) return false;
      const why = lockReason(G, p, 'building', c.b); if (why) return deny(G, p, why);
      if (!canPlace(G, c.b, c.x, c.y, p)) return deny(G, p, 'place'); if (!payOr(G, p, d)) return false;
      const s = snap(c.b, c.x, c.y), b = addBuilding(G, c.b, p, s.x, s.y, false); emit(G, 'placed', { p, b });
      for (const u of ws) order(G, u, { type: 'work', target: b.id, build: true }, c.queue); return b;
    }
    case 'train': case 'research': {
      const b = G.byId.get(c.b); if (!b || b.dead || b.owner !== p || !b.done || b.queue.length >= 6) return false;
      const kind = c.type === 'train' ? 'unit' : 'tech', d = kind === 'unit' ? UNITS[c.id] : TECHS[c.id]; if (!(BUILDINGS[b.type][kind === 'unit' ? 'trains' : 'techs'] || []).includes(c.id)) return false;
      const why = lockReason(G, p, kind, c.id); if (why) return deny(G, p, why); if (!payOr(G, p, d)) return false;
      b.queue.push({ kind, id: c.id, t: 0, time: d.time, paid: true, started: false }); return true;
    }
    case 'cancel': {
      const b = G.byId.get(c.b); if (!b || b.owner !== p) return false; const i = c.i === undefined ? b.queue.length - 1 : c.i, q = b.queue[i]; if (!q) return false;
      refund(P, q.kind === 'unit' ? UNITS[q.id] : TECHS[q.id], ECON.cancelRefund); b.queue.splice(i, 1); recount(G); return true;
    }
    case 'demolish': { const b = G.byId.get(c.b); if (!b || b.dead || b.owner !== p) return false; refund(P, BUILDINGS[b.type], b.done ? ECON.demolishRefund * (b.hp / b.maxhp) : 0.75); for (const q of b.queue) refund(P, q.kind === 'unit' ? UNITS[q.id] : TECHS[q.id], 1); killBuilding(G, b, null); return true; }
    case 'rally': for (const id of c.bs) { const b = G.byId.get(id); if (b && b.owner === p && BUILDINGS[b.type].trains) b.rally = { x: c.x, y: c.y, target: c.target || 0 }; } return true;
    case 'ability': return ability(G, G.byId.get(c.id), c.a, c);
    case 'scatter': return scatter(G, p);
    default: return false;
  }
}
// what a right click means for each unit in the selection
export function smart(G, p, ids, x, y, targetId, queue) {
  const t = targetId ? G.byId.get(targetId) : null, us = own(G, p, ids), workers = us.filter((u) => UNITS[u.type].worker).map((u) => u.id), rest = us.filter((u) => !UNITS[u.type].worker).map((u) => u.id), all = us.map((u) => u.id);
  if (!us.length) return '';
  if (t && t.kind === 'site') { if (workers.length) issue(G, { p, type: 'harvest', ids: workers, site: t.id, queue }); if (rest.length) issue(G, { p, type: 'move', ids: rest, x: t.x, y: t.y, queue }); return workers.length ? 'harvest' : 'move'; }
  if (t && t.kind === 'building' && t.owner === p) {
    const need = !t.done || t.hp < t.maxhp - 1, back = BUILDINGS[t.type].dropoff && t.done;
    if (workers.length && need) { issue(G, { p, type: 'repair', ids: workers, target: t.id, queue }); if (rest.length) issue(G, { p, type: 'move', ids: rest, x, y, queue }); return 'repair'; }
    if (workers.length && back) { issue(G, { p, type: 'return', ids: workers }); return 'move'; }
    issue(G, { p, type: 'move', ids: all, x, y, queue }); return 'move';
  }
  if (t && (t.kind === 'unit' || t.kind === 'building') && t.owner !== p) { issue(G, { p, type: 'attack', ids: all, target: t.id, queue }); return 'attack'; }
  if (t && t.kind === 'unit' && t.owner === p && !all.includes(t.id)) { issue(G, { p, type: 'follow', ids: all, target: t.id, queue }); return 'move'; }
  issue(G, { p, type: 'move', ids: all, x, y, queue }); return 'move';
}

function scatter(G, p) {
  let n = 0;
  for (const h of G.hands) if (!h.hit) for (const u of G.units) {
    if (u.owner !== p || dist(u, h) > ITCH.radius + 1.4 || u.flee > G.t) continue;
    const a = dist(u, h) < 0.2 ? G.rand() * 6.28 : Math.atan2(u.y - h.y, u.x - h.x) + (G.rand() - 0.5) * 0.5;
    let best = null; for (let k = 0; k < 8 && !best; k++) { const aa = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.55, x = h.x + Math.cos(aa) * (ITCH.radius + 2.2), y = h.y + Math.sin(aa) * (ITCH.radius + 2.2); if (!solidAt(G, x, y)) best = [x, y]; }
    if (best) { u.flee = G.t + (h.telegraph - h.t) + 0.55; u.fx = best[0]; u.fy = best[1]; u.navT = 0; n++; }
  }
  if (n) emit(G, 'scatter', { p, n }); return n > 0;
}

function ability(G, u, a, c) {
  if (!u || u.dead || !(UNITS[u.type].abilities || []).includes(a)) return false;
  const A = ABILITIES[a]; if ((u.abil[a] || 0) > G.t) return deny(G, u.owner, 'cooldown');
  if (a === 'townhall') { for (const v of G.units) if (v.owner === u.owner && dist(u, v) < A.radius) v.buff = G.t + A.duration; u.abil[a] = G.t + A.cd; emit(G, 'ability', { a, u, x: u.x, y: u.y, p: u.owner }); return true; }
  start(G, u, { type: 'cast', a, x: c.x, y: c.y, target: c.target || 0 }); u.queue.length = 0; return true;
}
function cast(G, u, o) {
  const A = ABILITIES[o.a]; let x = o.x, y = o.y; const t = o.target ? G.byId.get(o.target) : null;
  if (A.target === 'enemy') { if (!t || t.dead || t.kind !== 'unit' || t.owner === u.owner || t.owner < 0 || UNITS[t.type].hero) { next(G, u); return; } if (t.hp > t.maxhp * A.below) { deny(G, u.owner, 'healthy'); next(G, u); return; } x = t.x; y = t.y; }
  if (Math.hypot(u.x - x, u.y - y) > A.range) { goTo(G, u, x, y, A.range - 0.3); return; }
  u.face = Math.atan2(y - u.y, x - u.x);
  if (o.a === 'layoffs') { emit(G, 'ability', { a: o.a, u, x, y, p: u.owner }); for (const v of G.units.slice()) if (v.owner !== u.owner && Math.hypot(v.x - x, v.y - y) < A.radius + v.r * 0.5) hurt(G, v, A.damage, u, true); for (const b of G.buildings) if (b.owner !== u.owner && Math.hypot(b.x - x, b.y - y) < A.radius + b.size / 2) hurt(G, b, A.damage, u, true); }
  if (o.a === 'poach') {
    const P = G.players[u.owner], d = UNITS[t.type], from = t.owner; if (P.used + d.hc > P.cap) { deny(G, u.owner, 'headcount'); next(G, u); return; }
    G.players[from].stats.lost++; P.stats.poached++; t.owner = u.owner; order(G, t, null); t.hp = Math.min(t.maxhp, t.hp + t.maxhp * 0.2); t.guard = { x: t.x, y: t.y }; emit(G, 'ability', { a: o.a, u, t, x, y, p: u.owner, from }); recount(G);
  }
  u.abil[o.a] = G.t + A.cd; next(G, u);
}

// ---------- navigation: a distance field per goal (shared by everyone going there), straight lines where they are clear ----------
const cellOf = (G, x, y) => clamp(y | 0, 0, G.H - 1) * G.W + clamp(x | 0, 0, G.W - 1);
export const solidAt = (G, x, y) => x < 0 || y < 0 || x >= G.W || y >= G.H || G.solid[(y | 0) * G.W + (x | 0)] === 1;
function clear(G, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 0.01) return true;
  const n = Math.ceil(L / 0.45), ox = (-dy / L) * 0.32, oy = (dx / L) * 0.32;
  for (let i = 1; i <= n; i++) { const x = x0 + (dx * i) / n, y = y0 + (dy * i) / n; if (solidAt(G, x + ox, y + oy) || solidAt(G, x - ox, y - oy)) return false; }
  return true;
}
const heapN = [], heapD = [];
function hpush(n, d) { let i = heapN.length; heapN.push(n); heapD.push(d); while (i > 0) { const q = (i - 1) >> 1; if (heapD[q] <= d) break; heapN[i] = heapN[q]; heapD[i] = heapD[q]; i = q; } heapN[i] = n; heapD[i] = d; }
function hpop() { const n = heapN[0], ln = heapN.pop(), ld = heapD.pop(), L = heapN.length; if (L) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && heapD[c + 1] < heapD[c]) c++; if (heapD[c] >= ld) break; heapN[i] = heapN[c]; heapD[i] = heapD[c]; i = c; } heapN[i] = ln; heapD[i] = ld; } return n; }
function fieldTo(G, x, y) {
  const goal = cellOf(G, x, y); let f = G.fields.get(goal); if (f) { f.used = G.tick; return f; }
  const { W, H, solid } = G, d = new Float32Array(W * H).fill(1e9); heapN.length = heapD.length = 0; d[goal] = 0; hpush(goal, 0);
  while (heapN.length) {
    const dd = heapD[0], c = hpop(); if (dd > d[c]) continue; const cx = c % W, cy = (c / W) | 0, inside = solid[c];
    for (const [ox, oy, w] of NB) {
      const nx = cx + ox, ny = cy + oy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const m = ny * W + nx;
      // the goal may sit inside something solid (a building, a wall): spread out of it, never into another solid
      if (solid[m] && !(inside && dd < 6)) continue;
      if (ox && oy && !inside && (solid[cy * W + nx] || solid[ny * W + cx])) continue;
      const nd = Math.fround(dd + w); if (nd < d[m]) { d[m] = nd; hpush(m, nd); }
    }
  }
  f = { d, used: G.tick }; G.fields.set(goal, f);
  if (G.fields.size > 90) { let old = null, ot = Infinity; for (const [k, v] of G.fields) if (v.used < ot) { ot = v.used; old = k; } G.fields.delete(old); }
  return f;
}
export function pathLength(G, a, b) { return fieldTo(G, b.x, b.y).d[cellOf(G, a.x, a.y)]; }
function waypoint(G, u, x, y) {
  if (clear(G, u.x, u.y, x, y)) { u.wx = x; u.wy = y; u.direct = true; return; }
  u.direct = false; const { d } = fieldTo(G, x, y), W = G.W; let c = cellOf(G, u.x, u.y), cx = c % W, cy = (c / W) | 0, bx = u.x, by = u.y;
  for (let step = 0; step < 14; step++) { // walk downhill as far as we can still see
    let best = d[cy * W + cx], nx = cx, ny = cy;
    for (const [ox, oy] of NB) { const ax = cx + ox, ay = cy + oy; if (ax < 0 || ay < 0 || ax >= W || ay >= G.H) continue; if (ox && oy && (G.solid[cy * W + ax] || G.solid[ay * W + cx])) continue; const v = d[ay * W + ax]; if (v < best - 1e-4) { best = v; nx = ax; ny = ay; } }
    if (nx === cx && ny === cy) break; cx = nx; cy = ny;
    if (step > 0 && !clear(G, u.x, u.y, cx + 0.5, cy + 0.5)) break; bx = cx + 0.5; by = cy + 0.5;
  }
  u.wx = bx; u.wy = by;
}
function unstick(G, u) {
  if (!solidAt(G, u.x, u.y)) return;
  for (let r = 1; r < 14; r++) { let best = null, bd = 1e9; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = (u.x | 0) + dx + 0.5, y = (u.y | 0) + dy + 0.5; if (!solidAt(G, x, y)) { const q = Math.hypot(x - u.x, y - u.y); if (q < bd) { bd = q; best = [x, y]; } } } if (best) { u.x = best[0]; u.y = best[1]; return; } }
}
const speedOf = (G, u) => { const p = player(G, u.owner); return UNITS[u.type].speed * (p ? p.mods.speed : 1) * (u.buff > G.t ? ABILITIES.townhall.speed : 1) * (u.carry > 0 ? 0.92 : 1); };
// steer toward a point; true once within `stop`
function goTo(G, u, x, y, stop) {
  const D = Math.hypot(x - u.x, y - u.y); if (D <= stop) return true;
  if (G.tick >= u.navT) { waypoint(G, u, x, y); u.navT = G.tick + 5 + (u.id & 3); }
  else if (!u.direct && Math.hypot(u.wx - u.x, u.wy - u.y) < 0.35) { waypoint(G, u, x, y); u.navT = G.tick + 5; }
  const tx = u.direct ? x : u.wx, ty = u.direct ? y : u.wy, L = Math.hypot(tx - u.x, ty - u.y) || 1, sp = Math.min(speedOf(G, u), u.direct ? Math.max(1.2, (D - stop) * 6 + 0.6) : 99);
  u.tvx = ((tx - u.x) / L) * sp; u.tvy = ((ty - u.y) / L) * sp; u.moving = true; return false;
}

// ---------- targets ----------
function rebuildHash(G) { G.hash.clear(); for (const u of G.units) { const k = ((u.y / 4) | 0) * 64 + ((u.x / 4) | 0); let a = G.hash.get(k); if (!a) G.hash.set(k, (a = [])); a.push(u); } }
export function near(G, x, y, r, fn) { const x0 = Math.max(0, ((x - r) / 4) | 0), x1 = ((x + r) / 4) | 0, y0 = Math.max(0, ((y - r) / 4) | 0), y1 = ((y + r) / 4) | 0; for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const a = G.hash.get(j * 64 + i); if (a) for (const u of a) if (!u.dead && Math.hypot(u.x - x, u.y - y) <= r + u.r) fn(u); } }
// the gap between two bodies' edges (buildings are squares)
export function gap(u, t) { if (t.kind === 'building') { const h = t.size / 2, dx = Math.max(0, Math.abs(u.x - t.x) - h), dy = Math.max(0, Math.abs(u.y - t.y) - h); return Math.max(0, Math.hypot(dx, dy) - u.r); } return Math.max(0, Math.hypot(u.x - t.x, u.y - t.y) - u.r - t.r); }
export const canSee = (G, p, e) => p < 0 || e.owner === p || G.players[p].vis[cellOf(G, e.x, e.y)] === 2;
const hostile = (a, b) => a.owner !== b.owner;
function acquire(G, u, r) {
  const d = UNITS[u.type] || BUILDINGS[u.type], bonus = (d.attack || d).bonus || {}; let best = null, bs = 1e9;
  near(G, u.x, u.y, r, (v) => {
    if (!hostile(u, v) || !canSee(G, u.owner, v)) return; const V = UNITS[v.type]; if (V.creep && u.kind === 'unit' && v.target === 0 && !(u.order && u.order.type === 'amove')) return; // nobody picks a fight with a sleeping spider by accident
    let s = Math.hypot(u.x - v.x, u.y - v.y) + (V.worker ? 2.2 : 0) + (v.hp / v.maxhp) * 0.8; s -= ((bonus[V.cls] || 1) - 1) * 2.5; if (v.id === u.target) s -= 1; if (d.minRange && Math.hypot(u.x - v.x, u.y - v.y) < d.minRange) s += 6; if (d.lob) s -= 0; if (s < bs) { bs = s; best = v; }
  });
  if (u.kind === 'unit' && !d.creep) for (const b of G.buildings) { if (b.dead || !hostile(u, b)) continue; const g = gap(u, b); if (g > r || !canSee(G, u.owner, b)) continue; const s = g + (d.bonus && d.bonus.building ? -2 : BUILDINGS[b.type].attack ? 3 : 7); if (s < bs) { bs = s; best = b; } }
  return best;
}
function hurt(G, t, dmg, by, raw) {
  if (t.dead || G.over) return; const d = def(t), p = player(G, t.owner), armor = raw ? 0 : (d.armor || 0) + (p && t.kind === 'unit' ? p.mods.armor : 0), n = Math.max(1, dmg - armor); t.hp -= n; const fresh = G.t - t.hitT > 3; t.hitT = G.t; if (by && by.kind) t.lastBy = by.id;
  if (t.owner >= 0) { if (fresh) emit(G, 'attacked', { p: t.owner, x: t.x, y: t.y, e: t, by: by ? by.owner : -2 }); }
  if (t.hp <= 0) { if (t.kind === 'unit') killUnit(G, t, by); else killBuilding(G, t, by); return; }
  // colleagues nearby take it personally
  if (t.kind === 'unit' && by && by.kind && by.owner !== t.owner && !by.dead) {
    const answer = (v) => { if (v.owner === t.owner && !v.target && !UNITS[v.type].worker && !UNITS[v.type].heal && (!v.order || v.order.type === 'patrol')) { v.target = by.id; if (!v.guard) v.guard = { x: v.x, y: v.y }; } };
    answer(t); if (G.tick % 4 === 0 && !d.creep) near(G, t.x, t.y, 7, answer);
  }
}
const RANKS = [0, 3, 8]; // kills to Associate, to Partner
export const RANK_NAMES = ['', 'Associate', 'Partner'];
function credit(G, by, t) {
  if (!by || by.owner === undefined || by.owner < 0) return; const p = G.players[by.owner]; if (t.owner >= 0) p.stats.kills += t.kind === 'unit' ? 1 : 0;
  if (t.kind === 'unit' && UNITS[t.type].creep) { p.blood += UNITS[t.type].bounty; p.shares += UNITS[t.type].bountyShares; emit(G, 'bounty', { p: by.owner, x: t.x, y: t.y, n: UNITS[t.type].bounty }); }
  if (by.kind !== 'unit' || by.dead) return; by.xp += t.kind === 'building' ? 2 : UNITS[t.type].worker ? 0.5 : UNITS[t.type].hc || 1;
  while (by.rank < 2 && by.xp >= RANKS[by.rank + 1]) { by.rank++; by.maxhp *= 1.12; by.hp = Math.min(by.maxhp, by.hp + by.maxhp * 0.3); emit(G, 'promoted', { u: by, p: by.owner }); }
}
function killUnit(G, u, by) {
  if (u.dead) return; u.dead = true; u.hp = 0; const p = player(G, u.owner); if (p) { p.stats.lost++; if (u.type === 'ceo') p.ceoDead = true; }
  if (u.owner === 0 && G.memorial.length < 400) G.memorial.push({ name: u.name, type: u.type, rank: u.rank, t: G.t, cause: by === 'hand' ? 'hand' : by && by.type ? by.type : 'unknown' });
  if (by === 'hand' && p) p.stats.swatted++; if (by && by.kind) credit(G, by, u); emit(G, 'death', { u, x: u.x, y: u.y, by: by === 'hand' ? 'hand' : by ? by.owner : -2 });
}
function killBuilding(G, b, by) {
  if (b.dead) return; b.dead = true; b.hp = 0; footprint(b, (c) => { G.solid[c] = G.ter.solid[c]; }, G); G.navVersion++; G.fields.clear(); if (by && by.owner >= 0) { G.players[by.owner].stats.razed++; credit(G, by, b); } emit(G, 'razed', { b, x: b.x, y: b.y, p: b.owner, by: by && by.owner !== undefined ? by.owner : -2 });
}

// ---------- fighting ----------
function fire(G, u, t, A) {
  const p = player(G, u.owner), cls = t.kind === 'building' ? 'building' : UNITS[t.type].cls;
  const dmg = A.dmg * ((A.bonus && A.bonus[cls]) || 1) * (p ? (u.kind === 'unit' ? p.mods.dmg : 1 + (p.mods.dmg - 1) * 0.7) : 1) * (1 + 0.12 * (u.rank || 0));
  if (A.shot) { G.shots.push({ kind: A.shot, x: u.x, y: u.y, px: u.x, py: u.y, sx: u.x, sy: u.y, t: 0, dur: Math.max(0.08, Math.hypot(t.x - u.x, t.y - u.y) / A.shotSpeed), target: t.id, tx: t.x, ty: t.y, dmg, base: A.dmg * (dmg / (A.dmg * ((A.bonus && A.bonus[cls]) || 1))), by: u, splash: A.splash || 0, lob: !!A.lob, bonus: A.bonus || {} }); emit(G, 'shot', { u, t, kind: A.shot }); }
  else { emit(G, 'bite', { u, t }); hurt(G, t, dmg, u); if (A.splash) splash(G, u, t.x, t.y, A.splash, dmg * 0.55, t.id, A.bonus || {}, cls); }
}
function splash(G, by, x, y, r, dmg, skip, bonus) { const hits = []; near(G, x, y, r, (v) => { if (v.id !== skip && v.owner !== by.owner) hits.push(v); }); for (const v of hits) hurt(G, v, dmg * (UNITS[v.type].worker ? 0.7 : (bonus[UNITS[v.type].cls] || 1) > 1 ? 1 : 0.5), by); }
function stepShots(G, dt) {
  for (const s of G.shots) {
    s.px = s.x; s.py = s.y; s.t += dt; const t = G.byId.get(s.target); if (t && !t.dead && !s.lob) { s.tx = t.x; s.ty = t.y; }
    const k = Math.min(1, s.t / s.dur); s.x = s.sx + (s.tx - s.sx) * k; s.y = s.sy + (s.ty - s.sy) * k;
    if (k >= 1) {
      s.done = true; emit(G, 'land', { kind: s.kind, x: s.tx, y: s.ty, splash: s.splash });
      if (s.lob) { near(G, s.tx, s.ty, s.splash, (v) => { if (v.owner !== s.by.owner) hurt(G, v, s.base * (s.bonus[UNITS[v.type].cls] || 1), s.by); }); for (const b of G.buildings) if (!b.dead && b.owner !== s.by.owner && Math.max(Math.abs(b.x - s.tx), Math.abs(b.y - s.ty)) < b.size / 2 + s.splash * 0.6) hurt(G, b, s.base * (s.bonus.building || 1), s.by); }
      else if (t && !t.dead) hurt(G, t, s.dmg, s.by);
    }
  }
  if (G.shots.some((s) => s.done)) G.shots = G.shots.filter((s) => !s.done);
}
// fight the current target. chase: may it move to reach it
function engage(G, u, t, chase, dt) {
  const d = UNITS[u.type], g = gap(u, t), c = Math.hypot(u.x - t.x, u.y - t.y);
  if (d.minRange && c < d.minRange && t.kind === 'unit') { if (chase) goTo(G, u, u.x + (u.x - t.x) * 2, u.y + (u.y - t.y) * 2, 0.1); return true; }
  if (g <= d.range) { u.face = Math.atan2(t.y - u.y, t.x - u.x); if (u.cd <= 0) { fire(G, u, t, d); u.cd = d.cd / (u.buff > G.t ? ABILITIES.townhall.attack : 1); u.swing = G.t; } return true; }
  if (!chase) return false; goTo(G, u, t.x, t.y, 0.05); return true;
}
function healer(G, u, chase, dt) {
  const d = UNITS[u.type]; let t = u.target ? G.byId.get(u.target) : null; if (t && (t.dead || t.owner !== u.owner || t.hp >= t.maxhp || dist(u, t) > 11)) t = null;
  if (!t && (G.tick + u.id) % 5 === 0) { let bs = 1e9; near(G, u.x, u.y, 9, (v) => { if (v === u || v.owner !== u.owner || v.hp >= v.maxhp - 1) return; const s = v.hp / v.maxhp * 6 + dist(u, v) * 0.4 + (UNITS[v.type].worker ? 3 : 0); if (s < bs) { bs = s; t = v; } }); }
  u.target = t ? t.id : 0; if (!t) return false;
  if (dist(u, t) <= d.range + t.r) { t.hp = Math.min(t.maxhp, t.hp + d.heal * dt * (u.buff > G.t ? 1.4 : 1)); u.face = Math.atan2(t.y - u.y, t.x - u.x); u.healing = G.t; return true; }
  if (chase) { goTo(G, u, t.x, t.y, d.range); return true; } return false;
}
const AGGRO = (d) => d.creep ? 4.6 : Math.max(d.range + 2.5, 7.5);
function idleFight(G, u, dt, hold) {
  const d = UNITS[u.type]; if (d.heal) return healer(G, u, !hold, dt); if (!d.dmg || d.worker) return false;
  let t = u.target ? G.byId.get(u.target) : null; if (t && (t.dead || !hostile(u, t) || !canSee(G, u.owner, t))) t = null;
  if (t && u.guard && !hold && Math.hypot(t.x - u.guard.x, t.y - u.guard.y) > (d.leash || 13)) t = null;
  if ((!t || (G.tick + u.id) % 20 === 0) && (G.tick + u.id) % 5 === 0) { const q = acquire(G, u, hold ? d.range + 0.2 : AGGRO(d)); if (q && (!t || gap(u, t) > d.range || q.kind === 'unit')) t = q; }
  u.target = t ? t.id : 0; if (!t) return false; if (!u.guard) u.guard = { x: u.x, y: u.y }; return engage(G, u, t, !hold, dt);
}

// ---------- economy ----------
export function nearestSite(G, u, p) {
  let best = null, bs = 1e9; const drops = G.buildings.filter((b) => b.owner === u.owner && !b.dead && b.done && BUILDINGS[b.type].dropoff);
  for (const s of G.sites) { let dd = 1e9; for (const b of drops) dd = Math.min(dd, dist(b, s)); const w = dist(u, s) * 0.4 + dd * 1.4 + s.claimed * 0.9 + (s.amount < 40 ? 60 : 0); if (w < bs) { bs = w; best = s; } } return best;
}
function dropFor(G, u) { let best = null, bd = 1e9; for (const b of G.buildings) if (b.owner === u.owner && b.done && !b.dead && BUILDINGS[b.type].dropoff) { const d = dist(u, b); if (d < bd) { bd = d; best = b; } } return best; }
function harvest(G, u, o, dt) {
  const s = o.site, P = G.players[u.owner]; if (!s) { next(G, u); return; }
  if (u.st === 'go') {
    if (s.blocked > G.t) { goTo(G, u, s.x + Math.cos(u.id * 2.4) * 5.2, s.y + Math.sin(u.id * 2.4) * 5.2, 0.8); return; }
    const a = u.id * 2.399, r = 0.5 + ((u.id * 0.618) % 1) * 1.0; if (goTo(G, u, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 0.35)) { u.st = 'bite'; u.stT = 0; u.face = a + Math.PI; }
  } else if (u.st === 'bite') {
    if (s.blocked > G.t) { u.st = 'go'; return; }
    s.biters++; u.stT += dt; const crowd = s.claimed > 14 ? 1.5 : 1; // more than fourteen on one bite and they queue for it
    if (u.stT >= (ECON.biteSeconds * crowd) / (s.rich > 1 ? 1.15 : 1)) {
      const want = ECON.carry * P.mods.carry * s.rich, got = s.amount > want ? want : want * 0.35; s.amount = Math.max(0, s.amount - got); u.carry = got; u.st = 'haul'; u.navT = 0;
      if (s.calm <= G.t) s.itch += ITCH.perBite * P.mods.itch; emit(G, 'sip', { u, s });
    }
  } else {
    const b = dropFor(G, u); if (!b) return; if (gap(u, b) < 0.35) { const n = u.carry * P.mods.income; P.blood += n; P.stats.banked += n; emit(G, 'deliver', { u, b, n, p: u.owner }); u.carry = 0; if (u.queue.length) { next(G, u); return; } u.st = 'go'; u.navT = 0; } else goTo(G, u, b.x, b.y, 0.2);
  }
}
function work(G, u, o, dt) {
  const b = G.byId.get(o.target); const done = () => {
    if (u.queue.length) { next(G, u); return; }
    const more = G.buildings.find((x) => x.owner === u.owner && !x.dead && !x.done && dist(x, u) < 14); if (o.build && more) { start(G, u, { type: 'work', target: more.id, build: true }); return; }
    const near2 = b && !b.dead && b.type === 'bank' ? G.sites.reduce((a, s) => (dist(s, b) < dist(a, b) ? s : a)) : null, s = near2 || u.job || nearestSite(G, u); start(G, u, { type: 'harvest', site: s });
  };
  if (!b || b.dead || (b.done && b.hp >= b.maxhp)) { done(); return; }
  if (gap(u, b) > 0.6) { goTo(G, u, b.x, b.y, 0.2); return; }
  u.face = Math.atan2(b.y - u.y, b.x - u.x); u.working = G.t;
  if (!b.done) b.builders++; else { const P = G.players[u.owner], n = Math.min(ECON.repairPerSecond * dt, b.maxhp - b.hp), cost = n * ECON.repairCost * (BUILDINGS[b.type].cost / b.maxhp) * 2; if (P.blood >= cost) { P.blood -= cost; b.hp += n; } }
}

// ---------- the tick ----------
function stepUnit(G, u, dt) {
  const d = UNITS[u.type]; u.tvx = u.tvy = 0; u.moving = false; if (u.cd > 0) u.cd -= dt;
  if (d.regen && (d.creep ? !u.target : G.t - u.hitT > 6) && u.hp < u.maxhp) u.hp = Math.min(u.maxhp, u.hp + d.regen * (d.creep ? 6 : 3) * dt);
  if (u.flee > G.t) { goTo(G, u, u.fx, u.fy, 0.4); return; }
  const o = u.order;
  if (!o) {
    if (!u.guard) u.guard = { x: u.x, y: u.y }; if (d.creep) u.guard = u.home;
    if (idleFight(G, u, dt, false)) return;
    const g = u.guard; if (Math.hypot(u.x - g.x, u.y - g.y) > (d.creep ? 0.8 : 2.4)) goTo(G, u, g.x, g.y, 0.6); return;
  }
  switch (o.type) {
    case 'move': if (arrive(G, u, o.x, o.y)) next(G, u); break;
    case 'amove': if (idleFight(G, u, dt, false)) { u.guard = null; u.stuck = 0; break; } u.guard = null; if (arrive(G, u, o.x, o.y)) next(G, u); break;
    case 'patrol': if (idleFight(G, u, dt, false)) { u.guard = null; break; } u.guard = null; if (arrive(G, u, o.x, o.y)) { const { x, y } = o; o.x = o.x2; o.y = o.y2; o.x2 = x; o.y2 = y; u.stuck = 0; u.lastD = 1e9; } break;
    case 'hold': idleFight(G, u, dt, true); break;
    case 'attack': { const t = G.byId.get(o.target); if (!t || t.dead || t.owner === u.owner) { next(G, u); u.guard = null; if (!u.order && !d.worker) { u.guard = { x: u.x, y: u.y }; } break; } if (!canSee(G, u.owner, t) && t.kind === 'unit') { o.lost = (o.lost || 0) + dt; if (o.lost > 2) { next(G, u); break; } } else o.lost = 0; u.target = t.id; engage(G, u, t, true, dt); break; }
    case 'follow': { const t = G.byId.get(o.target); if (!t || t.dead) { next(G, u); break; } if (d.heal && healer(G, u, true, dt)) break; if (dist(u, t) > 2.2) goTo(G, u, t.x, t.y, 1.8); else if (!d.worker) idleFight(G, u, dt, true); break; }
    case 'harvest': harvest(G, u, o, dt); break;
    case 'work': work(G, u, o, dt); break;
    case 'cast': cast(G, u, o); break;
    default: next(G, u);
  }
}
// arriving in a crowd: close enough counts once progress stops
function arrive(G, u, x, y) {
  if (goTo(G, u, x, y, 0.3)) return true; const D = Math.hypot(u.x - x, u.y - y);
  if (D < u.lastD - 0.05) { u.lastD = D; u.stuck = 0; } else u.stuck += DT; return (u.stuck > 0.6 && D < 2.5) || (u.stuck > 1.5 && D < 6) || u.stuck > 9;
}
function moveAll(G, dt) {
  const k = Math.min(1, dt * 9);
  for (const u of G.units) {
    const phase = u.order && (u.order.type === 'harvest' || u.order.type === 'work'); let sx = 0, sy = 0;
    if (!phase) near(G, u.x, u.y, u.r + 0.75, (v) => { if (v === u || (v.order && v.order.type === 'harvest')) return; const dx = u.x - v.x, dy = u.y - v.y, D = Math.hypot(dx, dy) || 0.01, need = (u.r + v.r) * 1.02; if (D < need) { const w = ((need - D) / need) * (v.r > u.r * 1.3 ? 9 : u.r > v.r * 1.3 ? 2.5 : 6) * (u.moving && !v.moving ? 0.6 : 1); sx += (dx / D) * w; sy += (dy / D) * w; } });
    u.vx += (u.tvx + sx - u.vx) * k; u.vy += (u.tvy + sy - u.vy) * k;
    const sp = Math.hypot(u.vx, u.vy); if (sp < 0.03) { u.vx = u.vy = 0; continue; }
    const nx = u.x + u.vx * dt, ny = u.y + u.vy * dt;
    if (!solidAt(G, nx, ny)) { u.x = nx; u.y = ny; } else if (!solidAt(G, nx, u.y)) { u.x = nx; u.navT = 0; } else if (!solidAt(G, u.x, ny)) { u.y = ny; u.navT = 0; } else { u.navT = 0; unstick(G, u); }
    if (u.moving && sp > 0.6) { let da = Math.atan2(u.vy, u.vx) - u.face; da = Math.atan2(Math.sin(da), Math.cos(da)); u.face += da * Math.min(1, dt * 11); }
  }
}
function stepBuilding(G, b, dt) {
  const d = BUILDINGS[b.type], p = G.players[b.owner];
  if (!b.done) { if (b.builders > 0) { const k = (dt / d.time) * (1 + 0.55 * (b.builders - 1)); b.prog += k; b.hp = Math.min(b.maxhp, b.hp + b.maxhp * 0.9 * k); b.working = G.t; if (b.prog >= 1) { b.done = true; b.prog = 1; p.stats.buildings++; recount(G); emit(G, 'built', { b, p: b.owner }); } } b.builders = 0; return; }
  if (d.attack) { if (b.cd > 0) b.cd -= dt; let t = b.target ? G.byId.get(b.target) : null; if (t && (t.dead || t.owner === b.owner || gap(b, t) > d.attack.range)) t = null; if (!t && (G.tick + b.id) % 5 === 0) t = acquire(G, b, d.attack.range); b.target = t ? t.id : 0; if (t) { b.face = Math.atan2(t.y - b.y, t.x - b.x); if (b.cd <= 0) { fire(G, b, t, d.attack); b.cd = d.attack.cd; } } }
  const q = b.queue[0]; if (!q) return;
  if (!q.started) { if (q.kind === 'unit' && p.used + UNITS[q.id].hc > p.cap) { if (!q.warned) { q.warned = true; emit(G, 'deny', { p: b.owner, why: 'headcount' }); } b.stalled = true; return; } q.started = true; b.stalled = false; recount(G); }
  q.t += dt; if (q.t < q.time) return; b.queue.shift();
  if (q.kind === 'unit') {
    const tx = b.rally ? b.rally.x : G.W / 2, ty = b.rally ? b.rally.y : G.H / 2, a = Math.atan2(ty - b.y, tx - b.x), u = addUnit(G, q.id, b.owner, b.x + Math.cos(a) * (b.size / 2 + 0.7), b.y + Math.sin(a) * (b.size / 2 + 0.7)); u.face = a; p.stats.hired++; if (q.id === 'ceo') p.ceoDead = false;
    const t = b.rally && b.rally.target ? G.byId.get(b.rally.target) : null;
    if (UNITS[q.id].worker) order(G, u, t && t.kind === 'site' ? { type: 'harvest', site: t } : b.rally && !t ? { type: 'move', x: tx, y: ty } : { type: 'harvest', site: nearestSite(G, u) });
    else if (b.rally) order(G, u, { type: 'amove', x: tx + (G.rand() - 0.5) * 2, y: ty + (G.rand() - 0.5) * 2 });
    emit(G, 'hired', { u, b, p: b.owner });
  } else research(G, b.owner, q.id);
  recount(G);
}
export function research(G, pi, id) {
  const p = G.players[pi], t = TECHS[id]; p.techs.add(id); if (t.tier) p.tier = t.tier; const m = p.mods;
  if (t.dmg) m.dmg *= t.dmg; if (t.armor) m.armor += t.armor; if (t.carry) m.carry *= t.carry; if (t.itch) m.itch *= t.itch; if (t.speed) m.speed *= t.speed;
  if (t.hp) { m.hp *= t.hp; for (const u of G.units) if (u.owner === pi) { u.maxhp *= t.hp; u.hp *= t.hp; } } emit(G, 'researched', { p: pi, id });
}
function stepSites(G, dt) {
  for (const s of G.sites) {
    s.amount = Math.min(s.max, s.amount + 1.6 * dt); if (s.calm <= G.t) s.itch = Math.max(0, s.itch - ITCH.decay * dt);
    if (s.itch >= 100) { s.itch = 0; s.calm = G.t + ITCH.telegraph + ITCH.after; const h = { site: s, x: s.x, y: s.y, t: 0, telegraph: ITCH.telegraph, hit: false }; G.hands.push(h); emit(G, 'hand', { h, x: s.x, y: s.y, s }); }
  }
  for (const h of G.hands) {
    h.t += dt; if (!h.hit && h.t >= h.telegraph) {
      h.hit = true; h.site.blocked = G.t + ITCH.blocked; let n = 0; const mine = [0, 0, 0];
      for (const u of G.units.slice()) if (!u.dead && Math.hypot(u.x - h.x, u.y - h.y) < ITCH.radius + u.r * 0.4) { const was = u.dead; hurt(G, u, UNITS[u.type].creep || UNITS[u.type].hero ? ITCH.damage * 1.1 : ITCH.damage * 1.5, 'hand', true); if (!was && u.dead) { n++; if (u.owner >= 0) mine[u.owner]++; } }
      for (const b of G.buildings) if (!b.dead && Math.max(Math.abs(b.x - h.x), Math.abs(b.y - h.y)) < ITCH.radius + b.size / 2 - 0.4) hurt(G, b, ITCH.buildingDamage, 'hand', true);
      emit(G, 'slap', { x: h.x, y: h.y, n, mine, s: h.site });
    }
  }
  if (G.hands.some((h) => h.t > h.telegraph + 2.2)) G.hands = G.hands.filter((h) => h.t <= h.telegraph + 2.2);
}
function stepAssets(G, dt) {
  for (const a of G.assets) {
    const here = new Map(); near(G, a.x, a.y, ECON.captureRadius, (u) => { if (!UNITS[u.type].worker) here.set(u.owner, (here.get(u.owner) || 0) + 1); });
    a.contested = here.size > 1; const who = here.size === 1 ? here.keys().next().value : null;
    if (who === null || who < 0) { if (here.size === 0 && a.owner !== a.by) a.cap = Math.max(0, a.cap - dt / 20); continue; }
    if (who === a.owner) { a.by = who; a.cap = Math.min(1, a.cap + dt / ECON.captureSeconds); continue; }
    const k = (dt / ECON.captureSeconds) * Math.min(1.7, 1 + 0.15 * (here.get(who) - 1));
    if (a.by !== who) { a.cap -= k * 1.6; if (a.cap <= 0) { a.cap = 0; a.by = who; if (a.owner >= 0) { emit(G, 'assetLost', { a, p: a.owner, by: who }); a.owner = -1; recount(G); } } }
    else { a.cap += k; if (a.cap >= 1) { a.cap = 1; a.owner = who; recount(G); emit(G, 'asset', { a, p: who }); } }
  }
  for (const p of G.players) {
    if (!p.alive) continue; p.shares += (ECON.baseShares + p.assets * ECON.assetShares) * dt * (p.ai ? p.mods.income : 1);
    if (p.assets >= G.takeoverNeed) { if (p.takeover === 0) emit(G, 'takeover', { p: p.i }); p.takeover += dt; if (p.takeover >= ECON.takeoverSeconds) finish(G, p.i, 'acquisition'); }
    else if (p.takeover > 0) { p.takeover = Math.max(0, p.takeover - dt * 1.5); if (p.takeover === 0) emit(G, 'takeoverOff', { p: p.i }); }
  }
}
export function valuation(G, pi) {
  const p = G.players[pi]; let v = p.blood + p.shares * ECON.shareValue + p.assets * 150;
  for (const u of G.units) if (u.owner === pi) v += UNITS[u.type].cost + UNITS[u.type].shares * ECON.shareValue; for (const b of G.buildings) if (b.owner === pi) v += (BUILDINGS[b.type].cost + BUILDINGS[b.type].shares * ECON.shareValue) * (b.done ? 1 : b.prog); for (const t of p.techs) v += TECHS[t].cost * 0.6; return v;
}
function finish(G, winner, how) { if (G.over) return; for (const p of G.players) p.valuation = valuation(G, p.i); G.over = { winner, how, t: G.t }; emit(G, 'over', { winner, how }); }
function checkAlive(G) {
  for (const p of G.players) if (p.alive) {
    const hires = G.buildings.some((b) => b.owner === p.i && !b.dead && BUILDINGS[b.type].trains), hope = G.buildings.some((b) => b.owner === p.i && !b.dead) && p.blood >= BUILDINGS.bullpen.cost && G.units.some((u) => u.owner === p.i && UNITS[u.type].worker);
    if (!hires && !hope) { p.alive = false; for (const b of G.buildings) if (b.owner === p.i && !b.dead) killBuilding(G, b, null); for (const u of G.units) if (u.owner === p.i && !u.dead) { u.dead = true; emit(G, 'quit', { u, x: u.x, y: u.y }); } for (const a of G.assets) if (a.owner === p.i) { a.owner = -1; a.cap = 0; a.by = -1; } emit(G, 'eliminated', { p: p.i }); }
  }
  const left = G.players.filter((p) => p.alive); if (left.length === 1 && G.players.length > 1) finish(G, left[0].i, 'murder'); else if (!left.length) finish(G, -1, 'murder');
}
function updateVision(G, p) {
  const v = p.vis, W = G.W, H = G.H; for (let i = 0; i < v.length; i++) if (v[i] === 2) v[i] = 1;
  const stamp = (x, y, r) => { const r2 = r * r, y0 = Math.max(0, Math.ceil(y - r - 0.5)), y1 = Math.min(H - 1, Math.floor(y + r - 0.5)); for (let j = y0; j <= y1; j++) { const dy = j + 0.5 - y, w = Math.sqrt(Math.max(0, r2 - dy * dy)), x0 = Math.max(0, Math.ceil(x - w - 0.5)), x1 = Math.min(W - 1, Math.floor(x + w - 0.5)); for (let i = x0; i <= x1; i++) v[j * W + i] = 2; } };
  for (const u of G.units) if (u.owner === p.i) stamp(u.x, u.y, UNITS[u.type].sight); for (const b of G.buildings) if (b.owner === p.i && !b.dead) stamp(b.x, b.y, b.done ? BUILDINGS[b.type].sight : 4); for (const a of G.assets) if (a.owner === p.i) stamp(a.x, a.y, 6);
  for (const b of G.buildings) if (canSee(G, p.i, b)) b.seen |= 1 << p.i;
}

export function step(G) {
  if (G.over) return; const dt = DT; G.tick++; G.t = G.tick * DT;
  for (const u of G.units) { u.px = u.x; u.py = u.y; }
  rebuildHash(G); for (const s of G.sites) { s.biters = 0; s.claimed = 0; } for (const u of G.units) if (u.order && u.order.type === 'harvest' && u.order.site) u.order.site.claimed++;
  for (const u of G.units) if (!u.dead) stepUnit(G, u, dt);
  moveAll(G, dt); stepShots(G, dt); for (const b of G.buildings) if (!b.dead) stepBuilding(G, b, dt); stepSites(G, dt);
  if (G.tick % 2 === 0) stepAssets(G, dt * 2);
  let gone = false; for (const u of G.units) if (u.dead) { gone = true; G.byId.delete(u.id); } if (gone) G.units = G.units.filter((u) => !u.dead);
  let rz = false; for (const b of G.buildings) if (b.dead) { rz = true; G.byId.delete(b.id); } if (rz) G.buildings = G.buildings.filter((b) => !b.dead);
  if (gone || rz) { recount(G); checkAlive(G); if (gone || rz) { G.units = G.units.filter((u) => !u.dead); G.buildings = G.buildings.filter((b) => !b.dead); } }
  G.players.forEach((p, i) => { if (p.alive && (G.tick + i) % 5 === 0) updateVision(G, p); });
  if (G.tick % 20 === 0) for (const p of G.players) p.valuation = p.alive ? valuation(G, p.i) : 0;
  if (G.tick % 200 === 0) for (const p of G.players) p.history.push(Math.round(p.valuation));
  if (!G.over && G.t >= G.night) { const s = G.players.filter((p) => p.alive).sort((a, b) => valuation(G, b.i) - valuation(G, a.i)); finish(G, s[0].i, 'alarm'); }
}
