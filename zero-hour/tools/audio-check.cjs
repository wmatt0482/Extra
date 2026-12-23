#!/usr/bin/env node
// Headless check of the audio stream. Nobody can listen here, so everything is verified by measurement.
//   node tools/audio-check.cjs [--base http://localhost:8700] [--wav dir] [--json file] [--all] [--skip-bank] [--skip-live] [--skip-flow]
// Phase 1 (dev/audio.html?check=1): renders every variation of every sound and each music state through an
//   OfflineAudioContext, measures duration, peak, loudness, spectral centroid, attack and band energy, and asserts
//   per-category rules, bar-aligned music transitions and a clean mix through the real bus graph.
// Phase 2 (play.html?dev=1&arena=1&vlock=1): starts the live system inside the game, fires events at it and checks
//   voice pooling, stealing, culling, occlusion, pause, slow motion, music following combat, and release.
// Phase 3 (play.html, the real district): title screen, new session, walking and firing through the real player
//   systems, pause, session end.
// --wav writes a selection of rendered sounds, every music state and the mix scene as WAV files.
// Exit code 1 if any assertion fails or the audio system logs a console error.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) args[a.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true; }
const base = args.base || 'http://localhost:8700';
const pad = (s, n) => String(s).padEnd(n), num = (v, n = 7) => String(v).padStart(n);

