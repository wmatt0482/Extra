// Inventory tab of the LINK hub (stream UI): weapons (select one to equip it), abilities with their core cost
// and key, carried items, credits, health and shield.
import { el } from '../../core/util.js';
import { caps, fill, icon, key, empty } from '../dom.js';
import { weapons, abilities, inventory } from '../data.js';

const pips = (n, on) => el('span', { class: 'zh-pips', 'aria-label': `${n} core${n === 1 ? '' : 's'}` }, Array.from({ length: n }, (_, i) => el('i', { class: i < on ? 'on' : '' })));

/** @returns panel { root, hints, focus(), onShow() } */
export function inventoryPanel({ G }) {
  const wl = el('div', { class: 'zh-scroll', role: 'radiogroup', 'aria-label': 'Weapons' });
  const al = el('div', { class: 'zh-scroll' });
  const il = el('div', { class: 'zh-scroll' });
  const root = el('div', { class: 'zh-inv' },
    el('section', null, caps('Weapons'), wl), el('section', null, caps('Abilities \u00a0/\u00a0 charge cores'), al), el('section', null, caps('Carried'), il));

  function paint() {
    const ws = weapons(G);
    fill(wl, ws.length ? ws.map((w) => {
      const b = el('button', { class: 'zh-weapon zh-follow' + (w.owned ? '' : ' missing'), type: 'button', role: 'radio', 'aria-checked': String(!!w.current), disabled: !w.owned, 'data-id': w.id },
        el('span', { class: 'slot' }, G.input.label('weapon' + w.slot) || String(w.slot)), icon('weapon-' + w.id, 'wide'),
        el('span', null, el('span', { class: 'nm' }, w.owned ? w.name : 'Not found yet'), el('span', { class: 'ds' }, w.owned ? w.desc : 'Look for it out in the district.')),
        el('span', { class: 'am' }, w.owned && w.ammo != null ? `${w.ammo}${w.mag != null ? '/' + w.mag : ''}` : w.owned && w.mag != null ? String(w.mag) : '', w.owned && w.reserve != null && Number.isFinite(w.reserve) ? el('div', { class: 'zh-dim', style: { marginTop: '.4em' } }, '+' + w.reserve) : null));
      b.addEventListener('click', () => { if (!w.current && G.weapons?.equip) { G.weapons.equip(w.id); paint(); wl.querySelector(`[data-id="${w.id}"]`)?.focus({ preventScroll: true }); } });
      return b;
    }) : empty('No weapons', 'Nothing issued yet.'));

    const cores = G.charge.cores;
    fill(al,
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '1em', padding: '.2em 0 1em' } }, pips(G.charge.max, cores), el('span', { class: 'zh-num' }, `${cores} / ${G.charge.max}`), el('span', { class: 'zh-dim', style: { fontSize: '.8125em' } }, 'Earn cores on the LINK ', key(G.input.label('wrist') || 'Q'))),
      abilities(G).map((a) => el('div', { class: 'zh-ability' },
        el('div', { class: 'ic' }, icon(a.id)),
        el('div', null, el('div', { class: 'nm' }, a.name), el('div', { class: 'ds' }, a.desc)),
        el('div', { class: 'cost' }, key(G.input.label(a.action) || '?'), pips(a.cost, Math.min(a.cost, cores))))));

    const items = G.inventory?.list ? G.inventory.list().map((i) => ({ ...i, icon: inventory(G).find((x) => x.id === i.id)?.icon || 'core' })) : inventory(G);
    const p = G.player;
    fill(il,
      G.economy ? el('div', { class: 'zh-invitem' }, icon('credits'), el('div', null, el('div', { class: 'nm' }, 'Credits'), el('div', { class: 'ds' }, 'Spend them at Okafor Salvage & Supply.')), el('span', { class: 'ct' }, String(G.economy.credits ?? 0))) : null,
      items.map((i) => el('div', { class: 'zh-invitem' }, icon(i.icon), el('div', null, el('div', { class: 'nm' }, i.name), i.desc ? el('div', { class: 'ds' }, i.desc) : null), el('span', { class: 'ct' }, i.max && i.max < 99 ? `${i.count}/${i.max}` : '\u00d7' + i.count))),
      !items.length && !G.economy ? empty('Nothing carried', 'Supplies you pick up are listed here.') : null,
      p ? el('div', { class: 'zh-vitals' },
        el('div', { class: 'zh-meter' }, caps('Health'), el('div', { class: 'bar' }, el('i', { style: { transform: `scaleX(${Math.max(0, Math.min(1, p.health / (p.maxHealth || 100)))})` } })), el('span', { class: 'v' }, String(Math.ceil(p.health)))),
        el('div', { class: 'zh-meter shield' }, caps('Shield'), el('div', { class: 'bar' }, el('i', { style: { transform: `scaleX(${Math.max(0, Math.min(1, p.shield / (p.maxShield || 100)))})` } })), el('span', { class: 'v' }, String(Math.ceil(p.shield))))) : null);
  }
  const off = [G.bus.on('inventory:changed', paint), G.bus.on('credits:changed', paint)];
  paint();
  return { root, hints: [['\u2191\u2193', 'Select'], ['Enter', 'Equip']], focus: () => wl.querySelector('[aria-checked="true"]') || wl.querySelector('button:not(:disabled)'), onShow: paint, destroy() { for (const f of off) f(); } };
}
