// What the player has selected and what they are about to do: selection, control groups, order modes and the command card.
// No drawing here; the UI reads it, the input layer drives it, and everything it does to the match goes through issue().
import { UNITS, BUILDINGS, TECHS, ABILITIES, UNIT_ORDER, ECON } from './config.js';
import { issue, smart, lockReason, canPlace, snap, dist } from './sim.js';

const KEYS = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'];
const slot = (k) => KEYS.indexOf(k);
const LAB_LINES = [['probe1', 'probe2', 'probe3'], ['chitin1', 'chitin2', 'chitin3']];

export class Control {
  constructor(app) { this.app = app; this.reset(null, 0); }
  reset(G, me) { this.G = G; this.me = me; this.ids = new Set(); this.groups = {}; this.mode = null; this.lead = null; this.hover = 0; this.at = null; this.idleI = 0; this.confirm = null; this.ver = 0; }

  // ---------- selection ----------
  list() { const out = []; for (const id of this.ids) { const e = this.G.byId.get(id); if (e && !e.dead) out.push(e); } return out; }
  mine() { return this.list().filter((e) => e.owner === this.me && (e.kind === 'unit' || e.kind === 'building')); }
  get kind() { const l = this.list(); if (!l.length) return 'none'; const e = l[0]; return e.owner === this.me && e.kind === 'unit' ? 'units' : e.owner === this.me && e.kind === 'building' ? 'building' : 'other'; }
  types() { const n = {}; for (const e of this.mine()) if (e.kind === 'unit') n[e.type] = (n[e.type] || 0) + 1; return UNIT_ORDER.filter((t) => n[t]).map((t) => [t, n[t]]); }
  set(es, add) {
    es = es.filter(Boolean); const cur = this.list();
    if (add && cur.length && es.length && cur[0].owner === this.me && es[0].owner === this.me && cur[0].kind === es[0].kind && es[0].kind === 'unit') { if (es.length === 1 && this.ids.has(es[0].id)) this.ids.delete(es[0].id); else for (const e of es) this.ids.add(e.id); }
    else this.ids = new Set(es.map((e) => e.id));
    this.mode = null; this.confirm = null; this.changed();
  }
  changed() { const t = this.types().map((x) => x[0]); if (!t.includes(this.lead)) this.lead = t[0] || null; this.ver++; }
  prune() { let gone = false; for (const id of this.ids) { const e = this.G.byId.get(id); if (!e || e.dead || (e.owner !== this.me && this.owned && this.owned.has(id))) { this.ids.delete(id); gone = true; } } this.owned = new Set(this.mine().map((e) => e.id)); if (gone) { this.changed(); if (this.mode && this.mode.t !== 'box' && !this.ids.size) this.mode = null; } }
  cycle(back) { const t = this.types().map((x) => x[0]); if (t.length < 2) return; this.lead = t[(t.indexOf(this.lead) + (back ? -1 : 1) + t.length) % t.length]; this.ver++; }
  sameType(e, onScreen) { return this.G.units.filter((u) => u.owner === this.me && u.type === e.type && (!onScreen || onScreen(u))); }
  army() { return this.G.units.filter((u) => u.owner === this.me && !UNITS[u.type].worker); }
  idle() { return this.G.units.filter((u) => u.owner === this.me && UNITS[u.type].worker && !u.order); }
  assign(n) { const l = this.mine(); if (!l.length) return false; this.groups[n] = l.map((e) => e.id); this.ver++; return true; }
  recall(n) { const l = (this.groups[n] || []).map((id) => this.G.byId.get(id)).filter((e) => e && !e.dead && e.owner === this.me); if (!l.length) return false; this.set(l); return l; }

