// New Game (stream UI): callsign, math grade (2 to 8, or adapt automatically) and combat difficulty. Choices go
// to the profile slice 'prefs', then G.session.start({ newGame: true }).
import { el } from '../../core/util.js';
import { frame, hints, caps, segmented, cards, toggle, button } from '../dom.js';
import { GRADES, COMBAT, PREF_DEFAULTS, prefs, setPrefs, hasProgress } from '../data.js';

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
    const choice = { name: profile?.name || '', grade: saved.mathGrade ?? PREF_DEFAULTS.mathGrade, auto: saved.mathAuto ?? true, combat: saved.combat || 'standard' };
    const name = el('input', { class: 'zh-input', type: 'text', maxlength: 20, placeholder: 'Operative', value: choice.name, 'aria-label': 'Callsign', autocomplete: 'off', spellcheck: 'false', style: { maxWidth: '22em' } });
    const gradeNote = el('p', { class: 'zh-p' });
    const paintNote = () => { gradeNote.textContent = (GRADE_NOTE[choice.grade] || '') + (choice.auto ? ' The LINK moves each skill up or down as answers come in.' : ' The level stays where you set it.'); };
    const grade = segmented({ numeric: true, label: 'Math grade', options: GRADES.map((g) => [g, String(g)]), get: () => choice.grade, set: (v) => { choice.grade = v; paintNote(); } });
    const auto = toggle(() => choice.auto, (v) => { choice.auto = v; paintNote(); }, 'Adapt automatically');
    const combat = cards({ label: 'Combat difficulty', options: COMBAT, get: () => choice.combat, set: (v) => { choice.combat = v; } });
    paintNote();

    async function begin() {
      const callsign = name.value.trim() || 'Operative';
      if (profile && hasProgress(G)) {
        const ok = await ui.confirm(`${profile.name} already has a game in progress. Starting over replaces it. Learning history is kept.`, { title: 'Start over?', yes: 'Start over', danger: true });
        if (!ok) return;
      }
      if (!G.save.active()) G.save.create(callsign); else if (callsign !== profile.name) G.save.rename(profile.id, callsign);
      setPrefs(G, { mathGrade: choice.grade, mathAuto: choice.auto, combat: choice.combat });
      G.save.flush?.();
      ui.startSession({ newGame: true });
    }

    const left = el('div', { class: 'zh-scroll', style: { paddingRight: '1em' } },
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '01'), 'Callsign'), name),
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '02'), 'Math level (school grade)'),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '2em', flexWrap: 'wrap' } }, grade, el('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '.4em' } }, el('span', { class: 'zh-caps' }, 'Adapt automatically'), auto)),
        gradeNote),
      el('section', { class: 'zh-ng-sec' }, el('div', { class: 'zh-caps' }, el('b', null, '03'), 'Combat'), combat,
        el('p', { class: 'zh-p' }, 'Combat and math are scored separately. Both can be changed at any time in Settings.')));

    const side = el('aside', { class: 'zh-side zh-brief' },
      caps('Briefing', 'amber'),
      el('div', { class: 'time' }, '19:40', el('small', null, 'Dusk')),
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
