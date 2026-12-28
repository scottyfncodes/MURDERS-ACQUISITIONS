// Sound: the produced effects, voices and music where a file exists, small synthesised cues for the rest.
// Starts on the first input (autoplay policy). A missing or undecodable file is silent or falls back to a tone.
import { VOICES } from './voices.js';
import { BARKS } from './config.js';

const FILES = { click: 'click', coin: 'coin', thud: 'footstep', hit: 'hit', chime: 'magic', rise: 'powerup', voices: 'voices', music: 'music', calm: 'calm', fight: 'fight' };
const A = { ctx: null, buf: {}, muted: false, voiceOff: false, last: {}, loops: {}, want: 'title', heat: 0, talk: 0, ear: null };

const url = (f) => { const ogg = document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"'); return ogg ? `assets/audio/${f}.ogg` : `media/compat/${f}.mp3`; };
export function start() {
  if (A.ctx) { if (A.ctx.state === 'suspended' && !A.held) A.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { A.ctx = new AC(); } catch (e) { return; }
  A.master = A.ctx.createGain(); A.master.gain.value = A.muted ? 0 : 1; const lim = A.ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; A.master.connect(lim).connect(A.ctx.destination);
  A.musicBus = A.ctx.createGain(); A.musicBus.connect(A.master); A.noise = A.ctx.createBuffer(1, A.ctx.sampleRate, A.ctx.sampleRate); const d = A.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  for (const [k, f] of Object.entries(FILES)) fetch(url(f)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => new Promise((res, rej) => A.ctx.decodeAudioData(b, res, rej))).then((b) => { A.buf[k] = b; mix(); }).catch(() => { A.buf[k] = null; });
}
// ---------- music: a title theme, and a match score whose drums come in when the lawyers do ----------
function mix() {
  if (!A.ctx) return; const lv = A.want === 'title' ? { music: 0.24 } : A.want === 'match' ? { calm: 0.17, fight: 0.24 * A.heat } : {};
  if (A.want === 'match' && A.buf.calm && A.buf.fight && !A.loops.calm) { const t = A.ctx.currentTime + 0.05; loop('calm', t); loop('fight', t); }
  if (A.want === 'title' && A.buf.music && !A.loops.music) loop('music', A.ctx.currentTime);
  for (const [k, l] of Object.entries(A.loops)) l.g.gain.setTargetAtTime(lv[k] || 0, A.ctx.currentTime, 0.8);
}
function loop(k, t) { const s = A.ctx.createBufferSource(), g = A.ctx.createGain(); s.buffer = A.buf[k]; s.loop = true; g.gain.value = 0; s.connect(g).connect(A.musicBus); s.start(t); A.loops[k] = { s, g }; }
export function music(want) { A.want = want; A.heat = 0; mix(); }
export function heat(h) { const v = h > 0.5 ? 1 : 0; if (v !== A.heat) { A.heat = v; mix(); } }

// ---------- cues ----------
function out(vol) { const g = A.ctx.createGain(); g.gain.value = vol; g.connect(A.master); return g; }
function tone(o, vol) {
  const c = A.ctx, t0 = c.currentTime + (o.at || 0), s = c.createOscillator(), g = c.createGain(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.f, t0); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t0 + o.d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (o.v || 0.2) * vol), t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d); s.connect(g).connect(A.master); s.start(t0); s.stop(t0 + o.d + 0.05);
}
function hiss(o, vol) { const c = A.ctx, t0 = c.currentTime + (o.at || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.noise; f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f, t0); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + o.d); f.Q.value = o.q || 1; g.gain.setValueAtTime(o.v * vol + 0.0001, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d); s.connect(f).connect(g).connect(A.master); s.start(t0, Math.random() * 0.5); s.stop(t0 + o.d + 0.02); }
const R = (a, b) => a + Math.random() * (b - a);
const SYNTH = {
  bite: (v) => { hiss({ f: R(1500, 2300), to: 700, d: 0.07, v: 0.16, q: 2 }, v); tone({ f: R(210, 260), to: 110, d: 0.08, type: 'triangle', v: 0.13 }, v); },
  crunch: (v) => { hiss({ f: 500, to: 160, d: 0.18, v: 0.34, q: 0.8 }, v); tone({ f: 120, to: 48, d: 0.2, v: 0.3 }, v); },
  paper: (v) => hiss({ f: R(3600, 4600), to: 1700, d: 0.09, v: 0.1, q: 1.4 }, v),
  blob: (v) => { tone({ f: 240, to: 90, d: 0.26, v: 0.2 }, v); hiss({ f: 380, to: 900, d: 0.16, v: 0.1 }, v); },
  splat: (v) => { hiss({ f: 900, to: 170, d: 0.3, v: 0.4, q: 0.7 }, v); tone({ f: 150, to: 46, d: 0.28, v: 0.32 }, v); },
  pop: (v) => { tone({ f: R(420, 520), to: 130, d: 0.14, type: 'triangle', v: 0.17 }, v); hiss({ f: 1400, to: 400, d: 0.1, v: 0.12 }, v); },
  raze: (v) => { hiss({ f: 700, to: 90, d: 0.9, v: 0.6, q: 0.5, type: 'lowpass' }, v); tone({ f: 92, to: 34, d: 0.7, v: 0.5 }, v); for (let i = 0; i < 5; i++) hiss({ f: R(900, 2600), d: 0.08, v: 0.18, at: 0.12 + i * 0.09 }, v); },
  place: (v) => { tone({ f: 130, to: 70, d: 0.14, v: 0.35 }, v); hiss({ f: 800, d: 0.08, v: 0.1 }, v); },
  order: (v) => tone({ f: 540, to: 720, d: 0.05, type: 'triangle', v: 0.07 }, v),
  strike: (v) => { tone({ f: 400, to: 260, d: 0.08, type: 'square', v: 0.05 }, v); },
  deny: (v) => { tone({ f: 170, d: 0.09, type: 'square', v: 0.07 }, v); tone({ f: 130, d: 0.12, type: 'square', v: 0.07, at: 0.09 }, v); },
  warn: (v) => { for (let i = 0; i < 4; i++) tone({ f: 760, to: 980, d: 0.16, type: 'sawtooth', v: 0.07, at: i * 0.22 }, v); hiss({ f: 200, to: 900, d: 2.2, v: 0.12, q: 0.6 }, v); },
  slap: (v) => { hiss({ f: 2600, to: 140, d: 0.34, v: 1, q: 0.4, type: 'lowpass' }, v); tone({ f: 105, to: 30, d: 0.5, v: 0.8 }, v); hiss({ f: 1800, d: 0.05, v: 0.7 }, v); },
  hall: (v) => [392, 494, 587, 784].forEach((f, i) => tone({ f, d: 0.3, type: 'triangle', v: 0.13, at: i * 0.05 }, v)),
  layoff: (v) => { for (let i = 0; i < 7; i++) hiss({ f: R(2600, 4400), to: 1300, d: 0.1, v: 0.16, at: i * 0.045 }, v); tone({ f: 220, to: 70, d: 0.45, type: 'sawtooth', v: 0.12, at: 0.1 }, v); },
  poach: (v) => { tone({ f: 660, to: 990, d: 0.14, type: 'triangle', v: 0.13 }, v); tone({ f: 990, to: 1320, d: 0.2, type: 'triangle', v: 0.13, at: 0.12 }, v); },
  scatter: (v) => { tone({ f: 1800, to: 2400, d: 0.16, v: 0.13 }, v); tone({ f: 2400, to: 1700, d: 0.2, v: 0.13, at: 0.16 }, v); },
  promo: (v) => { tone({ f: 784, d: 0.1, type: 'triangle', v: 0.1 }, v); tone({ f: 1175, d: 0.18, type: 'triangle', v: 0.1, at: 0.09 }, v); },
  stamp: (v) => { tone({ f: 95, to: 40, d: 0.26, v: 0.7 }, v); hiss({ f: 500, d: 0.1, v: 0.4, q: 0.6 }, v); },
  win: (v) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, d: 0.5, type: 'triangle', v: 0.13, at: i * 0.11 }, v)),
  lose: (v) => [392, 370, 349, 262].forEach((f, i) => tone({ f, d: 0.5, type: 'triangle', v: 0.14, at: i * 0.22 }, v)),
  page: (v) => hiss({ f: 2200, to: 3800, d: 0.13, v: 0.12 }, v),
};
const LEVEL = { click: 0.45, coin: 0.4, thud: 0.6, hit: 0.7, chime: 0.55, rise: 0.4 };
export function play(name, vol, gap) {
  if (!A.ctx || A.muted || A.ctx.state !== 'running') return; vol = vol === undefined ? 1 : vol; if (vol < 0.03) return; const now = A.ctx.currentTime; if (gap && now - (A.last[name] || -9) < gap) return; A.last[name] = now;
  const b = A.buf[name]; if (b) { const s = A.ctx.createBufferSource(); s.buffer = b; s.connect(out((LEVEL[name] || 0.6) * vol)); s.start(); } else if (SYNTH[name]) SYNTH[name](vol);
}
// a line from the sprite. Lines from the PA and from rivals wait for each other; staff only speak into silence
export function say(id, o) {
  o = o || {}; const v = VOICES[id]; if (!v || !A.ctx || !A.buf.voices || A.muted || A.voiceOff || A.ctx.state !== 'running') return false; const now = A.ctx.currentTime;
  if (A.talk > now) { if (o.soft || A.talk - now > 3) return false; } const t = Math.max(now, A.talk), s = A.ctx.createBufferSource(); s.buffer = A.buf.voices; s.connect(out(o.vol || 0.8)); s.start(t, v[0], v[1]); A.talk = t + v[1] + (o.soft ? 0.25 : 0.12);
  if (!o.soft) { A.musicBus.gain.setTargetAtTime(0.45, t, 0.08); A.musicBus.gain.setTargetAtTime(1, t + v[1], 0.4); } return true;
}
export function bark(type, kind) { const L = BARKS[type] && BARKS[type][kind]; if (!L) return ''; const n = (Math.random() * L.length) | 0; say(`${type}-${kind}${n + 1}`, { soft: true, vol: 0.62 }); return L[n]; }

