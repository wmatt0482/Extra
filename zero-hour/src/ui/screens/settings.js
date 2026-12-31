// Settings (stream UI): graphics, audio, controls, accessibility (device settings, G.settings, applied live) and
// game (per-profile prefs: math grade, auto-adapt, skill picker, combat difficulty). Only keys that exist in
// src/core/settings.js are shown, so a control never points at nothing.
import { el } from '../../core/util.js';
import { frame, hints, caps, row, toggle, slider, segmented, tabs, button, fill, pct, empty } from '../dom.js';
import { GRADES, DISTANCES, COMBAT, PREF_DEFAULTS, prefs, setPrefs } from '../data.js';
import { resetBindings } from '../bindings.js';
import { buildKeys } from './settings-keys.js';
import { fullscreen } from '../fullscreen.js';

const P = (v) => pct(v);
const X = (v) => v.toFixed(2) + '\u00d7';
const T = { type: 'toggle' };
/** [key, label, help, control spec]. Help text is shown in the side panel while the row has focus. */
const TABS = [
  { id: 'graphics', label: 'Graphics', items: [
    ['fullscreen', 'Fullscreen', 'Fills the whole screen with the game. Esc leaves fullscreen and pauses. It has to be switched on again on each visit, because browsers only allow it after a click.', { type: 'live', src: fullscreen }],
    ['quality', 'Quality preset', 'Auto starts from a guess about your graphics card, then watches the frame rate and adjusts to hold 60 frames a second. Texture detail follows the preset the next time the game loads.', { type: 'seg', options: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']] }],
    ['resolutionScale', 'Render resolution', 'Draws the world at a lower resolution and scales it up. The first thing to lower if the game stutters. Menus and the HUD stay sharp.', { type: 'range', min: 0.5, max: 1, step: 0.05, fmt: P }],
    ['fov', 'Field of view', 'How wide the camera sees. Higher shows more to the sides and makes movement feel faster.', { type: 'range', min: 60, max: 100, step: 1, fmt: (v) => v + '\u00b0' }],
    ['shadows', 'Shadows', 'Shadows from the moon, street lights and muzzle flashes.', T],
    ['bloom', 'Bloom', 'A soft glow around bright lights, screens and arc fire.', T],
    ['ao', 'Ambient occlusion', 'Soft contact shading where surfaces meet. Adds depth, costs some frame rate.', T],
    ['filmGrain', 'Film grain', 'A light layer of grain over the picture.', T],
    ['motionBlur', 'Motion blur', 'Blurs the picture during fast turns.', T],
  ] },
  { id: 'audio', label: 'Audio', items: [
    ['volMaster', 'Master volume', 'Everything at once.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['volMusic', 'Music', 'The score, which follows what is happening: calm, tension, combat.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['volSfx', 'Effects', 'Weapons, machines, footsteps, doors.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['volVoice', 'Radio and voices', 'Juno, Dr. Venn, Tess and WARDEN.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['volAmbience', 'Ambience', 'Wind, water, the hum of the grid.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['subtitles', 'Subtitles', 'Shows every radio line on screen with the speaker\u2019s name.', T],
    ['readMath', 'Read math aloud', 'LINK says each problem and hint in your browser\u2019s built-in voice. R on the LINK screen reads one problem at any time.', T],
    ['radioVoice', 'Spoken radio lines', 'Reads radio lines aloud with your browser\u2019s built-in voice, where one is available.', T],
  ] },
  { id: 'controls', label: 'Controls', items: [
    ['sensitivity', 'Mouse sensitivity', 'How far the view turns for a given mouse movement.', { type: 'range', min: 0.2, max: 3, step: 0.05, fmt: X }],
    ['adsSensitivity', 'Sensitivity while aiming', 'A multiplier on top of mouse sensitivity while you hold aim.', { type: 'range', min: 0.2, max: 2, step: 0.05, fmt: X }],
    ['invertY', 'Invert vertical look', 'Push the mouse forward to look down.', T],
    ['arrowLook', 'Arrow keys look around', 'For a laptop without a mouse: the arrow keys turn the view and W A S D walk. Off: the arrow keys walk too.', T],
    ['autoFire', 'Fire by itself', 'Your weapon fires whenever the crosshair is on a machine you can hurt. It never fires at a shielded one: decrypt that first.', T],
    ['toggleCrouch', 'Crouch: press to toggle', 'Off: hold the key to stay crouched.', T],
    ['toggleAds', 'Aim: press to toggle', 'Off: hold the button to keep aiming.', T],
    ['toggleSprint', 'Sprint: press to toggle', 'Off: hold the key to keep sprinting.', T],
  ] },
  { id: 'access', label: 'Accessibility', items: [
    ['subtitles', 'Subtitles', 'Shows every radio line on screen with the speaker\u2019s name.', T],
    ['largeText', 'Large text', 'Makes menu, HUD and puzzle text about a fifth larger.', T],
    ['highContrast', 'High contrast', 'Brighter text and lines, darker panels, and backing plates behind HUD text.', T],
    ['hudScale', 'HUD size', 'Scales the whole in-game display.', { type: 'range', min: 0.8, max: 1.4, step: 0.05, fmt: P }],
    ['colorblind', 'Color vision', 'Changes the hostile and success colors so they stay distinct. Shapes and labels always back color up.', { type: 'seg', options: [['off', 'Off'], ['protanopia', 'Protan'], ['deuteranopia', 'Deutan'], ['tritanopia', 'Tritan']] }],
    ['reduceFlashes', 'Reduce flashes', 'Removes full-screen flashes and pulsing warnings and softens muzzle flashes and explosions.', T],
    ['screenShake', 'Screen shake', 'How much the camera shakes on impacts and explosions.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['headBob', 'Head bob', 'How much the view sways while you walk and run.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['aimAssist', 'Aim assist', 'Slows the view slightly as the crosshair crosses a machine.', { type: 'range', min: 0, max: 1, step: 0.05, fmt: P }],
    ['holdToInteract', 'Hold to interact', 'On: keep the key down until the bar fills. Off: one press starts it.', T],
    ['mathTimePressure', 'Timed math bonus', 'Adds a bonus for quick answers. Off by default: there is never a penalty for taking your time.', T],
  ] },
  { id: 'game', label: 'Game', profile: true },
];

function control(G, [key, label, , spec]) {
  const get = () => G.settings.get(key), set = (v) => G.settings.set(key, v);
  if (spec.type === 'toggle') return toggle(get, set, label);
  if (spec.type === 'live') {                                  // the browser owns this one: follow it instead of a saved value
    const b = toggle(() => spec.src.on, (v) => spec.src.set(v).then(() => b.sync()), label);
    const off = spec.src.watch(() => { if (b.isConnected) b.sync(); else off(); });
    return b;
  }
  if (spec.type === 'range') return slider({ ...spec, get, set, label });
  return segmented({ ...spec, get, set, label });
}
function defaultText(G, [key, , , spec]) {
  const d = G.settings.defaults[key];
  if (spec.type === 'live') return 'Off';
  if (spec.type === 'toggle') return d ? 'On' : 'Off';
  if (spec.type === 'range') return spec.fmt(d);
  return (spec.options.find(([v]) => v === d) || [0, String(d)])[1];
}

export default {
  id: 'settings',
  playMode: 'menu',
  build({ G, ui }, p) {
    const pane = el('div', { class: 'zh-scroll', style: { paddingRight: '.6em' } });
    const help = el('aside', { class: 'zh-help', 'aria-live': 'polite' });
    let synced = [], keys = null;
    const firstControl = () => Array.from(pane.querySelectorAll('button, input')).find((n) => n.tabIndex !== -1 && !n.disabled) || null;
    const showHelp = (title, text, def) => fill(help, caps(title, 'amber'), el('p', { class: 'zh-p' }, text), def ? el('div', { class: 'zh-caps' }, 'Default \u00a0', el('span', { class: 'zh-num', style: { color: 'var(--zh-text)' } }, def)) : null);
    const idleHelp = (tab) => showHelp(tab.label, tab.profile ? 'These belong to the active profile, so each player keeps their own.' : 'These are saved on this device and apply at once.');

    function gamePane() {
      const active = G.save.active();
      if (!active) return [empty('No profile yet', 'Math level and combat difficulty are saved per player. Start a new game or create a profile first.'), el('div', null, button('Open profiles', () => ui.open('profiles')))];
      const pf = prefs(G);
      const out = [];
      const add = (label, ctl, helpText, opts) => { const r = row(label, ctl, opts); r.dataset.help = helpText; out.push(r); synced.push(ctl); return r; };
      out.push(el('div', { class: 'zh-group-title' }, caps('Math \u00a0/\u00a0 ' + active.name)));
      add('School grade', segmented({ numeric: true, label: 'School grade', options: GRADES.map((g) => [g, String(g)]), get: () => pf.mathGrade, set: (v) => setPrefs(G, { mathGrade: v }) }),
        'Where problems start. Grade 2 is adding within 100; grade 8 reaches linear equations.');
      add('Adapt automatically', toggle(() => pf.mathAuto, (v) => setPrefs(G, { mathAuto: v }), 'Adapt automatically'),
        'Each skill moves up after a run of right answers and eases off after misses, so problems stay just within reach.');
      add('Position checks', segmented({ label: 'Position checks', options: DISTANCES, get: () => pf.mathDistance ?? PREF_DEFAULTS.mathDistance, set: (v) => setPrefs(G, { mathDistance: v }) }),
        'How far you travel before LINK asks a problem by itself. It waits for a quiet moment: never in a fight or against a clock. 200 m is about 45 seconds of walking.');
      add('Extra help', segmented({ label: 'Extra help', options: [['auto', 'Auto'], [true, 'On'], [false, 'Off']], get: () => pf.assist ?? 'auto', set: (v) => setPrefs(G, { assist: v }) }),
        'Lights on the ground lead to the next goal, aiming is easier, a medkit is used by itself when health runs low, machines hit softer each time you go down in the same place, and radio lines stay up longer. Auto turns it on for grades 2 to 4.');
      const skills = Array.isArray(G.math?.skills) ? G.math.skills : [];
      if (skills.length) {
        const chosen = new Set(pf.skills || []);
        const count = el('span', { class: 'zh-num zh-dim' });
        const chips = [];
        const paint = () => { count.textContent = chosen.size ? `${chosen.size} of ${skills.length} chosen` : 'All skills for the grade'; for (const c of chips) c.setAttribute('aria-checked', chosen.has(c.dataset.skill)); };
        const flip = (id) => { if (chosen.has(id)) chosen.delete(id); else chosen.add(id); setPrefs(G, { skills: [...chosen] }); paint(); };
        out.push(el('div', { class: 'zh-group-title' }, caps('Skills to practice'), count));
        const strands = [...new Set(skills.map((s) => s.strand || 'Other'))];
        for (const strand of strands) {
          const box = el('div', { class: 'zh-strand', 'data-help': 'Pick skills to focus on, or leave everything unticked to let the grade decide. Ticked skills come up no matter which grade is set.', 'data-label': strand }, caps(strand),
            el('div', { class: 'zh-chips' }, skills.filter((s) => (s.strand || 'Other') === strand).map((s) => {
              const b = el('button', { class: 'zh-chipbtn', type: 'button', role: 'checkbox', 'data-skill': s.id, onclick: () => flip(s.id) }, s.name, s.grade != null ? el('small', null, 'G' + s.grade) : null);
              chips.push(b); return b;
            })));
          out.push(box);
        }
        out.push(el('div', { style: { padding: '.9em 1.2em' } }, button('Clear selection', () => { chosen.clear(); setPrefs(G, { skills: [] }); paint(); }, 'small')));
        paint();
      }
      out.push(el('div', { class: 'zh-group-title' }, caps('Combat')));
      add('Difficulty', segmented({ label: 'Combat difficulty', options: COMBAT.map(([v, t]) => [v, t]), get: () => pf.combat, set: (v) => setPrefs(G, { combat: v }) }),
        COMBAT.map(([, t, d]) => `${t}: ${d}`).join(' '));
      return out;
    }

    function show(id) {
      const tab = TABS.find((t) => t.id === id) || TABS[0];
      synced = []; keys?.destroy(); keys = null;
      if (tab.profile) fill(pane, el('div', { class: 'zh-rows' }, gamePane()));
      else {
        const rows = tab.items.filter(([key, , , spec]) => (spec.type === 'live' ? spec.src.available : key in G.settings.defaults)).map((item) => {
          const ctl = control(G, item); synced.push(ctl);
          const r = row(item[1], ctl); r.dataset.help = item[2]; r.dataset.def = defaultText(G, item);
          return r;
        });
        const extra = [];
        if (tab.id === 'controls' && G.input.rebind) { keys = buildKeys(G, ui, (t, x) => showHelp(t, x)); extra.push(el('div', { class: 'zh-group-title', style: { marginTop: '2.2em' } }, caps('Key bindings')), keys.root); }
        fill(pane, el('div', { class: 'zh-rows' }, rows), extra);
      }
      pane.scrollTop = 0;
      idleHelp(tab);
    }
    const strip = tabs(TABS.map(({ id, label }) => ({ id, label })), show, p.tab);
    pane.addEventListener('focusin', (e) => {
      const r = e.target.closest?.('[data-help]');
      if (r) showHelp(r.dataset.label || '', r.dataset.help, r.dataset.def);
    });
    const off = G.bus.on('settings:changed', () => { for (const c of synced) c.sync?.(); });

    async function reset() {
      const tab = TABS.find((t) => t.id === strip.current);
      const ok = await ui.confirm(tab.profile ? 'Set math grade, skills and combat difficulty back to their defaults for this profile?' : `Set every ${tab.label.toLowerCase()} option back to its default?`, { title: 'Reset ' + tab.label.toLowerCase(), yes: 'Reset' });
      if (!ok) return;
      if (tab.profile) { if (G.save.active()) setPrefs(G, structuredClone(PREF_DEFAULTS)); }
      else { for (const [key] of tab.items) if (key in G.settings.defaults) G.settings.set(key, G.settings.defaults[key]); if (tab.id === 'controls') resetBindings(G); }
      show(strip.current);
      ui.toast('Defaults restored');
    }

    const body = el('div', { class: 'zh-settings' }, strip.root, el('div', { class: 'zh-settings-main' }, pane, help));
    const f = frame({ title: 'Settings', body, foot: hints([['Esc', 'Back', () => ui.close()], [['Q', 'E'], 'Switch tab'], ['\u2191\u2193', 'Select'], ['\u2190\u2192', 'Adjust']]), actions: [button('Reset this tab', reset, 'small')] });
    show(strip.current);
    return {
      root: el('div', null, el('div', { class: 'zh-scrim' + (G.session.active ? ' play' : '') }), f.root),
      focus: firstControl,
      onKey(e) {
        if (keys?.onKey(e)) return true;
        const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '') && document.activeElement.type !== 'range';
        if (!typing && (e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) { strip.step(e.code === 'KeyQ' ? -1 : 1); firstControl()?.focus({ preventScroll: true }); return true; }
        return false;
      },
      back() { return keys?.cancel() || false; },
      destroy() { off(); keys?.destroy(); },
    };
  },
};
