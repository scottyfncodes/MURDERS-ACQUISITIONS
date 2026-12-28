// The shell around the match: title, deals, the clock that drives the simulation, and what gets remembered afterwards.
import { UNITS, COMPANIES, DIFFICULTY, DEALS, TIPS } from './config.js';
import { MAPS, MAP_ORDER } from './maps.js';
import { createGame, step, smart, DT, dist, RANK_NAMES } from './sim.js';
import { createAI, stepAI } from './ai.js';
import { Control } from './control.js';
import { Input } from './input.js';
import { UI, RoomMap, clockOf } from './ui.js';
import { Tutorial } from './tutorial.js';
import { icon } from './icons.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id), KEY = 'murders-acquisitions.rts.v1', esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const BLD = ['hq1', 'hq2', 'hq3', 'pool', 'bank', 'bullpen', 'booth', 'lab', 'corner'], STAFF = Object.keys(UNITS).filter((u) => u !== 'ceo');

class App {
  constructor(View) {
    this.audio = audio; this.state = 'boot'; this.save = this.load(); this.opt = this.save.opt; audio.setMuted(this.opt.muted); audio.setVoices(this.opt.voices);
    this.view = new View($('game')); this.view.reduced = calm.matches || !this.opt.shake; this.control = new Control(this); this.input = new Input(this, $('game'), $('box')); this.ui = new UI(this); this.acc = 0; this.panT = 0; this.heat = 0; this.slow = 1; this.frames = []; this.screens();
    audio.hear((x, y) => { const v = this.view, d = Math.hypot(x - v.focus.x, y - v.focus.y); return this.state === 'title' ? 0 : Math.max(0, 1.1 - d / (v.zoom * 0.85)) * Math.min(1, 34 / v.zoom); });
    addEventListener('resize', () => this.resize()); if (window.visualViewport) visualViewport.addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'play') this.pause(); audio.hold(true); } else { audio.hold(false); this.last = 0; } });
    calm.addEventListener('change', () => { this.view.reduced = calm.matches || !this.opt.shake; }); this.muteLook(); this.attract(); this.last = 0; requestAnimationFrame((t) => this.frame(t));
  }
  // ---------- what is remembered ----------
  load() { const d = { v: 1, deals: {}, market: { map: 'starfish', rivals: ['aedes', ''], diff: 'associate' }, opt: { muted: false, voices: true, edge: true, shake: true, speed: 1 }, played: 0 }; try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) { Object.assign(d.opt, s.opt); Object.assign(d.market, s.market); if (!MAPS[d.market.map]) d.market.map = 'starfish'; if (!DIFFICULTY[d.market.diff]) d.market.diff = 'associate'; d.market.rivals = [0, 1].map((i) => (COMPANIES[d.market.rivals && d.market.rivals[i]] ? d.market.rivals[i] : i ? '' : 'aedes')); d.deals = s.deals || {}; d.played = s.played || 0; } } catch (e) { /* first night, or a browser that will not remember */ } return d; }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch (e) { /* private browsing: tonight still counts */ } }

  // ---------- matches ----------
  begin(cfg) {
    this.cfg = cfg; this.state = 'loading'; this.show(null); $('tipline').textContent = TIPS[(this.save.played + (cfg.deal ? 1 : 3)) % TIPS.length]; $('curtain').hidden = false; $('hud').hidden = true; document.body.classList.remove('is-title');
    // two frames so the curtain is on screen before the main thread gets busy building a bedroom
    requestAnimationFrame(() => setTimeout(() => {
      const G = createGame({ map: cfg.map, seed: cfg.seed || (Math.random() * 1e9) | 0, players: [{ company: 'ma' }, ...cfg.rivals.map(([c, d], i) => ({ company: c, ai: d, start: i + 1 }))], start: cfg.start }); this.G = G; this.ais = G.players.filter((p) => p.ai).map((p) => createAI(G, p.i));
      this.view.load(G, 0); this.setSizes(); this.view.yaw = Math.PI / 4; this.view.zoom = this.view.zoomTo = this.view.w < this.view.h ? 19 : 33; const list = []; for (const p of G.players) { const pre = p.i ? `foe:${p.i}:` : '', c = p.company.color; for (const u of STAFF) if (!p.i || u !== 'spider') list.push([pre + u, 'units', u, u === 'spider' ? '#c9c2d8' : c]); list.push([pre + 'ceo', 'units', p.company.id === 'ma' ? 'ceo-ma' : 'ceo-x', c]); for (const b of BLD) list.push([pre + b, 'blds', b, c]); } const shots = this.view.portraits(list); for (const p of G.players) shots[(p.i ? `foe:${p.i}:` : '') + 'hq'] = shots[(p.i ? `foe:${p.i}:` : '') + 'hq1'];
      this.control.reset(G, 0); $('hud').hidden = false; this.ui.start(G, 0, shots); this.tut = cfg.tutorial ? new Tutorial(this) : null; this.panT = 0; this.zoom0 = this.view.zoomTo; this.acc = 0; this.heat = 0; this.slow = 1; this.told = {}; this.place = null; this.hoverE = null; audio.music('match');
      this.view.draw(0.016, 1, {}); this.state = 'play'; this.last = 0; $('curtain').classList.add('bye'); setTimeout(() => { $('curtain').hidden = true; $('curtain').classList.remove('bye'); }, 420); audio.say('pa-start', { vol: 0.8 }); const r = G.players[1].company; if (r.lines) this.ui.memo({ who: r.ceo, text: r.lines.start, color: r.color, img: shots['foe:1:ceo'], voice: `${r.id}-start` }); this.resize();
    }, 30));
  }
  // the title is a real match between two other companies, watched from the ceiling
  attract() {
    const G = createGame({ map: 'starfish', seed: (Math.random() * 1e9) | 0, players: [{ company: 'ma', ai: 'partner' }, { company: 'aedes', ai: 'partner' }] }); this.G = G; this.ais = G.players.map((p) => createAI(G, p.i)); this.view.load(G, -1); this.setSizes(); this.control.reset(G, -1); this.acc = 0; this.state = 'title'; this.titleT = 0; this.titleCam(true);
  }
  titleCam(now) { const v = this.view, m = this.G.map, tall = v.w < v.h; v.yaw = Math.PI / 4 + (calm.matches ? 0 : Math.sin(this.titleT * 0.05) * 0.16); v.zoom = v.zoomTo = tall ? 74 : 62; const off = tall ? [0, 0] : [-13, 13]; v.look(m.W / 2 + off[0], m.H / 2 - (tall ? 3 : 0) + off[1] * 0.75, now); }
  setSizes() { this.view.size(); }
  resize() { this.view.size(); this.ui.miniSize(); if (this.state === 'title') this.titleCam(true); }
  toTitle() { this.show('title'); $('hud').hidden = true; document.body.classList.add('is-title'); document.body.classList.remove('has-sel'); audio.music('title'); $('stamp').hidden = true; this.tut = null; this.attract(); }

  // ---------- the frame ----------
  frame(now) {
    requestAnimationFrame((t) => this.frame(t)); const raw = this.last ? (now - this.last) / 1000 : 0.016; this.last = now; const dt = Math.min(0.1, raw), G = this.G; if (!G || this.state === 'boot' || this.state === 'loading') return;
    if (this.state !== 'pause' && this.state !== 'results') {
      this.acc += dt * (this.state === 'play' ? this.opt.speed : 1); let n = 0;
      while (this.acc >= DT && n++ < 6) { this.acc -= DT; for (const A of this.ais) stepAI(G, A); step(G); if (G.events.length) { const ev = G.events.splice(0); for (const e of ev) this.onEvent(e); } } if (this.acc > DT) this.acc = 0;
    }
    if (this.state === 'title') { this.titleT += dt; this.titleCam(); if (G.over) this.attract(); } else this.playFrame(dt);
    const C = this.control, m = C.mode, w = m && this.input.mouse && !this.input.touch ? this.view.ground(this.input.mouse.x, this.input.mouse.y) : null;
    this.view.draw(this.state === 'pause' ? 0 : dt, Math.min(1, this.acc / DT), { selection: C.ids, hover: this.hoverE ? this.hoverE.id : 0, placing: m && m.t === 'build' ? Object.assign({ type: m.b }, this.input.touch ? this.place : w) : null, casting: m && m.t === 'cast' ? Object.assign({ id: m.id, a: m.a }, w) : null, reveal: this.state === 'title' || this.state === 'ending' || this.state === 'results' });
    if (this.state !== 'title') this.ui.frame(dt); this.pace(raw);
  }
  playFrame(dt) {
    this.input.frame(dt); this.heat = Math.max(0, this.heat - dt * 0.16); audio.heat(this.heat); const G = this.G, ms = this.input.mouse;
    if (this.state === 'play') {
      this.hovT = (this.hovT || 0) - dt; if (this.hovT <= 0) { this.hovT = 0.05; const e = ms && ms.over && !this.input.touch ? this.view.pick(ms.x, ms.y, 14) : null; this.hoverE = e; const foe = e && (e.kind === 'unit' || e.kind === 'building') && e.owner !== 0, u = this.control.kind === 'units'; $('game').dataset.cur = this.control.mode ? (this.control.mode.t === 'build' ? 'build' : this.control.mode.t === 'rally' ? 'go' : 'attack') : foe && u ? 'attack' : e ? 'pick' : ''; }
      if (this.tut) { this.tut.frame(dt); const t = this.tut.text(); $('coach').hidden = !t; if (this._coach !== t) { this._coach = t; $('coach-t').textContent = t; $('coach-n').textContent = `${this.tut.i + 1}/8`; } } else $('coach').hidden = true;
      this.point(this.tut ? this.tut.at() : null);
      if (!this.told.alarm && G.night - G.t < 120) { this.told.alarm = true; audio.say('pa-alarm'); this.ui.alert('Two minutes to the alarm. The bigger company wins', undefined, undefined, 'var(--primary)'); }
    } else this.point(null);
    if (this.state === 'ending' && (this.endT -= dt) <= 0) this.results();
  }
  point(t) {
    const old = this._hint, e = typeof t === 'string' ? document.querySelector(t) : null; if (old && old !== e) old.classList.remove('hint'); if (e) e.classList.add('hint'); this._hint = e; const p = $('ptr'); if (!t || typeof t === 'string') { p.hidden = true; return; }
    const v = this.view, s = v.project(t.x, v.ter.heightAt(t.x, t.y) + (t.kind === 'building' ? 4.4 : 2), t.y), top = 110, bot = v.h - ($('dock').offsetHeight || 0) - 10, x = Math.max(34, Math.min(v.w - 34, s.x)), y = Math.max(top, Math.min(bot, s.y)), off = Math.hypot(x - s.x, y - s.y) > 4; p.hidden = false; p.style.transform = `translate(${x}px, ${y}px) rotate(${off ? Math.atan2(s.y - y, s.x - x) - Math.PI / 2 : 0}rad)`;
  }
  // if frames are slow for a while, drop a step of quality and stay there
  pace(raw) { if (raw <= 0 || raw > 0.5 || document.hidden) return; const f = this.frames; f.push(raw); if (f.length < 90) return; f.sort((a, b) => a - b); const mid = f[45]; f.length = 0; if (mid > 0.026 && this.view.quality > 0) { this.slowN = (this.slowN || 0) + 1; if (this.slowN >= 2) { this.slowN = 0; this.view.setQuality(this.view.quality - 1); } } else this.slowN = 0; }

  onEvent(e) {
    if (this.state === 'title') { this.view.onEvent(e); return; } this.view.onEvent(e); audio.onEvent(e, 0, this.G); this.ui.onEvent(e); if ((e.type === 'attacked' && (e.p === 0 || e.by === 0))) this.heat = Math.min(1.6, this.heat + 0.05);
    if (e.type === 'over') this.over(e);
  }
  over(e) {
    if (this.state !== 'play') return; const won = e.winner === 0; this.state = 'ending'; this.endT = calm.matches ? 1.8 : 3.6; this.control.set([]); document.body.classList.remove('has-sel'); $('coach').hidden = true; this.ui.quiet(); audio.music(''); audio.say(won ? 'pa-win' : 'pa-lose'); audio.play('stamp', 1); $('stamp').hidden = false; $('stamp').classList.toggle('lost', !won); $('stamp-h').textContent = won ? { murder: 'MURDER', acquisition: 'ACQUISITION', alarm: 'MARKET LEADER' }[e.how] : { murder: 'DISSOLVED', acquisition: 'ACQUIRED', alarm: 'OUTPERFORMED' }[e.how];
    const at = e.how === 'murder' ? this.G.players[won ? 1 : 0].start : null; if (at) this.view.look(at.x, at.y);
  }

  // ---------- hands ----------
  gesture() { audio.start(); if (this.state === 'title' && audio.state.want !== 'title') audio.music('title'); }
  panned() { this.panT += 0.02; }
  deny(w) { this.ui.toast(this.ui.why(w), true); audio.play('deny', 1, 0.15); if (['blood', 'shares'].includes(w) && Math.random() < 0.4) audio.say('pa-' + w, { soft: true, vol: 0.75 }); }
  toast(s) { this.ui.toast(s); }
  speak(kind) { const C = this.control; if (C.kind !== 'units') return; const now = performance.now(); if (now - (this.barkT || 0) < (kind === 'order' ? 1500 : 700)) return; if (kind === 'order' && Math.random() < 0.35) return; this.barkT = now; const l = C.mine().filter((u) => u.type === C.lead); if (!l.length) return; this.ui.bubble(l[(Math.random() * l.length) | 0], audio.bark(C.lead, kind)); }
  select(es, add) { es = es.filter(Boolean); this.control.set(es, add); this.ui.paint(); if (!es.length) return; audio.play('click', 0.7); if (this.control.kind === 'units') this.speak('select'); }
  onScreen(u) { const s = this.view.screenOf(u); return s.x > 0 && s.y > 0 && s.x < this.view.w && s.y < this.view.h; }
  click(x, y, o) { const e = this.view.pick(x, y, 14); if (e && o.all && e.kind === 'unit' && e.owner === 0) { this.select(this.control.sameType(e, (u) => this.onScreen(u)), o.add); return; } if (!e && o.add) return; this.select(e ? [e] : [], o.add); }
  boxSelect(x0, y0, x1, y1, add) {
    const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1); let l = this.G.units.filter((u) => { if (u.owner !== 0) return false; const s = this.view.screenOf(u); return s.x >= a && s.x <= b && s.y >= c && s.y <= d; });
    // a box over a busy bite means the fighters, not the interns behind them
    if (l.some((u) => !UNITS[u.type].worker)) l = l.filter((u) => !UNITS[u.type].worker); if (this.control.mode && this.control.mode.t === 'box') this.control.mode = null;
    if (l.length) { this.select(l, add); return; } const bs = this.G.buildings.filter((q) => { if (q.owner !== 0) return false; const s = this.view.project(q.x, 1, q.y); return s.x >= a && s.x <= b && s.y >= c && s.y <= d; }); if (bs.length) this.select(bs.filter((q) => q.type === bs[0].type)); else if (!add) this.select([]);
  }
  // what an order lands on: a crowd of our own interns is not a target, the bite under them is
  target(x, y, slop) { const e = this.view.pick(x, y, slop), g = this.view.ground(x, y); if (e && e.kind === 'unit' && e.owner === 0) { if (this.control.lead === 'hr' && this.control.types().length === 1) return [e, g]; const s = this.G.sites.find((q) => dist(q, g) < 2.8) || null; return [s, g]; } return [e, g]; }
  orderAt(x, y, queue) { const [t, g] = this.target(x, y, 14); this.order(t, t && t.kind === 'asset' ? { x: t.x, y: t.y } : g, queue); }
  orderWorld(x, y, queue) { const t = this.G.sites.find((q) => dist(q, { x, y }) < 3) || null; this.order(t, { x, y }, queue); }
  order(t, g, queue) { const k = this.control.smartAt(g.x, g.y, t, queue); if (!k) return; const p = t && t.kind !== 'asset' ? t : g; this.view.orderMark(p.x, p.y, k); audio.play(k === 'attack' ? 'strike' : 'order', 1); this.speak('order'); this.ui.paint(); }
  runMode(x, y, queue) { const m = this.control.mode.t, [t, g] = m === 'cast' ? [this.view.pick(x, y, 20), this.view.ground(x, y)] : this.target(x, y, 14), k = this.control.run(g.x, g.y, t, queue); if (k) { if (m !== 'build') this.view.orderMark(g.x, g.y, k); audio.play(k === 'amove' || k === 'attack' ? 'strike' : 'order', 1); this.speak('order'); } this.ui.paint(); }
  tap(x, y, dbl) {
    const C = this.control, m = C.mode; if (m && m.t === 'build') { const g = this.view.ground(x, y); this.place = { x: g.x, y: g.y }; audio.play('click', 0.6); return; } if (m && m.t !== 'box') { this.runMode(x, y, false); return; } if (m) { C.mode = null; }
    const e = this.view.pick(x, y, 24), mine = e && e.owner === 0; if (dbl && mine && e.kind === 'unit') { this.select(C.sameType(e, (u) => this.onScreen(u))); return; }
    if (C.kind !== 'units') { this.select(e ? [e] : []); return; }
    const workers = C.types().some(([t]) => t === 'intern'), [t, g] = this.target(x, y, 24);
    if (mine && e.kind === 'building') { if (workers && (!e.done || e.hp < e.maxhp - 1)) this.order(e, g); else this.select([e]); return; }
    if (mine && e.kind === 'unit' && !(workers && t && t.kind === 'site')) { this.select([e]); return; }
    // fighters sent by thumb fight on the way; a double tap means run
    const fight = C.types().some(([k]) => !UNITS[k].worker); if (fight && !dbl && (!t || t.kind === 'asset' || t.kind === 'site')) { const p = t || g; C.cmd({ type: 'amove', ids: C.unitIds().filter((id) => !UNITS[this.G.byId.get(id).type].worker), x: p.x, y: p.y }); const ws = C.unitIds('intern'); if (ws.length) smart(this.G, 0, ws, p.x, p.y, t ? t.id : 0); this.view.orderMark(p.x, p.y, 'move'); audio.play('order', 1); this.speak('order'); return; }
    this.order(t, t && t.kind === 'asset' ? t : g);
  }
  onMode(m) { this.place = null; if (m && m.t === 'build' && this.input.touch) { const v = this.view, c = v.ground(v.w / 2, v.h * 0.5), home = this.G.buildings.filter((b) => b.owner === 0).sort((a, b) => dist(a, c) - dist(b, c))[0], at = home && dist(home, c) < 13 ? { x: home.x + (c.x - home.x) * 0.5, y: home.y + (c.y - home.y) * 0.5 } : c; this.place = this.control.suggest(m.b, at.x, at.y); v.look(this.place.x, this.place.y); } this.ui.paint(); }
  confirmPlace() { const m = this.control.mode; if (!m || !this.place) return; const k = this.control.run(this.place.x, this.place.y, null, false); if (k) { this.speak('order'); this.place = null; } this.ui.paint(); }
  boxMode() { const C = this.control; C.mode = C.mode && C.mode.t === 'box' ? null : { t: 'box' }; C.ver++; this.ui.paint(); }
  nextIdle() { const l = this.control.idle(); if (!l.length) { this.toast('Nobody is idle. Remarkable'); return; } const u = l[this.control.idleI++ % l.length]; this.select([u]); this.view.look(u.x, u.y); }
  selectArmy() { const l = this.control.army(); if (!l.length) { this.toast('No fighters yet. Build a Bullpen'); return; } const same = l.length === this.control.ids.size && l.every((u) => this.control.ids.has(u.id)); this.select(l); if (same) this.lookAtAll(l); }
  lookAtAll(l) { let x = 0, y = 0; for (const u of l) { x += u.x / l.length; y += u.y / l.length; } this.view.look(x, y); }
  goHome() { const b = this.G.buildings.find((q) => q.owner === 0 && q.type === 'hq') || this.G.buildings.find((q) => q.owner === 0); if (b) { this.select([b]); this.view.look(b.x, b.y); } }
  scatter() { if (this.control.cmd({ type: 'scatter' })) return true; return false; }
  space() { if (this.scatter()) return; const a = this.ui.lastAlert; if (a) this.view.look(a.x, a.y); }
  // ---------- screens ----------
  show(id) { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; if (id) { const s = $(id); s.scrollTop = 0; const f = s.querySelector('[data-first]'); if (f && !this.input.touch) f.focus({ preventScroll: true }); } this.screen = id; }
  screens() {
    const on = (id, fn) => { $(id).onclick = () => { this.gesture(); audio.play('click', 1); fn(); }; };
    on('go-deals', () => { this.deals(); this.show('deals'); }); on('go-market', () => { this.market(); this.show('market'); }); on('go-how', () => { this.from = 'title'; this.show('how'); }); on('p-how', () => { this.from = 'pause'; this.show('how'); });
    for (const b of document.querySelectorAll('[data-back]')) b.onclick = () => { audio.play('page', 1); this.back(); };
    on('resume', () => this.resume()); on('p-restart', () => { this.begin(this.cfg); }); on('p-quit', () => this.toTitle()); on('open', () => { const m = this.save.market; this.store(); this.begin({ map: m.map, rivals: m.rivals.filter((r, i) => r && (i === 0 || m.map === 'kingsize')).map((r) => [r, m.diff]) }); });
    on('r-again', () => this.begin(this.cfg)); on('r-next', () => { const d = DEALS[DEALS.findIndex((q) => q.id === this.cfg.deal) + 1]; if (d) this.brief(d); }); on('r-title', () => this.toTitle()); on('sign', () => { const d = this.deal; this.begin({ deal: d.id, map: d.map, rivals: d.rivals, tutorial: d.tutorial, start: d.start }); });
    $('deal-list').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; this.gesture(); if (b.dataset.lock) { audio.play('deny', 1); return; } audio.play('page', 1); this.brief(DEALS[+b.dataset.i]); };
    $('market').addEventListener('click', (e) => { const b = e.target.closest('[data-set]'); if (!b) return; audio.play('click', 1); const [k, v] = b.dataset.set.split(':'), m = this.save.market; if (k === 'map') m.map = v; else if (k === 'diff') m.diff = v; else { const i = +k.slice(1); m.rivals[i] = v; if (v && m.rivals[1 - i] === v) m.rivals[1 - i] = i ? Object.keys(COMPANIES).find((c) => c !== 'ma' && c !== v) : ''; } this.store(); this.market(); const f = document.querySelector(`[data-set="${b.dataset.set}"]`); if (f) f.focus(); });
    const T = { muted: ['Sound', true], voices: ['Voices'], shake: ['Camera shake'], edge: ['Pan at screen edges'] }; const draw = () => { $('opts').innerHTML = Object.entries(T).map(([k, [n, inv]]) => `<button type="button" role="switch" aria-checked="${inv ? !this.opt[k] : !!this.opt[k]}" data-o="${k}"${k === 'edge' && this.input.touch ? ' hidden' : ''}>${n}<i></i></button>`).join('') + `<div class="seg" role="group" aria-label="Game speed">${[[0.75, 'Relaxed'], [1, 'Normal'], [1.4, 'Brisk']].map(([v, n]) => `<button type="button" data-speed="${v}" aria-pressed="${this.opt.speed === v}">${n}</button>`).join('')}</div>`; }; this.drawOpts = draw;
    $('opts').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.o; if (k) { this.opt[k] = !this.opt[k]; if (k === 'muted') { audio.setMuted(this.opt.muted); this.muteLook(); } if (k === 'voices') audio.setVoices(this.opt.voices); if (k === 'shake') this.view.reduced = calm.matches || !this.opt.shake; } else this.opt.speed = +b.dataset.speed; this.store(); draw(); const f = $('opts').querySelector(k ? `[data-o="${k}"]` : `[data-speed="${b.dataset.speed}"]`); if (f) f.focus(); audio.play('click', 1); };
  }
  back() { const s = this.screen; if (s === 'brief') { this.deals(); if (document.body.classList.contains('is-title')) this.show('deals'); else { this.toTitle(); this.deals(); this.show('deals'); } } else if (s === 'how' && this.from === 'pause') this.show('pause'); else if (s === 'pause') this.resume(); else if (s === 'results') this.toTitle(); else if (s !== 'title') this.show('title'); }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.drawOpts(); $('pause-s').textContent = `${clockOf(this.G.t, this.G.night)}. He is still asleep.`; this.show('pause'); }
  resume() { this.state = 'play'; this.last = 0; this.show(null); }
  toggleMute() { this.opt.muted = !this.opt.muted; audio.setMuted(this.opt.muted); this.store(); this.muteLook(); }
  muteLook() { const b = $('b-mute'); b.innerHTML = icon(this.opt.muted ? 'mute' : 'sound'); b.setAttribute('aria-label', this.opt.muted ? 'Turn sound on' : 'Mute'); }

  isOpen(i) { return i === 0 || !!this.save.deals[DEALS[i - 1].id]; }
  deals() { $('deal-list').innerHTML = DEALS.map((d, i) => { const w = this.save.deals[d.id], lock = !this.isOpen(i), r = d.rivals.map(([c]) => COMPANIES[c]); return `<li><button type="button" data-i="${i}"${lock ? ' data-lock="1" aria-disabled="true"' : ''} class="${w ? 'won' : lock ? 'lock' : 'next'}"><b class="no">${lock ? icon('lock') : i + 1}</b><span class="t"><strong>${d.name}</strong><em>${lock ? 'Close the previous deal first' : `${r.map((c) => `<u><i style="background:${c.color}"></i>${c.name}</u>`).join('')}<u>${MAPS[d.map].name}</u>`}</em></span><span class="how"><i class="${w && w.murder ? 'on' : ''}" title="Won by murder">${icon('skull')}</i><i class="${w && w.acquisition ? 'on' : ''}" title="Won by acquisition">${icon('deal')}</i></span></button></li>`; }).join(''); }
  brief(d) { this.deal = d; const m = MAPS[d.map]; $('br-h').textContent = d.name; $('br-e').textContent = `Deal ${DEALS.indexOf(d) + 1} of ${DEALS.length}`; $('br-t').textContent = d.line; $('br-r').innerHTML = d.rivals.map(([c, k]) => { const C = COMPANIES[c]; return `<li><i style="background:${C.color}"></i><div><b>${C.name}</b><span>${esc(C.ceo)}, ${C.title}. ${C.blurb}</span></div><em>${DIFFICULTY[k].name}</em></li>`; }).join(''); $('br-m').textContent = `${m.name}. ${m.blurb}`; this.show('brief'); this.thumb($('br-map'), m); }
  thumb(c, m) { const px = c.clientWidth || 150, r = new RoomMap(c); r.setup(m, px); r.x.clearRect(0, 0, c.width, c.height); r.image(r.base); const s = px / 110; for (const q of m.sites) r.mark(q.x, q.y, s * 2, '#ff5d6e'); for (const a of m.assets) { r.mark(a.x, a.y, s * 3, '#0b0f22', true); r.mark(a.x, a.y, s * 2.2, '#eef0fa', true); } m.starts.forEach((p, i) => r.mark(p.x, p.y, s * 4, i ? '#46cdf5' : '#ffc244', true)); }
  market() {
    const m = this.save.market, seg = (k, v, on, html, cls) => `<button type="button" data-set="${k}:${v}" aria-pressed="${on}" class="${cls || ''}">${html}</button>`; $('mk-map').innerHTML = MAP_ORDER.map((k) => seg('map', k, m.map === k, `<canvas data-m="${k}"></canvas><span><b>${MAPS[k].name}</b><em>${MAPS[k].size}</em></span>`, 'room')).join('');
    const co = Object.values(COMPANIES).filter((c) => c.id !== 'ma'); const row = (i) => (i ? seg('r1', '', !m.rivals[1], '<b>Nobody</b><em>One rival is plenty</em>') : '') + co.map((c) => seg('r' + i, c.id, m.rivals[i] === c.id, `<b><i style="background:${c.color}"></i>${c.short}</b><em>${c.blurb}</em>`)).join(''); $('mk-r0').innerHTML = row(0); $('mk-r1').innerHTML = row(1); $('mk-second').hidden = m.map !== 'kingsize'; $('mk-diff').innerHTML = Object.entries(DIFFICULTY).map(([k, d]) => seg('diff', k, m.diff === k, `<b>${d.name}</b><em>${d.blurb}</em>`)).join('');
    requestAnimationFrame(() => { for (const c of $('mk-map').querySelectorAll('canvas')) this.thumb(c, MAPS[c.dataset.m]); });
  }

  // ---------- the morning after ----------
  results() {
    const G = this.G, o = G.over, won = o.winner === 0, P = G.players, foe = P[won ? 1 : o.winner] || P[1], me = P[0]; this.state = 'results'; $('stamp').hidden = true; $('hud').hidden = true; this.save.played++; let first = false;
    if (won && this.cfg.deal) { const d = this.save.deals[this.cfg.deal] || (this.save.deals[this.cfg.deal] = {}); first = !Object.keys(d).length; d[o.how === 'alarm' ? 'alarm' : o.how] = true; d.best = Math.min(d.best || 1e9, Math.round(o.t)); } this.store();
    $('r-e').textContent = `${clockOf(o.t, G.night)} · ${G.map.name}`; $('r-h').textContent = won ? { murder: 'They are no more', acquisition: 'We own everything', alarm: 'Biggest company standing' }[o.how] : { murder: 'We have been dissolved', acquisition: 'We have been acquired', alarm: 'Second place' }[o.how];
    $('r-t').textContent = won ? { murder: `${P.slice(1).map((p) => p.company.name).join(' and ')} ceased trading. No one is asking how.`, acquisition: 'The other side signed. They would like it known that they were asleep at the time.', alarm: 'He woke up. We were worth more. That is all a market is.' }[o.how] : { murder: `${foe.company.name} did to us what we do to other people.`, acquisition: `${foe.company.name} held the room long enough to make it official. You keep the mug.`, alarm: `He woke up, and ${foe.company.name} was worth more. Bite harder.` }[o.how];
    const s = (i, k) => P[i].stats[k]; $('r-stats').innerHTML = `<thead><tr><td></td>${P.map((p) => `<th scope="col"><i style="background:${p.company.color}"></i>${p.company.short}</th>`).join('')}</tr></thead><tbody>${[['Blood banked', 'banked'], ['Hired', 'hired'], ['Dissolved', 'kills'], ['Lost', 'lost'], ['Buildings razed', 'razed']].map(([n, k]) => `<tr><th scope="row">${n}</th>${P.map((p, i) => `<td>${Math.round(s(i, k)).toLocaleString('en-US')}</td>`).join('')}</tr>`).join('')}</tbody>`;
    const M = G.memorial.slice(), n = M.length; M.sort((a, b) => b.rank - a.rank || (a.type === 'ceo' ? -1 : 0)); const why = (m) => (m.cause === 'hand' ? 'the hand' : m.cause === 'spider' ? 'the spider' : UNITS[m.cause] ? `a ${UNITS[m.cause].name}` : m.cause === 'booth' ? 'a Security Booth' : m.cause === 'hq' ? 'reception' : 'causes unknown'); $('r-mem').hidden = !n; $('r-mem-h').textContent = `In memoriam: ${n}`; $('r-mem-l').innerHTML = M.slice(0, 8).map((m) => `<li><b>${esc(m.name)}</b><span>${m.rank ? RANK_NAMES[m.rank] + ' ' : ''}${UNITS[m.type].name} · ${why(m)}</span></li>`).join('') + (n > 8 ? `<li class="more">and ${n - 8} more, by email</li>` : '');
    const i = DEALS.findIndex((d) => d.id === this.cfg.deal), next = won && i >= 0 && DEALS[i + 1]; $('r-next').hidden = !next; if (next) $('r-next').textContent = `NEXT: ${next.name.toUpperCase()}`; $('r-again').className = next ? 'btn-sec' : 'btn-go'; $('r-again').textContent = won ? 'Play it again' : 'TRY AGAIN'; $('r-done').hidden = !(first && i === DEALS.length - 1); this.show('results'); this.chart();
  }
  // each company's valuation through the night, labelled at the line
  chart() {
    const G = this.G, c = $('r-chart'), d = Math.min(3, devicePixelRatio || 1), W = c.clientWidth || 320, H = 132, P = G.players, L = Math.max(2, ...P.map((p) => p.history.length + 1)), series = P.map((p) => [2000, ...p.history.map((v, i) => (i && !v ? 0 : v)), Math.round(p.valuation)].slice(0, L + 1)); series.forEach((q) => { q[0] = series[0][1] || q[1] || 1000; }); c.width = W * d; c.height = H * d; const x = c.getContext('2d'); x.scale(d, d); const top = Math.max(1000, ...series.flat()) * 1.08, l = 34, r = W - 62, t = 8, b = H - 20, X = (i, n) => l + ((r - l) * i) / Math.max(1, n - 1), Y = (v) => b - ((b - t) * v) / top;
    x.font = '400 11px Archivo, sans-serif'; x.fillStyle = '#aab3da'; x.strokeStyle = 'rgba(170,179,218,.18)'; x.lineWidth = 1; x.textBaseline = 'middle'; const st = [500, 1000, 2000, 2500, 5000, 10000, 20000].find((q) => top / q <= 4) || 40000; for (let v = 0; v <= top; v += st) { x.beginPath(); x.moveTo(l, Y(v)); x.lineTo(r, Y(v)); x.stroke(); x.textAlign = 'right'; x.fillText(v >= 1000 ? `${v / 1000}k` : v, l - 6, Y(v)); } x.textAlign = 'left'; x.fillText('11:42 PM', l, H - 6); x.textAlign = 'right'; x.fillText(clockOf(G.t, G.night), r, H - 6);
    const ends = series.map((q, i) => ({ i, y: Y(q[q.length - 1]) })).sort((p, q) => p.y - q.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14); x.lineJoin = 'round'; x.lineWidth = 2; series.forEach((q, i) => { x.strokeStyle = P[i].company.color; x.beginPath(); q.forEach((v, k) => (k ? x.lineTo(X(k, q.length), Y(v)) : x.moveTo(X(k, q.length), Y(v)))); x.stroke(); }); x.textAlign = 'left'; x.font = '700 11px Archivo, sans-serif'; x.fillStyle = '#eef0fa'; for (const e of ends) x.fillText(P[e.i].company.short, r + 7, Math.min(b, e.y)); c.setAttribute('aria-label', `Company valuation over the night: ${P.map((p, i) => `${p.company.short} ended at ${series[i][series[i].length - 1]}`).join(', ')}`);
  }
}

(async () => {
  const fail = (m) => { $('boot').hidden = true; $('error').hidden = false; $('error-t').textContent = m; };
  try {
    const c = document.createElement('canvas'); if (!(c.getContext('webgl2'))) { fail('This browser cannot draw the bedroom (it needs WebGL 2). The original Night Shift still works.'); return; }
    const [{ View }] = await Promise.all([import('./view.js'), document.fonts ? Promise.race([Promise.all([document.fonts.load('56px "Alfa Slab One"'), document.fonts.load('700 14px Archivo')]), new Promise((r) => setTimeout(r, 2500))]) : 0]); window.__game = new App(View); $('boot').classList.add('bye'); setTimeout(() => { $('boot').hidden = true; }, 500);
  } catch (e) { console.error(e); fail('Something went wrong setting up the bedroom. Try reloading.'); }
})();
