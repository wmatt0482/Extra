// Dev bench for stream PUZZLES (dev/puzzle.html): the real core (bus, input, saves, flags, charge, loop) with
// no renderer and no world, so terminals, the wrist fallback panel and the shop can be opened in a second.
//   dev/puzzle.html                         index of every terminal type and level
//   dev/puzzle.html?puzzle=keypad&level=5   one terminal        (&seed=, &pid=, &p.<param>=)
//   dev/puzzle.html?wrist=overcharge        the LINK wrist computer (DOM fallback panel)
//   dev/puzzle.html?shop=1                  the shop            (&credits=900)
//   &math=0 keeps the math engine out so the built-in fallback generator is used.
import { createBus } from '../core/bus.js';
import { store, createProfiles } from '../core/store.js';
import { createSettings } from '../core/settings.js';
import { createFlags, createCharge } from '../core/state.js';
import { createInput } from '../core/input.js';
import { createLoop } from '../core/loop.js';
import { params } from '../core/util.js';

const G = (window.__ZH = { version: 'bench', dev: true, params, ready: false, state: { mode: 'boot' }, canvas: document.getElementById('gl'), uiRoot: document.getElementById('ui'), missing: [] });
G.bus = createBus(); G.store = store; G.settings = createSettings(G.bus); G.save = createProfiles(G.bus);
G.flags = createFlags(G.bus); G.charge = createCharge(G.bus); G.input = createInput(G.canvas, G.bus, G.settings);
G.loop = createLoop(G);
G.setMode = (mode) => { const prev = G.state.mode; if (prev === mode) return; G.state.mode = mode; G.bus.emit('game:mode', { mode, prev }); };
G.session = { active: false, start(opts = {}) { this.active = true; for (const s of G.loop.systems) s.start?.(G, opts); G.bus.emit('session:start', opts); G.setMode('play'); } };
G.advance = (seconds, h) => G.loop.advance(seconds, h);

// a stand-in for the 3D view so the overlays have something behind them
function backdrop() {
  const c = G.canvas; c.width = innerWidth; c.height = innerHeight;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#101a26'); g.addColorStop(0.55, '#1a2430'); g.addColorStop(0.56, '#0d1218'); g.addColorStop(1, '#07090c');
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = 'rgba(255,178,36,.5)'; for (let i = 0; i < 40; i++) x.fillRect((i * 97) % c.width, c.height * 0.3 + ((i * 53) % (c.height * 0.24)), 3, 2);
  x.fillStyle = '#5a6673'; x.font = '600 12px monospace'; x.fillText('PUZZLE BENCH  ·  no renderer  ·  dev/puzzle.html', 16, c.height - 16);
}
addEventListener('resize', backdrop); backdrop();

function index() {
  const types = G.puzzles.types, levels = [1, 3, 5, 7, 9];
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;inset:0;overflow:auto;padding:32px 40px;font:14px/1.5 system-ui,sans-serif;color:#e6ebf0;user-select:text';
  const row = (name, links) => `<tr><td style="padding:4px 18px 4px 0;font-weight:600">${name}</td><td>${links.map(([t, u]) => `<a style="color:#ffb224;margin-right:14px" href="${u}">${t}</a>`).join('')}</td></tr>`;
  el.innerHTML = `<h1 style="font:600 22px system-ui;letter-spacing:.2em;margin:0 0 6px">ZERO HOUR · PUZZLE BENCH</h1>
    <p style="color:#8d99a6;margin:0 0 18px">Terminals by type and level, the LINK wrist computer and the shop, on the real core without the renderer.</p>
    <table>${types.map((t) => row(t, levels.map((l) => [`L${l}`, `?puzzle=${t}&level=${l}`]))).join('')}
    ${row('wrist', [['overcharge', '?wrist=overcharge'], ['decrypt', '?wrist=decrypt'], ['cache', '?wrist=cache'], ['full cores', '?wrist=overcharge&cores=6']])}
    ${row('shop', [['Okafor Salvage & Supply', '?shop=1'], ['900 credits', '?shop=1&credits=900']])}</table>`;
  G.uiRoot.append(el);
}

async function main() {
  const list = [];
  if (params.get('math') !== '0') { try { list.push((await import('../math/engine.js')).default); } catch { G.missing.push('math'); } }
  for (const p of ['../puzzle/wrist.js', '../puzzle/puzzles.js', '../puzzle/shop.js']) {
    try { list.push((await import(p)).default); } catch (e) { console.error('[bench] failed to import', p, e); G.missing.push(p); }
  }
  for (const s of list) { try { await s.init?.(G); G.loop.add(s); } catch (e) { console.error(`[bench] ${s.name} init failed`, e); } }
  for (const s of list) { try { await s.ready?.(G); } catch (e) { console.error(`[bench] ${s.name} ready failed`, e); } }
  if (params.has('credits') && G.economy) G.economy.credits = Number(params.get('credits'));
  G.loop.start(); G.ready = true;
  G.input.setContext('game'); G.input.setVirtualLock(true);
  G.session.start({ dev: true });
  if (!['puzzle', 'wrist', 'shop'].some((k) => params.has(k))) index();
}
main().catch((e) => console.error(e));
