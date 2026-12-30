// Headless checks of the RTS rules: node tests/rts/sim.test.mjs
import assert from 'node:assert';
import { createGame, step, issue, canPlace, dist, valuation } from '../../game/sim.js';
import { UNITS, BUILDINGS, DEALS, COMPANIES, DIFFICULTY, ECON, ITCH } from '../../game/config.js';
import { MAPS, MAP_ORDER } from '../../game/maps.js';
import { createAI, stepAI } from '../../game/ai.js';
import { match } from './match.mjs';

const two = (o) => createGame({ map: 'couch', seed: 7, players: [{ company: 'ma' }, { company: 'gnats' }], ...o });
const run = (G, s, fn) => { const log = []; for (const end = G.t + s; G.t < end - 1e-6 && !G.over;) { step(G); log.push(...G.events.splice(0)); if (fn && fn(G)) break; } return log; };
const of = (G, p, t) => G.units.filter((u) => u.owner === p && (!t || u.type === t)), hq = (G, p) => G.buildings.find((b) => b.owner === p && b.type === 'hq'), ids = (l) => l.map((u) => u.id);
const place = (G, type) => { const h = hq(G, 0); for (let r = 4; r < 14; r++) for (let a = 0; a < 6.3; a += 0.3) { const x = h.x + Math.cos(a) * r, y = h.y + Math.sin(a) * r; if (canPlace(G, type, x, y, 0)) return { x, y }; } throw new Error('nowhere to build'); };
// staff on demand: hired properly, only faster
function staff(G, p, type, n, x, y) {
  const P = G.players[p], at = UNITS[type].at, src = hq(G, p), was = src.type, l = []; P.tier = 3;
  for (let i = 0; i < n; i++) { P.blood += 1000; P.shares += 1000; P.cap = 200; src.type = at; assert.ok(issue(G, { p, type: 'train', b: src.id, id: type }), `${type} can be hired`); src.type = was; const before = new Set(ids(of(G, p))); src.queue[src.queue.length - 1].t = 1e6; for (let k = 0; k < 40 && of(G, p).length === before.size; k++) step(G); const u = of(G, p).find((v) => !before.has(v.id)); assert.ok(u, `${type} reports for work`); l.push(u); }
  l.forEach((u, i) => { u.x = x + (i % 4) * 1.1; u.y = y + ((i / 4) | 0) * 1.1; issue(G, { p, type: 'stop', ids: [u.id] }); }); return l;
}

// ---------- economy ----------
{ const G = two(), log = run(G, 40); assert.ok(log.some((e) => e.type === 'deliver' && e.p === 0), 'interns start on the nearest bite and bring blood home without being told'); assert.ok(G.players[0].stats.banked > 60, 'forty seconds of drinking is worth an intern'); }
{ const G = two(), h = hq(G, 0), b0 = G.players[0].blood; assert.ok(issue(G, { p: 0, type: 'train', b: h.id, id: 'intern' })); assert.strictEqual(G.players[0].blood, b0 - UNITS.intern.cost, 'hiring is paid up front'); issue(G, { p: 0, type: 'cancel', b: h.id, i: 0 }); assert.strictEqual(G.players[0].blood, b0, 'and refunded in full when cancelled'); issue(G, { p: 0, type: 'train', b: h.id, id: 'intern' }); run(G, UNITS.intern.time + 1); assert.strictEqual(of(G, 0, 'intern').length, ECON.startInterns + 1, 'the intern arrives'); }
{ const G = two(); G.players[0].blood = 10; assert.strictEqual(issue(G, { p: 0, type: 'train', b: hq(G, 0).id, id: 'intern' }), false); assert.ok(G.events.some((e) => e.type === 'deny' && e.why === 'blood'), 'no credit'); }

// ---------- building ----------
{ const G = two(), w = of(G, 0, 'intern')[0], s = place(G, 'pool'); G.players[0].blood = 500; const b = issue(G, { p: 0, type: 'build', ids: [w.id], b: 'pool', ...s }); assert.ok(b && !b.done); const cap = G.players[0].cap; run(G, 40, () => b.done); assert.ok(b.done, 'an intern finishes the pool'); assert.strictEqual(G.players[0].cap, cap + BUILDINGS.pool.headcount, 'and the headcount goes up'); assert.ok(!canPlace(G, 'pool', b.x, b.y, 0), 'nothing can be built on top of it'); assert.strictEqual(issue(G, { p: 0, type: 'build', ids: [w.id], b: 'corner', ...place(G, 'corner') }), false, 'the Corner Office is locked before Series B'); }

