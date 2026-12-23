// Title screen camera (stream UI): slow dolly shots between the world anchors title.cam.1..n, cut with a dip to
// black; without anchors, a slow high orbit. Only runs in mode 'title', where nothing else writes G.camera.
const SHOT_SECONDS = 16;
const FADE = 1.2;

/**
 * @param {object} G game context
 * @param {HTMLElement} fadeEl full-screen black element toggled with class 'on' for the dip between shots
 * @returns {{ start(): void, stop(): void, update(dt: number): void, active: boolean }}
 */
export function createTitleCam(G, fadeEl) {
  let shots = [], index = 0, t = 0, active = false, orbit = 0, prevFov = null;

  function collect() {
    shots = [];
    for (let i = 1; i <= 8; i++) { const a = G.world?.anchor?.('title.cam.' + i); if (a?.pos) shots.push(a); }
    if (!shots.length && G.state.arena) orbit = 1; else orbit = shots.length ? 0 : 2;
  }
  function place(time) {
    const cam = G.camera; if (!cam) return;
    cam.rotation.order = 'YXZ';
    if (orbit) {
      // arena: tight low orbit. District without anchors: wide, high, looking down Kessler Avenue toward the quay.
      const r = orbit === 1 ? 46 : 150, h = orbit === 1 ? 13 : 62, cy = orbit === 1 ? 2 : 6;
      const a = time * (orbit === 1 ? 0.035 : 0.016) + 0.6;
      cam.position.set(Math.sin(a) * r, h, Math.cos(a) * r);
      cam.rotation.set(-Math.atan2(h - cy, r), a, 0);
      return;
    }
    const s = shots[index % shots.length];
    const k = t / SHOT_SECONDS;                          // 0..1 through the shot
    const yaw = s.yaw || 0;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);      // forward for this yaw (yaw 0 faces north, -Z)
    const travel = (s.travel ?? 7) * (k - 0.5);          // metres of dolly, centred on the anchor
    const side = (index % 2 ? 1 : -1) * 1.2 * (k - 0.5);
    const y = s.pos.y < 1 ? s.pos.y + 1.7 : s.pos.y;     // ground anchors get eye height
    cam.position.set(s.pos.x + fx * travel + fz * side, y + 0.25 * k, s.pos.z + fz * travel - fx * side);
    cam.rotation.set((s.pitch ?? 0.04) + 0.02 * k, yaw + (index % 2 ? -1 : 1) * 0.05 * (k - 0.5), 0);
  }

  return {
    get active() { return active; },
    /** Take over the camera (call when the title appears). */
    start() {
      if (active) return;
      active = true; collect(); index = 0; t = 0;
      if (G.gfx?.setFov) { prevFov = G.settings.get('fov'); G.gfx.setFov(orbit ? 42 : 50); }
      place(0);
    },
    /** Hand the camera back (session start). */
    stop() {
      if (!active) return;
      active = false; fadeEl?.classList.remove('on');
      if (prevFov != null) G.gfx?.setFov?.(prevFov);
      prevFov = null;
    },
    update(dt) {
      if (!active) return;
      t += dt;
      if (orbit) { place(G.time.real); return; }
      if (shots.length > 1) {
        if (t > SHOT_SECONDS - FADE) fadeEl?.classList.add('on');
        if (t >= SHOT_SECONDS) { t = 0; index++; fadeEl?.classList.remove('on'); }
      } else if (t >= SHOT_SECONDS) t = SHOT_SECONDS;      // a single anchor: dolly once, then hold
      place(G.time.real);
    },
  };
}
