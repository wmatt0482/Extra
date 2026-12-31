// System 'hud' (stream UI): the in-game HUD. DOM inside G.uiRoot, styled by css/hud.css. It polls the other
// systems with optional chaining, writes to the DOM only when a value changed, and is hidden outside 'play' and
// 'cutscene'. Contract: docs/CONTRACTS.md 5.13. Parts live in src/ui/hud/.
//
// Public: G.hud = {
//   boss: { show({ name, sub?, value?, shielded? }), set(value, { shielded?, sub? }?), hide() },   value is 0..1
//   card(kicker, title, text?, seconds?)     a centred title card (mission start and end use it)
//   visible                                  false while the HUD is hidden
// }
import { el, loadCss, params } from '../core/util.js';
import { icon } from './dom.js';
import { initA11y, noFlash } from './a11y.js';
import { initToasts } from './toasts.js';
import { clock12, playerPose, zoneName, activeMission, missionTag } from './data.js';
import { createCompass } from './hud/compass.js';
import { createCrosshair } from './hud/crosshair.js';
import { createMarkers } from './hud/markers.js';
import { createMinimap } from './hud/minimap.js';

const ABILITY_ICON = { overcharge: 'overcharge', shield: 'shield', focus: 'focus', nova: 'nova' };
const ABILITY_ACTION = { overcharge: 'abilityOvercharge', shield: 'abilityShield', focus: 'abilityFocus', nova: 'abilityNova' };
const ABILITY_ORDER = ['overcharge', 'shield', 'focus', 'nova'];
const PICKUP = { credits: ['credits', 'Credits'], ammo: ['ammo', 'Ammo'], medkit: ['medkit', 'Medkit'], health: ['health', 'Health'], shield: ['shield', 'Shield'], core: ['core', 'Charge core'] };
const pad2 = (n) => (n < 10 ? '0' + n : '' + n);
const scale = (node, v, axis = 'X') => { node.style.transform = `scale${axis}(${Math.max(0, Math.min(1, v)).toFixed(3)})`; };

const SPENT = /^(Empty|Terminal restored)$/;      // nothing left to do there: no key, no hold bar

