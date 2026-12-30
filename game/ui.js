// The head-up display: what you have, what you have selected, what you can do about it, and what is about to go wrong.
import { UNITS, BUILDINGS, TECHS, CLASS, ECON, ITCH } from './config.js';
import { RANK_NAMES, dist } from './sim.js';
import { platformZ, bodyZ, blanketZ, terrain } from './maps.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
export const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
// a 25 minute match is one night: 11:42 PM to 6:30 AM
export const clockOf = (t, night) => { const m = (23 * 60 + 42 + Math.floor((Math.min(t, night) / night) * 408)) % 1440, h = (m / 60) | 0; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const num = (n) => Math.floor(n).toLocaleString('en-US');
const WHY = { blood: 'Not enough blood', shares: 'Not enough shares. Hold more of the room’s assets', headcount: 'No headcount left. Build a Breeding Pool', place: 'That does not fit there', cooldown: 'Not ready yet', healthy: 'Below 55% health first. They are still happy there', queue: 'That queue is full', target: 'Pick an enemy employee' };

// ---------- a room seen from the ceiling: the minimap and the room cards share it ----------
export function paintRoom(map, k) {
  const c = document.createElement('canvas'), W = map.W, H = map.H; c.width = W * k; c.height = H * k; const x = c.getContext('2d'), im = x.createImageData(c.width, c.height), ter = terrain(map), tv = map.mood === 'tv';
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const px = (i + 0.5) / k, py = (j + 0.5) / k, b = bodyZ(map, px, py), q = blanketZ(map, px, py), p = platformZ(map, px, py), solid = ter.solid[(py | 0) * W + (px | 0)]; let r = tv ? [58, 50, 92] : [44, 56, 104];
    for (const g of map.rugs || []) if (g.kind === 'round' ? Math.hypot(px - g.x, py - g.y) < g.w / 2 : Math.abs(px - g.x) < g.w / 2 && Math.abs(py - g.y) < g.d / 2) r = [parseInt(g.color.slice(1, 3), 16), parseInt(g.color.slice(3, 5), 16), parseInt(g.color.slice(5, 7), 16)];
    if (p > 0.8) r = map.platforms[0].kind === 'couch' ? [138, 80, 104] : [160, 168, 208]; if (q > 0) r = [72, 108, 188]; if (b > 0 && b > q) r = [226, 164, 138]; else if (solid && b <= 0) r = r.map((v) => v * 0.45);
    const o = (j * c.width + i) * 4; im.data[o] = r[0]; im.data[o + 1] = r[1]; im.data[o + 2] = r[2]; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); return c;
}
// the camera looks across the room at 45 degrees, so the map is turned to match: up on the map is up on the screen
export class RoomMap {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); }
  setup(map, px) { const d = Math.min(3, devicePixelRatio || 1); this.map = map; this.px = px; this.c.width = this.c.height = px * d; this.d = d; this.k = (px * Math.SQRT2) / (map.W + map.H); const H = map.H, k = this.k / Math.SQRT2, pt = (x, y) => `${((x - y + H) * k * 100) / px}% ${((x + y) * k * 100) / px}%`; this.c.style.clipPath = `polygon(${pt(0, 0)}, ${pt(map.W, 0)}, ${pt(map.W, H)}, ${pt(0, H)})`; this.base = paintRoom(map, 3); }
  to(x, y) { const k = this.k / Math.SQRT2; return [(x - y + this.map.H) * k, (x + y) * k]; }
  from(sx, sy) { const k = this.k / Math.SQRT2, a = sx / k - this.map.H, b = sy / k; return { x: Math.max(0, Math.min(this.map.W, (a + b) / 2)), y: Math.max(0, Math.min(this.map.H, (b - a) / 2)) }; }
  image(img, a) { const k = this.k / Math.SQRT2, d = this.d, s = this.map.W / img.width; this.x.setTransform(k * d, k * d, -k * d, k * d, this.map.H * k * d, 0); this.x.globalAlpha = a === undefined ? 1 : a; this.x.imageSmoothingEnabled = true; this.x.drawImage(img, 0, 0, img.width * s, img.height * s); this.x.globalAlpha = 1; this.x.setTransform(d, 0, 0, d, 0, 0); }
  mark(x, y, r, c, sq) { const [a, b] = this.to(x, y), g = this.x; g.fillStyle = c; g.beginPath(); if (sq) { g.moveTo(a, b - r); g.lineTo(a + r, b); g.lineTo(a, b + r); g.lineTo(a - r, b); } else g.arc(a, b, r, 0, 6.3); g.fill(); }
}

