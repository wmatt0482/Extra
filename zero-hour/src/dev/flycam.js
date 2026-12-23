// Dev-only free camera, used when no player system is loaded (or ?fly=1). Click to capture the mouse.
// WASD move, Q/E down/up, Shift fast. Tests: __ZH.cam(x, y, z, yawDeg, pitchDeg).
export default {
  name: 'flycam', always: true,
  init(G) {
    const cam = G.camera; cam.rotation.order = 'YXZ'; cam.position.set(0, 1.7, 8);
    let yaw = 0, pitch = 0; const look = { dx: 0, dy: 0 };
    G.canvas.addEventListener('click', () => { G.input.setContext('game'); G.input.lock(); });
    G.cam = (x, y, z, yawDeg = 0, pitchDeg = 0) => { cam.position.set(x, y, z); yaw = (yawDeg * Math.PI) / 180; pitch = (pitchDeg * Math.PI) / 180; cam.rotation.set(pitch, yaw, 0); };
    this.update = (dt) => {
      const i = G.input; i.look(look);
      yaw -= look.dx * 0.0022; pitch = Math.max(-1.5, Math.min(1.5, pitch - look.dy * 0.0022));
      cam.rotation.set(pitch, yaw, 0);
      const sp = (i.down('sprint') ? 30 : 8) * dt, f = (i.down('moveF') ? 1 : 0) - (i.down('moveB') ? 1 : 0), s = (i.down('moveR') ? 1 : 0) - (i.down('moveL') ? 1 : 0);
      cam.position.x += (-Math.sin(yaw) * f + Math.cos(yaw) * s) * sp;
      cam.position.z += (-Math.cos(yaw) * f - Math.sin(yaw) * s) * sp;
      cam.position.y += ((i.down('interact') ? 1 : 0) - (i.down('wrist') ? 1 : 0)) * sp;
    };
  },
};
