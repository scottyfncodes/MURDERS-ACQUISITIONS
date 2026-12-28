// AI against AI, headless: node tests/rts/match.mjs [map] [A] [B] [diffA] [diffB] [seed]
import { createGame, step, valuation } from '../../game/sim.js';
import { createAI, stepAI } from '../../game/ai.js';
export function match(o) {
  const G = createGame({ map: o.map, seed: o.seed, players: o.players }), ais = G.players.filter((p) => p.ai).map((p) => createAI(G, p.i)), ev = {}; let ms = 0, worst = 0;
  while (!G.over && G.t < (o.until || 1600)) { const a = performance.now(); for (const A of ais) stepAI(G, A); step(G); const b = performance.now() - a; ms += b; worst = Math.max(worst, b); for (const e of G.events) { ev[e.type] = (ev[e.type] || 0) + 1; if (o.on) o.on(G, e); } G.events.length = 0; if (o.tick) o.tick(G, ais); }
  return { G, ais, ev, ms, worst };
}
if (process.argv[1].endsWith('match.mjs')) {
  const [map = 'starfish', a = 'aedes', b = 'culex', da = 'associate', db = 'associate', n = '1'] = process.argv.slice(2);
  for (const s of [+n]) {
    const log = []; let nx = 60; const { G, ev, ms, worst } = match({ map, seed: s, players: [{ company: a, ai: da }, { company: b, ai: db }], tick: (G) => { if (G.t >= nx) { nx += 120; log.push(`${Math.round(G.t)}s ` + G.players.map((p) => `[${p.company.short} w${G.units.filter((u) => u.owner === p.i && u.type === 'intern').length} a${G.units.filter((u) => u.owner === p.i && u.type !== 'intern').length} hc${p.used}/${p.cap} $${p.blood | 0}/${p.shares | 0} T${p.tier} as${p.assets} v${Math.round(valuation(G, p.i))}]`).join(' ')); } } });
    console.log(log.join('\n')); console.log(`seed ${s}: ${G.over ? G.players[G.over.winner].company.short + ' by ' + G.over.how : 'none'} at ${Math.round(G.t)}s; hands ${ev.hand} takeovers ${ev.takeover || 0} waves ${ev.wave}; ${(ms / G.tick).toFixed(2)} ms/tick, worst ${worst.toFixed(1)}`); console.log(G.players.map((p) => JSON.stringify(p.stats) + [...p.techs]).join('\n'));
  }
}