export class UI {
  constructor(app) {
    this.app = app; this.mini = new RoomMap($('mini')); this.fogC = document.createElement('canvas'); this.pings = []; this.memos = []; this.memoT = 0; this.alerts = []; this.shots = {}; this.t = 0; this.tick = 0; this.bubbles = []; this.toastT = 0; this.last = {}; this.warnT = 0;
    for (const e of document.querySelectorAll('[data-icon]')) e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon));
    $('card').addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) { app.gesture(); app.audio.play('click', 1); app.control.press(b.dataset.id, { many: e.shiftKey, touch: app.input.touch }); this.paint(true); } });
    $('card').addEventListener('pointerover', (e) => { const b = e.target.closest('button[data-id]'); if (b && e.pointerType === 'mouse') this.tip(b); }); $('card').addEventListener('pointerleave', () => this.tip(null));
    // the panel redraws as numbers tick, so it answers on press; a click with no pointer is a keyboard
    for (const k of ['pointerdown', 'click']) $('sel').addEventListener(k, (e) => { const b = e.target.closest('[data-q],[data-type],[data-act]'); if (!b || (k === 'click' && e.detail)) return; const C = app.control; app.audio.play('click', 0.8); if (b.dataset.q !== undefined) { C.cmd({ type: 'cancel', b: +b.dataset.b, i: +b.dataset.q }); } else if (b.dataset.type) { if (e.shiftKey) { C.set(C.mine().filter((u) => u.type !== b.dataset.type)); } else if (C.lead === b.dataset.type) C.set(C.mine().filter((u) => u.type === b.dataset.type)); else { C.lead = b.dataset.type; C.ver++; } } else if (b.dataset.act === 'none') C.set([]); this.paint(true); });
    const nav = (e, order) => { const r = $('mini').getBoundingClientRect(), p = this.mini.from(((e.clientX - r.left) * this.mini.px) / r.width, ((e.clientY - r.top) * this.mini.px) / r.height); if (order) app.orderWorld(p.x, p.y, e.shiftKey); else { app.view.look(p.x, p.y); app.panned(); } };
    $('mini').addEventListener('pointerdown', (e) => { e.preventDefault(); if (app.state !== 'play') return; app.gesture(); const C = app.control; if (e.button === 2) { nav(e, true); return; } if (C.mode && (C.mode.t === 'amove' || C.mode.t === 'patrol')) { const r = $('mini').getBoundingClientRect(), p = this.mini.from(((e.clientX - r.left) * this.mini.px) / r.width, ((e.clientY - r.top) * this.mini.px) / r.height); C.run(p.x, p.y, null, e.shiftKey); app.speak('order'); return; } $('mini').setPointerCapture(e.pointerId); this.navOn = true; nav(e); });
    $('mini').addEventListener('pointermove', (e) => { if (this.navOn) nav(e); }); for (const k of ['pointerup', 'pointercancel']) $('mini').addEventListener(k, () => { this.navOn = false; }); $('mini').addEventListener('contextmenu', (e) => e.preventDefault());
    $('b-idle').onclick = () => app.nextIdle(); $('b-army').onclick = () => app.selectArmy(); $('b-box').onclick = () => app.boxMode(); $('b-menu').onclick = () => app.pause(); $('b-mute').onclick = () => app.toggleMute(); $('scatter').onclick = () => app.scatter();
    $('p-build').onclick = () => app.confirmPlace(); $('p-cancel').onclick = () => { app.control.mode = null; app.control.ver++; app.onMode(null, {}); };
    $('alerts').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.x) app.view.look(+b.dataset.x, +b.dataset.y); });
    $('assets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const a = this.G.assets[+b.dataset.i]; app.view.look(a.x, a.y); app.control.set([a]); } });
    $('memo').addEventListener('click', () => { this.memoT = 0; });
  }
  start(G, me, shots) {
    this.G = G; this.me = me; this.shots = shots; this.pings.length = this.memos.length = this.alerts.length = 0; this.memoT = 0; this.cur = null; this.last = {}; this.cardSig = this.selSig = ''; $('memo').hidden = true; $('alerts').innerHTML = ''; $('bubbles').innerHTML = ''; this.bubbles.length = 0; $('banner').hidden = true; $('warn').hidden = true; $('toast').hidden = true; this.fogC.width = G.W; this.fogC.height = G.H; this.miniSize();
    $('assets').innerHTML = G.assets.map((a, i) => `<button type="button" data-i="${i}" aria-label="${esc(a.name)}"><i></i></button>`).join(''); $('assets').style.setProperty('--n', G.assets.length);
    $('tug').innerHTML = G.players.map((p) => `<i style="background:${p.company.color}"></i>`).join(''); $('ticks').innerHTML = G.players.map((p) => `<span><b style="background:${p.company.color}"></b>${p.company.tick}<em></em></span>`).join(''); this.paint(true);
  }
  miniSize() { if (!this.G) return; const px = $('mini').clientWidth || 160; this.mini.setup(this.G.map, px); }

  // ---------- each frame ----------
  frame(dt) {
    this.t += dt; const G = this.G; if (!G) return; this.tick += dt; if (this.tick > 0.1) { this.tick = 0; this.paint(); this.drawMini(); }
    if (this.memoT > 0) { this.memoT -= dt; if (this.memoT <= 0) { $('memo').hidden = true; this.cur = null; } } else if (this.memos.length) this.showMemo(this.memos.shift());
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('toast').hidden = true;
    const v = this.app.view; this.bubbles = this.bubbles.filter((b) => { b.t -= dt; const u = G.byId.get(b.id); if (b.t <= 0 || !u) { b.e.remove(); return false; } const p = v.unitPos(u), s = v.project(p.x, p.h + 1.5 + u.r, p.y); b.e.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`; return true; });
    // what the pointer is on
    const h = this.app.hoverE, tag = $('tag'); if (h && !this.app.input.touch && this.app.state === 'play' && !this.app.control.mode) { const s = h.kind === 'unit' ? (() => { const p = v.unitPos(h); return v.project(p.x, p.h + 1.2 + h.r * 1.4, p.y); })() : v.project(h.x, v.ter.heightAt(h.x, h.y) + (h.kind === 'building' ? 4.6 : 3.6), h.y); tag.hidden = false; const n = this.nameOf(h); if (tag._n !== n) tag.innerHTML = tag._n = n; tag.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`; } else tag.hidden = true;
  }
  nameOf(e) {
    const o = e.owner >= 0 ? this.G.players[e.owner] : null, who = o && o.i !== this.me ? `<i style="color:${o.company.color}">${o.company.short}</i> ` : '';
    if (e.kind === 'unit') return who + (e.type === 'ceo' ? esc(e.name) : UNITS[e.type].name); if (e.kind === 'building') return who + BUILDINGS[e.type].name; if (e.kind === 'site') return `${e.name} <i>${e.itch > 8 ? `itch ${Math.round(e.itch)}%` : e.rich > 1 ? 'rich bite' : 'bite'}</i>`; return `${e.name} <i>${o ? o.company.short : 'unowned asset'}</i>`;
  }
  txt(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }
  cls(id, c, on) { const k = id + c; if (this.last[k] !== on) { this.last[k] = on; $(id).classList.toggle(c, on); } }

  paint(force) {
    const G = this.G, P = G.players[this.me], C = this.app.control; if (!P) return; C.prune();
    this.txt('v-blood', num(P.blood)); this.txt('v-shares', num(P.shares)); this.txt('v-staff', `${P.used}`); this.txt('v-cap', `/${P.cap}`); this.cls('r-staff', 'full', P.used >= P.cap - 1 && P.cap < ECON.headcountMax); this.txt('v-clock', clockOf(G.t, G.night)); this.cls('v-clock', 'late', G.night - G.t < 120);
    // the market
    const tot = G.players.reduce((n, p) => n + (p.alive ? p.valuation : 0), 0) || 1; G.players.forEach((p, i) => { const k = p.alive ? p.valuation / tot : 0, b = $('tug').children[i], s = $('ticks').children[i], q = `${(k * 100).toFixed(1)}%`; if (b._k !== q) { b.style.width = b._k = q; } const v = p.alive ? `${(p.valuation / 1000).toFixed(1)}k` : 'delisted', em = s.lastChild; if (em.textContent !== v) em.textContent = v; s.classList.toggle('out', !p.alive); });
    G.assets.forEach((a, i) => { const b = $('assets').children[i], c = a.owner >= 0 ? G.players[a.owner].company.color : a.by >= 0 && a.cap > 0 ? G.players[a.by].company.color : '', s = `${a.owner}|${a.by}|${a.cap.toFixed(2)}|${a.contested}`; if (b._s === s) return; b._s = s; b.style.setProperty('--c', c || 'transparent'); b.style.setProperty('--k', a.owner >= 0 ? 1 : a.cap); b.classList.toggle('own', a.owner >= 0); b.classList.toggle('hot', a.contested); b.setAttribute('aria-label', `${a.name}: ${a.owner >= 0 ? G.players[a.owner].company.short : 'unowned'}`); });
    // a takeover is the other way to lose
    const T = G.players.filter((p) => p.alive && p.takeover > 0).sort((a, b) => b.takeover - a.takeover)[0]; $('banner').hidden = !T; if (T) { const mine = T.i === this.me; this.txt('ban-h', mine ? 'You hold a controlling interest' : `${T.company.short} is buying you out`); this.txt('ban-s', T.assets >= G.takeoverNeed ? (mine ? 'Hold on to it for' : `Take back an asset within`) : 'Slipping'); this.txt('ban-t', mmss(ECON.takeoverSeconds - T.takeover)); $('ban-bar').style.width = `${(T.takeover / ECON.takeoverSeconds) * 100}%`; $('banner').style.setProperty('--c', T.company.color); this.cls('banner', 'foe', !mine); }
    // the hand
    const h = G.hands.filter((q) => !q.hit).find((q) => G.units.some((u) => u.owner === this.me && dist(u, q) < ITCH.radius + 1.6 && !(u.flee > G.t))); $('warn').hidden = !h; if (h) { this.txt('warn-w', h.site.name); $('warn-bar').style.width = `${(1 - h.t / h.telegraph) * 100}%`; }
    const idle = C.idle().length; $('b-idle').hidden = !idle; this.txt('n-idle', String(idle)); const army = C.army().length; $('b-army').hidden = !army; this.txt('n-army', String(army)); this.cls('b-box', 'on', !!(C.mode && C.mode.t === 'box'));
    this.paintSel(); this.paintCard(force); this.hint();
  }
  hint() { const m = this.app.control.mode, touch = this.app.input.touch, w = touch ? 'Tap' : 'Click', b = $('modebar'); const s = !m ? '' : m.t === 'build' ? (touch ? `${BUILDINGS[m.b].name}: tap to move it` : `${BUILDINGS[m.b].name}: click to place · Shift for more · right click cancels`) : m.t === 'amove' ? `Attack: ${w.toLowerCase()} a place or an enemy` : m.t === 'patrol' ? `Patrol: ${w.toLowerCase()} the far end` : m.t === 'rally' ? `Rally: ${w.toLowerCase()} where new hires report` : m.t === 'box' ? 'Drag a box around your staff' : m.a === 'poach' ? `Poach: ${w.toLowerCase()} a wounded enemy` : `Layoffs: ${w.toLowerCase()} the unlucky area`; b.hidden = !s; if (s) this.txt('mode-t', s); document.body.classList.toggle('placing', !!(m && m.t === 'build' && touch)); $('p-build').hidden = !(m && m.t === 'build' && touch); }

  // ---------- who is selected ----------
  img(k, foe) { return this.shots[(foe ? 'foe:' + foe + ':' : '') + k] || this.shots[k] || ''; }
  paintSel() {
    const C = this.app.control, G = this.G, l = C.list(), box = $('sel'), kind = C.kind; document.body.classList.toggle('has-sel', l.length > 0); let sig = '', html = ''; const close = '<button type="button" class="x" data-act="none" aria-label="Deselect">' + icon('cancel') + '</button>';
    const bar = (k, c) => `<span class="hp"><i style="width:${Math.max(2, k * 100).toFixed(0)}%;background:${c || (k > 0.5 ? 'var(--good)' : k > 0.25 ? 'var(--primary)' : 'var(--accent)')}"></i></span>`;
    if (!l.length) { if (this.selSig) { box.innerHTML = ''; this.selSig = ''; } box.hidden = true; return; } box.hidden = false; const e = l[0];
    if (l.length === 1) {
      if (e.kind === 'unit') {
        const d = UNITS[e.type], P = e.owner >= 0 ? G.players[e.owner] : null, m = P ? P.mods : { dmg: 1, armor: 0 }, foe = P && P.i !== this.me ? P.i : ''; const st = [`${Math.ceil(e.hp)}/${Math.round(e.maxhp)} HP`, d.dmg ? `${Math.round(d.dmg * m.dmg * (1 + 0.1 * e.rank))} bite` : 'no bite', d.armor + m.armor ? `${d.armor + m.armor} armour` : '', d.worker && e.carry ? `carrying ${Math.round(e.carry)}` : '', e.xp && !d.worker ? `${e.xp} dissolved` : ''].filter(Boolean).join(' · ');
        html = `<img src="${this.img(e.type, foe)}" alt=""><div class="who"><h3>${esc(e.name || d.name)}</h3><p class="ro">${P && P.i !== this.me ? `<b style="color:${P.company.color}">${P.company.short}</b> · ` : ''}${e.rank ? `${RANK_NAMES[e.rank]} · ` : ''}${e.type === 'ceo' && P ? P.company.title : e.name ? d.name : d.role}</p>${bar(e.hp / e.maxhp)}<p class="st">${st}</p>${d.strong ? `<p class="vs"><b>Beats</b> ${d.strong} <b class="bad">Fears</b> ${d.weak}</p>` : ''}</div>${close}`;
      } else if (e.kind === 'building') {
        const B = BUILDINGS[e.type], P = G.players[e.owner], mine = e.owner === this.me; let q = ''; if (mine && e.done && e.queue.length) { q = '<div class="queue">' + e.queue.map((t, i) => `<button type="button" data-b="${e.id}" data-q="${i}" title="Cancel" aria-label="Cancel ${t.kind === 'unit' ? UNITS[t.id].name : TECHS[t.id].name}">${t.kind === 'unit' ? `<img src="${this.img(t.id)}" alt="">` : icon(TECHS[t.id].line || t.id)}${i ? '' : `<i style="height:${Math.round((1 - t.t / t.time) * 100)}%"></i>`}</button>`).join('') + '</div>'; }
        const state = !e.done ? (e.builders || (e.working && G.t - e.working < 0.5) ? `Under construction, ${Math.round(e.prog * 100)}%` : `${Math.round(e.prog * 100)}% built. Nobody is on it`) : e.stalled && e.queue.length && !e.queue[0].started ? 'Waiting for headcount. Build a Breeding Pool' : e.queue.length ? `${e.queue[0].kind === 'unit' ? 'Hiring' : 'Working on'} ${e.queue[0].kind === 'unit' ? UNITS[e.queue[0].id].name : TECHS[e.queue[0].id].name}, ${mmss(e.queue[0].time - e.queue[0].t)}` : B.blurb;
        html = `<img src="${this.img(e.type === 'hq' ? 'hq' + P.tier : e.type, mine ? '' : e.owner)}" alt=""><div class="who"><h3>${B.name}</h3><p class="ro">${mine ? '' : `<b style="color:${P.company.color}">${P.company.short}</b> · `}${Math.ceil(e.hp)}/${e.maxhp} HP</p>${bar(e.done ? e.hp / e.maxhp : e.prog, e.done ? '' : 'var(--sleep)')}${q || ''}<p class="st">${mine ? state : B.attack ? 'Armed. Bring friends.' : 'Not yours yet.'}</p></div>${close}`;
      } else if (e.kind === 'site') html = `<span class="pic blood">${icon('blood')}</span><div class="who"><h3>${e.name}</h3><p>${e.rich > 1 ? 'Rich bite: half as much again per trip' : 'Bite'}</p>${bar(e.itch / 100, 'var(--accent)')}<p class="st">${e.blocked > G.t ? 'He is still holding it' : e.itch > 70 ? 'He is about to notice' : `Itch ${Math.round(e.itch)}%. At 100% the hand comes`}</p></div>${close}`;
      else { const P = e.owner >= 0 ? G.players[e.owner] : null; html = `<span class="pic">${icon('share')}</span><div class="who"><h3>${e.name}</h3><p>${P ? `Held by <b style="color:${P.company.color}">${P.i === this.me ? 'you' : P.company.short}</b>` : 'Nobody’s yet'}</p>${bar(e.owner >= 0 ? 1 : e.cap, P ? P.company.color : 'var(--muted)')}<p class="st">Park fighters beside it to take it. Pays ${(ECON.assetShares * 60).toFixed(0)} shares a minute. Hold ${G.takeoverNeed} of ${G.assets.length} to buy everyone out</p></div>${close}`; }
      sig = html;
    } else if (kind === 'units') {
      const T = C.types(), hp = l.reduce((n, u) => n + u.hp, 0) / l.reduce((n, u) => n + u.maxhp, 0); html = `<div class="team"><div class="chips">${T.map(([t, n]) => `<button type="button" data-type="${t}" class="${t === C.lead ? 'on' : ''}" aria-label="${n} ${UNITS[t].plural}"><img src="${this.img(t)}" alt=""><b>${n}</b></button>`).join('')}</div><p class="st"><b>${l.length} staff</b> · ${UNITS[C.lead].name}: ${UNITS[C.lead].role.toLowerCase()}</p>${bar(hp)}</div>${close}`; sig = html;
    } else { const q = l.reduce((n, b) => n + b.queue.length, 0); html = `<img src="${this.img(e.type)}" alt=""><div class="who"><h3>${l.length} × ${BUILDINGS[e.type].name}</h3><p class="st">${q ? `${q} in the queue` : 'Nothing in the queue'}</p></div>${close}`; sig = html; }
    if (sig !== this.selSig) { this.selSig = sig; box.innerHTML = html; }
  }
  // ---------- what they can do ----------
  paintCard(force) {
    const C = this.app.control, c = C.card(), box = $('card'), sig = c.map((x) => x.id + x.slot + (x.short || x.label)).join() + this.app.input.touch; box.hidden = !c.length;
    if (sig !== this.cardSig || force === 2) {
      this.cardSig = sig; box.innerHTML = c.map((x) => `<button type="button" data-id="${x.id}" style="--a:${((x.slot / 4) | 0) + 1}/${(x.slot % 4) + 1}" class="${x.img ? 'pic' : ''}${x.hero ? ' hero' : ''}"><kbd>${x.key}</kbd>${x.img ? `<img src="${this.img(x.img === 'hq' ? 'hq1' : x.img)}" alt="">` : icon(x.icon)}<span class="nm">${x.short || x.label}</span>${x.cost !== undefined ? `<span class="pr"><b class="c">${x.cost}</b>${x.shares ? `<b class="s">${x.shares}</b>` : ''}</span>` : ''}<i class="cd"></i><span class="lk" hidden>${icon('lock')}</span></button>`).join('') + Array.from({ length: 12 }, (_, i) => (c.some((x) => x.slot === i) ? '' : `<i class="well" style="--a:${((i / 4) | 0) + 1}/${(i % 4) + 1}"></i>`)).join('');
    }
    c.forEach((x, i) => { const b = box.children[i], s = `${x.lock}|${x.poor}|${x.on}|${x.cdk ? x.cdk.toFixed(2) : 0}`; if (b._s === s) return; b._s = s; b.classList.toggle('off', !!x.lock); b.classList.toggle('poor', !x.lock && !!x.poor); b.classList.toggle('on', !!x.on); b.classList.toggle('p-blood', x.poor === 'blood'); b.classList.toggle('p-shares', x.poor === 'shares'); b.querySelector('.lk').hidden = !x.lock || x.lock === 'Done' || x.lock === 'In progress'; b.classList.toggle('done', x.lock === 'Done'); b.classList.toggle('busy', x.lock === 'In progress'); b.querySelector('.cd').style.height = `${(x.cdk || 0) * 100}%`; b.setAttribute('aria-label', `${x.label}${x.cost ? `, ${x.cost} blood` : ''}${x.shares ? `, ${x.shares} shares` : ''}${x.lock ? `, ${x.lock}` : ''}`); b.setAttribute('aria-disabled', !!(x.lock || x.poor)); });
    if (this.tipFor) { const x = c.find((q) => q.id === this.tipFor); if (x) this.fillTip(x); else this.tip(null); }
  }
  tip(b) { this.tipFor = b ? b.dataset.id : null; const x = b && this.app.control.card().find((q) => q.id === b.dataset.id); $('tip').hidden = !x; if (x) this.fillTip(x); }
  fillTip(x) { const h = `<h4>${x.label}<kbd>${x.key}</kbd></h4>${x.cost !== undefined ? `<p class="pr"><b class="c">${x.cost}</b>${x.shares ? `<b class="s">${x.shares}</b>` : ''}${x.hc ? `<b class="h">${x.hc}</b>` : ''}</p>` : ''}<p>${x.tip}</p>${x.strong ? `<p class="vs"><b>Beats</b> ${x.strong}<br><b class="bad">Fears</b> ${x.weak}</p>` : ''}${x.lock ? `<p class="need">${x.lock}</p>` : x.poor ? `<p class="need">${WHY[x.poor]}</p>` : x.cd > 0 ? `<p class="need">Ready in ${Math.ceil(x.cd)}s</p>` : ''}`; if (this._tip !== h) $('tip').innerHTML = this._tip = h; }

  // ---------- minimap ----------
  drawMini() {
    const G = this.G, M = this.mini, x = M.x, P = G.players[this.me]; if (!M.base) return; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, M.c.width, M.c.height); M.image(M.base);
    const f = this.fogC.getContext('2d'), im = f.createImageData(G.W, G.H), v = P.vis; for (let i = 0; i < v.length; i++) { im.data[i * 4] = 8; im.data[i * 4 + 1] = 11; im.data[i * 4 + 2] = 34; im.data[i * 4 + 3] = v[i] === 2 ? 0 : v[i] === 1 ? 120 : 205; } f.putImageData(im, 0, 0); M.image(this.fogC);
    const s = Math.max(1.5, M.px / 95), see = (e) => e.owner === this.me || v[(e.y | 0) * G.W + (e.x | 0)] === 2;
    for (const q of G.sites) M.mark(q.x, q.y, s * 1.1, q.itch > 70 ? '#ffffff' : '#ff5d6e'); for (const a of G.assets) { M.mark(a.x, a.y, s * 2.3, '#0b0f22', true); M.mark(a.x, a.y, s * 1.6, a.owner >= 0 ? G.players[a.owner].company.color : '#c9d1f5', true); }
    for (const g of this.app.view.ghosts.values()) M.mark(g.x, g.y, s * g.size * 0.62, G.players[g.owner].company.color, true); for (const b of G.buildings) if (b.owner === this.me) M.mark(b.x, b.y, s * b.size * 0.62, G.players[b.owner].company.color, true);
    for (const u of G.units) if (see(u)) M.mark(u.x, u.y, s * (u.r > 0.6 ? 1.35 : 0.95), u.owner === this.me ? '#fff3cf' : u.owner < 0 ? '#e6e1f5' : G.players[u.owner].company.color);
    for (const h of G.hands) if (!h.hit) { const [a, b] = M.to(h.x, h.y); x.strokeStyle = '#ff2f45'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, s * (3 + 3 * ((this.t * 3) % 1)), 0, 6.3); x.stroke(); }
    this.pings = this.pings.filter((p) => this.t - p.t < 2.4); for (const p of this.pings) { const [a, b] = M.to(p.x, p.y), k = ((this.t - p.t) * 1.4) % 1; x.strokeStyle = p.c; x.globalAlpha = 1 - k; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 3 + k * 16, 0, 6.3); x.stroke(); x.globalAlpha = 1; }
    const V = this.app.view, q = [[0, 0], [V.w, 0], [V.w, V.h], [0, V.h]].map(([a, b]) => V.ground(a, b, true)); x.strokeStyle = '#5a68a8'; x.lineWidth = 4; x.beginPath(); [[0, 0], [G.W, 0], [G.W, G.H], [0, G.H]].forEach((p, i) => { const [a, b] = M.to(p[0], p[1]); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); x.closePath(); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.25; x.beginPath(); q.forEach((p, i) => { const [a, b] = M.to(p.x, p.y); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); x.closePath(); x.stroke();
  }
  ping(x, y, c) { this.pings.push({ x, y, c: c || '#ff4d5e', t: this.t }); }

  // ---------- being told things ----------
  toast(s, bad) { const t = $('toast'); t.textContent = s; t.hidden = false; t.classList.toggle('bad', !!bad); t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; this.toastT = 2.4; }
  why(w) { return WHY[w] || w; }
  alert(s, x, y, c) { const box = $('alerts'), old = [...box.children].find((b) => b.dataset.s === s); if (old) old.remove(); const b = el('button', '', `<i style="background:${c || 'var(--accent)'}"></i>${esc(s)}`); b.type = 'button'; b.dataset.s = s; if (x !== undefined) { b.dataset.x = x; b.dataset.y = y; this.lastAlert = { x, y }; this.ping(x, y, c); } box.append(b); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => { b.classList.add('bye'); setTimeout(() => b.remove(), 300); }, 6000); }
  quiet() { this.memos.length = 0; this.memoT = 0; $('memo').hidden = true; }
  memo(m) { if (m.now) { this.memos.length = 0; this.showMemo(m); } else if (this.memos.length < 4) this.memos.push(m); }
  showMemo(m) { this.cur = m; this.memoT = m.dur || Math.max(3.6, m.text.length * 0.062 + 1.4); $('memo-img').src = m.img || this.img('ceo'); $('memo').style.setProperty('--c', m.color || 'var(--primary)'); $('memo-who').textContent = m.who || 'Rhonda'; $('memo-t').innerHTML = m.html || esc(m.text); const e = $('memo'); e.hidden = false; e.classList.toggle('task', !!m.task); e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; if (m.voice) this.app.audio.say(m.voice, { vol: 0.95 }); }
  bubble(u, s) { if (!s) return; for (const b of this.bubbles) b.t = Math.min(b.t, 0); const e = el('p', 'bubble'); e.textContent = s; $('bubbles').append(e); this.bubbles.push({ id: u.id, t: 1.7, e }); }

  onEvent(e) {
    const G = this.G, me = this.me, app = this.app, name = (i) => G.players[i].company.short, col = (i) => G.players[i].company.color, pa = (id) => app.audio.say(id, { vol: 0.8 });
    const every = (k, s) => { if (this.t - (this.last['@' + k] || -99) < s) return false; this.last['@' + k] = this.t; return true; };
    switch (e.type) {
      case 'deny': if (e.p === me) { this.toast(this.why(e.why), true); app.audio.play('deny', 1, 0.15); if (['blood', 'shares', 'headcount'].includes(e.why) && every(e.why, 9)) pa('pa-' + e.why); } break;
      case 'attacked': if (e.p === me && e.by !== -2 && !(e.e.kind === 'unit' && !UNITS[e.e.type].worker)) { const S = this.app.view.project(e.x, 1, e.y), off = S.x < 0 || S.y < 0 || S.x > this.app.view.w || S.y > this.app.view.h; if (every('atk' + ((e.x / 14) | 0) + '-' + ((e.y / 14) | 0), 14)) { this.alert(e.e.kind === 'building' ? `${BUILDINGS[e.e.type].name} under attack` : 'Interns under attack', e.x, e.y); if (off && every('atk', 18)) pa('pa-attack'); } } break;
      case 'built': if (e.p === me) { this.alert(`${BUILDINGS[e.b.type].name} is open`, e.b.x, e.b.y, 'var(--good)'); if (every('built', 6)) pa('pa-built'); } break;
      case 'researched': if (e.p === me) { this.alert(`${TECHS[e.id].name} complete`, undefined, undefined, 'var(--sleep)'); pa('pa-research'); } break;
      case 'asset': if (e.p === me) { this.alert(`${e.a.name} acquired`, e.a.x, e.a.y, 'var(--good)'); if (every('asset', 5)) pa('pa-asset'); } else if (every('foeasset', 12)) this.alert(`${name(e.p)} took ${e.a.name}`, e.a.x, e.a.y, col(e.p)); break;
      case 'assetLost': if (e.p === me) { this.alert(`We lost ${e.a.name}`, e.a.x, e.a.y); if (every('lost', 8)) pa('pa-lost'); } break;
      case 'takeover': pa(e.p === me ? 'pa-takeover' : 'pa-hostile'); break;
      case 'hand': { const near = G.units.some((u) => u.owner === me && dist(u, e) < ITCH.radius + 2); if (near && every('hand', 6)) pa('pa-hand'); this.ping(e.x, e.y, '#ff2f45'); break; }
      case 'slap': { const n = e.mine[me]; if (n) this.alert(`${n} lost to the hand at ${e.s.name}`, e.x, e.y); e.mine.forEach((k, i) => { if (k && i !== me) this.alert(`${name(i)} lost ${k} to the hand at ${e.s.name}`, e.x, e.y, col(i)); }); break; }
      case 'bounty': if (e.p === me) this.alert(`Spider dissolved: +${e.n} BU`, e.x, e.y, 'var(--good)'); break;
      case 'death': if (e.u.owner === me && e.u.type === 'ceo') { this.alert('Rhonda is down. Rehire her at HQ', e.x, e.y); pa('pa-ceo'); } break;
      case 'razed': if (e.p === me) this.alert(`${BUILDINGS[e.b.type].name} is gone`, e.x, e.y); break;
      case 'eliminated': if (e.p !== me && G.players[e.p].alive === false) this.rival(e.p, 'lose'); break;
      case 'wave': if (e.at === me && every('wave' + e.p, 70)) this.rival(e.p, 'attack'); break;
      default:
    }
  }
  rival(i, kind) { const c = this.G.players[i].company; if (!c.lines) return; this.memo({ who: c.ceo, text: c.lines[kind], color: c.color, img: this.img('ceo', i), voice: `${c.id}-${kind}` }); }
}
