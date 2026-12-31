// Title screen (stream UI): a film title card over the live district. First visit shows the logo and
// "press any key" (which also unlocks audio); after that the main menu. Entries whose system is missing are hidden.
import { el } from '../../core/util.js';
import { navItem, hints, key } from '../dom.js';
import { clock12, hasProgress, continueInfo, missions, prefs, MISSION_CLOCK } from '../data.js';

/** Minutes from a "HH:MM" story clock to midnight, as "4 h 20 min". */
function toZeroHour(clock) {
  const m = /^(\d\d):(\d\d)$/.exec(clock || '');
  if (!m) return '';
  const left = 24 * 60 - (+m[1] * 60 + +m[2]);
  return left >= 60 ? `${Math.floor(left / 60)} h ${String(left % 60).padStart(2, '0')} min` : `${left} min`;
}

export default {
  id: 'title',
  build({ G, ui }, p) {
    const nav = el('nav', { class: 'zh-nav', 'aria-label': 'Main menu' });
    const chip = el('div', { class: 'zh-chip' });
    const clock = el('span', { class: 'zh-caps' });
    const root = el('div', { class: 'zh-title' + (p.gate ? ' gate' : '') },
      el('div', { class: 'zh-title-scrim' }),
      el('div', { class: 'zh-title-top' },
        el('span', { class: 'zh-caps rec' }, el('i'), 'Live feed \u00a0/\u00a0 The Breakwater'), clock),
      el('div', { class: 'zh-title-wrap' }, el('div', { class: 'zh-title-main' },
        el('div', { class: 'zh-caps amber' }, 'Port Calder \u00a0\u00b7\u00a0 Calder Grid Response'),
        el('h1', { class: 'zh-logo', 'aria-label': 'Zero Hour' }, 'ZERO ', el('span', null, 'HOUR')),
        el('p', { class: 'zh-title-tag' }, 'The grid went dark at 17:52. Its machines hold the streets. At midnight it restarts, and the district burns out with it.'),
        nav)),
      el('div', { class: 'zh-title-press' }, 'Press any key'),
      el('div', { class: 'zh-title-foot' },
        hints([['\u2191\u2193', 'Select'], ['Enter', 'Confirm']]), chip));

    function rebuild() {
      const profile = G.save.active();
      const pf = prefs(G);
      const cont = hasProgress(G);
      const list = G.missions?.list ? missions(G) : [];
      const next = cont ? continueInfo(G) : null;
      const items = [];
      if (cont) items.push(navItem('Continue', () => ui.startSession({ continue: true }), { primary: true, id: 'continue', sub: next?.text || profile?.name }));
      items.push(navItem('New Game', () => ui.open('newgame'), { primary: !cont, id: 'newgame' }));
      if (list.length && list.some((m) => m.state !== 'locked')) items.push(navItem('Missions', () => ui.open('missions'), { id: 'missions' }));
      items.push(navItem('Profiles', () => ui.open('profiles'), { id: 'profiles', sub: profile?.name }));
      items.push(navItem('Settings', () => ui.open('settings'), { id: 'settings' }));
      items.push(el('div', { class: 'zh-nav-gap' }));
      if (G.math?.report) items.push(navItem('Parents', () => ui.open('parents'), { id: 'parents', sub: 'Learning report' }));
      if (G.achievements?.list) items.push(navItem('Achievements', () => ui.open('achievements'), { id: 'achievements' }));
      items.push(navItem('Credits', () => ui.open('credits'), { id: 'credits' }));
      nav.replaceChildren(...items);
      const c = next?.clock || MISSION_CLOCK[0];
      clock.textContent = `${clock12(c)} \u00a0/\u00a0 Zero hour in ${toZeroHour(c)}`;
      chip.replaceChildren(...(profile
        ? [el('span', null, /^operative$/i.test(profile.name) ? 'Callsign ' : 'Operative ', el('b', null, profile.name)), el('i', { class: 'sep' }), el('span', null, `Grade ${pf.mathGrade}${pf.mathAuto ? ' \u00b7 Adaptive' : ''}`), el('i', { class: 'sep' }), el('span', null, pf.combat), el('i', { class: 'sep' })]
        : []), el('span', { class: 'zh-num' }, 'v' + (G.version || '0')));
    }
    function openGate() {
      if (!root.classList.contains('gate')) return false;
      root.classList.remove('gate');
      G.audio?.unlock?.();
      G.bus.emit('ui:click', {});
      nav.querySelector('button')?.focus({ preventScroll: true });
      return true;
    }
    root.addEventListener('pointerdown', (e) => { if (openGate()) e.preventDefault(); });
    rebuild();
    return {
      root,
      onShow: rebuild,
      focus: () => (root.classList.contains('gate') ? null : nav.querySelector('button')),
      onKey(e) { return !e.repeat && !/^(Shift|Control|Alt|Meta|F\d+)/.test(e.code) && openGate(); },
    };
  },
};