const LIVE = `
const out = {}, A = G.audio, b = G.bus, wait = (ms) => new Promise((r) => setTimeout(r, ms));
out.unlock = await A.unlock(); await A.whenLoaded();
const snap = () => { const d = A.debug(), v = d.voices; return { spatial: v.spatialBusy + '/' + v.spatial, flat: v.flatBusy + '/' + v.flat, loops: d.loopsPlaying + '/' + d.loops, started: d.started, ended: d.ended, stolen: d.stolen, culled: d.culled, dropped: d.dropped, occluded: d.occluded, music: d.music.state, zone: d.ambience.kind, reverb: d.space, slow: d.slow, world: d.worldOn }; };
// the real player systems: walk, jump and fire through the input layer, in slices so audio time passes too
const seen = { 'player:footstep': 0, 'player:jump': 0, 'player:land': 0, 'weapon:fire': 0, 'hit:world': 0 }; for (const k in seen) b.on(k, () => { seen[k]++; });
const s0 = A.debug().started, run = async (n) => { for (let i = 0; i < n; i++) { G.advance(0.1); await wait(45); } };
if (G.player) { G.input.setVirtual('moveF', true); await run(25); G.input.setVirtual('moveF', false); G.input.tap('jump'); await run(12); G.input.setVirtual('fire', true); await run(6); G.input.setVirtual('fire', false); await run(3); }
out.realPlay = { ...seen, sounds: A.debug().started - s0 };
if (G.player?.teleport) G.player.teleport({ x: -18, y: 0.1, z: -10.5 }, 0);
G.advance(0.3);
const c = G.camera.position, P = (dx, dy, dz) => ({ x: c.x + dx, y: c.y + dy, z: c.z + dz });
out.listener = { x: +c.x.toFixed(1), y: +c.y.toFixed(1), z: +c.z.toFixed(1) };
// positioned emitters exactly as the world kit registers them (its four sound kinds), one out of range, one gated by a power zone
{
  const l0 = A.debug().loopsPlaying, e0 = A.debug().ambience.emitters, lp = () => A.debug().loopsPlaying - l0;
  const hs = ['steam', 'fire', 'electric', 'drip'].map((kind, i) => A.ambience.addEmitter({ pos: P(4 + i, -0.5, 1), kind, radius: kind === 'fire' ? 9 : 12, volume: 0.6 }));
  hs.push(A.ambience.addEmitter({ pos: P(300, 0, 0), kind: 'steam', radius: 12 }));
  G.flags.set('power.audiocheck', false);
  hs.push(A.ambience.addEmitter({ pos: P(5, 0, 3), kind: 'transformer', radius: 14, zone: 'audiocheck', power: 'on' }));
  G.advance(0.5); await wait(200);
  const em = { registered: A.debug().ambience.emitters - e0, playing: lp() };
  G.flags.set('power.audiocheck', true); G.advance(0.5); await wait(200); em.playingPowered = lp();
  G.player?.teleport?.({ x: 30, y: 0.1, z: 12 }, 0); G.advance(0.6); await wait(400); em.playingFarAway = lp();
  G.player?.teleport?.({ x: -18, y: 0.1, z: -10.5 }, 0); G.advance(0.6); await wait(200); em.playingBack = lp();
  for (const h of hs) h.stop(); G.flags.set('power.audiocheck', false); G.advance(0.3); await wait(400);
  em.left = A.debug().ambience.emitters - e0; out.emitters = em;
}
out.start = snap();
// a burst of canonical events
for (let i = 0; i < 12; i++) b.emit('weapon:fire', { id: 'carbine', pos: P(0, 0, 0), dir: { x: 0, y: 0, z: -1 }, overcharged: false });
for (const s of ['concrete', 'metal', 'grass', 'water']) b.emit('player:footstep', { pos: P(0, -1.6, 0), surface: s, speed: 4.6, crouched: false });
const drone = { type: 'drone', pos: P(6, 2, 4), alive: true };
b.emit('enemy:spawn', { enemy: drone, type: 'drone', pos: drone.pos }); b.emit('enemy:alert', { enemy: drone, type: 'drone', pos: drone.pos }); b.emit('enemy:fire', { enemy: drone, type: 'drone', pos: drone.pos });
b.emit('door:opened', { id: 'x', pos: P(2, 0, 3) }); b.emit('pickup', { kind: 'cell', amount: 20, pos: P(0, 0, 1) }); b.emit('objective', { text: 'Test' }); b.emit('checkpoint', { id: 'a' });
b.emit('radio', { who: 'JUNO', id: 'juno', text: 'Test line.', duration: 2 });
G.advance(0.05); out.burst = snap();
// culling: far beyond every cull distance
const before = A.debug().culled; out.farPlays = A.play('hit_metal', { pos: P(0, 0, 900) }).playing; out.culled = A.debug().culled - before;
// occlusion: the arena has a 3 m block between x -31.5 and -23.5 at z -13.5..-7.5; the listener stands east of it
const o0 = A.debug().occluded; A.play('rob_trooper_alert', { pos: { x: -36, y: 1.2, z: -10.5 } }); const o1 = A.debug().occluded; A.play('rob_hound_alert', { pos: P(8, 0, 0) }); out.occlusion = { behindBlock: o1 - o0, inTheOpen: A.debug().occluded - o1 };
// pool: more distinct simultaneous sounds than the pool holds
const names = A.names.filter((n) => /^(hit_|rob_.*_(step|servo|hurt|alert|lost|windup|down)|door_|sparks|steam)/.test(n)); let refused = 0;
for (let i = 0; i < names.length; i++) if (!A.play(names[i], { pos: P(Math.cos(i) * 6, 0, Math.sin(i) * 6) }).playing) refused++;
G.advance(0.05); out.flood = { requested: names.length, refused, ...snap() };
// pause: world one-shots freeze, interface sounds still play, new world sounds are refused
const long = A.play('explosion_large', { pos: P(0, 0, 5) });
G.setMode('paused'); G.advance(0.1);
out.paused = { frozenStillHeld: long.playing, uiPlays: A.play('ui_click').playing, worldRefused: !A.play('hit_metal', { pos: P(0, 0, 2) }).playing, world: A.debug().worldOn };
G.setMode('play'); G.advance(0.1);
// slow motion
G.time.setScale('focus', 0.35); G.advance(0.6); out.slowAt035 = A.debug().slow; G.time.clearScale('focus'); G.advance(1.2); out.slowAfter = A.debug().slow;
// zone and music follow the game
b.emit('zone:enter', { zone: 'tunnels', ambience: 'underground' }); b.emit('combat:state', { state: 'combat', hostiles: 4 });
await wait(4400); G.advance(0.1); out.combat = snap();
b.emit('combat:state', { state: 'calm', hostiles: 0 }); b.emit('enemy:destroyed', { enemy: drone, type: 'drone', pos: drone.pos }); drone.alive = false; b.emit('radio:end', {});
await wait(7500); G.advance(0.5); out.afterFight = snap();
G.audio.music.setState('boss'); await wait(2300); G.advance(0.1); out.boss = A.debug().music.state; G.audio.music.setState('explore');
return out;`;