// ---------- orders ----------
{ const G = two(), foe = of(G, 1)[0]; issue(G, { p: 0, type: 'move', ids: [foe.id], x: 5, y: 5 }); assert.ok(!foe.order || foe.order.type !== 'move', 'nobody can order the other company’s staff around'); }
for (const id of MAP_ORDER) { // everything can be walked to: every bite and asset from every start
  const M = MAPS[id], n = M.starts.length, G = createGame({ map: id, seed: 1, players: ['ma', 'aedes', 'culex'].slice(0, n).map((c) => ({ company: c })) });
  for (let p = 0; p < n; p++) for (const t of [...G.sites, ...G.assets]) { const u = of(G, p, 'ceo')[0]; u.x = G.players[p].start.x + 3; u.y = G.players[p].start.y + 3; G.units = G.units.filter((q) => q.type !== 'spider'); issue(G, { p, type: 'move', ids: [u.id], x: t.x, y: t.y }); u.hp = u.maxhp; run(G, 60, () => { u.hp = u.maxhp; return dist(u, t) < 2.5; }); assert.ok(dist(u, t) < 2.6, `${id}: ${t.name} can be reached from start ${p} (stopped ${dist(u, t).toFixed(1)} away)`); }
}

// ---------- who beats whom, at equal cost ----------
function duel(a, na, b, nb) { const G = createGame({ map: 'starfish', seed: 3, players: [{ company: 'ma' }, { company: 'aedes' }] }); G.units = G.units.filter((u) => u.type !== 'spider'); const m = { x: G.W * 0.5, y: 8 }, A = staff(G, 0, a, na, m.x - 9, m.y), B = staff(G, 1, b, nb, m.x + 6, m.y); issue(G, { p: 0, type: 'amove', ids: ids(A), x: m.x + 7, y: m.y + 1 }); issue(G, { p: 1, type: 'amove', ids: ids(B), x: m.x - 8, y: m.y + 1 }); run(G, 50, () => A.every((u) => u.dead) || B.every((u) => u.dead)); const left = (l) => l.reduce((n, u) => n + (u.dead ? 0 : u.hp / u.maxhp), 0) / l.length; return left(A) - left(B); }
const beats = (a, na, b, nb) => { const d = duel(a, na, b, nb); console.log(`${na} ${a} v ${nb} ${b}: ${d.toFixed(2)}`); assert.ok(d > 0.1, `${na} ${a} should beat ${nb} ${b}, margin ${d.toFixed(2)}`); };
beats('rep', 8, 'litigator', 6); beats('litigator', 8, 'manager', 4); beats('manager', 4, 'rep', 11);