export default {
  name: 'hud',
  always: true,

  async init(G) {
    loadCss('css/hud.css');
    initA11y(G);
    initToasts(G);
    if (params.has('uifake')) { try { (await import('../dev/ui-fake.js')).install(G); } catch (e) { console.warn('[hud] dev fake not loaded', e); } }

    // ---- build ---------------------------------------------------------------------------------------------
    const compass = createCompass(), cross = createCrosshair(G), marks = createMarkers(G), mini = createMinimap(G);
    const key = (action, fallback) => el('span', { class: 'key', 'data-action': action }, G.input.label(action) || fallback || '');
    const cap = (text, cls = '') => el('span', { class: 'cap ' + cls }, text);

    const state = el('div', { class: 'zh-hud-state cap' }, el('i'), el('span'));
    const bossName = el('span', { class: 'name' }), bossSub = cap('', 'sub'), bossFill = el('i'), bossGhost = el('i', { class: 'ghost' });
    const boss = el('div', { class: 'zh-hud-boss', role: 'status' }, el('div', { class: 'hd' }, bossName, bossSub), el('div', { class: 'bar' }, bossGhost, bossFill));
    const top = el('div', { class: 'zh-hud-top' }, compass.root, state, boss);

    const zone = el('div', { class: 'zh-hud-zone cap shade' });
    const paceFill = el('i'), pace = el('div', { class: 'zh-hud-pace', hidden: '', 'aria-hidden': 'true' }, paceFill);   // distance to the next position check
    mini.root.append(zone, pace);
    const objHead = el('div', { class: 'hd cap shade' }), objMain = el('div', { class: 'main shade' }), objList = el('ul', { class: 'shade' }), objMeter = el('div', { class: 'meter shade', hidden: '' });
    const obj = el('div', { class: 'zh-hud-obj', role: 'status', 'aria-live': 'polite', hidden: '' }, objHead, objMain, objList, objMeter);
    const tl = el('div', { class: 'zh-hud-tl' }, mini.root, obj);

    const hpFill = el('i'), hpGhost = el('i', { class: 'ghost' }), hpNum = el('span', { class: 'num shade' }, '100');
    const shFill = el('i'), shNum = el('span', { class: 'num shade' }, '100');
    const hpRow = el('div', { class: 'rowv hp' }, icon('health'), el('div', { class: 'bar' }, hpGhost, hpFill), hpNum);
    const shRow = el('div', { class: 'rowv sh' }, icon('shield'), el('div', { class: 'bar' }, shFill), shNum);
    const note = el('div', { class: 'zh-hud-note cap shade' });
    const kitMed = el('span', { class: 'shade' }, icon('medkit'), el('b', { class: 'num' }, '0'), key('heal', 'H'));
    const kitCred = el('span', { class: 'shade' }, icon('credits'), el('b', { class: 'num' }, '0'));
    const kit = el('div', { class: 'zh-hud-kit' }, kitMed, kitCred);
    const pips = el('div', { class: 'pips' });
    const linkHint = el('span', { class: 'hint cap shade' }, key('wrist', 'Q'), el('span', null, 'LINK'));
    const cores = el('div', { class: 'zh-hud-cores' }, pips, linkHint);
    const slots = {};
    const abil = el('div', { class: 'zh-hud-abil' }, ABILITY_ORDER.map((id) => {
      const fill = el('u'), costEl = el('span', { class: 'cost' });
      const node = el('div', { class: 'slot', 'data-id': id }, el('div', { class: 'box' }, fill, icon(ABILITY_ICON[id])), el('div', { class: 'ft' }, key(ABILITY_ACTION[id]), costEl));
      slots[id] = { node, fill, costEl, cls: '', cost: -1, rem: -1 };
      return node;
    }));
    const bl = el('div', { class: 'zh-hud-bl' }, abil, cores, el('div', { class: 'zh-hud-vitals' }, note, shRow, hpRow), kit);

    const wName = el('b', { class: 'shade' }), wKind = cap('', 'shade');
    const ammoCur = el('span', { class: 'cur shade' }, '00'), ammoRes = el('span', { class: 'res shade' }, '0');
    const ammo = el('div', { class: 'zh-hud-ammo' }, ammoCur, ammoRes);
    const reloadText = cap('Reload'), reloadFill = el('i');
    const reload = el('div', { class: 'zh-hud-reload shade' }, key('reload', 'R'), reloadText, el('div', { class: 'prog' }, reloadFill));
    const wslots = el('div', { class: 'zh-hud-slots' });
    const br = el('div', { class: 'zh-hud-br' }, reload, ammo, el('div', { class: 'zh-hud-wname' }, wKind, wName), wslots);

    const promptKey = el('span', { class: 'key' }), promptText = el('span'), promptIcon = icon('lock'), holdFill = el('i'), hold = el('div', { class: 'hold', hidden: '' }, holdFill);
    promptIcon.hidden = true;
    const prompt = el('div', { class: 'zh-hud-prompt', role: 'status' }, el('div', { class: 'line' }, promptKey, promptIcon, promptText), hold);
    const linkText = el('span');
    const link = el('div', { class: 'zh-hud-link cap shade' }, key('wrist', 'Q'), linkText);
    const subWho = el('b'), subText = el('span');
    const subs = el('div', { class: 'zh-hud-subs', role: 'status', 'aria-live': 'polite' }, el('p', null, subWho, subText));

    const arcs = el('div', { class: 'zh-hud-arcs', 'aria-hidden': 'true' });
    const arcPool = [];
    for (let i = 0; i < 5; i++) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '-110 -110 220 220');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'M -44 -90 A 100 100 0 0 1 44 -90');
      svg.append(path); arcs.append(svg);
      arcPool.push({ svg, life: 0, x: 0, z: 0, rot: 1e9, anim: null });
    }
    const vig = el('div', { class: 'zh-hud-vig', 'aria-hidden': 'true' });
    const feed = el('div', { class: 'zh-hud-feed', 'aria-hidden': 'true' });
    const tickText = cap('Checkpoint');
    const tick = el('div', { class: 'zh-hud-tick shade' }, icon('checkpoint'), tickText);
    const cardK = cap('', 'k'), cardT = el('h2'), cardP = el('p');
    const card = el('div', { class: 'zh-hud-card', role: 'status' }, cardK, cardT, el('div', { class: 'rule' }), cardP);
    const downK = cap('', 'k'), downT = el('h2'), downFill = el('i'), downP = el('p');
    const down = el('div', { class: 'zh-hud-down', role: 'status' }, downK, downT, el('div', { class: 'bar' }, downFill), downP);
    const skip = el('div', { class: 'zh-hud-skip cap' }, key('interact', 'E'), el('span', null, 'Skip'));

    const game = el('div', { class: 'zh-hud-game' }, vig, marks.root, arcs, cross.root, top, tl, bl, br, prompt, link, feed, tick, card);
    const root = el('div', { class: 'zh-hud off', 'aria-label': 'Heads-up display' }, game, subs, el('div', { class: 'zh-hud-bars' }), skip, down);
    G.uiRoot.prepend(root);

    // ---- state the update loop compares against ---------------------------------------------------------------
    const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    const S = { visible: false, hp: -1, hpMax: -1, sh: -1, low: null, over: null, broken: false, noteT: 0, ammo: -1, res: -2, wid: null, lowAmmo: '', reloading: null, reloadT: 0, reloadDur: 1, owned: '',
      med: -1, cred: -1, cores: -1, coreMax: -1, objSig: null, objText: null, zone: null, zoneT: 0, slow: 0, promptSig: null, promptP: -1, linkSig: null, combat: 'calm', hostiles: 0, stateSig: '',
      subT: 0, subOn: false, cine: false, wrist: null, reboot: false, bossOn: false, bossV: -1, fov: 0 };
    let cardAnim = null, tickAnim = null;

    // ---- small pieces ---------------------------------------------------------------------------------------------
    function showNote(text, red, seconds = 2.2) { note.textContent = text; note.classList.toggle('red', !!red); note.classList.add('on'); S.noteT = seconds; }
    function showCard(kicker, title, text = '', seconds = 4.2) {
      cardK.textContent = kicker; cardT.textContent = title; cardP.textContent = text; cardP.hidden = !text;
      cardAnim?.cancel();
      cardAnim = card.animate([{ opacity: 0, transform: 'translateY(.6em)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, transform: 'none', offset: 0.84 }, { opacity: 0, transform: 'none' }], { duration: seconds * 1000, easing: 'ease-out' });
    }
    function showTick(text) {
      tickText.textContent = text;
      tickAnim?.cancel();
      tickAnim = tick.animate([{ opacity: 0, transform: 'translateX(.6em)' }, { opacity: 1, transform: 'none', offset: 0.1 }, { opacity: 1, transform: 'none', offset: 0.8 }, { opacity: 0, transform: 'none' }], { duration: 2800, easing: 'ease-out' });
    }
    function pickupLine(kind, amount, label) {
      const def = PICKUP[kind]; if (!def) return;                       // weapons and items already raise a toast
      const name = label || def[1];
      // merge with the newest line of the same kind so a pile of credits reads as one number
      const last = feed.lastElementChild;
      if (last && last.dataset.kind === kind && last.dataset.name === name && performance.now() - +last.dataset.at < 1500) {
        const n = +last.dataset.n + (amount || 1); last.dataset.n = n; last.querySelector('b').textContent = '+' + n; last.dataset.at = performance.now(); return;
      }
      const line = el('div', { class: 'shade', 'data-kind': kind, 'data-name': name, 'data-n': amount || 1, 'data-at': performance.now() }, icon(def[0]), el('b', null, '+' + (amount || 1)), el('span', null, name));
      feed.append(line);
      while (feed.children.length > 5) feed.firstElementChild.remove();
      setTimeout(() => line.remove(), 3200);
    }
    function refreshKeys() { for (const k of root.querySelectorAll('.key[data-action]')) { const l = G.input.label(k.dataset.action); if (l && k.textContent !== l) k.textContent = l; } const h = kitMed.querySelector('.key'); if (!('heal' in G.input.bindings())) h.textContent = 'H'; }
    function damageArc(from) {
      if (!from || typeof from.x !== 'number') return;
      let a = arcPool[0]; for (const x of arcPool) if (x.life < a.life) a = x;
      a.x = from.x; a.z = from.z; a.life = 1.3; a.rot = 1e9;
      a.anim?.cancel();
      a.anim = a.svg.animate([{ opacity: 0.95 }, { opacity: 0.8, offset: 0.5 }, { opacity: 0 }], { duration: 1300, easing: 'ease-in' });
    }
    function setVisible(on) {
      if (on === S.visible) return;
      S.visible = on; root.classList.toggle('off', !on);
      if (on) { refreshKeys(); mini.invalidate(); }
    }

    // ---- events --------------------------------------------------------------------------------------------------
    const bus = G.bus;
    bus.on('game:mode', ({ mode }) => setVisible(mode === 'play' || mode === 'cutscene'));
    bus.on('settings:changed', () => { refreshKeys(); });
    bus.on('profile:changed', () => setTimeout(refreshKeys, 0));
    bus.on('player:damage', (e) => { damageArc(e?.from); });
    bus.on('player:shield', (e) => {
      if (e?.state === 'broken') { S.broken = true; shRow.classList.add('broken'); showNote('Shield offline', true, 2.6); if (!noFlash()) G.gfx?.flash?.(0x5fd4ff, 0.18, 0.22); }
      else if (e?.state === 'recharging') { S.broken = false; shRow.classList.remove('broken'); showNote('Shield recharging', false, 1.6); }
      else if (e?.state === 'full') { S.broken = false; shRow.classList.remove('broken'); }
    });
    bus.on('weapon:reload', (e) => { S.reloadT = 0; S.reloadDur = e?.time || G.weapons?.defs?.[e?.id]?.reload || 1.5; });
    bus.on('weapon:empty', () => { reload.animate([{ transform: 'translateX(-.25em)' }, { transform: 'translateX(.25em)' }, { transform: 'none' }], { duration: 180 }); });
    bus.on('ability:denied', (e) => { const s = slots[e?.id]; if (!s) return; s.node.classList.remove('denied'); void s.node.offsetWidth; s.node.classList.add('denied'); });
    bus.on('charge:changed', (e) => { if ((e?.delta ?? 0) > 0) { const n = G.charge.cores; for (let i = Math.max(0, n - e.delta); i < n; i++) { const p = pips.children[i]; if (p) { p.classList.remove('gain'); void p.offsetWidth; p.classList.add('gain'); } } } });
    bus.on('pickup', (e) => pickupLine(e?.kind, e?.amount, e?.kind === 'ammo' ? e.label : null));
    bus.on('checkpoint', () => showTick('Checkpoint'));
    bus.on('autosave', () => showTick('Saved'));
    bus.on('journal:log', (e) => showTick('Data log saved' + (e?.title ? ': ' + e.title : '')));
    bus.on('combat:state', (e) => { S.combat = e?.state || 'calm'; S.hostiles = e?.hostiles || 0; mini.invalidate(); });
    bus.on('radio', (e) => {
      if (!e?.text) return;
      subWho.textContent = e.who || ''; subWho.style.color = e.color || ''; subText.textContent = e.text;
      S.subT = Math.max(1.5, e.duration || 4) + 0.4; S.subOn = true;
      subs.classList.toggle('on', G.settings.get('subtitles') !== false);
    });
    bus.on('radio:end', () => { S.subT = Math.min(S.subT, 0.25); });
    bus.on('mission:start', (e) => {
      if (e?.resumed) return;
      const m = activeMission(G);
      showCard(m ? missionTag(m) + (m.clock ? ' \u00a0/\u00a0 ' + clock12(m.clock) : '') : 'Mission', e?.title || m?.title || '', '', 4.6);
    });
    bus.on('mission:complete', (e) => {
      const bits = [];
      if (e?.reward?.credits) bits.push(`+${e.reward.credits} credits`);
      if (e?.reward?.cores) bits.push(`+${e.reward.cores} charge cores`);
      if (e?.optional?.total) bits.push(`${e.optional.done} of ${e.optional.total} optional objectives`);
      showCard('Mission complete', e?.title || '', bits.join(' \u00a0\u00b7\u00a0 '), 5.2);
    });
    bus.on('mission:wave', (e) => { if (e && !e.done && !e.cleared && e.total > 1) showNote(`Wave ${e.wave} of ${e.total}`, true, 2.4); });
    bus.on('objective', (e) => { if (e && !e.done && !e.optional && !e.task) { obj.classList.remove('flash'); void obj.offsetWidth; obj.classList.add('flash'); } });
    bus.on('checkpoint:reboot', (e) => {
      S.reboot = true; root.classList.add('rebooting');
      const back = e?.kind === 'held', fail = e?.kind && e.kind !== 'down';
      downK.textContent = back ? 'Mission waiting' : fail ? 'Objective failed' : 'System down';
      downT.textContent = back ? 'Returning' : fail ? 'Rewinding' : 'Rebooting';
      downP.textContent = fail ? (e.text || 'Back to the last checkpoint.') : 'Restoring from the last checkpoint.';
    });
    bus.on('player:down', () => { if (!G.checkpoints) { S.reboot = true; root.classList.add('rebooting'); downK.textContent = 'System down'; downT.textContent = 'Rebooting'; downP.textContent = ''; } });
    bus.on('player:respawn', () => { S.reboot = false; root.classList.remove('rebooting'); for (const a of arcPool) { a.life = 0; a.anim?.cancel(); } });
    bus.on('session:start', () => { S.reboot = false; S.cine = false; root.classList.remove('rebooting', 'cine', 'box', 'skippable'); feed.replaceChildren(); G.hud.boss.hide(); S.subT = 0; S.objSig = null; refreshKeys(); });
    bus.on('session:end', () => { G.hud.boss.hide(); S.subT = 0; });
    bus.on('cinematic:start', (e) => { S.cine = true; root.classList.add('cine'); root.classList.toggle('box', e?.letterbox !== false); root.classList.toggle('skippable', e?.skippable !== false); });
    bus.on('cinematic:end', () => { S.cine = false; root.classList.remove('cine', 'box', 'skippable'); });
    bus.on('zone:enter', () => { S.zoneT = 0; });

    // ---- public API -----------------------------------------------------------------------------------------------
    G.hud = {
      get visible() { return S.visible; },
      card: showCard,
      boss: {
        /** Show the boss bar. value is health 0..1. */
        show(o = {}) {
          bossName.textContent = o.name || 'Unknown unit'; S.bossV = -1; S.bossOn = true; boss.classList.add('on'); document.documentElement.classList.add('zh-boss-on');
          G.hud.boss.set(o.value ?? 1, o);
        },
        /** Update the bar: value 0..1, optional { shielded, sub }. */
        set(value, o = {}) {
          const v = Math.max(0, Math.min(1, value ?? 0));
          if (Math.abs(v - S.bossV) > 0.002) { S.bossV = v; scale(bossFill, v); scale(bossGhost, v); }
          if ('shielded' in o || 'sub' in o) { boss.classList.toggle('enc', !!o.shielded); bossSub.classList.toggle('enc', !!o.shielded); bossSub.textContent = o.shielded ? 'Shield encrypted' : o.sub || ''; }
        },
        hide() { S.bossOn = false; boss.classList.remove('on'); document.documentElement.classList.remove('zh-boss-on'); },
      },
    };

    // ---- per-frame ---------------------------------------------------------------------------------------------------
    function vitals() {
      const p = G.player; if (!p) return;
      const max = p.maxHealth || 100, hp = Math.max(0, Math.ceil(p.health ?? max));
      if (hp !== S.hp || max !== S.hpMax) {
        S.hp = hp; S.hpMax = max; scale(hpFill, hp / max); scale(hpGhost, hp / max); hpNum.textContent = hp;
        const low = hp / max <= 0.3;
        if (low !== S.low) { S.low = low; hpRow.classList.toggle('low', low); vig.classList.toggle('on', low && !G.gfx?.setDamageOverlay); }
      }
      const smax = p.maxShield || 100, sh = Math.max(0, Math.ceil(p.shield ?? 0));
      if (sh !== S.sh) { S.sh = sh; scale(shFill, sh / smax); shNum.textContent = sh; const over = sh > smax; if (over !== S.over) { S.over = over; shRow.classList.toggle('over', over); } }
    }
    function weapon(dt) {
      const w = G.weapons, c = w?.current;
      if (!c) { if (S.wid !== '') { S.wid = ''; br.hidden = true; } return; }
      if (S.wid === '') br.hidden = false;
      if (c.id !== S.wid) { S.wid = c.id; wName.textContent = c.name || ''; wKind.textContent = c.kind || ''; S.owned = ''; S.ammo = -1; S.res = -2; }
      if (c.ammo !== S.ammo) { S.ammo = c.ammo; ammoCur.textContent = pad2(Math.max(0, c.ammo | 0)); }
      const res = Number.isFinite(c.reserve) ? c.reserve : -1;
      if (res !== S.res) { S.res = res; ammoRes.textContent = res < 0 ? '\u221e' : res; }
      const state = c.ammo <= 0 ? 'empty' : c.ammo <= Math.max(1, Math.floor((c.magSize || 1) * 0.25)) ? 'low' : '';
      const canReload = res !== 0;
      const mode = c.reloading ? 'busy' : state && canReload ? 'cue' : state === 'empty' ? 'dry' : '';
      const sig = state + '|' + mode;
      if (sig !== S.lowAmmo) {
        S.lowAmmo = sig; ammo.className = 'zh-hud-ammo ' + state;
        reload.className = 'zh-hud-reload shade' + (mode ? ' on ' + mode : '');
        reloadText.textContent = mode === 'busy' ? 'Reloading' : mode === 'dry' ? 'No ammo' : 'Reload';
        reload.firstElementChild.hidden = mode !== 'cue';
      }
      if (c.reloading) { S.reloadT += dt; scale(reloadFill, S.reloadT / S.reloadDur); }
    }
    function interact() {
      const t = G.interact?.target || null;
      const sig = t ? t.id + '|' + t.prompt + '|' + (t.locked ? 1 : 0) + '|' + (t.hold > 0 ? 1 : 0) + '|' + t.key : '';
      if (sig !== S.promptSig) {
        S.promptSig = sig; prompt.classList.toggle('on', !!t);
        if (t) {
          const k = t.key || G.input.label('interact') || 'E';
          promptKey.textContent = k; promptKey.hidden = !!t.locked || SPENT.test(t.prompt); promptIcon.hidden = !t.locked;
          promptText.textContent = (t.hold > 0 && !t.locked && !SPENT.test(t.prompt) ? 'Hold: ' : '') + (t.prompt || 'Use');
          prompt.classList.toggle('locked', !!t.locked); hold.hidden = !(t.hold > 0) || !!t.locked || SPENT.test(t.prompt); S.promptP = -1;
        }
      }
      if (t && t.hold > 0) { const p = Math.round((t.progress || 0) * 100); if (p !== S.promptP) { S.promptP = p; scale(holdFill, p / 100); } }
    }
    function arcsUpdate(dt) {
      for (let i = 0; i < arcPool.length; i++) {
        const a = arcPool[i]; if (a.life <= 0) continue;
        a.life -= dt;
        // bearing of the source against the view: 0 is straight ahead, positive to the right
        const rot = Math.atan2(a.x - pose.x, -(a.z - pose.z)) * 180 / Math.PI + pose.yaw * 180 / Math.PI;
        if (Math.abs(rot - a.rot) > 1.5) { a.rot = rot; a.svg.style.transform = `rotate(${rot.toFixed(0)}deg)`; }
      }
    }

    // ---- ten times a second -----------------------------------------------------------------------------------------
    /** Screen boxes of the corner panels [x0, y0, x1, y1], so that world markers can keep out of them. Measured twice a second. */
    const panels = []; let panelT = 0;
    function measure() {
      let n = 0;
      for (const node of [mini.root, obj, bl, br]) {
        if (node.hidden) continue;
        const r = node.getBoundingClientRect(); if (!(r.width > 4)) continue;
        const b = panels[n] ||= [0, 0, 0, 0]; b[0] = r.left; b[1] = r.top; b[2] = r.right; b[3] = r.bottom; n++;
      }
      panels.length = n;
    }
    function slow() {
      if (--panelT <= 0) { panelT = 5; measure(); }
      // objective
      const o = G.missions?.objective || null;
      let sig = '';
      if (o) {
        sig = o.text + (o.done ? '+' : '') + '|' + (o.title || '') + '|' + (o.step || 0) + '/' + (o.steps || 0);
        const tasks = o.tasks; if (tasks) for (let i = 0; i < tasks.length; i++) sig += '|' + tasks[i].text + (tasks[i].done ? '+' : '');
        const opt = o.optional; if (Array.isArray(opt)) for (let i = 0; i < opt.length; i++) sig += '|o' + opt[i].text + (opt[i].done ? '+' : opt[i].failed ? '-' : '');
        if (o.counter) sig += '|c' + o.counter.n + '/' + o.counter.total + '/' + Math.ceil(o.counter.next || 0);
        if (o.timer) sig += '|t' + Math.ceil(o.timer.remaining);
      }
      if (sig !== S.objSig) {
        S.objSig = sig; obj.hidden = !o;
        if (o) {
          const m = activeMission(G);
          objHead.replaceChildren(el('span', null, o.roam || !m ? 'Free roam' : o.title || m.title), o.steps > 1 && !o.roam ? el('b', null, `${(o.step || 0) + 1} / ${o.steps}`) : '');
          if (o.text !== S.objText) { S.objText = o.text; objMain.textContent = o.text; }
          const rows = [];
          for (const t of o.tasks || []) rows.push(el('li', { class: t.done ? 'done' : '' }, el('span', null, t.text)));
          for (const x of Array.isArray(o.optional) ? o.optional : []) rows.push(el('li', { class: 'opt' + (x.done ? ' done' : x.failed ? ' failed' : '') }, el('span', null, x.text, el('small', null, 'Optional'))));
          objList.replaceChildren(...rows); objList.hidden = !rows.length;
          const c = o.counter, t = o.timer;
          objMeter.hidden = !(c || t);
          if (c || t) {
            const secs = t ? Math.max(0, Math.ceil(t.remaining)) : 0;
            objMeter.className = 'meter shade' + (t && secs <= 10 ? ' urgent' : '');
            objMeter.replaceChildren(...(c ? [el('span', null, c.label || 'Progress'), el('span', { class: 'num' }, `${c.n} / ${c.total}`), c.next > 0 ? el('span', null, `next in ${Math.ceil(c.next)} s`) : ''] : []),
              ...(t ? [el('span', null, t.label || 'Time'), el('span', { class: 'num' }, `${Math.floor(secs / 60)}:${pad2(secs % 60)}`)] : []));
          }
        }
      }
      // zone name under the minimap
      const z = G.world?.zoneAt ? G.world.zoneAt(pose) : null, zn = z ? zoneName(G, z) : '', clock = clock12(G.missions?.clock);
      const zsig = zn + '|' + clock;
      if (zsig !== S.zone) { S.zone = zsig; zone.replaceChildren(el('span', null, zn), clock ? el('small', { class: 'num' }, clock) : ''); }
      const pc = G.pacer?.progress || null, pk = pc ? Math.round((pc.m / pc.every) * 60) : -1;
      if (pk !== S.pace) { S.pace = pk; pace.hidden = !pc; if (pc) { paceFill.style.transform = `scaleX(${pk / 60})`; pace.classList.toggle('due', pc.due); } }
      // medkits, credits, cores, abilities
      const med = G.inventory?.count ? G.inventory.count('medkit') : G.inventory?.items?.medkit ?? -1;
      if (med !== S.med) { S.med = med; kitMed.hidden = med < 0; kitMed.querySelector('b').textContent = Math.max(0, med); kitMed.classList.toggle('none', med === 0); }
      const cred = G.economy ? G.economy.credits | 0 : -1;
      if (cred !== S.cred) { S.cred = cred; kitCred.hidden = cred < 0; kitCred.querySelector('b').textContent = Math.max(0, cred); }
      const n = G.charge.cores | 0, max = G.charge.max | 0;
      if (max !== S.coreMax) { S.coreMax = max; S.cores = -1; pips.replaceChildren(...Array.from({ length: max }, () => el('i'))); }
      if (n !== S.cores) { S.cores = n; for (let i = 0; i < max; i++) pips.children[i].classList.toggle('on', i < n); }
      const A = G.abilities;
      if (abil.hidden !== !A) abil.hidden = !A;
      if (A) for (const id of ABILITY_ORDER) {
        const st = A.state?.(id), s = slots[id]; if (!st) continue;
        const cls = st.active ? 'active' : st.ready ? 'ready' : '';
        if (cls !== s.cls) { s.cls = cls; s.node.className = 'slot ' + cls; }
        if (st.cost !== s.cost) { s.cost = st.cost; s.costEl.replaceChildren(...Array.from({ length: st.cost }, () => el('i'))); }
        const rem = st.active && st.duration > 0 ? Math.round((st.remaining / st.duration) * 40) : 0;
        if (rem !== s.rem) { s.rem = rem; scale(s.fill, rem / 40, 'Y'); }
      }
      // weapon slots
      const w = G.weapons;
      if (w) {
        const order = w.order || ['sidearm', 'carbine', 'scatter', 'lance'], cur = w.current?.id;
        let osig = cur + ':'; for (const id of order) osig += w.has?.(id) ? '1' : '0';
        if (osig !== S.owned) { S.owned = osig; wslots.replaceChildren(...order.map((id, i) => el('i', { class: id === cur ? 'cur' : w.has?.(id) ? 'own' : '' }, String(w.defs?.[id]?.slot || i + 1)))); }
      }
      // the LINK: what the wrist key would do right now
      let pr = null; try { pr = G.wrist?.prompt || null; } catch { pr = null; }
      const tgt = pr ? (pr.action === 'decrypt' ? pr.target : null) : G.enemies?.shieldedTarget?.() || null;
      const lsig = tgt ? pr?.label || 'DECRYPT SHIELD' : '';
      if (lsig !== S.linkSig) { S.linkSig = lsig; link.classList.toggle('on', !!lsig); linkText.textContent = lsig; }
      const hot = !tgt && pr ? !pr.full && n === 0 : false;
      if (linkHint.classList.contains('hot') !== hot) linkHint.classList.toggle('hot', hot);
      const wr = !!(G.wrist?.isOpen || G.input.context === 'wrist');
      if (wr !== S.wrist) { S.wrist = wr; root.classList.toggle('wrist', wr); }
      // combat state under the compass
      const ssig = S.combat === 'combat' ? 'c' + S.hostiles : S.combat === 'tension' ? 't' : '';
      if (ssig !== S.stateSig) {
        S.stateSig = ssig; state.classList.toggle('on', !!ssig); state.classList.toggle('alert', S.combat === 'tension');
        state.lastElementChild.textContent = S.combat === 'combat' ? (S.hostiles > 0 ? `Hostiles ${S.hostiles}` : 'Hostiles') : 'Machines alert';
      }
      // reboot progress
      if (S.reboot) scale(downFill, G.checkpoints?.rebootProgress ?? 0);
    }

    this._update = (dt) => {
      if (!S.visible) return;
      const real = G.time.unscaledDt || dt;
      if (S.subOn) { S.subT -= real; if (S.subT <= 0 || G.settings.get('subtitles') === false) { S.subOn = false; subs.classList.remove('on'); } }
      if (S.noteT > 0) { S.noteT -= real; if (S.noteT <= 0) note.classList.remove('on'); }
      S.slow -= real;
      playerPose(G, pose);
      if (S.slow <= 0) { S.slow = 0.1; slow(); }
      if (S.cine || S.reboot) return;
      compass.set(((-pose.yaw * 180 / Math.PI) % 360 + 360) % 360);
      vitals(); weapon(real); interact(); cross.update(real); arcsUpdate(real);
      mini.update(real, pose, S.combat !== 'calm');
    };
    this._late = () => {
      if (!S.visible || S.cine || S.reboot) return;
      // after the player has placed the camera for this frame
      marks.update(pose, panels);
      const b = marks.bearings;
      for (let i = 0; i < b.n && i < compass.max; i++) compass.pip(i, b.rel[i], b.kind[i]);
      compass.trim(Math.min(b.n, compass.max));
    };
    setVisible(G.state.mode === 'play' || G.state.mode === 'cutscene');
  },

  update(dt) { this._update?.(dt); },
  lateUpdate() { this._late?.(); },
};