const FLOW = `
const out = {}, A = G.audio, b = G.bus, wait = (ms) => new Promise((r) => setTimeout(r, ms)), D = () => A.debug();
out.bootMode = G.state.mode;
out.unlock = await A.unlock(); await A.whenLoaded();
await wait(2600); G.advance(0.05);
let d = D(); out.title = { mode: G.state.mode, music: d.music.state, world: d.worldOn, zone: d.ambience.kind };
const s0 = d.started; b.emit('ui:hover', {}); b.emit('ui:click', {}); out.uiSounds = D().started - s0;
const seen = {}; for (const ev of ['player:footstep', 'player:jump', 'player:land', 'weapon:fire', 'weapon:empty', 'hit:world', 'zone:enter', 'radio', 'objective', 'mission:start']) { seen[ev] = 0; b.on(ev, () => { seen[ev]++; }); }
G.session.start({ newGame: true, dev: true }); G.input.setContext?.('game'); G.input.setVirtualLock?.(true);
G.advance(0.5); await wait(2600); G.advance(0.1);
d = D(); out.session = { mode: G.state.mode, music: d.music.state, zone: d.ambience.kind, reverb: d.space, emitters: d.ambience.emitters, loops: d.loopsPlaying + '/' + d.loops, world: d.worldOn };
const s1 = d.started;
if (G.player) {
  G.input.setVirtual('moveF', true); G.advance(2.5); G.input.setVirtual('moveF', false);
  G.input.setVirtual('jump', true); G.advance(0.1); G.input.setVirtual('jump', false); G.advance(1.2);
  G.input.setVirtual('fire', true); G.advance(0.6); G.input.setVirtual('fire', false); G.advance(0.3);
}
out.events = seen; out.soundsFromPlay = D().started - s1;
// emitters registered once must survive the session ending and play again in the next one. Wide radius: until the
// district sectors exist the player has no ground here and keeps moving through fall recovery.
const c = G.camera.position, e0 = D().ambience.emitters, l0 = D().loopsPlaying;
const hs = ['steam', 'fire', 'electric', 'drip'].map((kind, i) => A.ambience.addEmitter({ pos: { x: c.x + i - 1.5, y: c.y, z: c.z - 3 }, kind, radius: 90, volume: 0.6 }));
G.advance(0.5); await wait(300);
out.emitters = { registered: D().ambience.emitters - e0, playing: D().loopsPlaying - l0 };
G.setMode('paused'); G.advance(0.1); out.paused = { world: D().worldOn, music: D().music.state };
G.setMode('play'); G.advance(0.1);
G.session.end(); G.advance(0.1); await wait(2600); G.advance(0.1);
d = D(); out.ended = { mode: G.state.mode, music: d.music.state, world: d.worldOn, spatialBusy: d.voices.spatialBusy, flatBusy: d.voices.flatBusy, loopsPlaying: d.loopsPlaying, enemyLoops: d.enemyLoops, emittersKept: d.ambience.emitters - e0 };
// second session in the same page (quit to title, then continue): beds and the registered emitters must come back
G.session.start({ dev: true }); G.input.setVirtualLock?.(true); G.advance(0.6); await wait(2600); G.advance(0.3); await wait(300);
d = D(); out.again = { mode: G.state.mode, music: d.music.state, zone: d.ambience.kind, world: d.worldOn, loopsPlaying: d.loopsPlaying, emittersPlaying: d.loopsPlaying - l0 };
for (const h of hs) h.stop();
G.session.end(); G.advance(0.1);
return out;`;

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const failures = [], report = {};
  const watch = (page, errors) => {
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text() + ' @ ' + (m.location()?.url || '')); else if (m.type() === 'warning' && /\[audio\]/.test(m.text())) errors.push('[warn] ' + m.text()); });
    page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  };
  const mine = (e) => /\[audio\]|\/audio\/|dev\/audio|audio-/.test(e) && !/404|Failed to load resource/.test(e);

  if (!args['skip-bank']) {
    const page = await browser.newPage(), errors = []; watch(page, errors);
    if (args.wav) { fs.mkdirSync(args.wav, { recursive: true }); await page.exposeFunction('__saveWav', (name, b64) => { fs.writeFileSync(path.join(args.wav, name + '.wav'), Buffer.from(b64, 'base64')); }); }
    await page.goto(base + '/dev/audio.html?check=1', { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!window.__audioCheck, null, { timeout: 60000 });
    const r = report.bank = await page.evaluate(() => window.__audioCheck);
    await page.close();
    if (r.error) { failures.push('check page: ' + r.error); }
    else {
      console.log(pad('name', 26) + ' v ' + pad('cat', 10) + ' dur s  peak dB  rms dB loud dB  centr Hz  atk ms  low%  high%');
      for (const x of r.rows) if (args.all || x.v === 0 || x.flags.length) console.log(pad(x.name, 26) + ' ' + x.v + ' ' + pad(x.cat, 10) + num(x.dur.toFixed(2), 6) + num(x.peakDb, 9) + num(x.rmsDb, 8) + num(x.loudDb, 8) + num(x.centroid, 10) + num(x.attackMs, 8) + num(x.low, 6) + num(x.high, 7) + (x.flags.length ? '  ' + x.flags.join(' ') : ''));
      console.log('\nper category        n   total s  shortest  longest  mean loud dB  mean centroid Hz  slowest attack ms');
      for (const [k, c] of Object.entries(r.cats)) console.log(pad(k, 16) + num(c.n, 5) + num(c.sec, 10) + num(c.minDur, 10) + num(c.maxDur, 9) + num(c.loud, 14) + num(c.cen, 18) + num(c.atk, 19));
      console.log('\nmusic state  bars  peak dB  rms dB loud dB  centr Hz  low%  high%  onsets/s  in key %  on 16th grid %  (onsets)');
      for (const m of r.music) console.log(pad(m.state, 12) + num(m.bars, 5) + num(m.peakDb, 9) + num(m.rmsDb, 8) + num(m.loudDb, 8) + num(m.centroid, 10) + num(m.low, 6) + num(m.high, 7) + num(m.onsets, 10) + num(m.inKey, 10) + num(m.onGrid, 16) + num(m.gridN, 10));
      console.log('\nmusic transitions (requested mid-bar; each must land on a bar line)');
      for (const t of r.transitions) console.log(`  ${pad(t.from + ' > ' + t.to, 22)} at ${num(t.time, 7)} s = bar ${num(t.bar, 7)}   ${t.offMs} ms off`);
      console.log('\nmix scene through the real bus graph (offline):', JSON.stringify(r.scene));
      console.log(`\n${r.rows.length} buffers measured through OfflineAudioContext in ${r.bankMs} ms; whole check ${r.totalMs} ms; wav files written: ${r.wav.length}`);
      for (const f of r.failures) failures.push(f);
    }
    for (const e of errors) failures.push('console (check page): ' + e);
    report.bankErrors = errors;
  }

  if (!args['skip-live']) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = []; watch(page, errors);
    await page.goto(base + '/play.html?dev=1&arena=1&vlock=1', { waitUntil: 'load', timeout: 120000 });
    try { await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 180000 }); } catch { failures.push('live: game never became ready'); }
    let r = null;
    try { r = await page.evaluate(`(async () => { const G = window.__ZH; ${LIVE} })()`); } catch (e) { failures.push('live eval: ' + e.message); }
    const missing = await page.evaluate(() => window.__ZH?.missing);
    await page.close();
    report.live = r; report.liveErrors = errors; report.missing = missing;
    console.log('\nlive system in play.html?dev=1&arena=1&vlock=1');
    if (r) {
      for (const [k, v] of Object.entries(r)) console.log('  ' + pad(k, 12) + JSON.stringify(v));
      const n = (s) => +String(s).split('/')[0], cap = (s) => +String(s).split('/')[1];
      if (!r.unlock) failures.push('live: AudioContext did not start');
      const em = r.emitters;
      if (em.registered !== 6 || em.playing !== 4 || em.playingPowered !== 5 || em.playingFarAway !== 0 || em.playingBack !== 5 || em.left !== 0) failures.push('live: emitters (4 near, 1 far, 1 power-gated) ' + JSON.stringify(em));
      const rp = r.realPlay, expected = rp['player:footstep'] + rp['player:jump'] + rp['weapon:fire'];
      if (expected > 0 && rp.sounds < expected * 0.8) failures.push(`live: the player made ${expected} step, jump and fire events but only ${rp.sounds} sounds started`);
      if (r.farPlays || r.culled !== 1) failures.push('live: a sound 900 m away was not culled');
      if (G_HAS_PHYSICS(r) && (r.occlusion.behindBlock !== 1 || r.occlusion.inTheOpen !== 0)) failures.push('live: occlusion wrong ' + JSON.stringify(r.occlusion));
      if (cap(r.flood.spatial) > 28) failures.push('live: spatial pool grew past its cap');
      if (!(r.flood.stolen > 0 || r.flood.dropped > 0)) failures.push('live: flooding the pool neither stole nor dropped a voice');
      if (!r.paused.frozenStillHeld || !r.paused.uiPlays || !r.paused.worldRefused || r.paused.world) failures.push('live: pause behaviour wrong ' + JSON.stringify(r.paused));
      if (!(r.slowAt035 < 0.75 && r.slowAt035 > 0.6) || r.slowAfter !== 1) failures.push('live: slow motion pitch wrong');
      if (r.combat.music !== 'combat' || r.combat.zone !== 'underground' || r.combat.reverb !== 'underground') failures.push('live: music / zone did not follow the game ' + JSON.stringify(r.combat));
      if (r.afterFight.music !== 'explore') failures.push('live: music did not return to explore');
      if (r.boss !== 'boss') failures.push('live: scripted boss state did not arrive within a bar');
      if (n(r.afterFight.spatial) > 2 || n(r.afterFight.flat) > n(r.afterFight.loops) + 2) failures.push('live: voices not released ' + JSON.stringify(r.afterFight));
      if (r.afterFight.ended < r.afterFight.started - n(r.afterFight.loops) - 3) failures.push('live: started and ended counts do not match');
    }
    const own = errors.filter(mine), other = errors.filter((e) => !mine(e));
    console.log(`  console: ${own.length} from the audio stream, ${other.length} from elsewhere${missing?.length ? ' (systems not present yet: ' + missing.join(', ') + ')' : ''}`);
    for (const e of other.slice(0, 12)) console.log('    other: ' + e.slice(0, 160));
    for (const e of own) failures.push('console (live): ' + e);
  }
  if (!args['skip-flow']) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = []; watch(page, errors);
    await page.goto(base + '/play.html', { waitUntil: 'load', timeout: 180000 });
    try { await page.waitForFunction(() => window.__ZH && window.__ZH.ready, null, { timeout: 420000 }); } catch { failures.push('flow: game never became ready'); }
    let r = null;
    try { r = await page.evaluate(`(async () => { const G = window.__ZH; ${FLOW} })()`); } catch (e) { failures.push('flow eval: ' + e.message); }
    const missing = await page.evaluate(() => window.__ZH?.missing);
    await page.close();
    report.flow = r; report.flowErrors = errors;
    console.log('\ntitle screen, new session, play, pause, end in play.html (the real district)');
    if (r) {
      for (const [k, v] of Object.entries(r)) console.log('  ' + pad(k, 14) + JSON.stringify(v));
      if (r.bootMode === 'title' && (r.title.music !== 'title' || r.title.world)) failures.push('flow: title screen should play the title theme with the world silent ' + JSON.stringify(r.title));
      if (r.uiSounds < 2) failures.push('flow: interface sounds did not play on the title screen');
      if (r.session.music !== 'explore' || !r.session.world || r.session.zone === 'silence') failures.push('flow: session did not start explore music and ambience ' + JSON.stringify(r.session));
      const ev = r.events.playerFootstep ?? r.events['player:footstep'];
      if (ev > 0 && r.soundsFromPlay < ev) failures.push(`flow: ${ev} footstep events but only ${r.soundsFromPlay} sounds started`);
      if (r.paused.world) failures.push('flow: world audio kept running while paused');
      if (r.emitters.registered !== 4 || r.emitters.playing !== 4) failures.push('flow: emitters did not start ' + JSON.stringify(r.emitters));
      if (r.ended.emittersKept !== 4) failures.push('flow: session end dropped registered emitters');
      if (r.again.music !== 'explore' || !r.again.world || r.again.emittersPlaying !== 4) failures.push('flow: second session did not bring beds and emitters back ' + JSON.stringify(r.again));
      if (r.ended.music !== 'title' || r.ended.world || r.ended.spatialBusy > 0 || r.ended.enemyLoops > 0) failures.push('flow: session end left audio behind ' + JSON.stringify(r.ended));
    }
    const own = errors.filter(mine), other = errors.filter((e) => !mine(e));
    console.log(`  console: ${own.length} from the audio stream, ${other.length} from elsewhere${missing?.length ? ' (systems not present yet: ' + missing.join(', ') + ')' : ''}`);
    for (const e of other.slice(0, 8)) console.log('    other: ' + e.slice(0, 160));
    for (const e of own) failures.push('console (flow): ' + e);
  }
  await browser.close();
  if (args.json) fs.writeFileSync(args.json, JSON.stringify(report, null, 1));
  console.log(failures.length ? `\nFAILED (${failures.length})\n  ` + failures.join('\n  ') : '\nALL CHECKS PASSED');
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
function G_HAS_PHYSICS(r) { return !!r.listener; }