// ---------- what the match sounds like from where the camera is ----------
export function hear(fn) { A.ear = fn; }
const at = (e) => (A.ear ? A.ear(e.x, e.y) : 1);
export function onEvent(e, me, G) {
  switch (e.type) {
    case 'bite': { const v = at(e.t); play(e.u.type === 'manager' || e.u.type === 'spider' || e.u.type === 'ceo' ? 'crunch' : 'bite', v * 0.7, 0.045); break; }
    case 'shot': play(e.kind === 'blob' ? 'blob' : 'paper', at(e.u) * 0.8, 0.05); break;
    case 'land': if (e.kind === 'blob') play('splat', at(e), 0.08); break;
    case 'death': if (e.by !== 'hand') play('pop', at(e) * 0.9, 0.05); break;
    case 'razed': play('raze', Math.max(0.35, at(e)), 0.1); break;
    case 'deliver': if (e.p === me) play('coin', at(e.b) * 0.22, 0.35); break;
    case 'placed': if (e.p === me) play('place', 0.9); break;
    case 'built': if (e.p === me) { play('chime', 0.7, 0.3); } break;
    case 'hired': if (e.p === me) play('rise', 0.35 + at(e.b) * 0.3, 0.3); break;
    case 'promoted': if (e.p === me) play('promo', 0.8, 0.4); break;
    case 'asset': play(e.p === me ? 'chime' : 'thud', e.p === me ? 1 : 0.6); break;
    case 'hand': play('warn', Math.max(0.25, at(e)), 0.5); break;
    case 'slap': play('slap', Math.max(0.3, at(e))); break;
    case 'ability': play(e.a === 'townhall' ? 'hall' : e.a === 'layoffs' ? 'layoff' : 'poach', Math.max(e.p === me ? 0.6 : 0, at(e))); break;
    case 'scatter': if (e.p === me) play('scatter', 1, 0.3); break;
    case 'over': play(e.winner === me ? 'win' : 'lose', 1); break;
    default:
  }
  void G;
}
export function setMuted(m) { A.muted = !!m; if (A.master) A.master.gain.setTargetAtTime(A.muted ? 0 : 1, A.ctx.currentTime, 0.02); }
export function setVoices(on) { A.voiceOff = !on; }
export function hold(paused) { A.held = paused; if (A.ctx) { if (paused) A.ctx.suspend(); else A.ctx.resume(); } }
export const state = A;
