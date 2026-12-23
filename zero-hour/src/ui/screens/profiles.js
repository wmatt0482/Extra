// Profiles (stream UI): one save per player on this device. Create, pick, rename and remove through G.save.
import { el } from '../../core/util.js';
import { frame, hints, caps, button, icon, ago, empty, fill } from '../dom.js';
import { peekProfile, PREF_DEFAULTS } from '../data.js';

const MAX_PROFILES = 8;

export default {
  id: 'profiles',
  build({ G, ui }) {
    const list = el('div', { class: 'zh-list zh-scroll', role: 'listbox', 'aria-label': 'Profiles' });
    const side = el('aside', { class: 'zh-side' });
    let selected = G.save.active()?.id || null;

    function summary(p) {
      const info = peekProfile(G, p.id);
      const pf = { ...PREF_DEFAULTS, ...(info.prefs || {}) };
      return { pf, line: `Grade ${pf.mathGrade}${pf.mathAuto ? ', adaptive' : ''} \u00b7 ${pf.combat} \u00b7 played ${ago(p.updated).toLowerCase()}` };
    }
    function paintSide() {
      const p = G.save.list().find((x) => x.id === selected);
      if (!p) { fill(side, caps('No profile selected'), el('p', { class: 'zh-p' }, 'Each profile keeps its own game, settings for math and combat, and learning history. Everything stays on this device.')); return; }
      const active = G.save.active()?.id === p.id;
      const { pf } = summary(p);
      fill(side,
        caps(active ? 'Active profile' : 'Profile', active ? 'amber' : ''),
        el('h2', { class: 'zh-h2' }, p.name),
        el('dl', { class: 'zh-kv' },
          el('dt', null, 'Created'), el('dd', null, ago(p.created)), el('dt', null, 'Last played'), el('dd', null, ago(p.updated)),
          el('dt', null, 'Math'), el('dd', null, `Grade ${pf.mathGrade}${pf.mathAuto ? ', adapts automatically' : ''}`),
          el('dt', null, 'Combat'), el('dd', { style: { textTransform: 'capitalize' } }, pf.combat)),
        el('div', { style: { display: 'grid', gap: '.7em', justifyItems: 'start', marginTop: '.6em' } },
          active ? null : button('Play as ' + p.name, () => { G.save.select(p.id); ui.toast('Switched to ' + p.name, { kind: 'good' }); paint(); }, 'primary'),
          button('Rename', async () => {
            const v = await ui.prompt({ title: 'Rename profile', value: p.name, maxLength: 20, placeholder: 'Callsign' });
            if (v) { G.save.rename(p.id, v); paint(); }
          }),
          button('Remove', async () => {
            const ok = await ui.confirm(`This removes ${p.name}'s saved game and learning history from this device. It cannot be undone.`, { title: 'Remove profile?', yes: 'Remove', danger: true });
            if (ok) { G.save.remove(p.id); selected = G.save.active()?.id || null; paint(); ui.toast('Profile removed'); }
          }, 'danger')));
    }
    function paint() {
      const all = G.save.list();
      const activeId = G.save.active()?.id;
      if (!all.some((p) => p.id === selected)) selected = activeId || all[0]?.id || null;
      const rows = all.map((p, i) => {
        const b = el('button', { class: 'zh-item zh-follow', type: 'button', role: 'option', 'aria-selected': String(p.id === selected), 'data-id': p.id },
          el('span', { class: 'idx' }, String(i + 1).padStart(2, '0')),
          el('span', null, el('span', { class: 'name' }, p.name), el('span', { class: 'meta' }, summary(p).line)),
          p.id === activeId ? el('span', { class: 'zh-state active' }, icon('check'), 'Active') : el('span'));
        b.addEventListener('focus', () => { if (selected !== p.id) { selected = p.id; for (const r of list.children) r.setAttribute?.('aria-selected', r.dataset.id === p.id); paintSide(); } });
        b.addEventListener('click', () => { if (G.save.active()?.id !== p.id) { G.save.select(p.id); ui.toast('Switched to ' + p.name, { kind: 'good' }); paint(); } });
        return b;
      });
      fill(list, rows.length ? rows : empty('No profiles yet', 'Create one to keep a game and a learning history for each player.'));
      paintSide();
      const keep = list.querySelector(`[data-id="${selected}"]`);
      if (keep && !list.contains(document.activeElement)) keep.focus({ preventScroll: true });
      create.disabled = all.length >= MAX_PROFILES;
    }
    const create = button('New profile', async () => {
      const v = await ui.prompt({ title: 'New profile', text: 'A callsign for this player. First names are fine; nothing leaves this device.', maxLength: 20, placeholder: 'Callsign', yes: 'Create' });
      if (v) { const p = G.save.create(v); selected = p.id; paint(); ui.toast('Profile created', { kind: 'good' }); }
    });
    const f = frame({ title: 'Profiles', side: caps(`Up to ${MAX_PROFILES} on this device`), body: el('div', { class: 'zh-split' }, list, side),
      foot: hints([['Esc', 'Back', () => ui.close()], ['\u2191\u2193', 'Select'], ['Enter', 'Play as']]), actions: [create] });
    paint();
    return { root: el('div', null, el('div', { class: 'zh-scrim' }), f.root), focus: () => list.querySelector('[aria-selected="true"]') || create, onShow: paint };
  },
};