  // ---------- orders ----------
  cmd(c) { return issue(this.G, Object.assign({ p: this.me }, c)); }
  unitIds(type) { return this.mine().filter((e) => e.kind === 'unit' && (!type || e.type === type)).map((e) => e.id); }
  smartAt(x, y, target, queue) { // right click, or a tap with staff selected
    const l = this.mine(); if (!l.length) return '';
    if (l[0].kind === 'building') { const bs = l.filter((b) => BUILDINGS[b.type].trains).map((b) => b.id); if (!bs.length) return ''; this.cmd({ type: 'rally', bs, x, y, target: target && target.kind === 'site' ? target.id : 0 }); return 'rally'; }
    return smart(this.G, this.me, this.unitIds(), x, y, target ? target.id : 0, queue);
  }
  // carry out the pending mode at a point. Returns what kind of mark to leave, '' if nothing happened
  run(x, y, target, queue) {
    const m = this.mode; if (!m) return ''; let r = '';
    if (m.t === 'amove') { const foe = target && (target.kind === 'unit' || target.kind === 'building') && target.owner !== this.me; if (foe) this.cmd({ type: 'attack', ids: this.unitIds(), target: target.id, queue }); else this.cmd({ type: 'amove', ids: this.unitIds(), x, y, queue, force: true }); r = 'amove'; }
    else if (m.t === 'patrol') { this.cmd({ type: 'patrol', ids: this.unitIds(), x, y, queue }); r = 'amove'; }
    else if (m.t === 'rally') { this.cmd({ type: 'rally', bs: this.mine().filter((e) => e.kind === 'building').map((e) => e.id), x, y, target: target && target.kind === 'site' ? target.id : 0 }); r = 'move'; }
    else if (m.t === 'cast') { const A = ABILITIES[m.a]; if (A.target === 'enemy' && !(target && target.kind === 'unit' && target.owner !== this.me && target.owner >= 0)) { this.app.deny('target'); return ''; } this.cmd({ type: 'ability', id: m.id, a: m.a, x, y, target: target ? target.id : 0 }); r = 'attack'; }
    else if (m.t === 'build') { const ws = this.builders(x, y, queue); if (!this.cmd({ type: 'build', ids: ws, b: m.b, x, y, queue })) return ''; r = 'repair'; }
    if (!queue) { this.mode = null; this.ver++; } return r;
  }
  // one builder is enough: the nearest of those selected (or of everybody, if the intern has since left us)
  builders(x, y, queue) { let ws = this.mine().filter((e) => e.kind === 'unit' && UNITS[e.type].worker); if (!ws.length) ws = this.G.units.filter((u) => u.owner === this.me && UNITS[u.type].worker); if (queue) return ws.slice(0, 1).map((u) => u.id); return ws.sort((a, b) => dist(a, { x, y }) - dist(b, { x, y })).slice(0, 1).map((u) => u.id); }
  // for thumbs: somewhere sensible near the middle of the screen to start from
  suggest(type, cx, cy) { for (let r = 0; r < 16; r += 0.8) for (let k = 0; k < (r ? 14 : 1); k++) { const a = k * 0.4488 + r, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (canPlace(this.G, type, x, y, this.me)) return snap(type, x, y); } return { x: cx, y: cy }; }

