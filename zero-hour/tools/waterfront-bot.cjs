// In-page player for the Breakwater Works playthrough (tools/waterfront-play.cjs). Adds what the harbour needs to the
// switchyard player (tools/substation-bot.cjs, window.__S): climbing a ladder, a fight that picks itself up after
// going down, pickups by id, and looking out of a window at the view. Look input, keys and pointer events only.
/* eslint-disable no-undef */
module.exports = function extend() {
  const G = window.__ZH, S = window.__S, T = window.__T, H = 1 / 60, p = G.player, V = p.pos.constructor;
  /** Climb a kit ladder from its foot to whatever is behind its top. Returns { ok, at, t }. */
  S.ladder = (id, o = {}) => {
    const raw = (G.world.ladders.get ? G.world.ladders.get(id) : Array.from(G.world.ladders).find((l) => l.id === id)), L = raw.pos ? { x: raw.pos.x ?? raw.pos[0], y: raw.pos.y ?? raw.pos[1], z: raw.pos.z ?? raw.pos[2] } : raw;
    const N = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[o.side || 'n'], top = L.y + raw.height, t0 = G.time.now;
    if (!o.from && !S.go([L.x + N[0] * 1.3, L.y, L.z + N[1] * 1.3], { radius: 0.35, timeout: 12, direct: true })) return { ok: false, why: 'foot', at: S.at() };
    const aim = new V(L.x - N[0] * 3, 0, L.z - N[1] * 3);
    for (let i = 0; i < 40; i++) { aim.y = p.eye.y + 0.6; S.turn(aim); G.advance(H); }
    G.input.setVirtual('moveF', true);
    let best = p.pos.y, still = 0;
    for (let n = 0; n < 60 * 25; n++) {
      aim.y = p.eye.y + 0.6; S.turn(aim, 0.4); G.advance(H);
      if (p.pos.y > top - 0.15 && G.player.grounded !== false && Math.abs(p.pos.y - top) < 0.4) break;
      if (p.pos.y > best + 0.004) { best = p.pos.y; still = 0; } else if (++still > 150) break;
    }
    G.input.setVirtual('moveF', false); G.advance(0.3);
    return { ok: Math.abs(p.pos.y - top) < 0.5, at: S.at(), t: +(G.time.now - t0).toFixed(1), best: +best.toFixed(2) };
  };
  /** Walk to a mission pickup by its short id and collect it. */
  S.collect = (id, o = {}) => {
    const it = G.pickups.list.find((x) => x.id === id || String(x.id).endsWith('.' + id)); if (!it) return { id, error: 'not in the world' };
    const goal = [it.pos.x, o.y ?? it.pos.y - 0.3, it.pos.z], n = T.count('pickup');
    const walked = S.go(goal, { radius: 0.6, timeout: 60, fight: true, ...o }); G.advance(0.4);
    return { id, walked, got: T.count('pickup') > n, at: S.at() };
  };
  /** One stretch of a fight step. After going down it waits for the checkpoint, as a person would. */
  S.stretch = (step, o = {}) => {
    if (S.step() !== step) return { over: true, step: S.step() };
    const f = S.fight(null, { timeout: 25, done: () => S.step() !== step, ...o });
    if (f.why === 'down') { S.stats.downs++; for (let k = 0; k < 60 && !S.alive(); k++) T.adv(0.1); T.adv(0.3); f.back = S.step(); f.health = p.health; }
    return f;
  };
  /** Stand still and look towards a point (for the pictures). */
  S.gaze = (to) => { S.release(); const v = new V(...to); for (let i = 0; i < 60; i++) { S.turn(v, 0.4); G.advance(H); } return S.at(); };
  return true;
};
