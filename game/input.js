// Hands on the match: mouse and keyboard the way the genre taught everyone, and a touch scheme that is not a mouse in disguise.
// Mouse: drag to box, right click to order, wheel to zoom. Touch: drag to look, tap to select or order, hold and drag to box, pinch to zoom.
const DRAG = 7, HOLD = 340;

export class Input {
  constructor(app, canvas, boxEl) { this.app = app; this.el = canvas; this.boxEl = boxEl; this.ptr = new Map(); this.keys = new Set(); this.drag = null; this.mouse = null; this.lastTap = { t: 0 }; this.pinch = null; this.touch = matchMedia('(pointer: coarse)').matches; this.bind(); }
  get on() { return this.app.state === 'play'; }
  bind() {
    const el = this.el, o = { passive: false };
    el.addEventListener('pointerdown', (e) => this.down(e), o); addEventListener('pointermove', (e) => this.move(e), o); addEventListener('pointerup', (e) => this.up(e), o); addEventListener('pointercancel', (e) => this.cancel(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.on) this.app.view.zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0028), e.clientX, e.clientY); }, o);
    document.addEventListener('mouseleave', () => { this.mouse = null; }); addEventListener('blur', () => { this.keys.clear(); this.mouse = null; });
    addEventListener('keydown', (e) => this.key(e)); addEventListener('keyup', (e) => this.keys.delete(e.code));
  }
  // ---------- pointer ----------
  down(e) {
    this.app.gesture(); if (!this.on) return; const C = this.app.control; this.touch = e.pointerType === 'touch'; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    const p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType, button: e.button, moved: false }; this.ptr.set(p.id, p);
    if (e.pointerType === 'touch') {
      if (this.ptr.size === 2) { clearTimeout(this.holdT); this.endBox(); const [a, b] = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; for (const q of this.ptr.values()) q.moved = true; return; }
      if (C.mode && C.mode.t === 'box') { p.box = true; return; }
      clearTimeout(this.holdT); this.holdT = setTimeout(() => { if (!p.moved && this.ptr.has(p.id) && this.ptr.size === 1 && !(C.mode && C.mode.t === 'build')) { p.box = true; p.held = true; if (navigator.vibrate) navigator.vibrate(12); this.drawBox(p.x - 14, p.y - 14, p.x + 14, p.y + 14); } }, HOLD); return;
    }
    e.preventDefault();
    if (e.button === 1) { p.pan = true; return; }
    if (e.button === 2 || (e.button === 0 && e.ctrlKey && /Mac/.test(navigator.platform))) { this.ptr.delete(p.id); if (C.mode) { C.mode = null; C.ver++; this.app.onMode(null, {}); return; } this.app.orderAt(e.clientX, e.clientY, e.shiftKey); return; }
    if (e.button === 0 && C.mode && C.mode.t !== 'box') { this.ptr.delete(p.id); this.app.runMode(e.clientX, e.clientY, e.shiftKey); return; }
    p.box = e.button === 0;
  }
  move(e) {
    if (e.pointerType === 'mouse') { this.mouse = { x: e.clientX, y: e.clientY, over: e.target === this.el }; this.touch = false; } const p = this.ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (!this.on) return;
    if (!p.moved && Math.hypot(p.x - p.x0, p.y - p.y0) > (p.type === 'touch' ? 10 : DRAG)) { p.moved = true; if (!p.box) clearTimeout(this.holdT); if (p.type === 'touch' && !p.box) return; }
    const v = this.app.view;
    if (this.pinch && this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; if (d > 10) v.zoomBy(this.pinch.d / d, cx, cy); this.panPx(this.pinch.x - cx, this.pinch.y - cy); this.pinch = { d, x: cx, y: cy }; return; }
    if (!p.moved) return; if (p.box) { this.drawBox(p.x0, p.y0, p.x, p.y); return; } if (p.pan || p.type === 'touch') this.panPx(-dx, -dy);
  }
  up(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); clearTimeout(this.holdT); if (this.ptr.size < 2) this.pinch = null; if (!this.on) { this.endBox(); return; }
    if (p.box && p.moved) { this.endBox(); this.app.boxSelect(p.x0, p.y0, p.x, p.y, e.shiftKey); return; } this.endBox(); if (p.moved || p.pan) return;
    const now = performance.now(), dbl = now - this.lastTap.t < 330 && Math.hypot(p.x - this.lastTap.x, p.y - this.lastTap.y) < 26; this.lastTap = { t: now, x: p.x, y: p.y };
    if (p.type === 'touch') this.app.tap(p.x, p.y, dbl); else if (e.button === 0) this.app.click(p.x, p.y, { add: e.shiftKey, all: dbl || e.ctrlKey || e.metaKey });
  }
  cancel(e) { this.ptr.delete(e.pointerId); clearTimeout(this.holdT); this.pinch = null; this.endBox(); }
  panPx(dx, dy) { const v = this.app.view, k = 1 / v.pxPerTile(); v.pan(dx * k, (dy * k) / Math.sin(v.pitch)); this.app.panned(); }
  drawBox(x0, y0, x1, y1) { const s = this.boxEl.style; this.boxEl.hidden = false; s.left = Math.min(x0, x1) + 'px'; s.top = Math.min(y0, y1) + 'px'; s.width = Math.abs(x1 - x0) + 'px'; s.height = Math.abs(y1 - y0) + 'px'; }
  endBox() { this.boxEl.hidden = true; }
  // ---------- keys ----------
  key(e) {
    const app = this.app, C = app.control; if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; app.gesture();
    if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey) { app.toggleMute(); return; }
    if (app.state !== 'play') { if (e.code === 'Escape' || (e.code === 'KeyP' && app.state === 'pause')) app.back(); return; }
    if (e.code.startsWith('Arrow')) { this.keys.add(e.code); e.preventDefault(); return; }
    const digit = /^Digit([1-9])$/.exec(e.code); if (digit) { e.preventDefault(); if (e.repeat) return; const n = +digit[1]; if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) { if (C.assign(n)) app.toast(`Team ${n} set`); } else { const now = performance.now(), l = C.recall(n); if (l && this.lastG === n && now - this.lastGt < 400) app.lookAtAll(l); this.lastG = n; this.lastGt = now; } return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.code) {
      case 'Escape': if (C.mode) { C.mode = null; C.ver++; app.onMode(null, {}); } else if (C.ids.size) C.set([]); else app.pause(); return;
      case 'KeyP': app.pause(); return; case 'Space': e.preventDefault(); app.space(); return; case 'Tab': e.preventDefault(); C.cycle(e.shiftKey); return;
      case 'Enter': case 'NumpadEnter': return;
      case 'Period': case 'KeyI': app.nextIdle(); return; case 'Comma': case 'KeyG': app.selectArmy(); return; case 'KeyH': app.goHome(); return;
      case 'Equal': app.view.zoomBy(0.87); return; case 'Minus': app.view.zoomBy(1.15); return; default:
    }
    const k = e.code.startsWith('Key') ? e.code.slice(3) : ''; if (k && !e.repeat && 'QWERASDFZXCV'.includes(k)) { if (C.hotkey(k, { many: e.shiftKey, key: true })) e.preventDefault(); }
  }
  // held keys and the edges of the screen
  frame(dt) {
    if (!this.on) return; const v = this.app.view, s = v.zoom * 1.05 * dt; let x = 0, y = 0; if (this.keys.has('ArrowLeft')) x--; if (this.keys.has('ArrowRight')) x++; if (this.keys.has('ArrowUp')) y--; if (this.keys.has('ArrowDown')) y++;
    const m = this.mouse; if (m && this.app.opt.edge && !this.touch && !this.ptr.size && document.hasFocus()) { const e = 5; if (m.x <= e) x--; if (m.x >= innerWidth - 1 - e) x++; if (m.y <= e) y--; if (m.y >= innerHeight - 1 - e) y++; }
    if (x || y) { v.pan(x * s, (y * s) / Math.sin(v.pitch)); this.app.panned(); }
  }
}
