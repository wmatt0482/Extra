// Event bus: the only coupling most systems need. Payloads are plain objects; listeners must not throw.
export function createBus() {
  const map = new Map();
  const bus = {
    /** Subscribe. Returns an unsubscribe function. */
    on(type, fn) {
      let set = map.get(type);
      if (!set) map.set(type, (set = new Set()));
      set.add(fn);
      return () => set.delete(fn);
    },
    once(type, fn) {
      const off = bus.on(type, (p) => { off(); fn(p); });
      return off;
    },
    off(type, fn) { map.get(type)?.delete(fn); },
    /** Emit synchronously. Not for per-frame use: allocate-free hot paths should poll state instead. */
    emit(type, payload) {
      const set = map.get(type);
      if (!set || set.size === 0) return;
      for (const fn of Array.from(set)) {
        try { fn(payload); } catch (e) { console.error(`[bus] listener for "${type}" threw`, e); }
      }
    },
  };
  return bus;
}
