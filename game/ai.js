// A rival company. It plays by the player's rules through the player's commands: it only acts on what it can see or has seen.
import { ECON, ITCH, UNITS, BUILDINGS, TECHS, ABILITIES } from './config.js';
import { issue, canPlace, canSee, dist, lockReason, near, pathLength } from './sim.js';

// what each house believes in. army: unit weights; bullpens: how many; attackAt: army value (BU) that starts the first wave
const STYLES = {
  rush: { army: { rep: 5, litigator: 2, manager: 1.5, hr: 0.6, headhunter: 1, liquidator: 0.6 }, bullpens: 3, corners: 1, attackAt: 760, grow: 1.3, workers: 0.85, booths: 0, tierAt: 260, techs: ['caffeine', 'probe1', 'chitin1', 'probe2', 'thinner', 'chitin2', 'probe3', 'chitin3'] },
  tech: { army: { rep: 1.4, litigator: 4.5, manager: 1.6, hr: 1.2, headhunter: 2, liquidator: 1.2 }, bullpens: 2, corners: 2, attackAt: 1500, grow: 1.4, workers: 1, booths: 2, tierAt: 200, techs: ['thinner', 'probe1', 'numbing', 'probe2', 'chitin1', 'probe3', 'chitin2', 'caffeine', 'chitin3'] },
  heavy: { army: { rep: 1, litigator: 2, manager: 5, hr: 1.4, headhunter: 0.6, liquidator: 1.6 }, bullpens: 1, corners: 3, attackAt: 1900, grow: 1.4, workers: 1.05, booths: 3, tierAt: 170, techs: ['thinner', 'chitin1', 'numbing', 'chitin2', 'probe1', 'chitin3', 'probe2', 'caffeine', 'probe3'] },
  passive: { army: { rep: 3, litigator: 2 }, bullpens: 1, corners: 0, attackAt: 520, grow: 1.1, workers: 0.8, booths: 1, tierAt: 1e9, techs: [] },
};
const worth = (u) => (UNITS[u.type].cost + UNITS[u.type].shares * 2) * (0.35 + 0.65 * (u.hp / u.maxhp));

export function createAI(G, pi) {
  const p = G.players[pi], D = p.ai;
  return { pi, D, S: STYLES[p.company.style] || STYLES.rush, nextThink: 1 + pi * 0.3, nextFight: 1, mode: 'build', waveAt: 0, waves: 0, need: (STYLES[p.company.style] || STYLES.rush).attackAt * D.waves, seen: new Map(), squad: new Set(), squadFor: 0, hands: new Set(), scatterAt: 0, enemyMix: {}, noPlace: {}, target: null, retreatUntil: 0, said: 0 };
}

export function stepAI(G, A) {
  const p = G.players[A.pi]; if (!p.alive || G.over) return;
  handReflex(G, A);
  if (G.t >= A.nextFight) { A.nextFight = G.t + Math.min(0.5, A.D.think * 0.5); scout(G, A); fight(G, A); }
  if (G.t >= A.nextThink) { A.nextThink = G.t + A.D.think; economy(G, A); }
}
const mine = (G, A) => { const m = { hq: [], pool: [], bank: [], bullpen: [], booth: [], lab: [], corner: [], units: [], workers: [], army: [], ceo: null, all: [] }; for (const b of G.buildings) if (b.owner === A.pi && !b.dead) { m[b.type].push(b); m.all.push(b); } for (const u of G.units) if (u.owner === A.pi && !u.dead) { m.units.push(u); if (UNITS[u.type].worker) m.workers.push(u); else m.army.push(u); if (u.type === 'ceo') m.ceo = u; } return m; };

