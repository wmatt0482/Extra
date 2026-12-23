#!/usr/bin/env node
// UI stream screenshot runner: drives tools/shot.cjs through every menu screen and HUD situation, one browser
// at a time, at 1280x720 and 1920x1080, using the dev fake (?uifake=1) for systems that are not loaded.
//   node tools/ui-shots.cjs [--out dir] [--only name,name] [--sizes 720,1080] [--url base] [--real 1]
// Default: every fake-state scene (only hud + ui load). --real 1 runs the real-* flows instead: a new game from
// the title screen with every system that has landed and no fake. Exits 1 if any run printed an error.
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const out = args.out || '/tmp/claude-0/s/395571569114/scratchpad/ui/shots';
const base = args.url || 'http://localhost:8700/play.html';
const q = '?only=hud,ui&uifake=1';
fs.mkdirSync(out, { recursive: true });

// helpers available inside every --eval
const PRE = `
const key = (code, opts = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: opts.key || code, bubbles: true, cancelable: true, ...opts }));
const click = (sel) => { const n = typeof sel === 'string' ? document.querySelector(sel) : sel; if (n) n.click(); return !!n; };
const byText = (t, root = document) => Array.from(root.querySelectorAll('button')).find((b) => b.textContent.trim().toLowerCase().startsWith(t.toLowerCase()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = () => { if (!G.save.active()) G.save.create('Mia'); G.save.slice('prefs', { combat: 'standard', mathGrade: 5, mathAuto: true, skills: [] }); };
const menu = () => { key('Enter'); };
`;
const play = `profile(); G.uiFake.play(); await sleep(60);`;
const SCENES = {
  'boot': { url: base + q + '&uibootfreeze=1', js: `await sleep(1300); return !!document.getElementById('boot')`, wait: 300 },
  'title-gate': { js: `return G.ui.current` },
  'title': { js: `menu(); return G.ui.current` },
  'title-continue': { js: `profile(); G.ui.showTitle({ gate: false }); return document.querySelectorAll('.zh-nav-item').length` },
  'newgame': { js: `menu(); G.ui.open('newgame'); return G.ui.current` },
  'newgame-profile': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('newgame'); key('ArrowRight'); return G.ui.current` },
  'profiles': { js: `profile(); G.save.create('Dad'); G.save.create('Theo'); G.ui.showTitle({ gate: false }); G.ui.open('profiles'); return G.save.list().length` },
  'profiles-dialog': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('profiles'); byText('Remove').click(); return 1` },
  'missions': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('missions'); return G.ui.current` },
  'settings-graphics': { js: `menu(); G.ui.open('settings'); key('ArrowDown'); return G.ui.current` },
  'settings-audio': { js: `menu(); G.ui.open('settings', { tab: 'audio' }); return 1` },
  'settings-controls': { js: `menu(); G.ui.open('settings', { tab: 'controls' }); return 1` },
  'settings-keys': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('settings', { tab: 'controls' }); const b = document.querySelector('[data-action="reload"][data-slot="0"]'); b.scrollIntoView({ block: 'center' }); b.click(); await sleep(30); key('KeyE'); await sleep(30); return JSON.stringify([G.input.bindings().reload, G.input.bindings().interact])` },
  'settings-access': { js: `menu(); G.ui.open('settings', { tab: 'access' }); return 1` },
  'settings-game': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('settings', { tab: 'game' }); click('[data-skill="frac_add"]'); click('[data-skill="percent_of"]'); return JSON.stringify(G.save.slice('prefs').skills)` },
  'settings-large-contrast': { js: `G.settings.set('largeText', true); G.settings.set('highContrast', true); menu(); G.ui.open('settings', { tab: 'access' }); return 1` },
  'parents-gate': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('parents'); return 1` },
  'parents': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('parents'); const i = document.querySelector('.zh-gate input'); const m = /(\\d+) . (\\d+)/.exec(document.querySelector('.zh-gate-sum .zh-num').textContent); i.value = String(m[1] * m[2]); byText('Open').click(); return document.querySelectorAll('.zh-tile').length` },
  'parents-2': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('parents'); const i = document.querySelector('.zh-gate input'); const m = /(\\d+) . (\\d+)/.exec(document.querySelector('.zh-gate-sum .zh-num').textContent); i.value = String(m[1] * m[2]); byText('Open').click(); await sleep(50); document.querySelector('.zh-report').scrollTop = 99999; return 1` },
  'parents-mid': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('parents'); const i = document.querySelector('.zh-gate input'); const m = /(\\d+) . (\\d+)/.exec(document.querySelector('.zh-gate-sum .zh-num').textContent); i.value = String(m[1] * m[2]); byText('Open').click(); await sleep(50); const r = document.querySelector('.zh-report'); r.scrollTop = r.querySelector('.skills').offsetTop - 80; return 1` },
  'achievements-title': { js: `profile(); G.ui.showTitle({ gate: false }); G.ui.open('achievements'); return G.ui.current` },
  'credits': { js: `menu(); G.ui.open('credits'); return 1` },
  'pause': { js: `${play} G.ui.open('pause'); return G.state.mode` },
  'map': { js: `${play} G.ui.open('map'); return G.state.mode` },
  'journal': { js: `${play} G.bus.emit('radio', { who: 'JUNO', text: 'Relay, you there? Power is out across the Breakwater. I need eyes on the Old Town transformer.' }); G.bus.emit('radio', { who: 'WARDEN', text: 'Attention. This district is under protective lockdown. Please remain where you are.' }); G.bus.emit('radio', { who: 'DR. VENN', text: 'If anyone can hear this: the demand table is wrong. It is not an attack.' }); G.ui.open('journal'); return G.ui.current` },
  'journal-radio': { js: `${play} G.bus.emit('radio', { who: 'JUNO', text: 'Relay, you there? Power is out across the Breakwater. I need eyes on the Old Town transformer.' }); G.bus.emit('radio', { who: 'WARDEN', text: 'Attention. This district is under protective lockdown. Please remain where you are.' }); G.bus.emit('radio', { who: 'DR. VENN', text: 'If anyone can hear this: the demand table is wrong. It is not an attack.' }); G.ui.open('journal'); byText('Radio log').click(); return 1` },
  'inventory': { js: `${play} G.ui.open('inventory'); return G.ui.current` },
  'achievements': { js: `${play} G.ui.open('achievements'); return G.ui.current` },
  'hud-calm': { js: `${play} G.uiFake.scene('calm'); G.advance(0.5); return G.state.mode` },
  'hud-combat': { js: `${play} G.uiFake.scene('combat'); G.uiFake.scene('radio'); G.advance(0.3); return G.state.mode` },
  'hud-low': { js: `${play} G.uiFake.scene('low'); G.advance(0.4); return 1` },
  'hud-boss': { js: `${play} G.uiFake.scene('boss'); G.uiFake.scene('feed'); G.advance(0.4); return 1` },
  'hud-mission': { js: `${play} G.uiFake.scene('mission'); G.advance(0.2); return 1`, wait: 1400 },
  'hud-down': { js: `${play} G.uiFake.scene('down'); G.advance(0.2); return 1` },
  'hud-complete': { js: `${play} G.uiFake.scene('complete'); G.advance(0.2); return 1`, wait: 1400 },
  'hud-cinematic': { js: `${play} G.uiFake.scene('cinematic'); G.uiFake.scene('radio'); G.advance(0.3); return G.state.mode`, wait: 900 },
  'hud-colorblind': { js: `G.settings.set('colorblind', 'deuteranopia'); ${play} G.uiFake.scene('combat'); G.uiFake.scene('feed'); G.advance(0.3); return document.documentElement.className + ' | ' + G.uiRoot.className` },
  'hud-scale-small': { js: `G.settings.set('hudScale', 0.8); ${play} G.uiFake.scene('combat'); G.advance(0.3); return 1` },
  'hud-contrast-large': { js: `G.settings.set('largeText', true); G.settings.set('highContrast', true); G.settings.set('hudScale', 1.2); ${play} G.uiFake.scene('combat'); G.uiFake.scene('radio'); G.advance(0.3); return 1` },
};
// the same flows against every system that has landed, with no fake: a real new game from the title screen
const REAL = base + '?vlock=1';
const begin = `key('Enter'); await sleep(150); G.ui.open('newgame'); await sleep(150); const inp = document.querySelector('.zh-menu input[type=text], .zh-menu input:not([type])'); if (inp) { inp.value = 'Mia'; inp.dispatchEvent(new Event('input', { bubbles: true })); } byText('Begin').click(); await sleep(1800);`;
Object.assign(SCENES, {
  'real-title': { url: REAL, js: `key('Enter'); await sleep(200); return JSON.stringify({ mode: G.state.mode, missing: G.missing, nav: Array.from(document.querySelectorAll('.zh-nav-item')).map((b) => b.firstChild.textContent.trim()) })`, wait: 1200 },
  'real-play': { url: REAL, js: `${begin} G.advance?.(0.5); return JSON.stringify({ mode: G.state.mode, cur: G.ui.current, hud: G.hud.visible, locked: G.input.locked, weapon: G.weapons?.current?.name, obj: G.missions?.objective?.text || null, profile: G.save.active()?.name })`, wait: 1200 },
  'real-pause': { url: REAL, js: `${begin} key('Escape'); await sleep(300); return JSON.stringify({ mode: G.state.mode, cur: G.ui.current, nav: Array.from(document.querySelectorAll('.zh-nav-item')).map((b) => b.firstChild.textContent.trim()) })` },
  'real-map': { url: REAL, js: `${begin} key('KeyM'); await sleep(300); return JSON.stringify({ mode: G.state.mode, cur: G.ui.current })` },
  'real-inventory': { url: REAL, js: `${begin} G.ui.open('inventory'); await sleep(300); return G.ui.current` },
  'real-resume': { url: REAL, js: `${begin} key('Escape'); await sleep(300); const a = G.state.mode; byText('Resume').click(); await sleep(400); return JSON.stringify({ paused: a, after: G.state.mode, locked: G.input.locked, cur: G.ui.current })` },
  'real-quit': { url: REAL, js: `${begin} key('Escape'); await sleep(300); byText('Quit').click(); await sleep(200); Array.from(document.querySelectorAll('.zh-dialog button')).pop().click(); await sleep(900); return JSON.stringify({ mode: G.state.mode, cur: G.ui.current, nav: Array.from(document.querySelectorAll('.zh-nav-item')).map((b) => b.firstChild.textContent.trim()) })` },
  'real-settings-game': { url: REAL, js: `key('Enter'); await sleep(150); G.save.create('Mia'); G.ui.open('settings', { tab: 'game' }); await sleep(200); return document.querySelectorAll('[data-skill]').length` },
  'real-parents': { url: REAL, js: `key('Enter'); await sleep(150); G.save.create('Mia'); G.ui.open('parents'); await sleep(100); const i = document.querySelector('.zh-gate input'); const m = /(\\d+) . (\\d+)/.exec(document.querySelector('.zh-gate-sum .zh-num').textContent); i.value = String(m[1] * m[2]); byText('Open').click(); await sleep(200); return document.querySelector('.zh-lede')?.textContent` },
  'real-parents-data': { url: REAL, js: `key('Enter'); await sleep(150); G.save.create('Mia'); const ids = G.math.skills.filter((s) => s.grade <= 5).map((s) => s.id); let n = 0; for (let k = 0; k < 90; k++) { const p = G.math.next({ skill: ids[k % 14], context: 'overcharge', review: false }); try { G.math.record(p, { correct: k % 4 !== 0, ms: 9000 + (k % 7) * 1500, hints: k % 9 === 0 ? 1 : 0 }); n++; } catch (e) { return 'record failed: ' + e.message; } } G.ui.open('parents'); await sleep(100); const i = document.querySelector('.zh-gate input'); const m = /(\\d+) . (\\d+)/.exec(document.querySelector('.zh-gate-sum .zh-num').textContent); i.value = String(m[1] * m[2]); byText('Open').click(); await sleep(200); return n + ' recorded; ' + document.querySelector('.zh-lede')?.textContent` },
  'real-credits': { url: REAL, js: `key('Enter'); await sleep(150); G.ui.open('credits'); await sleep(900); const b = document.querySelector('.zh-credits').parentElement; await sleep(1200); b.scrollTop = b.scrollHeight * 0.3; return document.querySelectorAll('.zh-attr li').length` },
});
// default: every fake-state scene; the real-* flows run with --only, or all of them with --real 1
const only = args.only ? args.only.split(',') : Object.keys(SCENES).filter((n) => !!args.real === n.startsWith('real-'));
const sizes = (args.sizes || '720,1080').split(',').map(Number);
let bad = 0;
for (const h of sizes) {
  const w = Math.round((h * 16) / 9);
  for (const name of only) {
    const sc = SCENES[name]; if (!sc) { console.log('unknown scene', name); continue; }
    const file = path.join(out, `${name}-${h}.png`);
    const r = spawnSync('node', [path.join(__dirname, 'shot.cjs'), '--url', sc.url || base + q, '--out', file, '--w', String(w), '--h', String(h), '--eval', PRE + sc.js, '--wait', String(sc.wait || 700)], { encoding: 'utf8' });
    let info = {}; try { info = JSON.parse(r.stdout); } catch { info = { errors: ['[runner] ' + (r.stdout + r.stderr).slice(0, 300)] }; }
    // peers that have not landed yet show up as 404s; those are not ours to fix
    const errors = (info.errors || []).filter((e) => !/status of 404|manifest\.d\/|\[requestfailed\] .*\/src\/(?!ui\/)|systems not loaded/.test(e));
    if (errors.length) bad++;
    console.log(`${errors.length ? 'FAIL' : 'ok  '} ${name}-${h}  result=${JSON.stringify(info.result)}${errors.length ? '\n     ' + errors.join('\n     ') : ''}`);
  }
}
process.exit(bad ? 1 : 0);