  // ---------- the command card ----------
  card() {
    const G = this.G, P = G.players[this.me], out = [], l = this.mine(); if (!l.length || !P.alive) return out;
    const add = (key, o) => { o.key = key; o.slot = slot(key); out.push(o); return o; }, poor = (d) => (P.blood < d.cost ? 'blood' : P.shares < (d.shares || 0) ? 'shares' : '');
    if (l[0].kind === 'unit') {
      const t = this.lead, d = UNITS[t]; if (!d) return out;
      if (d.worker) {
        [['pool', 'Q'], ['bank', 'W'], ['bullpen', 'E'], ['booth', 'R'], ['lab', 'Z'], ['corner', 'X'], ['hq', 'C']].forEach(([b, k]) => { const B = BUILDINGS[b]; add(k, { id: 'build:' + b, img: b, label: B.name, short: { hq: 'New HQ', pool: 'Pool', bank: 'Bank', booth: 'Booth', lab: 'Lab', corner: 'Corner' }[b] || B.name, cost: B.cost, shares: B.shares, lock: lockReason(G, this.me, 'building', b), poor: poor(B), on: this.mode && this.mode.t === 'build' && this.mode.b === b, tip: B.blurb }); });
        add('A', { id: 'amove', icon: 'attack', label: 'Attack', tip: 'Then pick a target. Interns bite back, briefly.', on: this.mode && this.mode.t === 'amove' });
        add('S', { id: 'stop', icon: 'stop', label: 'Stop', tip: 'Stop everything.' });
        add('D', { id: 'work', icon: 'drink', label: 'Back to work', short: 'Drink', tip: 'Go to the nearest bite and drink.' });
      } else {
        if (d.abilities) d.abilities.forEach((a, i) => { const A = ABILITIES[a], us = l.filter((u) => u.type === t), left = Math.min(...us.map((u) => (u.abil[a] || 0) - G.t)); add(['Q', 'W'][i], { id: 'cast:' + a, icon: a, label: A.name, cd: Math.max(0, left), cdk: Math.max(0, left / A.cd), tip: A.blurb, on: this.mode && this.mode.t === 'cast' && this.mode.a === a, hero: true }); });
        add('A', { id: 'amove', icon: 'attack', label: 'Attack', tip: 'Then pick a spot: they fly there and bite whoever is in the way.', on: this.mode && this.mode.t === 'amove' });
        add('S', { id: 'stop', icon: 'stop', label: 'Stop', tip: 'Stop everything.' });
        add('D', { id: 'hold', icon: 'hold', label: 'Hold', tip: 'Stand here. Bite what comes close, chase nothing.' });
        add('F', { id: 'patrol', icon: 'patrol', label: 'Patrol', tip: 'Go back and forth, biting whoever is in the way.', on: this.mode && this.mode.t === 'patrol' });
      }
      return out;
    }
    const b = l[0], B = BUILDINGS[b.type];
    if (!b.done) { add('V', { id: 'demolish', icon: 'cancel', label: 'Cancel', tip: 'Cancel construction and get most of it back.' }); return out; }
    if (B.trains) {
      const ks = ['Q', 'W', 'E', 'R']; B.trains.forEach((t, i) => { const d = UNITS[t], lock = lockReason(G, this.me, 'unit', t); if (t === 'ceo' && lock) return; add(ks[i], { id: 'train:' + t, img: t, label: d.name, short: { manager: 'Manager', hr: 'HR', headhunter: 'Headhunter', liquidator: 'Liquidator' }[t] || d.name, cost: d.cost, shares: d.shares, hc: d.hc, lock, poor: poor(d) || (P.used + d.hc > P.cap && P.cap < ECON.headcountMax ? 'headcount' : ''), tip: d.blurb, strong: d.strong, weak: d.weak, role: d.role }); });
      add('F', { id: 'rally', icon: 'rally', label: 'Rally', tip: 'New hires report here. Pick a bite and interns go straight to work.', on: this.mode && this.mode.t === 'rally' });
    }
    if (B.techs) {
      const show = b.type === 'hq' ? [[P.tier < 2 ? 'tier2' : 'tier3', 'E']] : [...LAB_LINES.map((L, i) => [L.find((x) => !P.techs.has(x)) || L[2], ['Q', 'W'][i]]), ['thinner', 'E'], ['numbing', 'R'], ['caffeine', 'A']];
      for (const [t, k] of show) { const d = TECHS[t], lock = lockReason(G, this.me, 'tech', t); if (t === 'tier3' && lock === 'Done') continue; add(k, { id: 'research:' + t, icon: d.line || t, label: d.name, short: { tier2: 'Series B', tier3: 'IPO', thinner: 'Thinner', numbing: 'Numbing', caffeine: 'Caffeine' }[t] || (d.line === 'probe' ? 'Proboscis ' : 'Armour ') + t.slice(-1), cost: d.cost, shares: d.shares, lock, poor: poor(d), tip: d.blurb }); }
    }
    if (b.type !== 'hq' || G.buildings.filter((x) => x.owner === this.me && x.type === 'hq').length > 1) add('V', { id: 'demolish', icon: 'demolish', label: this.confirm === b.id ? 'Sure?' : 'Sell off', short: this.confirm === b.id ? 'Sure?' : 'Sell', tip: `Demolish it and recover ${Math.round(ECON.demolishRefund * 100)}% of the cost. Press twice.`, on: this.confirm === b.id });
    return out;
  }
  press(id, opts) {
    const G = this.G, c = this.card().find((x) => x.id === id); if (!c) return; const [verb, arg] = id.split(':'), l = this.mine(), app = this.app; opts = opts || {};
    if (c.lock) { app.deny(c.lock); return; } if (c.poor === 'blood' || c.poor === 'shares') { app.deny(c.poor); return; } if (c.cd > 0) { app.deny('cooldown'); return; }
    if (verb !== 'demolish') this.confirm = null;
    const mode = (m) => { this.mode = this.mode && JSON.stringify(this.mode) === JSON.stringify(m) ? null : m; this.ver++; app.onMode(this.mode, opts); };
    switch (verb) {
      case 'build': mode({ t: 'build', b: arg }); break;
      case 'amove': case 'patrol': case 'rally': mode({ t: verb }); break;
      case 'stop': case 'hold': this.cmd({ type: verb, ids: this.unitIds() }); app.speak('order'); break;
      case 'work': for (const u of l) { const s = G.sites.reduce((a, q) => (dist(q, u) + q.claimed * 0.8 < dist(a, u) + a.claimed * 0.8 ? q : a)); this.cmd({ type: 'harvest', ids: [u.id], site: s.id }); } app.speak('order'); break;
      case 'cast': { const us = l.filter((u) => u.type === this.lead && (u.abil[arg] || 0) <= G.t), u = us[0]; if (!u) return; if (ABILITIES[arg].instant) this.cmd({ type: 'ability', id: u.id, a: arg }); else mode({ t: 'cast', a: arg, id: u.id }); break; }
      case 'train': case 'research': { const bs = l.filter((b) => b.done && b.kind === 'building').sort((a, b) => a.queue.length - b.queue.length), n = opts.many ? 5 : 1; for (let i = 0; i < n; i++) { bs.sort((a, b) => a.queue.length - b.queue.length); if (bs[0].queue.length >= 6) { app.deny('queue'); break; } if (!this.cmd({ type: verb, b: bs[0].id, id: arg })) break; } this.ver++; break; }
      case 'demolish': { const b = l[0]; if (!b.done || this.confirm === b.id) { this.cmd({ type: 'demolish', b: b.id }); this.confirm = null; } else this.confirm = b.id; this.ver++; break; }
      default:
    }
  }
  hotkey(k, opts) { const c = this.card().find((x) => x.key === k); if (c) this.press(c.id, opts); return !!c; }
}
