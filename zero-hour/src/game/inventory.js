// G.economy (credits) and G.inventory (medkits, keys, quest items, upgrades).
// Live state is plain memory; it is written to the profile only inside saves (checkpoints and the free-roam
// autosave, see checkpoints.js), so going down rewinds it together with the rest of the world.
import { fmtKeys } from './lib.js';

/** Built-in items. Missions add keys and quest items with G.inventory.define(). kind: consumable | key | quest. */
export const ITEMS = {
  medkit: { id: 'medkit', name: 'Medkit', desc: 'Restores 60 health. Press {heal} to use one.', kind: 'consumable', max: 3, heal: 60 },
};

/**
 * Upgrades sold by the shop (prices are suggestions per level; the shop owns the catalogue).
 * `apply(G, level)` runs when the level changes and after every restore.
 */
export const UPGRADES = {
  core_rack: { id: 'core_rack', name: 'Core Rack', desc: 'Carry one more charge core.', max: 2, cost: [300, 550],
    apply(G, lv) { G.charge.max = 6 + lv; } },
  medkit_pouch: { id: 'medkit_pouch', name: 'Medkit Pouch', desc: 'Carry one more medkit.', max: 2, cost: [200, 400] },
  plating: { id: 'plating', name: 'Suit Plating', desc: '+20 maximum health.', max: 2, cost: [350, 650],
    apply(G, lv) { const p = G.player; if (p && 'maxHealth' in p) { try { p.maxHealth = 100 + 20 * lv; } catch { /* read-only on this build */ } } } },
  capacitor: { id: 'capacitor', name: 'Shield Capacitor', desc: '+20 maximum shield.', max: 2, cost: [350, 650],
    apply(G, lv) { const p = G.player; if (p && 'maxShield' in p) { try { p.maxShield = 100 + 20 * lv; } catch { /* read-only on this build */ } } } },
  magnet: { id: 'magnet', name: 'Salvage Magnet', desc: 'Pickups fly to you from further away.', max: 2, cost: [150, 300] },
  scanner: { id: 'scanner', name: 'Salvage Scanner', desc: 'Machines drop 25% more credits.', max: 2, cost: [250, 450] },
  porter: { id: 'porter', name: 'Porter Drone', desc: 'A small drone that fetches salvage for you.', max: 2, cost: [280, 480] },
};

const fresh = () => ({ credits: 0, earned: 0, spent: 0, items: {}, upgrades: {}, defs: {} });

