// ZERO HOUR boot. Builds the game context G, loads the systems listed below (in order), assets, then the world.
// A system that is not on disk yet is skipped with a warning, so streams can land independently.
// Contracts for every system: docs/CONTRACTS.md.
import { createBus } from './core/bus.js';
import { store, createProfiles } from './core/store.js';
import { createSettings } from './core/settings.js';
import { createFlags, createCharge } from './core/state.js';
import { createInput } from './core/input.js';
import { createLoop } from './core/loop.js';
import { createAssets } from './core/assets.js';
import { params, DEV, nextFrame } from './core/util.js';

// [name, module path]. Order is init order. Each module default-exports a system object.
const SYSTEMS = [
  ['gfx', './render/gfx.js'],
  ['mats', './render/materials.js'],
  ['audio', './audio/audio.js'],
  ['physics', './world/physics.js'],
  ['interact', './game/interact.js'],
  ['kit', './world/kit.js'],
  ['world', './world/district.js'],
  ['nav', './ai/nav.js'],
  ['vfx', './render/vfx.js'],
  ['player', './player/player.js'],
  ['weapons', './player/weapons.js'],
  ['abilities', './player/abilities.js'],
  ['enemies', './ai/enemies.js'], ['boss', './ai/boss.js'],
  ['math', './math/engine.js'],
  ['wrist', './puzzle/wrist.js'],
  ['puzzles', './puzzle/puzzles.js'],
  ['campaign', './game/campaign.js'],
  ['shop', './puzzle/shop.js'],
  ['life', './life/life.js'],
  ['hud', './ui/hud.js'],
  ['ui', './ui/menus.js'],
];

