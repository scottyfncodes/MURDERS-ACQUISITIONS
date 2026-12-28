// The real page in a real browser, played with real clicks and taps: node tests/rts/smoke.mjs [desktop|phone]
import assert from 'node:assert';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.resolve(import.meta.dirname, '../..');
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' }, missing = [];
const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { if (e) { missing.push(q.url); r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function play(name, phone) {
  const errors = [], page = await (await browser.newContext({ viewport: phone ? { width: 390, height: 664 } : { width: 960, height: 600 }, hasTouch: phone, isMobile: phone })).newPage(); page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const press = (s) => (phone ? page.locator(s).first().tap() : page.locator(s).first().click()), point = (p) => (phone ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y)), get = (f, a) => page.evaluate(f, a), until = (f) => page.waitForFunction(f), ok = (v, what) => { assert.ok(v, `${name}: ${what}`); console.log(`  ${name}: ${what}`); };
  await page.goto(`http://localhost:${server.address().port}/`, { waitUntil: 'commit' }); await until(() => window.__game && __game.state === 'title'); await get(() => { localStorage.setItem('murders-acquisitions.v2', '{"mine":1}'); __game.view.setQuality(0); });
  ok(await page.locator('#title .haveanapp-byline').isVisible() && await page.locator('#title a[href="classic.html"]').isVisible(), 'the title carries the byline and the way back to the original');
  await press('#go-deals'); ok(await page.locator('#deal-list .lock').count() === 4, 'only the first deal is open'); await press('#deal-list button'); await press('#sign'); await until(() => __game.state === 'play');
  // hold the match still between looks, so a slow machine sees the same thing as a fast one
  const at = await get(() => { __game.opt.speed = 0; const b = __game.G.buildings.find((q) => q.owner === 0); return __game.view.project(b.x, 2.2, b.y); }); await point(at); await until(() => __game.control.kind === 'building'); ok(true, 'pressing Headquarters selects it');
  await press('#card [data-id="train:intern"]'); ok(await get(() => __game.G.buildings[0].queue.length) === 1 && await get(() => __game.G.players[0].blood) === 150, 'hiring an intern is queued and paid for');
  await get(() => __game.select(__game.G.units.filter((u) => u.owner === 0 && u.type === 'intern'))); await press('#card [data-id="build:pool"]');
  if (phone) await press('#p-build'); else { const s = await get(() => { const g = __game, h = g.G.players[0].start, q = g.control.suggest('pool', h.x, h.y); return g.view.project(q.x, g.view.ter.heightAt(q.x, q.y), q.y); }); await page.mouse.move(s.x, s.y); await point(s); }
  ok(await get(() => __game.G.buildings.some((b) => b.owner === 0 && b.type === 'pool')), 'a Breeding Pool is placed');
  if (!phone) { const b = await get(() => { const g = __game, s = g.view.screenOf(g.G.units.find((u) => u.owner === 0 && u.type === 'ceo')); g.control.set([]); return s; }); await page.mouse.move(b.x - 30, b.y - 30); await page.mouse.down(); await page.mouse.move(b.x + 10, b.y + 10); await page.mouse.move(b.x + 30, b.y + 30); await page.mouse.up(); ok(await get(() => __game.control.lead) === 'ceo', 'a box selects who is inside it'); const g = await get(() => { const c = __game.G.units.find((u) => u.owner === 0 && u.type === 'ceo'); return __game.view.project(c.x - 3, 0, c.y + 3); }); await page.mouse.click(g.x, g.y, { button: 'right' }); ok(await get(() => { const o = __game.G.units.find((u) => u.owner === 0 && u.type === 'ceo').order; return !!o && o.type === 'move'; }), 'right click sends them there'); }
  await press('#b-menu'); ok(await page.locator('#pause .haveanapp-byline').isVisible() && await get(() => __game.state) === 'pause', 'the break menu stops the clock'); await press('#resume');
  const wide = await get(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#hud button')].filter((b) => b.offsetParent).every((b) => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; })); ok(wide, 'every control is on the screen');
  await get(() => { __game.opt.speed = 1; for (const b of __game.G.buildings) if (b.owner === 1) b.hp = 1; for (const h of __game.G.buildings.filter((b) => b.owner === 1)) { h.hitT = 0; __game.G.units.filter((u) => u.owner === 0).forEach((u, i) => { u.x = h.x + 3.2; u.y = h.y + i * 0.4; __game.G.units.length; }); } __game.control.set(__game.G.units.filter((u) => u.owner === 0)); __game.control.cmd({ type: 'attack', ids: __game.control.unitIds(), target: __game.G.buildings.find((b) => b.owner === 1).id }); });
  await until(() => __game.state === 'results'); ok(await get(() => __game.G.over.how) === 'murder' && await page.locator('#r-next').isVisible(), 'destroying the rival ends the night and offers the next deal');
  const s = await get(() => [JSON.parse(localStorage.getItem('murders-acquisitions.rts.v1')), localStorage.getItem('murders-acquisitions.v2')]); ok(s[0].deals.orientation.murder === true && s[1] === '{"mine":1}', 'the win is saved and the original game’s save is untouched');
  assert.deepStrictEqual(errors, [], `${name}: no errors`);
}
// one file lost on the way: the page says so and offers another go
async function lost() { const page = await browser.newPage(); await page.route('**/game/sim.js', (r) => r.fulfill({ status: 403, body: '' })); await page.goto(`http://localhost:${server.address().port}/`, { waitUntil: 'commit' }); await page.locator('#error button').waitFor({ timeout: 15000 }); assert.ok(await page.locator('#boot').isHidden(), 'a lost file is reported'); console.log('  a lost file is reported, with a way to try again'); await page.close(); }
const only = process.argv[2]; let failed = null;
try { await Promise.all([only !== 'phone' && play('desktop', false), only !== 'desktop' && play('phone', true), only !== 'phone' && lost()]); assert.deepStrictEqual(missing, [], 'nothing is missing'); console.log('rts smoke ok'); } catch (e) { failed = e; }
await browser.close(); server.close(); if (failed) { console.error(failed.message); process.exit(1); }