export function createInventory(G) {
  let s = fresh();
  const defs = { ...ITEMS };

  const economy = {
    /** Credits in hand. */
    get credits() { return s.credits; },
    /** Lifetime totals for this save. */
    get earned() { return s.earned; },
    get spent() { return s.spent; },
    /** Add credits (negative values are ignored: use spend). Emits 'credits:changed'. */
    add(n, reason = 'reward') {
      n = Math.round(+n || 0); if (n <= 0) return s.credits;
      s.credits += n; s.earned += n;
      G.bus.emit('credits:changed', { credits: s.credits, delta: n, reason });
      return s.credits;
    },
    canAfford: (n) => s.credits >= n,
    /** Pay `n` credits. Returns false (and changes nothing) when there are not enough. */
    spend(n, reason = 'purchase') {
      n = Math.round(+n || 0); if (n < 0 || s.credits < n) return false;
      s.credits -= n; s.spent += n;
      G.bus.emit('credits:changed', { credits: s.credits, delta: -n, reason });
      return true;
    },
  };

  const inventory = {
    /** Live counts by item id (read-only use; change through add / remove). */
    get items() { return s.items; },
    /** Upgrade levels by id. */
    get upgrades() { return s.upgrades; },
    upgradeDefs: UPGRADES,
    count: (id) => s.items[id] || 0,
    has: (id, n = 1) => (s.items[id] || 0) >= n,
    /** Item definition: { id, name, desc, kind, max }. Unknown ids get a generic quest item. */
    def(id) { return defs[id] || s.defs[id] || { id, name: id, desc: '', kind: 'quest', max: 99 }; },
    /** Register an item type (keys, quest items): define({ id, name, desc, kind: 'key'|'quest'|'consumable', max }). Saved with the game. */
    define(d) { if (!d?.id) return null; const def = { kind: 'quest', max: 99, desc: '', name: d.id, ...d }; s.defs[d.id] = def; return def; },
    /** Carry limit for an item (medkit pouch upgrades count). */
    max(id) { const d = inventory.def(id); return (d.max ?? 99) + (id === 'medkit' ? s.upgrades.medkit_pouch || 0 : 0); },
    /** Room left for an item. */
    space(id) { return Math.max(0, inventory.max(id) - (s.items[id] || 0)); },
    /** Add up to `n` of an item; returns how many fitted. Emits 'inventory:changed'. `def` is passed to define() first when given. */
    add(id, n = 1, def = null) {
      if (def) inventory.define({ id, ...def });
      const take = Math.min(Math.max(0, Math.round(n)), inventory.space(id));
      if (take <= 0) return 0;
      s.items[id] = (s.items[id] || 0) + take;
      G.bus.emit('inventory:changed', { id, count: s.items[id], delta: take });
      return take;
    },
    /** Remove `n` of an item. Returns false (and changes nothing) when there are not enough. */
    remove(id, n = 1) {
      if ((s.items[id] || 0) < n) return false;
      s.items[id] -= n; if (s.items[id] <= 0) delete s.items[id];
      G.bus.emit('inventory:changed', { id, count: s.items[id] || 0, delta: -n });
      return true;
    },
    /** Use a consumable (medkits heal). Returns true when one was spent. */
    use(id = 'medkit') {
      const d = inventory.def(id);
      if (d.kind !== 'consumable') return false;
      if (!inventory.has(id)) { G.bus.emit('ui:toast', { text: `No ${d.name.toLowerCase()}s left`, kind: 'warn' }); return false; }
      const p = G.player;
      if (d.heal) {
        if (p && p.alive === false) return false;
        if (p && p.health >= p.maxHealth) { G.bus.emit('ui:toast', { text: 'Health is already full', kind: 'info' }); return false; }
        inventory.remove(id, 1);
        p?.heal?.(d.heal);
      } else inventory.remove(id, 1);
      G.bus.emit('inventory:used', { id });
      return true;
    },
    /** Everything carried, for the inventory screen: [{ id, name, desc, kind, count, max }]. */
    list() { return Object.keys(s.items).map((id) => { const d = inventory.def(id); return { id, name: d.name, desc: fmtKeys(G, d.desc), kind: d.kind, count: s.items[id], max: inventory.max(id) }; }); },
    upgradeLevel: (id) => s.upgrades[id] || 0,
    /** Raise an upgrade by one level (the shop calls this after taking payment). Returns false at the maximum. */
    addUpgrade(id) {
      const d = UPGRADES[id]; if (!d) return false;
      const lv = (s.upgrades[id] || 0) + 1; if (lv > d.max) return false;
      s.upgrades[id] = lv; d.apply?.(G, lv);
      G.bus.emit('inventory:changed', { id: 'upgrade.' + id, count: lv, delta: 1 });
      return true;
    },
    /** Plain-JSON copy for saves. */
    snapshot() { return JSON.parse(JSON.stringify(s)); },
    /** Replace everything from a save (or start empty) and tell the HUD. */
    restore(obj) {
      s = { ...fresh(), ...(obj ? JSON.parse(JSON.stringify(obj)) : {}) };
      for (const k of Object.keys(UPGRADES)) UPGRADES[k].apply?.(G, s.upgrades[k] || 0);
      G.bus.emit('credits:changed', { credits: s.credits, delta: 0, reason: 'restore' });
      G.bus.emit('inventory:changed', { id: null, count: 0, delta: 0 });
    },
    reset() { inventory.restore(null); },
  };
  return { economy, inventory };
}
