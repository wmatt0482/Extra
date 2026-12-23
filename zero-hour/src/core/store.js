// Persistent storage (localStorage with an in-memory fallback) and player profiles.
// Every key is namespaced, every access is guarded: the game must run with storage blocked.
const PREFIX = 'zerohour.v1.';
const mem = new Map();
let ok = true;
try { const k = PREFIX + 'probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); } catch { ok = false; }

export const store = {
  get persistent() { return ok; },
  get(key, fallback = null) {
    try {
      const raw = ok ? localStorage.getItem(PREFIX + key) : mem.get(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    const raw = JSON.stringify(value);
    try { if (ok) localStorage.setItem(PREFIX + key, raw); else mem.set(key, raw); return true; }
    catch { mem.set(key, raw); return false; }
  },
  remove(key) { try { if (ok) localStorage.removeItem(PREFIX + key); } catch { /* ignore */ } mem.delete(key); },
};

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/**
 * Profiles: one per player on this device. Each profile owns named "slices" (plain JSON objects),
 * one per system: 'campaign', 'math', 'prefs', 'inventory', 'stats', 'achievements', ...
 *   const s = G.save.slice('math', { skills: {} });  // mutable, lives for the session
 *   s.skills.x = ...; G.save.commit();               // debounced write
 */
export function createProfiles(bus) {
  let index = store.get('profiles', { active: null, list: [] });
  if (!index || !Array.isArray(index.list)) index = { active: null, list: [] };
  let data = null;           // { slices: { name: object } } of the active profile
  let timer = null;

  const meta = (id) => index.list.find((p) => p.id === id) || null;
  const writeIndex = () => store.set('profiles', index);
  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (index.active && data) { store.set('profile.' + index.active, data); const m = meta(index.active); if (m) { m.updated = Date.now(); writeIndex(); } }
  }
  function load(id) { data = store.get('profile.' + id, null) || { slices: {} }; if (!data.slices) data.slices = {}; }

  const api = {
    list: () => index.list.slice(),
    active: () => meta(index.active),
    create(name, extra = {}) {
      flush();
      const p = { id: uid(), name: String(name || 'Operative').slice(0, 20), created: Date.now(), updated: Date.now(), ...extra };
      index.list.push(p); index.active = p.id; data = { slices: {} };
      writeIndex(); flush(); bus?.emit('profile:changed', { profile: p });
      return p;
    },
    select(id) {
      if (!meta(id)) return false;
      flush(); index.active = id; load(id); writeIndex();
      bus?.emit('profile:changed', { profile: meta(id) });
      return true;
    },
    rename(id, name) { const m = meta(id); if (m) { m.name = String(name).slice(0, 20); writeIndex(); } },
    remove(id) {
      index.list = index.list.filter((p) => p.id !== id); store.remove('profile.' + id);
      if (index.active === id) { index.active = index.list[0]?.id || null; data = null; if (index.active) load(index.active); }
      writeIndex(); bus?.emit('profile:changed', { profile: api.active() });
    },
    /** Mutable slice of the active profile; creates it from `defaults` on first use. */
    slice(name, defaults = {}) {
      if (!index.active) api.create('Operative');
      if (!data) load(index.active);
      if (!data.slices[name]) data.slices[name] = structuredClone(defaults);
      else for (const k of Object.keys(defaults)) if (!(k in data.slices[name])) data.slices[name][k] = structuredClone(defaults[k]);
      return data.slices[name];
    },
    /** Replace a slice wholesale (New Game, reset). */
    resetSlice(name, value = {}) { if (!index.active) api.create('Operative'); if (!data) load(index.active); data.slices[name] = structuredClone(value); api.commit(); return data.slices[name]; },
    hasSlice(name) { if (!index.active) return false; if (!data) load(index.active); return !!data.slices[name]; },
    commit() { if (!timer) timer = setTimeout(flush, 400); },
    flush,
  };
  if (index.active && meta(index.active)) load(index.active); else index.active = null;
  if (typeof addEventListener === 'function') { addEventListener('pagehide', flush); addEventListener('visibilitychange', () => { if (document.hidden) flush(); }); }
  return api;
}