// ---------- the human ----------
{ const G = two(), s = G.sites[0]; s.itch = 99.9; const w = of(G, 0, 'intern'); w.forEach((u) => { u.x = s.x; u.y = s.y; }); s.lastBite = G.t; for (let i = 0; i < 200 && !G.hands.length; i++) { s.itch = 101; step(G); } assert.ok(G.hands.length, 'at 100% itch the hand comes'); const h = G.hands[0], near = of(G, 0).filter((u) => dist(u, h) < 3); assert.ok(near.length > 0); issue(G, { p: 0, type: 'scatter' }); const log = run(G, 5); assert.ok(log.some((e) => e.type === 'slap')); assert.strictEqual(G.memorial.filter((m) => m.cause === 'hand').length, 0, 'scattering at once saves everybody'); }
{ const G = two(), s = G.sites[0]; of(G, 0, 'intern').forEach((u) => { u.x = s.x; u.y = s.y; }); for (let i = 0; i < 200 && !G.hands.length; i++) { s.itch = 101; step(G); } for (let i = 0; i < 100; i++) { of(G, 0, 'intern').forEach((u) => { if (dist(u, s) > 2) { u.x = s.x; u.y = s.y; } }); step(G); } assert.ok(G.memorial.some((m) => m.cause === 'hand'), 'and ignoring it does not'); }
{ // a good rival answers the first hand and is caught by a second one soon after; the player's own Scatter never waits
  const lost = (diff, gap) => { const G = createGame({ map: 'couch', seed: 5, players: [{ company: 'ma' }, { company: 'culex', ai: diff }] }), A = createAI(G, 1), s = G.sites[1], bite = () => { of(G, 1, 'intern').forEach((u) => { u.flee = 0; }); G.hands.push({ site: s, x: s.x, y: s.y, t: 0, telegraph: ITCH.telegraph, hit: false }); let n = 0; for (let t = 0; t < 4; t += 0.05) { of(G, 1, 'intern').forEach((u) => { if (u.flee <= G.t) { u.x = s.x; u.y = s.y; } }); stepAI(G, A); step(G); for (const e of G.events) if (e.type === 'slap') n += e.mine[1]; G.events.length = 0; } return n; }; const first = bite(); run(G, gap); return [first, bite()]; };
  for (const d of ['partner', 'hostile']) { assert.ok(DIFFICULTY[d].scatter > ITCH.telegraph, `${d}: Scatter has to recover`); const [a, b] = lost(d, 5), [, c] = lost(d, DIFFICULTY[d].scatter); assert.strictEqual(a, 0, `${d} gets its people out of the first hand`); assert.ok(b > 0, `${d} loses somebody to a second hand straight after`); assert.strictEqual(c, 0, `${d} is ready again once it has recovered`); }
  assert.strictEqual(lost('associate', 5)[1], 0, 'an Associate is slow enough already and has no wait');
  const G = two(), s = G.sites[0]; for (let k = 0; k < 2; k++) { of(G, 0, 'intern').forEach((u) => { u.x = s.x; u.y = s.y; u.flee = 0; }); G.hands.push({ site: s, x: s.x, y: s.y, t: 0, telegraph: ITCH.telegraph, hit: false }); assert.ok(issue(G, { p: 0, type: 'scatter' }), 'the player can Scatter twice running'); run(G, 4); }
}

// ---------- ways to win ----------
{ const G = two(); G.units = G.units.filter((u) => u.type !== 'spider' && u.owner !== 1); assert.strictEqual(G.takeoverNeed, 4, 'four of the five on the Couch'); G.assets.slice(0, G.takeoverNeed).forEach((a) => { const [u] = staff(G, 0, 'rep', 1, a.x, a.y); assert.ok(u); }); run(G, ECON.captureSeconds + ECON.takeoverSeconds + 12); assert.ok(G.over, 'holding the room ends it'); assert.deepStrictEqual([G.over.winner, G.over.how], [0, 'acquisition']); }
{ const G = two(); for (const b of G.buildings) if (b.owner === 1) b.hp = 1; staff(G, 0, 'rep', 3, hq(G, 1).x + 3.4, hq(G, 1).y); run(G, 25); assert.ok(G.over); assert.deepStrictEqual([G.over.winner, G.over.how], [0, 'murder']); }
{ const G = two({ night: 5 }); G.players[0].blood += 5000; run(G, 8); assert.strictEqual(G.over.how, 'alarm'); assert.strictEqual(G.over.winner, 0, 'at the alarm the bigger company wins'); assert.ok(valuation(G, 0) > valuation(G, 1)); }

// ---------- data ----------
for (const d of DEALS) { assert.ok(MAPS[d.map] && d.rivals.length < MAPS[d.map].starts.length, `${d.id}: everyone has somewhere to stand`); for (const [c, k] of d.rivals) assert.ok(COMPANIES[c] && DIFFICULTY[k]); }

// ---------- whole matches ----------
const play = (seed) => match({ map: 'couch', seed, players: [{ company: 'ma', ai: 'associate' }, { company: 'gnats', ai: 'trainee' }] });
{ const a = play(11), b = play(11), sum = (r) => JSON.stringify([r.G.over, r.G.players.map((p) => p.stats), r.G.memorial.length]); assert.strictEqual(sum(a), sum(b), 'same seed, same orders, same night'); assert.ok(a.G.over, 'a match ends'); assert.strictEqual(a.G.over.winner, 0, 'an Associate beats a Trainee'); for (const u of a.G.units) assert.ok(Number.isFinite(u.x + u.y + u.hp), 'nobody falls out of the numbers'); console.log(`associate v trainee: ${a.G.over.how} at ${Math.round(a.G.t)}s, ${(a.ms / a.G.tick).toFixed(2)} ms a tick`); }
console.log('rts sim ok');
