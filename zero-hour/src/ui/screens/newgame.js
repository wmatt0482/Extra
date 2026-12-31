// New Game (stream UI): callsign, math grade (2 to 8, or adapt automatically), extra help, combat difficulty and how the
// player turns (mouse, or keys for a laptop trackpad). Grades 2 to 4 start with extra help on and the gentlest fights; both
// follow the grade until somebody picks for themselves. Profile choices go to the slice 'prefs', the rest to G.settings,
// then G.session.start({ newGame: true }).
import { el } from '../../core/util.js';
import { frame, hints, caps, segmented, cards, toggle, button } from '../dom.js';
import { GRADES, COMBAT, PREF_DEFAULTS, prefs, setPrefs, hasProgress } from '../data.js';
import { assistFor } from '../../game/assist.js';
import { canSpeak, say, hush } from '../../core/speech.js';

const GRADE_NOTE = {
  2: 'Adding and subtracting within 100, first times tables.', 3: 'Times tables, simple division, first fractions.',
  4: 'Multi-digit multiplying, fractions, measurement.', 5: 'Fractions and decimals, order of operations, area and volume.',
  6: 'Ratios, percentages, negative numbers.', 7: 'Proportions, percentages in context, first equations.', 8: 'Linear equations, powers, geometry with angles.',
};

export default {
  id: 'newgame',
  build({ G, ui }) {
    const profile = G.save.active();
    const saved = prefs(G);
    const choice = { name: profile?.name || '', grade: saved.mathGrade ?? PREF_DEFAULTS.mathGrade, auto: saved.mathAuto ?? true, combat: saved.combat || 'standard', assist: saved.assist ?? 'auto' };
    const picked = { combat: !!profile && hasProgress(G) };      // a combat setting somebody already plays with stays; a new player's follows the grade
    const gentle = () => { if (!picked.combat) choice.combat = choice.grade <= 4 ? 'story' : 'standard'; };
    gentle();
    const name = el('input', { class: 'zh-input', type: 'text', maxlength: 20, placeholder: 'Operative', value: choice.name, 'aria-label': 'Callsign', autocomplete: 'off', spellcheck: 'false', style: { maxWidth: '22em' } });
    const gradeNote = el('p', { class: 'zh-p' });
    const paintNote = () => { gradeNote.textContent = (GRADE_NOTE[choice.grade] || '') + (choice.auto ? ' The LINK moves each skill up or down as answers come in.' : ' The level stays where you set it.'); };
    const grade = segmented({ numeric: true, label: 'Math grade', options: GRADES.map((g) => [g, String(g)]), get: () => choice.grade, set: (v) => { choice.grade = v; gentle(); paintNote(); combat.sync(); assist.sync(); paintHelp(); } });
    const auto = toggle(() => choice.auto, (v) => { choice.auto = v; paintNote(); }, 'Adapt automatically');
    const combat = cards({ label: 'Combat difficulty', options: COMBAT, get: () => choice.combat, set: (v) => { choice.combat = v; picked.combat = true; } });
    const helpNote = el('p', { class: 'zh-p' });
    const helpOn = () => assistFor({ assist: choice.assist, mathGrade: choice.grade });
    const paintHelp = () => { helpNote.textContent = helpOn() ? 'Lights on the ground lead to the next goal, aiming is easier, medkits work by themselves and machines go softer after a knockdown.' : 'Off: find your own way, aim for yourself. Turn it on for a first shooter, or for grades 2 to 4.'; };
    const assist = toggle(helpOn, (v) => { choice.assist = v; paintHelp(); }, 'Extra help');
    const read = canSpeak() ? toggle(() => G.settings.get('readMath'), (v) => { G.settings.set('readMath', v); G.settings.set('radioVoice', v); if (v) say('Hi. I will read the problems and the radio to you.'); else hush(); }, 'Read to me') : null;
    const keysNote = el('p', { class: 'zh-p' });
    const trackpad = () => !!G.settings.get('arrowLook');
    const paintKeys = () => { keysNote.textContent = trackpad() ? 'W A S D walk, the arrow keys look around, and your weapon fires by itself when you are on a target. No mouse needed.' : 'W A S D walk, the mouse looks around, left click fires.'; };
    const device = segmented({ label: 'Playing with', options: [[false, 'Mouse'], [true, 'Laptop trackpad']], get: trackpad, set: (v) => { G.settings.set('arrowLook', v); G.settings.set('autoFire', v); paintKeys(); } }); device.style.justifySelf = 'start';
    paintHelp(); paintKeys();
    paintNote();

    async function begin() {
      const callsign = name.value.trim() || 'Operative';
      if (profile && hasProgress(G)) {
        const ok = await ui.confirm(`${profile.name} already has a game in progress. Starting over replaces it. Learning history is kept.`, { title: 'Start over?', yes: 'Start over', danger: true });
        if (!ok) return;
      }
      if (!G.save.active()) G.save.create(callsign); else if (callsign !== profile.name) G.save.rename(profile.id, callsign);
      setPrefs(G, { mathGrade: choice.grade, mathAuto: choice.auto, combat: choice.combat, assist: choice.assist });
      G.save.flush?.();
      ui.startSession({ newGame: true });
    }

    const left = el('div', { class: 'zh-scroll', style: { paddingRight: '1em' } },
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '01'), 'Callsign'), name),
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '02'), 'Math level (school grade)'),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '2em', flexWrap: 'wrap' } }, grade, el('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '.4em' } }, el('span', { class: 'zh-caps' }, 'Adapt automatically'), auto)),
        gradeNote),
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '03'), 'Help'),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '2em', flexWrap: 'wrap' } }, el('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '.4em' } }, el('span', { class: 'zh-caps' }, 'Extra help'), assist),
          read ? el('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '.4em' } }, el('span', { class: 'zh-caps' }, 'Read to me'), read) : null),
        helpNote),
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '04'), 'Playing with'), device, keysNote),
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '05'), 'Combat'), combat,
        el('p', { class: 'zh-p' }, 'Combat and math are scored separately. Everything here can be changed at any time in Settings.')));

    const side = el('aside', { class: 'zh-side zh-brief' },
      caps('Briefing', 'amber'),
      el('div', { class: 'time' }, '7:40', el('small', null, 'PM, dusk')),
      el('p', { class: 'zh-p' }, 'Port Calder, the Breakwater district. The HELIX Grid has cut the power and put its security machines on the streets.'),
      el('p', { class: 'zh-p' }, el('b', null, 'You are RELAY'), ', a field technician with Calder Grid Response. You carry a VOLT arc sidearm, built to shut machines down, and the LINK wrist computer.'),
      el('p', { class: 'zh-p' }, 'Juno is on the radio. Midnight is zero hour.'),
      el('div', { style: { marginTop: '.8em' } }, button('Begin', begin, 'primary', { 'data-submit': '' })));

    const f = frame({ title: 'New Game', body: el('div', { class: 'zh-split' }, left, side), foot: hints([['Esc', 'Back', () => ui.close()], ['\u2190\u2192', 'Change'], ['Enter', 'Select']]) });
    const root = el('div', null, el('div', { class: 'zh-scrim' }), f.root);
    name.addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.preventDefault(); grade.querySelector('[aria-checked="true"]')?.focus(); } });
    return { root, focus: () => (choice.name ? grade.querySelector('[aria-checked="true"]') : name) };
  },
};