function handReflex(G, A) {
  // a good rival never misses a hand it can answer, so it only gets to answer so often: two itchy limbs and somebody is lost
  if (G.t < A.scatterAt) return;
  for (const h of G.hands) if (!h.hit && !A.hands.has(h) && h.t > A.D.react) { A.hands.add(h); if (issue(G, { p: A.pi, type: 'scatter' })) A.scatterAt = G.t + A.D.scatter; }
}
// memory of what the enemy has: buildings stay remembered until seen gone, units fade
function scout(G, A) {
  for (const b of G.buildings) if (b.owner !== A.pi && canSee(G, A.pi, b)) A.seen.set(b.id, { id: b.id, kind: 'building', type: b.type, owner: b.owner, x: b.x, y: b.y, t: G.t });
  for (const u of G.units) if (u.owner >= 0 && u.owner !== A.pi && canSee(G, A.pi, u)) A.seen.set(u.id, { id: u.id, kind: 'unit', type: u.type, owner: u.owner, x: u.x, y: u.y, t: G.t, w: worth(u) });
  const mix = {}; for (const [id, m] of A.seen) { const e = G.byId.get(id); if ((!e || e.dead) && canSee(G, A.pi, m)) { A.seen.delete(id); continue; } if (m.kind === 'unit' && G.t - m.t > 45) { A.seen.delete(id); continue; } if (e && e.owner === A.pi) { A.seen.delete(id); continue; } if (m.kind === 'unit' && !UNITS[m.type].worker) { const c = UNITS[m.type].cls; mix[c] = (mix[c] || 0) + UNITS[m.type].hc; } }
  A.enemyMix = mix;
}

