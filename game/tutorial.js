// Orientation: Rhonda teaches the business by having you run it. Each step watches the match, not the clock.
import { UNITS } from './config.js';

const count = (G, t) => G.units.filter((u) => u.owner === 0 && u.type === t).length;
const queued = (G, id) => G.buildings.reduce((n, b) => n + (b.owner === 0 ? b.queue.filter((q) => q.id === id).length : 0), 0);
const built = (G, t, done) => G.buildings.find((b) => b.owner === 0 && b.type === t && (!done || b.done));
const picked = (C, t) => C.mine().some((e) => e.type === t);
const btn = (id) => `#card [data-id="${id}"]`;

// at: what to point at right now. A string is a control, an object is a place in the room
export const STEPS = [
  { text: (t) => `Welcome to your first night. ${t ? 'Drag to look around. Pinch to zoom.' : 'Arrow keys or the screen edges look around. The wheel zooms.'}`, at: () => null, done: (G, a) => a.panT > 0.5 || a.view.zoomTo !== a.zoom0 || G.t > 16 },
  { text: (t) => `Our interns are already drinking. Blood pays for everything. Now ${t ? 'tap' : 'click'} our Headquarters.`, at: (G) => built(G, 'hq'), done: (G, a) => picked(a.control, 'hq') || count(G, 'intern') + queued(G, 'intern') >= 7 },
  { text: () => 'Hire two more interns. More mouths, more money.', at: (G, a) => (picked(a.control, 'hq') ? btn('train:intern') : built(G, 'hq')), done: (G) => count(G, 'intern') + queued(G, 'intern') >= 7 },
  { text: (t) => `We need somewhere to put people. ${t ? 'Tap' : 'Click'} an intern, then place a Breeding Pool near Headquarters.`, at: (G, a) => (a.control.mode ? null : picked(a.control, 'intern') ? btn('build:pool') : G.units.find((u) => u.owner === 0 && u.type === 'intern')), done: (G) => !!built(G, 'pool') },
  { text: () => 'Now a Bullpen. That is where Sales Reps come from. Nobody asks further.', at: (G, a) => (a.control.mode ? null : picked(a.control, 'intern') ? btn('build:bullpen') : G.units.find((u) => u.owner === 0 && u.type === 'intern')), done: (G) => !!built(G, 'bullpen') },
  { text: (t, G) => (built(G, 'bullpen', true) ? 'The Bullpen is open. Hire four Sales Reps.' : 'While they build it, keep hiring interns. An idle Headquarters is a sad Headquarters.'), at: (G, a) => (built(G, 'bullpen', true) ? (picked(a.control, 'bullpen') ? btn('train:rep') : built(G, 'bullpen')) : null), done: (G) => count(G, 'rep') >= 4 },
  { text: (t) => `Select the whole team with the Army button${t ? '' : ' (or G)'}, then send them to the TV remote. Whoever stands beside an asset owns it, and assets pay shares.`, at: (G, a) => (a.control.mine().some((e) => e.kind === 'unit' && !UNITS[e.type].worker) ? G.assets.find((q) => q.t === 'remote') : '#b-army'), done: (G) => G.players[0].assets >= 1 },
  { text: (t) => `Now, Gary. Hire more staff, then ${t ? 'press Attack and tap' : 'press A and click'} his Headquarters across the rug. Or hold four of the five assets until he has to sell. Both are legal.`, at: () => null, done: () => false },
];

export class Tutorial {
  constructor(app) { this.app = app; this.i = 0; this.wait = 0; this.once = new Set(); }
  get step() { return STEPS[this.i]; }
  frame(dt) {
    const G = this.app.G, s = this.step; if (!s) return; this.wait += dt; if (this.wait > 1.1 && s.done(G, this.app)) { this.i++; this.wait = 0; this.app.audio.play('promo', 0.8); }
    const say = (k, text) => { if (this.once.has(k)) return; this.once.add(k); this.app.ui.memo({ text }); };
    if (G.sites.some((q) => q.itch > 62 && G.units.some((u) => u.owner === 0 && u.order && u.order.site === q))) say('itch', 'That bite is itching. More than eight interns on one spot and he notices. Spread them out.');
    if (this.i > 2 && G.players[0].used >= G.players[0].cap - 1) say('cap', 'We are nearly out of headcount. Another Breeding Pool, please.');
    if (G.hands.some((h) => !h.hit)) say('hand', 'That red circle is the hand. It does not check lanyards. SCATTER gets our people out from under it.');
  }
  text() { return this.step ? this.step.text(this.app.input.touch, this.app.G) : ''; }
  at() { return this.step ? this.step.at(this.app.G, this.app) : null; }
}
