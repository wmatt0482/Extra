// Two tiny pieces of shared state that several streams touch, kept here so nobody has to wait on a peer.

/** World/story flags. Every stateful world object derives its state from these, so a save is just the flag table. */
export function createFlags(bus) {
  let data = {};
  return {
    get: (k, d = undefined) => (k in data ? data[k] : d),
    has: (k) => !!data[k],
    set(k, v = true) { if (data[k] === v) return; data[k] = v; bus.emit('flag', { key: k, value: v }); },
    all: () => ({ ...data }),
    /** Restore from a save: replaces everything, then tells the world to resync. */
    load(obj) { data = { ...(obj || {}) }; bus.emit('flags:restored', {}); },
  };
}

/** Charge cores: earned by solving on the LINK wrist computer, spent on abilities. */
export function createCharge(bus) {
  let cores = 0, max = 6;
  const changed = (delta) => bus.emit('charge:changed', { cores, max, delta });
  return {
    get cores() { return cores; },
    get max() { return max; },
    set max(v) { max = v; if (cores > max) cores = max; changed(0); },
    add(n = 1) { const before = cores; cores = Math.min(max, cores + n); changed(cores - before); return cores - before; },
    spend(n = 1) { if (cores < n) return false; cores -= n; changed(-n); return true; },
    set(n) { const before = cores; cores = Math.max(0, Math.min(max, n)); changed(cores - before); },
  };
}
