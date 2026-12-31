// Journal tab of the LINK hub (stream UI): current objectives, the radio log and the data logs found so far.
import { el } from '../../core/util.js';
import { caps, fill, empty } from '../dom.js';
import { clock12, journal, objectives, activeMission, missions, missionTag, missionNo } from '../data.js';

const whoClass = (who) => (/warden/i.test(who) ? 'warden' : /venn/i.test(who) ? 'venn' : /tess/i.test(who) ? 'tess' : '');

/** @returns panel { root, hints, focus(), onShow() } */
export function journalPanel({ G }) {
  const nav = el('nav', { class: 'zh-subnav', role: 'tablist', 'aria-orientation': 'vertical' });
  const pane = el('div', { class: 'zh-scroll', tabindex: '-1' });
  const root = el('div', { class: 'zh-journal' }, nav, pane);
  let view = 'objectives', openLog = null;

  function showObjectives() {
    const m = activeMission(G), obj = objectives(G), all = G.missions?.list ? missions(G) : [];
    fill(pane,
      el('div', { style: { display: 'grid', gap: '1.2em', maxWidth: '46em' } },
        caps(m ? `${missionTag(m)}${m.clock ? ' \u00a0/\u00a0 ' + clock12(m.clock) : ''}` : 'Free roam', 'amber'),
        el('h2', { class: 'zh-h2' }, m ? m.title : 'The Breakwater'),
        obj.length ? el('ul', { class: 'zh-objlist' }, obj.map((o) => el('li', { class: (o.done ? 'done ' : '') + (o.optional ? 'opt' : o.task ? 'task' : '') + (o.failed ? ' failed' : '') }, el('span', null, o.text, o.optional ? el('small', null, 'Optional') : null, o.detail ? el('small', null, o.detail) : null))))
          : el('p', { class: 'zh-p' }, 'Nothing on the list. The district is yours to look around.'),
        all.length ? el('div', { style: { marginTop: '1.4em', display: 'grid', gap: '.9em' } }, caps('Campaign'),
          el('ul', { class: 'zh-objlist' }, all.map((x) => el('li', { class: x.state === 'done' ? 'done' : x.state === 'active' ? '' : 'opt' },
            el('span', { style: x.state === 'locked' ? { color: 'var(--zh-faint)' } : null }, `${missionNo(x)}  ${x.state === 'locked' ? 'Classified' : x.title}`, el('small', null, clock12(x.clock) + (x.state === 'done' ? ' \u00b7 complete' : x.state === 'active' ? ' \u00b7 in progress' : ''))))))) : null));
  }
  function showRadio() {
    const lines = journal(G).radio;
    if (!lines.length) { fill(pane, empty('No radio traffic yet', 'Everything said on the radio is kept here, so nothing is lost if a fight drowns it out.')); return; }
    fill(pane, el('ul', { class: 'zh-radio-log' }, lines.map((l) => el('li', null, el('span', { class: 'who ' + whoClass(l.who) }, l.who || 'Radio'), el('p', null, l.text)))));
    pane.scrollTop = pane.scrollHeight;
  }
  function showLogs() {
    const j = journal(G);
    if (!j.logs.length) { fill(pane, empty('No data logs found', 'Helix staff left notes, messages and maintenance records around the district. Find one and it is filed here.')); return; }
    const log = j.logs.find((l) => l.id === openLog);
    if (log) {
      fill(pane, el('div', { style: { display: 'grid', gap: '1.2em', justifyItems: 'start' } },
        el('button', { class: 'zh-link', type: 'button', onclick: () => { openLog = null; showLogs(); pane.querySelector('button')?.focus(); } }, '\u2190 All logs'),
        el('h2', { class: 'zh-h2' }, log.title), el('p', { class: 'zh-logtext' }, log.text || 'The file is damaged.')));
      pane.querySelector('button')?.focus({ preventScroll: true });
      return;
    }
    fill(pane, el('div', { class: 'zh-list' }, j.logs.map((l, i) => el('button', { class: 'zh-item zh-follow', type: 'button', onclick: () => { openLog = l.id; showLogs(); } },
      el('span', { class: 'idx' }, String(i + 1).padStart(2, '0')), el('span', null, el('span', { class: 'name' }, l.title), el('span', { class: 'meta' }, (l.text || '').replace(/\s+/g, ' ').slice(0, 90))), el('span')))));
  }
  const VIEWS = [['objectives', 'Objectives', showObjectives, () => objectives(G).filter((o) => !o.done).length], ['radio', 'Radio log', showRadio, () => journal(G).radio.length], ['logs', 'Data logs', showLogs, () => { const j = journal(G); return j.total > j.logs.length ? `${j.logs.length}/${j.total}` : j.logs.length; }]];
  function paint() {
    fill(nav, VIEWS.map(([id, label, , count]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === view), onclick: () => { view = id; openLog = null; paint(); nav.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true }); } }, label, el('small', null, String(count())))));
    VIEWS.find(([id]) => id === view)[2]();
  }
  paint();
  return { root, hints: [['\u2191\u2193', 'Select']], focus: () => nav.querySelector('[aria-selected="true"]'), onShow: paint, back() { if (openLog) { openLog = null; showLogs(); return true; } return false; } };
}