// ---------- building the company ----------
function spot(G, A, type, cx, cy, rMin, rMax) {
  const a0 = G.rand() * 6.28; for (let r = rMin; r <= rMax; r += 1) for (let k = 0; k < 14; k++) { const a = a0 + (k / 14) * 6.2832, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (canPlace(G, type, x, y, A.pi) && !onTrips(G, A, x, y, BUILDINGS[type].size)) return { x, y }; }
  return null;
}
function onTrips(G, A, x, y, size) { // keep the lane between storage and the bite open
  for (const b of G.buildings) if (b.owner === A.pi && BUILDINGS[b.type].dropoff) for (const s of G.sites) { const L = dist(b, s); if (L > 16 || L < 0.1) continue; const k = Math.max(0, Math.min(1, ((x - b.x) * (s.x - b.x) + (y - b.y) * (s.y - b.y)) / (L * L))); if (Math.hypot(x - b.x - (s.x - b.x) * k, y - b.y - (s.y - b.y) * k) < size / 2 + 0.6) return true; } return false;
}
function build(G, A, m, type, at, rMin, rMax) {
  const d = BUILDINGS[type]; if (lockReason(G, A.pi, 'building', type)) return false; if ((A.noPlace[type] || 0) > G.t) return false;
  const p = G.players[A.pi]; if (p.blood < d.cost || p.shares < d.shares) { A.saving = { b: d.cost, s: d.shares }; return false; }
  const s = spot(G, A, type, at.x, at.y, rMin, rMax); if (!s) { A.noPlace[type] = G.t + 20; return false; }
  const w = m.workers.filter((u) => u.carry === 0 && (!u.order || u.order.type === 'harvest')).sort((a, b) => dist(a, s) - dist(b, s))[0] || m.workers[0]; if (!w) return false;
  return issue(G, { p: A.pi, type: 'build', ids: [w.id], b: type, x: s.x, y: s.y });
}
function economy(G, A) {
  const p = G.players[A.pi], m = mine(G, A), S = A.S, D = A.D; A.saving = null; const hq = m.hq.find((b) => b.done) || m.all[0]; if (!hq) return;
  const pending = m.all.filter((b) => !b.done);
  for (const b of pending) if (!m.workers.some((w) => (w.order && w.order.type === 'work' && w.order.target === b.id) || w.queue.some((q) => q.target === b.id))) { const w = m.workers.slice().sort((x, y) => dist(x, b) - dist(y, b))[0]; if (w) issue(G, { p: A.pi, type: 'repair', ids: [w.id], target: b.id }); }
  if (D.tech) for (const b of m.all) if (b.done && b.hp < b.maxhp * 0.7 && G.t - b.hitT > 5) { const on = m.workers.filter((w) => w.order && w.order.type === 'work' && w.order.target === b.id).length; if (on < 2) { const w = m.workers.filter((x) => x.order && x.order.type === 'harvest').sort((x, y) => dist(x, b) - dist(y, b))[0]; if (w) issue(G, { p: A.pi, type: 'repair', ids: [w.id], target: b.id }); } }
  // bites worth working: those with storage close by, and next the one an expansion would open
  const drops = m.all.filter((b) => b.done && BUILDINGS[b.type].dropoff), live = G.sites.filter((s) => drops.some((b) => dist(b, s) < 13)), want = Math.min(D.workers, Math.round((live.length * 8 + 4) * S.workers)), W = m.workers.length, full = W >= want - 1;
  for (const w of m.workers) if (!w.order && G.t - w.born > 1) sendToBite(G, A, w, live);
  if (live.length > 1) { const by = live.map((s) => [s, m.workers.filter((w) => w.order && w.order.type === 'harvest' && w.order.site === s)]).sort((a, b) => a[1].length - b[1].length), lo = by[0], hi = by[by.length - 1]; if (hi[1].length - lo[1].length > 3 && lo[0].amount > 100) issue(G, { p: A.pi, type: 'harvest', ids: [hi[1][hi[1].length - 1].id], site: lo[0].id }); }
  for (const h of m.hq) if (h.done) {
    if (m.ceo === null && p.blood > 260 && !lockReason(G, A.pi, 'unit', 'ceo')) issue(G, { p: A.pi, type: 'train', b: h.id, id: 'ceo' });
    if (m.workers.length + m.hq.reduce((n, b) => n + b.queue.filter((q) => q.id === 'intern').length, 0) < want && h.queue.length < (D.think < 0.8 ? 2 : 1) && p.used < p.cap) issue(G, { p: A.pi, type: 'train', b: h.id, id: 'intern' });
  }
  const count = (t) => m[t].length, armyV = m.army.reduce((n, u) => n + worth(u), 0), prod = m.bullpen.length + m.corner.length * 2 + 1;
  // headcount before it runs out
  if (p.cap < ECON.headcountMax && p.cap - p.used + pending.filter((b) => b.type === 'pool').length * 8 < 3 + prod * 1.6 && m.workers.length >= 6) { if (build(G, A, m, 'pool', hq, 4, 13)) return; if (p.cap - p.used < 2) return; }
  const plan = [];
  if (count('bullpen') < 1 && (W >= 7 || full)) plan.push('bullpen');
  if (count('bullpen') >= 1) {
    const banks = count('bank'), bull = count('bullpen'), room = live.length * 8 < D.workers;
    if (banks < 1 && W >= 8) plan.push('bank');
    if (count('booth') < Math.min(1, S.booths)) plan.push('booth');
    if (bull < 2 && S.bullpens > 1 && (W >= 11 || full)) plan.push('bullpen');
    if (S.techs.length && D.tech && count('lab') < 1 && (W >= 11 || full) && p.shares >= 10) plan.push('lab');
    if (p.tier >= 2 && count('corner') < Math.min(1, S.corners)) plan.push('corner');
    if (banks < 2 && full && room && G.t > 150) plan.push('bank');
    if (bull < S.bullpens && W >= 13 && p.blood > 260) plan.push('bullpen');
    if (p.tier >= 2 && count('corner') < S.corners && p.blood > 420) plan.push('corner');
    if (count('booth') < S.booths && p.blood > 300) plan.push('booth');
    if (banks < 4 && full && room && G.t > 330) plan.push('bank');
    // money in the bank is money doing nothing
    if (p.blood > 650 && bull < S.bullpens + 2) plan.push(p.tier >= 2 && S.corners && p.shares > 60 ? 'corner' : 'bullpen');
  }
  if (!m.hq.length && p.blood >= 400) plan.unshift('hq');
  for (const t of plan) {
    if (t === 'bank') { const s = expansion(G, A, m, live, drops); if (s) { if (build(G, A, m, 'bank', s, 3, 6)) { m.expand = s; break; } if (A.saving && p.blood > 60) break; } continue; }
    if (build(G, A, m, t, hq, t === 'booth' ? 5 : 5, 15)) break; if (A.saving) break;
  }
  // tiers and research
  if (D.tech || p.company.style !== 'passive') {
    const hall = m.hq.find((b) => b.done && !b.queue.some((q) => q.kind === 'tech')); if (hall && p.tier < 3 && (D.tech || p.tier < 2) && (full || W >= (p.tier === 1 ? 11 : 16)) && (armyV > S.tierAt || p.blood > 500)) { const t = p.tier === 1 ? 'tier2' : 'tier3'; if (!lockReason(G, A.pi, 'tech', t)) { if (!issue(G, { p: A.pi, type: 'research', b: hall.id, id: t }) && p.shares >= TECHS[t].shares) A.saving = { b: TECHS[t].cost }; } }
    const lab = m.lab.find((b) => b.done && !b.queue.length); if (lab && D.tech) for (const t of S.techs) if (!lockReason(G, A.pi, 'tech', t)) { if (p.blood > TECHS[t].cost + 80 && p.shares >= TECHS[t].shares) issue(G, { p: A.pi, type: 'research', b: lab.id, id: t }); break; }
  }
  // hire: house style, bent toward what beats what it has seen
  const keep = A.saving ? Math.min(A.saving.b || 0, 260) * (armyV < 260 ? 0.2 : 0.8) : 0, mix = A.enemyMix, have = {}; for (const u of m.army) have[u.type] = (have[u.type] || 0) + UNITS[u.type].hc; const total = m.army.reduce((n, u) => n + UNITS[u.type].hc, 0) || 1;
  for (const b of [...m.corner, ...m.bullpen]) {
    if (!b.done || b.queue.length >= (p.blood > 600 ? 2 : 1)) continue; let best = null, bs = -1;
    for (const t of BUILDINGS[b.type].trains) {
      if (!S.army[t] || lockReason(G, A.pi, 'unit', t)) continue; const d = UNITS[t]; let w = S.army[t];
      if (D.tech) { const sum = Object.values(mix).reduce((a, c) => a + c, 0) || 1; for (const [c, k] of Object.entries(mix)) w += ((d.bonus && d.bonus[c]) || 1) > 1 ? 4 * (k / sum) * ((d.bonus[c] - 1) / 0.6) : 0; if (t === 'manager') w += 2.5 * ((mix.light || 0) / sum); }
      const s = w / (1 + (12 * (have[t] || 0)) / total / 3); if (s > bs) { bs = s; best = t; }
    }
    if (best) { const d = UNITS[best]; if (p.shares < d.shares) { const alt = 'manager hr headhunter liquidator'.includes(best) ? null : best; if (!alt) continue; } if (p.blood - d.cost >= keep) { issue(G, { p: A.pi, type: 'train', b: b.id, id: best }); have[best] = (have[best] || 0) + d.hc; } }
  }
}
function sendToBite(G, A, w, live) { const s = (live.length ? live : G.sites).slice().sort((a, b) => a.claimed * 1.5 + dist(a, w) * 0.3 + (a.amount < 60 ? 50 : 0) - (b.claimed * 1.5 + dist(b, w) * 0.3 + (b.amount < 60 ? 50 : 0)))[0]; if (s) issue(G, { p: A.pi, type: 'harvest', ids: [w.id], site: s.id }); }
function expansion(G, A, m, live, drops) {
  const hq = m.all[0]; let best = null, bs = 1e9; for (const s of G.sites) { const nearest = drops.reduce((n, b) => Math.min(n, dist(b, s)), 1e9); if (nearest < 6.5) continue; let danger = 0; for (const e of A.seen.values()) if (e.owner >= 0 && dist(e, s) < 14) danger += e.kind === 'building' ? 8 : 1; for (const u of G.units) if (u.type === 'spider' && canSee(G, A.pi, u) && dist(u, s) < 7) danger += 12; const v = dist(hq, s) + danger * 2 - (s.rich > 1 ? 6 : 0) + (nearest < 13 ? -4 : 0); if (v < bs) { bs = v; best = s; } }
  return best && bs < 60 ? best : null;
}

