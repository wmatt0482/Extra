// In-game LINK hub (stream UI): map, journal, inventory and achievements as tabs of one screen, opened with
// M, J, Tab or from pause. Pressing a tab's own key again closes the hub; Q and E step through the tabs.
// Outside a game only achievements makes sense, so the title opens that panel in a plain frame.
import { el } from '../../core/util.js';
import { frame, hints, caps, tabs, icon, fill } from '../dom.js';
import { mapPanel } from './map.js';
import { journalPanel } from './journal.js';
import { inventoryPanel } from './inventory.js';
import { achievementsPanel } from './achievements.js';

const PANELS = [
  { id: 'map', label: 'Map', build: mapPanel, ok: () => true },
  { id: 'journal', label: 'Journal', build: journalPanel, ok: (G) => !!G.missions },
  { id: 'inventory', label: 'Inventory', build: inventoryPanel, ok: (G) => !!(G.weapons || G.inventory || G.abilities) },
  { id: 'achievements', label: 'Achievements', build: achievementsPanel, ok: (G) => !!G.achievements?.list },
];

export default {
  id: 'hub',
  playMode: 'menu',
  available(G, id) { const p = PANELS.find((x) => x.id === id); return !!p && p.ok(G) && (G.session.active || id === 'achievements'); },
  build(ctx, p) {
    const { G, ui } = ctx;
    const holder = el('div', { style: { display: 'grid', minHeight: '0' } });
    const foot = el('div');
    let panel = null;
    const setHints = (list) => fill(foot, hints([['Esc', G.session.active ? 'Close' : 'Back', () => ui.close()], ...(list || [])]));

    if (!G.session.active) {                                   // from the title: achievements only
      panel = achievementsPanel(ctx);
      const f = frame({ title: 'Achievements', side: panel.side, body: fill(holder, panel.root), foot });
      setHints(panel.hints);
      return { root: el('div', null, el('div', { class: 'zh-scrim' }), f.root), focus: panel.focus, update: panel.update };
    }

    const avail = PANELS.filter((x) => x.ok(G));
    const stats = el('div', { class: 'zh-hub-stats' });
    function show(id) {
      panel?.destroy?.();
      panel = (avail.find((x) => x.id === id) || avail[0]).build(ctx);
      fill(holder, panel.root);
      setHints([[['Q', 'E'], 'Switch tab'], ...(panel.hints || [])]);
      inst.currentTab = id;
      panel.onShow?.();
    }
    const strip = tabs(avail.map(({ id, label }) => ({ id, label })), (id) => { show(id); ctx.G.bus.emit('ui:hover', {}); }, p.screen);
    function paintStats() {
      fill(stats,
        G.economy ? el('span', { class: 'zh-stat', title: 'Credits' }, icon('credits'), String(G.economy.credits ?? 0)) : null,
        el('span', { class: 'zh-stat amber', title: 'Charge cores' }, icon('core'), `${G.charge.cores}/${G.charge.max}`));
    }
    const head = el('header', { class: 'zh-head' }, el('div', { class: 'zh-hub-left' }, el('div', { class: 'zh-hub-brand' }, icon('link'), 'LINK'), strip.root), stats);
    const root = el('div', { class: 'zh-hub' }, el('div', { class: 'zh-scrim play' }),
      el('div', { class: 'zh-frame' }, head, el('div', { class: 'zh-body' }, holder), el('footer', { class: 'zh-foot' }, foot, caps(G.save.active()?.name || ''))));
    const inst = {
      root, currentTab: null,
      focus: () => panel?.focus?.() || strip.root.querySelector('[aria-selected="true"]'),
      retarget(id) { strip.select(id); inst.focus()?.focus({ preventScroll: true }); },
      onShow() { paintStats(); panel?.onShow?.(); },
      update(dt) { panel?.update?.(dt); },
      onKey(e) {
        if (panel?.onKey?.(e)) return true;
        if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) { strip.step(e.code === 'KeyQ' ? -1 : 1); return true; }
        return false;
      },
      back: () => panel?.back?.() || false,
      destroy() { panel?.destroy?.(); },
    };
    show(strip.current);
    paintStats();
    return inst;
  },
};
