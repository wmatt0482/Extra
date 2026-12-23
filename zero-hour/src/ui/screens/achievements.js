// Achievements panel (stream UI): G.achievements.list(), shown in the LINK hub during a game and from the title.
import { el } from '../../core/util.js';
import { caps, icon, empty } from '../dom.js';
import { achievements } from '../data.js';

/** @returns panel { root, side, hints, focus() } */
export function achievementsPanel({ G }) {
  const list = achievements(G);
  const got = list.filter((a) => a.unlocked).length;
  const side = el('div', { class: 'zh-progress' }, caps(`${got} of ${list.length} unlocked`), el('div', { class: 'bar' }, el('i', { style: { transform: `scaleX(${list.length ? got / list.length : 0})` } })));
  const grid = el('div', { class: 'zh-ach-grid' }, list.map((a) => {
    const secret = a.hidden && !a.unlocked;
    return el('div', { class: 'zh-ach' + (a.unlocked ? ' on' : '') },
      el('div', { class: 'ic' }, icon(a.unlocked ? 'medal' : 'lock')),
      el('div', null, el('div', { class: 'nm' }, secret ? 'Hidden' : a.title), el('div', { class: 'ds' }, secret ? 'Keep playing to find this one.' : a.desc)),
      a.unlocked ? el('span', { class: 'zh-state done' }, icon('check'), 'Unlocked')
        : a.goal && !secret ? el('span', { class: 'zh-state locked count' }, `${Math.min(a.progress || 0, a.goal)} / ${a.goal}`) : el('span', { class: 'zh-state locked' }, 'Locked'));
  }));
  const root = el('div', { class: 'zh-scroll', tabindex: '0', 'aria-label': 'Achievements' }, list.length ? grid : empty('No achievements on file', 'They appear here as the campaign loads.'));
  return { root: G.session.active ? el('div', { style: { display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', gap: '1.4em', minHeight: '0' } }, side, root) : root, side: G.session.active ? null : side, hints: [[['PgUp', 'PgDn'], 'Scroll']], focus: () => root };
}