// ---------- the army ----------
function strength(G, A, x, y, r) { let s = 0; for (const e of A.seen.values()) if (Math.hypot(e.x - x, e.y - y) < r && (e.kind === 'building' || G.t - e.t < 20)) s += e.kind === 'building' ? (BUILDINGS[e.type].attack ? 170 : 0) : UNITS[e.type].worker ? 10 : e.w; return s; }
function fight(G, A) {
  const p = G.players[A.pi], m = mine(G, A), army = m.army.filter((u) => !A.squad.has(u.id)), value = army.reduce((n, u) => n + worth(u), 0), hq = m.hq[0] || m.all[0]; if (!hq) return;
  for (const id of A.squad) { const u = G.byId.get(id); if (!u || u.dead || u.owner !== A.pi) A.squad.delete(id); }
  abilities(G, A, m);
  const go = (us, x, y, type) => { const ids = us.filter((u) => !(u.order && u.order.type === (type || 'amove') && Math.hypot(u.order.x - x, u.order.y - y) < 5) && !(u.order && u.order.type === 'cast') && !(!u.order && Math.hypot(u.x - x, u.y - y) < 6)).map((u) => u.id); if (ids.length) issue(G, { p: A.pi, type: type || 'amove', ids, x, y }); };
  // somebody is in our house
  let threat = null, tv = 0; for (const u of G.units) if (u.owner !== A.pi && u.owner >= 0 && canSee(G, A.pi, u)) { let close = false; for (const b of m.all) if (dist(u, b) < 11) { close = true; break; } if (close) { const w = UNITS[u.type].worker ? 5 : worth(u); tv += w; if (!threat || w > threat.w) threat = { x: u.x, y: u.y, w }; } }
  if (threat && tv > 12) {
    const away = A.mode === 'attack' && army.length && dist(center(army), hq) > 25; if (!away || tv > value * 0.5) { A.mode = 'defend'; go(m.army, threat.x, threat.y); if (tv > value * 1.6 + 80 && A.D.tech) { const ws = m.workers.filter((w) => dist(w, threat) < 9).slice(0, 8); if (ws.length && tv < 260) issue(G, { p: A.pi, type: 'attack', ids: ws.map((w) => w.id), target: nearestEnemy(G, A, threat) }); } return; }
  } else if (A.mode === 'defend') { A.mode = 'build'; for (const w of m.workers) if (w.order && w.order.type === 'attack') sendToBite(G, A, w, []); }
  // the room's assets: a small team goes out for them while the army builds
  squad(G, A, m, army, value);
  const c = army.length ? center(army) : hq, home = rally(G, A, m, hq);
  if (A.mode === 'attack') {
    const here = strength(G, A, c.x, c.y, 13), local = army.filter((u) => dist(u, c) < 13).reduce((n, u) => n + worth(u), 0);
    if (!army.length || (here > local * (1.15 + A.D.aggression * 0.35) && here > 200)) { A.mode = 'build'; A.retreatUntil = G.t + 14; A.need = Math.max(A.need, value * 1.2) * (value > 300 ? 1.12 : 1); go(army, home.x, home.y, 'move'); return; }
    if (!A.target || !stillThere(G, A, A.target)) A.target = pickTarget(G, A, c); if (!A.target) { A.mode = 'build'; return; }
    // move as a body: the front waits for the back
    const front = army.filter((u) => dist(u, A.target) < dist(c, A.target) - 6), spread = army.reduce((n, u) => Math.max(n, dist(u, c)), 0);
    if (spread > 13 && here < 60 && dist(c, A.target) > 16) { go(army.filter((u) => !front.includes(u)), A.target.x, A.target.y); if (front.length) issue(G, { p: A.pi, type: 'amove', ids: front.map((u) => u.id), x: c.x, y: c.y }); } else go(army, A.target.x, A.target.y);
    return;
  }
  if (G.t < A.retreatUntil) { go(army, home.x, home.y, 'move'); return; }
  // a takeover in progress is not something you sit out
  const rival = G.players.find((q) => q.alive && q.i !== A.pi && q.takeover > ECON.takeoverSeconds * 0.35), late = G.t > G.night * 0.75 && A.D.tech;
  if ((value > A.need && army.length >= 5 && G.t > A.D.truce * (A.S === STYLES.rush ? 0.85 : 1)) || (rival && value > 220) || p.used >= ECON.headcountMax - 6 || (late && value > 900)) {
    const enemies = [...A.seen.values()].filter((e) => e.owner >= 0 && e.kind === 'unit' && !UNITS[e.type].worker).reduce((n, e) => n + e.w, 0);
    if (value * (0.8 + A.D.aggression * 0.35) > enemies || rival || p.used > 90) { A.mode = 'attack'; A.waves++; A.target = rival ? rivalAsset(G, rival) : pickTarget(G, A, c); A.need = Math.min(3600, A.need * A.S.grow + 90); G.events.push({ type: 'wave', p: A.pi, at: A.target ? A.target.owner : -1 }); return; }
  }
  go(army.filter((u) => dist(u, home) > 7), home.x, home.y);
}
const center = (us) => { let x = 0, y = 0; for (const u of us) { x += u.x; y += u.y; } return { x: x / us.length, y: y / us.length }; };
const nearestEnemy = (G, A, at) => { let b = 0, bd = 1e9; for (const u of G.units) if (u.owner !== A.pi && u.owner >= 0) { const d = dist(u, at); if (d < bd) { bd = d; b = u.id; } } return b; };
function stillThere(G, A, t) { if (t.kind === 'asset') { const a = G.byId.get(t.id); return a.owner >= 0 && a.owner !== A.pi; } if (t.kind === 'guess') return dist(t, center(G.units.filter((u) => u.owner === A.pi && !UNITS[u.type].worker).concat({ x: t.x + 99, y: t.y }).slice(0, 1))) > 5 && G.t < t.until; return A.seen.has(t.id); }
const rivalAsset = (G, r) => { const a = G.assets.filter((x) => x.owner === r.i)[(G.rand() * r.assets) | 0]; return a ? { id: a.id, kind: 'asset', owner: r.i, x: a.x, y: a.y } : null; };
function pickTarget(G, A, c) {
  let best = null, bs = 1e9; for (const e of A.seen.values()) if (e.kind === 'building') { const s = dist(e, c) - (e.type === 'bullpen' || e.type === 'corner' ? 6 : e.type === 'hq' ? 4 : 0) + (e.type === 'booth' ? 4 : 0); if (s < bs) { bs = s; best = e; } } if (best) return best;
  const q = G.players.filter((x) => x.alive && x.i !== A.pi).sort((a, b) => dist(a.start, c) - dist(b.start, c))[0]; return q ? { id: 0, kind: 'guess', owner: q.i, x: q.start.x, y: q.start.y, until: G.t + 60 } : null; // everyone knows where the other office is
}
function rally(G, A, m, hq) { if (A.home && G.t < A.homeT) return A.home; const front = m.all.filter((b) => b.type !== 'pool').sort((a, b) => Math.hypot(a.x - G.W / 2, a.y - G.H / 2) - Math.hypot(b.x - G.W / 2, b.y - G.H / 2))[0] || hq, a = Math.atan2(G.H / 2 - front.y, G.W / 2 - front.x); A.homeT = G.t + 10; return (A.home = { x: front.x + Math.cos(a) * 4, y: front.y + Math.sin(a) * 4 }); }
function squad(G, A, m, army, value) {
  if (A.S === STYLES.passive && G.t < 240) return; const size = Math.max(2, Math.min(7, Math.round(value / 420))); if (A.mode === 'attack' && !A.squad.size) return;
  if (A.squad.size < Math.min(size, 2) && army.length >= 4 + (A.D.tech ? 0 : 4)) { for (const u of army.filter((x) => UNITS[x.type].dmg && x.type !== 'liquidator').sort((a, b) => UNITS[b.type].speed - UNITS[a.type].speed).slice(0, size - A.squad.size)) A.squad.add(u.id); }
  const us = [...A.squad].map((i) => G.byId.get(i)).filter(Boolean); if (!us.length) return; const c = center(us), pw = us.reduce((n, u) => n + worth(u), 0);
  let a = A.squadFor ? G.byId.get(A.squadFor) : null; if (a && (a.owner === A.pi && a.cap >= 1)) a = null; if (a && strength(G, A, a.x, a.y, 9) > pw * 1.3) { A.avoid = A.avoid || {}; A.avoid[a.id] = G.t + 50; a = null; }
  if (!a) { let bs = 1e9; for (const x of G.assets) { if (x.owner === A.pi || (A.avoid && A.avoid[x.id] > G.t)) continue; const guard = G.units.some((u) => u.type === 'spider' && dist(u, x) < 5.5), s = dist(x, c) + (guard ? 26 - Math.min(24, pw / 25) : 0) + strength(G, A, x.x, x.y, 9) * 0.1; if (guard && pw < 260) continue; if (s < bs) { bs = s; a = x; } } A.squadFor = a ? a.id : 0; }
  if (!a) { if (us.length) A.squad.clear(); return; }
  const spider = G.units.find((u) => u.type === 'spider' && dist(u, a) < 5.5 && canSee(G, A.pi, u)), ids = us.filter((u) => !(u.order && Math.hypot((u.order.x || 0) - a.x, (u.order.y || 0) - a.y) < 4) && dist(u, a) > 2.2).map((u) => u.id);
  if (spider) { const f = us.filter((u) => !(u.order && u.order.type === 'attack')); if (f.length) issue(G, { p: A.pi, type: 'attack', ids: f.map((u) => u.id), target: spider.id }); } else if (ids.length) issue(G, { p: A.pi, type: 'amove', ids, x: a.x, y: a.y });
}
function abilities(G, A, m) {
  const c = m.ceo, foes = (x, y, r) => { let n = 0; near(G, x, y, r, (v) => { if (v.owner !== A.pi && v.owner >= 0 && canSee(G, A.pi, v)) n += UNITS[v.type].hc || 1; }); return n; };
  if (c) {
    if (c.hp < c.maxhp * 0.3 && A.D.tech && G.t - c.hitT < 2) { const hq = m.hq[0]; if (hq && dist(c, hq) > 12) issue(G, { p: A.pi, type: 'move', ids: [c.id], x: hq.x, y: hq.y + 4 }); }
    if (!(c.abil.townhall > G.t) && foes(c.x, c.y, 7) >= 4) issue(G, { p: A.pi, type: 'ability', id: c.id, a: 'townhall' });
    if (!(c.abil.layoffs > G.t) && A.D.tech) { let best = null, bn = 3; near(G, c.x, c.y, 8, (v) => { if (v.owner >= 0 && v.owner !== A.pi) { const n = foes(v.x, v.y, ABILITIES.layoffs.radius); if (n > bn) { bn = n; best = v; } } }); if (best) issue(G, { p: A.pi, type: 'ability', id: c.id, a: 'layoffs', x: best.x, y: best.y }); }
  }
  for (const h of m.army) if (h.type === 'headhunter' && !(h.abil.poach > G.t) && !(h.order && h.order.type === 'cast')) { let best = null, bw = 60; near(G, h.x, h.y, 9, (v) => { if (v.owner >= 0 && v.owner !== A.pi && !UNITS[v.type].hero && v.hp < v.maxhp * ABILITIES.poach.below && UNITS[v.type].cost > bw) { bw = UNITS[v.type].cost; best = v; } }); if (best) issue(G, { p: A.pi, type: 'ability', id: h.id, a: 'poach', target: best.id }); }
}