const boot = {
  root: document.getElementById('boot'),
  bar: document.getElementById('boot-bar'),
  status: document.getElementById('boot-status'),
  error: document.getElementById('boot-error'),
  p: 0,
  set(to, text) { const p = (this.p = Math.max(this.p, to)); if (this.bar) this.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, p))})`; if (text && this.status) this.status.textContent = text; G.bus?.emit('boot:progress', { p, text }); },
  fail(msg) { if (this.error) { this.error.hidden = false; this.error.textContent = msg; } if (this.status) this.status.textContent = ''; },
  done() { this.root?.classList.add('done'); setTimeout(() => this.root?.remove(), 900); },
};

const G = (window.__ZH = {
  version: '1.0.0', dev: DEV, params, ready: false,
  state: { mode: 'boot' },
  canvas: document.getElementById('gl'),
  uiRoot: document.getElementById('ui'),
  missing: [],
});
G.bus = createBus();
G.store = store;
G.settings = createSettings(G.bus);
G.save = createProfiles(G.bus);
G.flags = createFlags(G.bus);
G.charge = createCharge(G.bus);
G.input = createInput(G.canvas, G.bus, G.settings);
G.assets = createAssets('assets/', G.bus);
G.loop = createLoop(G);
/** Switch game mode: 'boot' | 'title' | 'play' | 'paused' | 'menu' | 'terminal' | 'cutscene'. Only 'play' and 'cutscene' simulate. */
G.setMode = (mode) => { const prev = G.state.mode; if (prev === mode) return; G.state.mode = mode; G.bus.emit('game:mode', { mode, prev }); };
/** Session control. UI calls start({ newGame } | { continue } | { mission, checkpoint }); systems listen for 'session:start'. */
G.session = {
  active: false,
  start(opts = {}) { this.active = true; for (const s of G.loop.systems) s.start?.(G, opts); G.bus.emit('session:start', opts); G.setMode('play'); },
  end() { this.active = false; G.bus.emit('session:end', {}); for (const s of G.loop.systems) s.reset?.(G); G.setMode('title'); },
};
G.advance = (seconds, h) => G.loop.advance(seconds, h);

function compatible() {
  try {
    const c = document.createElement('canvas');
    if (!c.getContext('webgl2')) return 'This game needs WebGL 2. Update your browser or turn on hardware acceleration, then reload.';
  } catch { return 'Graphics could not start in this browser.'; }
  if (!('pointerLockElement' in document)) return 'This game needs mouse capture (pointer lock), which this browser does not offer. Play on a desktop browser.';
  return null;
}

/** On a phone or tablet: say what is missing before 50 MB of game are fetched. Resolves if the player goes on anyway. */
function touchOnly() {
  if (DEV || !matchMedia('(hover: none) and (pointer: coarse)').matches) return null;
  boot.fail('');
  boot.error.classList.add('note');
  const p = document.createElement('p'), back = document.createElement('a'), go = document.createElement('button');
  p.textContent = 'ZERO HOUR is played with a keyboard, and a mouse or a trackpad. Open this page on a desktop or laptop computer.';
  back.href = './'; back.textContent = 'About the game'; go.type = 'button'; go.textContent = 'I have them connected';
  boot.error.append(p, back, go);
  return new Promise((resolve) => go.addEventListener('click', () => { boot.error.hidden = true; boot.error.replaceChildren(); resolve(); }));
}

async function main() {
  const bad = compatible();
  if (bad) { boot.fail(bad); return; }
  await touchOnly();
  boot.set(0.02, 'Reading manifest');
  await G.assets.init();

  // import systems in parallel; keep order
  const only = params.get('only')?.split(',');
  const mods = await Promise.all(SYSTEMS.map(async ([name, path]) => {
    if (only && !only.includes(name) && name !== 'gfx' && name !== 'physics') return null;
    if (params.get('no')?.split(',').includes(name)) return null;
    try { return (await import(path)).default; }
    catch (e) {
      const notFound = /Failed to fetch|404|error loading|Importing a module script failed/i.test(String(e?.message || e));
      if (notFound) G.missing.push(name); else { console.error(`[boot] system "${name}" failed to import`, e); G.missing.push(name + '!'); }
      return null;
    }
  }));
  const systems = mods.filter(Boolean);

  G.bus.on('assets:progress', ({ loaded, total }) => boot.set(0.05 + 0.5 * (total ? loaded / total : 1), 'Loading assets'));
  for (let i = 0; i < systems.length; i++) {
    const s = systems[i];
    boot.set(0.05 + 0.15 * (i / systems.length), 'Starting systems');
    try { await s.init?.(G); G.loop.add(s); }
    catch (e) { console.error(`[boot] system "${s.name}" failed to init`, e); G.missing.push(s.name + '!'); }
  }
  await G.assets.preload('core');
  await nextFrame();

  boot.set(0.6, 'Building the district');
  if (params.has('arena') || !G.world?.build) {
    const arena = await import('./dev/arena.js');
    arena.build(G); G.state.arena = true;
  } else {
    await G.world.build((p, text) => boot.set(0.6 + 0.35 * p, text || 'Building the district'));
    if (!G.physics.ready) G.physics.build();
    try { (await import('./world/patrols.js')).default(G); } catch (e) { console.error('[boot] street patrols failed', e); }
  }
  for (const s of G.loop.systems) { try { await s.ready?.(G); } catch (e) { console.error(`[boot] system "${s.name}" failed in ready()`, e); } }

  if (!G.player || params.has('fly')) { const fly = (await import('./dev/flycam.js')).default; fly.init(G); G.loop.add(fly); }
  if (G.missing.length) console.warn('[boot] systems not loaded:', G.missing.join(', '));

  boot.set(1, 'Ready');
  G.loop.start();
  G.ready = true;
  G.bus.emit('boot:ready', {});
  boot.done();
  // The UI stream owns the title screen: it listens for 'boot:ready'. Without it (or with ?dev), drop straight into play.
  if (DEV || !G.ui?.showTitle) {
    const sp = params.get('spawn')?.split(',').map(Number);
    G.session.start({ dev: true, mission: params.get('mission') || null, checkpoint: params.get('cp') || null, spawn: sp || null });
    if (DEV) { G.input.setContext('game'); if (params.has('vlock')) G.input.setVirtualLock(true); }
  } else G.setMode('title');
}
main().catch((e) => { console.error(e); boot.fail('ZERO HOUR could not start: ' + (e?.message || e)); });
