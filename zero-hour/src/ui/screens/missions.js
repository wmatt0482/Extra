// Mission select (stream UI): G.missions.list() with states. Locked missions are listed but cannot start.
import { el } from '../../core/util.js';
import { frame, hints, caps, button, icon, fill, empty } from '../dom.js';
import { clock12, missions, hasProgress, missionNo } from '../data.js';

const STATE = { done: ['Complete', 'check'], active: ['In progress', 'objective'], available: ['Ready', 'chevron'], locked: ['Locked', 'lock'] };

export default {
  id: 'missions',
  available: (G) => !!G.missions?.list,
  build({ G, ui }) {
    const list = el('div', { class: 'zh-list zh-scroll', role: 'listbox', 'aria-label': 'Missions' });
    const side = el('aside', { class: 'zh-side zh-mission-detail' });
    let all = [], selected = null;

    async function start(m) {
      if (m.state === 'locked') return;
      if (m.held) { ui.startSession({ mission: m.id }); return; }              // it was set aside: pick it up at its checkpoint
      if (m.state === 'active') { ui.startSession({ continue: true }); return; }
      if (G.session.active || (hasProgress(G) && m.state === 'done')) {
        const cur = all.find((x) => x.state === 'active' && x.id !== m.id), kept = cur ? `"${cur.title}" waits at its last checkpoint, and you go back to it afterwards.` : m.state === 'done' ? 'Your campaign progress is kept.' : '';
        const ok = await ui.confirm(`${m.state === 'done' ? 'Replay' : 'Start'} "${m.title}" from its start?${kept ? ' ' + kept : ''}`, { title: 'Start mission', yes: 'Start' });
        if (!ok) return;
      }
      ui.startSession({ mission: m.id });
    }
    function paintSide() {
      const m = all.find((x) => x.id === selected);
      if (!m) { fill(side); return; }
      const [label, ic] = STATE[m.state];
      fill(side,
        el('div', { class: 'big zh-num', 'aria-hidden': 'true' }, missionNo(m)),
        el('div', { class: 'zh-state ' + m.state }, icon(ic), label),
        el('h2', { class: 'zh-h2' }, m.state === 'locked' ? 'Classified' : m.title),
        el('dl', { class: 'zh-kv' }, m.clock ? [el('dt', null, 'Time'), el('dd', { class: 'zh-num' }, clock12(m.clock))] : null, m.location && m.state !== 'locked' ? [el('dt', null, 'Location'), el('dd', null, m.location)] : null),
        el('p', { class: 'zh-p' }, m.state === 'locked' ? 'Finish the mission before it to open this one.' : m.brief || ''),
        m.state !== 'locked' && m.optional.length ? el('ul', { class: 'zh-objlist' }, m.optional.map((o) => el('li', { class: 'opt' + (o.done ? ' done' : '') }, el('span', null, o.text, el('small', null, o.done ? 'Optional, done' : 'Optional'))))) : null,
        m.state === 'locked' ? null : el('div', { style: { marginTop: '.6em' } }, button(m.state === 'done' ? 'Replay mission' : m.state === 'active' ? 'Continue' : 'Start mission', () => start(m), 'primary')));
    }
    function paint() {
      all = missions(G);
      if (!all.some((m) => m.id === selected)) selected = (all.find((m) => m.state === 'active') || all.find((m) => m.state === 'available') || all[0])?.id || null;
      const rows = all.map((m) => {
        const [label, ic] = STATE[m.state];
        const b = el('button', { class: 'zh-item zh-follow' + (m.state === 'locked' ? ' locked' : ''), type: 'button', role: 'option', 'aria-selected': String(m.id === selected), 'data-id': m.id },
          el('span', { class: 'idx' }, missionNo(m)),
          el('span', null, el('span', { class: 'name' }, m.state === 'locked' ? 'Classified' : m.title), el('span', { class: 'meta' }, [clock12(m.clock), m.state === 'locked' ? '' : m.location || m.subtitle].filter(Boolean).join(' \u00b7 '))),
          el('span', { class: 'zh-state ' + m.state }, icon(ic), label));
        b.addEventListener('focus', () => { if (selected !== m.id) { selected = m.id; for (const r of list.children) r.setAttribute?.('aria-selected', r.dataset.id === m.id); paintSide(); } });
        b.addEventListener('click', () => start(m));
        return b;
      });
      fill(list, rows.length ? rows : empty('No missions on file', 'Mission data has not loaded.'));
      paintSide();
    }
    const done = () => all.filter((m) => m.state === 'done').length;
    paint();
    const f = frame({ title: 'Missions', side: caps(`${done()} of ${all.length} complete`), body: el('div', { class: 'zh-split even' }, list, side),
      foot: hints([['Esc', 'Back', () => ui.close()], ['\u2191\u2193', 'Select'], ['Enter', 'Start']]) });
    return { root: el('div', null, el('div', { class: 'zh-scrim' + (G.session.active ? ' play' : '') }), f.root), focus: () => list.querySelector('[aria-selected="true"]'), onShow: paint };
  },
};
