// Kit gameplay objects: doors, terminals, supply caches, data logs, anchors, triggers, zones, spawns,
// cover points, breakables, pickups, civilians and shops. Each registers data for G.world, an
// interactable where one applies, and hands off to peer systems with optional chaining.
import * as THREE from 'three';
import { F, yawOf } from './core.js';

const DEG = Math.PI / 180;
const DARK = { name: 'metal_painted', color: '#25282c', roughness: 0.5 };
const COL = { amber: 0xffa722, green: 0x38e07a, red: 0xff3524, cyan: 0x59d8ff, off: 0x05070a, white: 0xe8f0ff };
const DOOR_TIME = { swing: 0.55, slide: 0.8, rollup: 2.2, gate: 2.6 };

export function installGameplay(kit, core) {
  const M = (s) => core.mat(s), G = core.G, reg = core.reg;
  const aabb = (pts) => new THREE.Box3().setFromPoints(pts.map((p) => core.V3(p)));

  // ---- indicators: one instanced mesh of little glowing boxes (screens, LEDs, signal lamps) ----------
  let indMesh = null; const _c = new THREE.Color();
  /** Reserve a glowing box. centre, size [w, h, d], yaw degrees, colour. Returns its index for core.setIndicator. */
  core.indicator = (c, size, yawDeg = 0, hex = COL.off, k = 1) => {
    const m = core.matrix().multiply(new THREE.Matrix4().compose(new THREE.Vector3(c[0], c[1], c[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawOf(yawDeg) * DEG, 0)), new THREE.Vector3(size[0], size[1], size[2])));
    reg.indicators.push({ m, hex, k }); return reg.indicators.length - 1;
  };
  /** Recolour an indicator (k scales brightness; 0 is off). */
  core.setIndicator = (i, hex, k = 1) => { const r = reg.indicators[i]; if (!r) return; r.hex = hex; r.k = k; if (indMesh) { indMesh.setColorAt(i, _c.set(hex).multiplyScalar(k)); indMesh.instanceColor.needsUpdate = true; } };
  core.buildIndicators = () => {
    const n = reg.indicators.length; if (!n) return;
    indMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    reg.indicators.forEach((r, i) => { indMesh.setMatrixAt(i, r.m); indMesh.setColorAt(i, _c.set(r.hex).multiplyScalar(r.k)); });
    indMesh.frustumCulled = false; indMesh.name = 'kit:indicators'; indMesh.matrixAutoUpdate = false; core.root.add(indMesh);
  };

  // ---- interact (deferred until finalize so G.interact or the dev fallback is known) ---------------
  const addInteract = (def) => { reg.interact.push(def); return def; };

  // ---- doors ----------------------------------------------------------------------------------------
  function leafGeometry(type, look, w, h, r, o) {
    return core.capture(() => {
      if (type === 'rollup') {
        const m = M(o.mat || { name: 'corrugated_steel', color: '#8b9399' }); core.box(m, 0, h / 2, 0, w, h, 0.05, Math.PI / 2 * 0, F.ALL, 0.6);
        core.box(M('hazard_stripes'), 0, 0.09, 0, w, 0.18, 0.07, 0, F.ALL, 0.5); for (let y = 0.5; y < h; y += 0.32) core.box(M(DARK), 0, y, 0, w, 0.012, 0.06, 0, F.NZ | F.PZ);
      } else if (type === 'gate' || look === 'chainlink') {
        const m = M({ name: 'metal_painted', color: '#8d949a', roughness: 0.45, metalness: 0.7 });
        for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) core.box(m, x, h / 2, 0, 0.06, h, 0.06, 0, F.ALL); for (const y of [0.1, h - 0.03]) core.box(m, 0, y, 0, w, 0.06, 0.06, 0, F.ALL);
        kit._strut(m, [-w / 2, 0.12, 0], [w / 2, h - 0.05, 0], 0.04, 0.04, false); core.quad(M('chainlink'), [-w / 2, 0.1, 0], [w / 2, 0.1, 0], [w / 2, h, 0], [-w / 2, h, 0], { double: true });
        for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) core.cyl(M(DARK), [x, 0.07, -0.03], [x, 0.07, 0.03], 0.07, 0.07, { segs: 8 });
      } else if (look === 'bars') {
        const m = M(DARK); for (const y of [0.12, h - 0.1, h / 2]) core.box(m, w / 2, y, 0, w, 0.05, 0.04, 0, F.ALL); for (let x = 0.04; x <= w; x += 0.12) core.box(m, x, h / 2, 0, 0.022, h - 0.1, 0.022, 0, F.SIDES);
      } else if (look === 'glass') {
        const m = M({ name: 'steel_brushed' }), x0 = type === 'swing' ? 0 : -w / 2;
        for (const x of [x0 + 0.035, x0 + w - 0.035]) core.box(m, x, h / 2, 0, 0.07, h, 0.045, 0, F.ALL); for (const y of [0.06, h - 0.035]) core.box(m, x0 + w / 2, y, 0, w - 0.14, y < 1 ? 0.12 : 0.07, 0.045, 0, F.ALL);
        core.quad(M('glass'), [x0 + 0.07, 0.12, 0], [x0 + w - 0.07, 0.12, 0], [x0 + w - 0.07, h - 0.07, 0], [x0 + 0.07, h - 0.07, 0], { double: true }); core.box(M('chrome'), x0 + w - 0.12, 1.05, -0.05, 0.03, 0.45, 0.03, 0, F.ALL); core.box(M('chrome'), x0 + w - 0.12, 1.05, 0.05, 0.03, 0.45, 0.03, 0, F.ALL);
      } else {
        const heavy = type === 'slide', wood = look === 'wood', x0 = type === 'swing' ? 0 : -w / 2, t = heavy ? 0.1 : 0.045;
        const m = M(o.mat || (wood ? { name: 'wood_planks', color: ['#6a4a2f', '#4f3a2a', '#7a5b3a'][Math.floor(r() * 3)] } : { name: 'metal_painted', color: o.color || ['#4a5560', '#5a3d36', '#3f4a40', '#55524a', '#2f3a48'][Math.floor(r() * 5)], roughness: 0.6 }));
        core.box(m, x0 + w / 2, h / 2, 0, w, h, t, 0, F.ALL);
        if (heavy) { core.box(M('hazard_stripes'), x0 + w / 2, h * 0.5, 0, w, 0.22, t + 0.012, 0, F.NZ | F.PZ, 0.5); for (const y of [0.2, h - 0.2]) core.box(M(DARK), x0 + w / 2, y, 0, w, 0.08, t + 0.02, 0, F.NZ | F.PZ | F.PY | F.NY); }
        else {
          core.box(M('steel_brushed'), x0 + w / 2, 0.13, 0, w - 0.02, 0.24, t + 0.006, 0, F.NZ | F.PZ);
          if (wood) for (const [py, ph] of [[0.75, 0.75], [1.55, 0.7]]) for (const s of [-1, 1]) core.box(m, x0 + w / 2, py, s * (t / 2 + 0.004), w * 0.68, ph, 0.008, 0, F.ALL);
          else if (o.window !== false && r() < 0.6) core.box(M('screen'), x0 + w / 2, h * 0.72, 0, w * 0.3, 0.5, t + 0.006, 0, F.NZ | F.PZ);
          for (const s of [-1, 1]) { core.box(M('chrome'), x0 + w - 0.1, 1.02, s * (t / 2 + 0.03), 0.12, 0.025, 0.02, 0, F.ALL); core.box(M('chrome'), x0 + w - 0.06, 1.02, s * (t / 2 + 0.012), 0.05, 0.16, 0.024, 0, F.ALL); }
        }
      }
    });
  }
  /**
   * Working door. pos = centre of the threshold on the floor, facing = the yaw the door's front faces.
   * type: swing | slide | rollup | gate. look: steel | wood | glass | bars | chainlink. locked:true keeps it shut until
   * flag door.<id>.unlocked is set; zone makes it need power.<zone>; auto:true opens when the player comes near.
   * State lives in flags door.<id>.open / door.<id>.unlocked. Emits door:opened, door:closed, door:locked.
   * @returns {object} the door record (also G.world.door(id))
   */
  kit.door = (o = {}) => {
    const id = o.id || 'door' + reg.doors.size, type = o.type || 'swing', w = (o.width ?? (type === 'gate' ? 4 : 0.9)) - (type === 'swing' ? 0.04 : 0), h = (o.height ?? 2.1) - 0.02, r = core.rng('door' + id);
    const look = o.look || (type === 'gate' ? 'chainlink' : 'steel'), group = leafGeometry(type, look, w, h, r, o);
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    const yaw = core.yaw(0) * DEG, base = core.V3(type === 'swing' ? [-w / 2, 0.01, 0] : [0, 0.01, 0]), axisX = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), normal = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const box = aabb([[-w / 2, 0, -0.07], [w / 2, h, -0.07], [-w / 2, 0, 0.07], [w / 2, h, 0.07]]), centre = core.V3([0, Math.min(1.2, h / 2), 0]);
    const led = type === 'gate' ? -1 : core.indicator([w / 2 + 0.09, 1.25, -0.02], [0.03, 0.06, 0.03], 0, COL.off);
    if (type === 'slide' || type === 'rollup') { const fm = M(DARK); if (type === 'slide') core.box(fm, w * 0.5, h + 0.08, 0.09, w * 2.1, 0.12, 0.1, 0, F.ALL); else core.box(fm, 0, h + 0.2, 0.08, w + 0.2, 0.4, 0.34, 0, F.ALL); }
    if (type === 'gate') { const pm = M({ name: 'metal_painted', color: '#8d949a', roughness: 0.45, metalness: 0.7 }); for (const x of [-w / 2 - 0.08, w / 2 + 0.08]) core.cyl(pm, [x, 0, 0.1], [x, h + 0.2, 0.1], 0.05, 0.05, { segs: 6, caps: 2 }); core.box(M(DARK), w / 2, 0.012, 0.0, w * 2, 0.024, 0.06, 0, F.NOBOTTOM); }
    core.pop();
    group.position.copy(base); group.rotation.y = yaw; group.name = 'door:' + id; core.dynamic.add(group);
    const d = {
      id, type, pos: centre, base, yaw, axisX, normal, w, h, group, box, led, zone: o.zone || null, lockedDefault: !!o.locked, auto: !!o.auto, t: 0, target: 0, dir: 1, speed: 1 / (DOOR_TIME[type] || 0.6), wasOpen: false,
      surface: look === 'glass' ? 'glass' : look === 'wood' ? 'wood' : 'metal', needs: o.needs || null, promptOpen: o.prompt || null,
      get isOpen() { return !!G.flags.get(`door.${id}.open`); }, get locked() { return d.lockedDefault && !G.flags.get(`door.${id}.unlocked`); },
      get powered() { return !d.zone || !!G.flags.get('power.' + d.zone); },
      /** Why the door will not open right now ('' when it will). */
      blocked() { return d.locked ? 'Locked' : !d.powered ? 'No power' : d.needs && !G.flags.get(d.needs) ? 'Locked' : ''; },
      open() { if (d.blocked()) { G.bus.emit('door:locked', { id, pos: d.pos }); return false; } G.flags.set(`door.${id}.open`, true); return true; },
      close() { G.flags.set(`door.${id}.open`, false); }, toggle() { return d.isOpen ? (d.close(), true) : d.open(); },
      lock() { d.lockedDefault = true; G.flags.set(`door.${id}.unlocked`, false); d.close(); }, unlock() { G.flags.set(`door.${id}.unlocked`, true); },
    };
    reg.doors.set(id, d);
    G.physics?.addDynamicBox('door:' + id, box, { enabled: true, surface: d.surface });
    if (!d.auto) addInteract({ id: 'door:' + id, pos: centre, radius: type === 'swing' ? 2.4 : 3.2, size: Math.max(0.6, w / 2), los: false, prompt: () => d.promptOpen && !d.isOpen ? d.promptOpen : d.isOpen ? 'Close' : type === 'gate' ? 'Open gate' : type === 'rollup' ? 'Raise shutter' : 'Open', locked: () => (d.isOpen ? '' : d.blocked()), onUse: () => d.toggle() });
    else addInteract({ id: 'door:' + id, pos: centre, radius: 2.4, los: false, prompt: '', enabled: false, locked: () => d.blocked(), auto: d });
    return d;
  };
  /** Per-frame door animation. playerPos may be null. */
  core.updateDoors = (dt, playerPos) => {
    for (const d of reg.doors.values()) {
      if (d.auto && playerPos) { const near = playerPos.distanceToSquared(d.pos) < (d.isOpen ? 12.5 : 7); if (near && !d.isOpen && !d.blocked()) G.flags.set(`door.${d.id}.open`, true); else if (!near && d.isOpen) G.flags.set(`door.${d.id}.open`, false); }
      let want = d.isOpen ? 1 : 0;
      if (want === 0 && d.t > 0 && playerPos && playerPos.x > d.box.min.x - 0.45 && playerPos.x < d.box.max.x + 0.45 && playerPos.z > d.box.min.z - 0.45 && playerPos.z < d.box.max.z + 0.45 && playerPos.y > d.box.min.y - 1 && playerPos.y < d.box.max.y) want = 1;   // never shut on the player
      if (want === 1 && d.t === 0 && playerPos && d.type === 'swing') d.dir = playerPos.clone().sub(d.pos).dot(d.normal) > 0 ? -1 : 1;
      if (d.t === want) continue;
      const before = d.t; d.t = want > d.t ? Math.min(1, d.t + dt * d.speed) : Math.max(0, d.t - dt * d.speed);
      const e = d.t * d.t * (3 - 2 * d.t);
      if (d.type === 'swing') d.group.rotation.y = d.yaw + d.dir * e * 1.75;
      else if (d.type === 'rollup') d.group.position.set(d.base.x, d.base.y + e * (d.h - 0.2), d.base.z);
      else d.group.position.set(d.base.x + d.axisX.x * e * (d.w - 0.04), d.base.y, d.base.z + d.axisX.z * e * (d.w - 0.04));
      G.physics?.setDynamicEnabled('door:' + d.id, d.t < (d.type === 'swing' ? 0.45 : 0.8));
      if (before === 0 && d.t > 0) G.bus.emit('door:opened', { id: d.id, pos: d.pos });
      if (before > 0 && d.t === 0) G.bus.emit('door:closed', { id: d.id, pos: d.pos });
    }
  };
  /** Snap doors, LEDs and other flag-driven visuals to the flag table (after a load, or once at start). */
  core.syncFlags = (snap = true) => {
    for (const d of reg.doors.values()) {
      if (snap) { d.t = d.isOpen ? 1 : 0; const e = d.t; if (d.type === 'swing') d.group.rotation.y = d.yaw + d.dir * e * 1.75; else if (d.type === 'rollup') d.group.position.set(d.base.x, d.base.y + e * (d.h - 0.2), d.base.z); else d.group.position.set(d.base.x + d.axisX.x * e * (d.w - 0.04), d.base.y, d.base.z + d.axisX.z * e * (d.w - 0.04)); G.physics?.setDynamicEnabled('door:' + d.id, d.t < 0.5); }
      if (d.led >= 0) core.setIndicator(d.led, d.locked ? COL.red : !d.powered ? COL.off : COL.green, 1.6);
    }
    for (const t of reg.terminals.values()) core.setIndicator(t.screen, t.solved ? COL.green : COL.amber, t.solved ? 1.3 : 1.8);
    for (const c of reg.caches.values()) { const open = c.opened; core.setIndicator(c.led, open ? COL.green : COL.amber, 1.6); if (snap) { c.t = open ? 1 : 0; c.lid.rotation.x = -c.t * 1.25; } }
    for (const l of reg.logs.values()) core.setIndicator(l.screen, COL.cyan, l.found ? 0.5 : 1.8);
    for (const b of reg.breakables) setBroken(b, !!G.flags.get('broken.' + b.id), false);
  };

  // ---- terminals, caches, logs, shops ------------------------------------------------------------------
  /** Dark ink over a terminal's lit panel, so it reads as an interface in amber as well as in green. c = centre, rt / up = unit axes. */
  function screenArt(label, c, rt, up, w, h) {
    const pw = 224, ph = Math.round((pw * h) / w), rect = core.own.signRect(pw, ph, (x, X, Y, W, H) => {
      const u = W / 100, ink = 'rgba(5, 9, 12, 0.94)', r = core.rng('scr' + label), row = H - 40 * u > 22 * u ? 5 : 3;
      x.clearRect(X, Y, W, H); x.fillStyle = ink; x.textBaseline = 'middle';
      x.fillRect(X + 4 * u, Y + 4 * u, W - 8 * u, 10 * u);
      x.globalCompositeOperation = 'destination-out'; x.font = `700 ${6.4 * u}px "Arial Narrow", Arial, sans-serif`; x.textAlign = 'left'; x.fillText('HELIX  LOCAL CONTROL', X + 7 * u, Y + 9.4 * u); x.globalCompositeOperation = 'source-over';
      let fs = 11 * u; x.font = `700 ${fs}px "Arial Narrow", Arial, sans-serif`; const tw = x.measureText(label).width; if (tw > W - 10 * u) { fs *= (W - 10 * u) / tw; x.font = `700 ${fs}px "Arial Narrow", Arial, sans-serif`; }
      x.fillText(label, X + 5 * u, Y + 22 * u);
      for (let i = 0; i < row; i++) {                       // readings: a caption, a track and its level
        const y = Y + (31 + i * 6.2) * u, k = 0.25 + r() * 0.6;
        x.fillRect(X + 5 * u, y, (7 + r() * 9) * u, 2.4 * u); x.strokeStyle = ink; x.lineWidth = 0.6 * u; x.strokeRect(X + 24 * u, y - 0.4 * u, 42 * u, 3.2 * u); x.fillRect(X + 24 * u, y - 0.4 * u, 42 * u * k, 3.2 * u);
      }
      const gx = X + 71 * u, gy = Y + 30 * u, gh = row * 6.2 * u - 2 * u;       // a small load chart
      for (let i = 0; i < 8; i++) { const b = gh * (0.25 + 0.7 * r()); x.fillRect(gx + i * 3 * u, gy + gh - b, 2 * u, b); }
      x.fillRect(X + 4 * u, Y + H - 6 * u, W - 8 * u, 0.7 * u);
    }, `screen|${label}|${ph}`), at = (i, j) => [c[0] + rt[0] * w * i + up[0] * h * j, c[1] + rt[1] * w * i + up[1] * h * j, c[2] + rt[2] * w * i + up[2] * h * j];
    core.flags({ shadow: false }, () => core.quad(core.own.signMat(rect.page, null), at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5), { uv: rect.uv }));
  }
  /**
   * Puzzle terminal. pos = floor point (pedestal) or the screen centre on the wall (mount:'wall').
   * puzzle: { type, ...params } is passed to G.puzzles.open with this id; solved state is flag terminal.<id>.
   */
  kit.terminal = (o = {}) => {
    const id = o.id || 'term' + reg.terminals.size, body = M({ name: 'metal_painted', color: '#3c444c', roughness: 0.5 }), wall = o.mount === 'wall';
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    let screen, at;
    if (wall) {
      core.box(body, 0, 0, 0.06, 0.7, 0.55, 0.12, 0, F.ALL); core.box(M(DARK), 0, -0.36, 0.03, 0.5, 0.1, 0.16, 0, F.ALL);
      screen = core.indicator([0, 0.02, -0.006], [0.56, 0.38, 0.012], 0, COL.amber, 1.8); at = core.V3([0, 0, -0.1]); core.colBox(0, 0, 0.06, 0.7, 0.55, 0.14, 0, 'metal');
    } else {
      core.box(body, 0, 0.5, 0.05, 0.5, 1.0, 0.34, 0, F.NOBOTTOM); core.box(M('hazard_stripes'), 0, 0.06, -0.125, 0.5, 0.12, 0.008, 0, F.NZ, 0.4);
      kit._strut(body, [0, 1.02, -0.12], [0, 1.22, 0.18], 0.62, 0.07); core.colBox(0, 0.6, 0.04, 0.62, 1.2, 0.4, 0, 'metal');
      const m = core.matrix().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, 1.165, 0.025), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.588, 0, 0)), new THREE.Vector3(0.52, 0.012, 0.27)));
      reg.indicators.push({ m, hex: COL.amber, k: 1.8 }); screen = reg.indicators.length - 1; at = core.V3([0, 1.15, 0]);
      for (let i = 0; i < 3; i++) core.box(M(DARK), -0.16 + i * 0.16, 0.75, -0.123, 0.1, 0.02, 0.006, 0, F.NZ);
    }
    const art = String(o.label || 'TERMINAL').toUpperCase();
    if (wall) screenArt(art, [0, 0.02, -0.0145], [-1, 0, 0], [0, 1, 0], 0.54, 0.36); else screenArt(art, [0, 1.1725, 0.0205], [-1, 0, 0], [0, 0.5547, 0.832], 0.5, 0.25);
    if (o.label) kit.sign({ text: o.label, pos: wall ? [0, 0.42, -0.002] : [0, 0.45, -0.125], facing: 0, style: 'plate', height: 0.1, width: 0.44 });
    kit.light?.({ kind: 'screen', pos: wall ? [0, 0, -0.3] : [0, 1.3, -0.25], always: true, fixture: false, color: COL.amber });
    core.pop();
    const t = { id, pos: at, puzzle: o.puzzle || { type: 'keypad' }, label: o.label || null, screen, zone: o.zone || null, get solved() { return !!G.flags.get('terminal.' + id); } };
    reg.terminals.set(id, t);
    addInteract({ id: 'terminal:' + id, pos: at, radius: 2.2, prompt: () => (t.solved ? 'Terminal restored' : o.prompt || 'Use terminal'), locked: () => (t.zone && !G.flags.get('power.' + t.zone) ? 'No power' : ''),
      onUse: () => { if (t.solved && !o.repeat) return false; if (G.puzzles?.open) G.puzzles.open({ id, title: o.label, ...t.puzzle }, { onSolved: () => G.flags.set('terminal.' + id, true) }); else { G.bus.emit('ui:toast', { text: 'Terminal offline', kind: 'warn' }); return false; } } });
    return t;
  };

  /**
   * Supply cache: a locked field locker. lock: null (opens freely), 'math' (LINK wrist problem) or a puzzle spec
   * { type, ... }. loot: [{ kind, amount }] handed to G.pickups. Opened state is flag cache.<id>.
   */
  kit.cache = (o = {}) => {
    const id = o.id || 'cache' + reg.caches.size, body = M({ name: 'metal_painted', color: '#c9c4b4', roughness: 0.55 }), lidG = core.capture(() => { core.box(M({ name: 'metal_painted', color: '#d6d1c2', roughness: 0.5 }), 0, 0.04, -0.26, 0.98, 0.08, 0.54, 0, F.ALL); core.box(M('hazard_stripes'), 0, 0.082, -0.26, 0.98, 0.004, 0.16, 0, F.PY, 0.4); core.box(M('chrome'), 0, 0.02, -0.545, 0.2, 0.05, 0.03, 0, F.ALL); });
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    core.box(body, 0, 0.26, 0, 0.96, 0.52, 0.5, 0, F.NOBOTTOM); for (const x of [-0.45, 0.45]) core.box(M(DARK), x, 0.26, 0, 0.07, 0.54, 0.52, 0, F.NOBOTTOM);
    kit.sign({ text: 'CALDER GRID\nRESPONSE', pos: [0, 0.3, -0.252], facing: 0, style: 'stencil', height: 0.2, width: 0.6, color: '#2a2f35' });
    const led = core.indicator([0.36, 0.42, -0.255], [0.06, 0.035, 0.012], 0, COL.amber, 1.6), at = core.V3([0, 0.55, 0]), hinge = core.V3([0, 0.52, 0.25]), yaw = core.yaw(0) * DEG;
    core.colBox(0, 0.3, 0, 0.98, 0.6, 0.54, 0, 'metal'); core.pop();
    lidG.position.copy(hinge); lidG.rotation.order = 'YXZ'; lidG.rotation.y = yaw; core.dynamic.add(lidG);
    const c = { id, pos: at, lock: o.lock === undefined ? 'math' : o.lock || null, loot: o.loot || [{ kind: 'cell', amount: 20 }], led, lid: lidG, t: 0, get opened() { return !!G.flags.get('cache.' + id); } };
    const open = () => { if (c.opened) return; G.flags.set('cache.' + id, true); G.bus.emit('cache:opened', { id, pos: at }); c.loot.forEach((l, i) => G.pickups?.spawn({ kind: l.kind, amount: l.amount, weapon: l.weapon, item: l.item, pos: [at.x, at.y + 0.3, at.z], pop: true, tag: 'drop' })); };
    reg.caches.set(id, c);
    addInteract({ id: 'cache:' + id, pos: at, radius: 2.2, hold: 0.35, prompt: () => (c.opened ? 'Empty' : c.lock ? 'Unlock cache' : 'Open cache'),
      onUse: () => { if (c.opened) return false; if (c.lock === 'math' && G.wrist?.open) G.wrist.open({ type: 'cache', title: o.title || 'Supply cache', onSolved: open }); else if (c.lock && typeof c.lock === 'object' && G.puzzles?.open) G.puzzles.open({ id: 'cache.' + id, ...c.lock }, { onSolved: open }); else open(); } });
    return c;
  };

  /** Data log: a glowing datapad. Reading it sets flag log.<id> and emits log:found { id, title, text }. */
  kit.log = (o = {}) => {
    const id = o.id || 'log' + reg.logs.size;
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? ((o.pos[0] * 37 + o.pos[2] * 91) % 360)) });
    core.box(M({ name: 'plastic', color: '#1b1e22', roughness: 0.5 }), 0, 0.012, 0, 0.26, 0.024, 0.19, 0, F.NOBOTTOM);
    const screen = core.indicator([0, 0.026, 0], [0.22, 0.004, 0.15], 0, COL.cyan, 1.8), at = core.V3([0, 0.1, 0]);
    kit.light?.({ kind: 'screen', pos: [0, 0.25, 0], always: true, fixture: false }); core.pop();
    const l = { id, title: o.title || 'Data log', text: o.text || '', pos: at, screen, get found() { return !!G.flags.get('log.' + id); } };
    reg.logs.set(id, l);
    addInteract({ id: 'log:' + id, pos: at, radius: 2.0, size: 0.35, prompt: 'Read data log', onUse: () => { const first = !l.found; G.flags.set('log.' + id, true); G.bus.emit('log:found', { id, title: l.title, text: l.text, first }); G.missions?.journal?.add?.({ id, kind: 'log', title: l.title, text: l.text }); if (first) G.bus.emit('ui:toast', { text: 'Data log: ' + l.title, kind: 'info' }); } });
    return l;
  };

  /** Shop counter: a till that opens G.shop for a vendor id. */
  kit.shop = (o = {}) => {
    const id = o.id || 'shop';
    core.push({ pos: o.pos, rotY: yawOf(o.facing ?? 0) });
    if (o.counter !== false) { core.box(M('wood_planks'), 0, 0.5, 0, 1.8, 1.0, 0.6, 0, F.NOBOTTOM); core.box(M({ name: 'metal_plate' }), 0, 1.015, 0, 1.9, 0.03, 0.7, 0, F.ALL); core.colBox(0, 0.52, 0, 1.9, 1.04, 0.7, 0, 'wood'); }
    core.box(M(DARK), 0.4, 1.17, 0.05, 0.36, 0.28, 0.3, 0, F.NOBOTTOM); const screen = core.indicator([0.4, 1.2, -0.105], [0.28, 0.18, 0.01], 0, COL.green, 1.4), at = core.V3([0.2, 1.15, -0.2]);
    core.pop();
    const s = { id, pos: at, screen }; reg.shops.push(s);
    addInteract({ id: 'shop:' + id, pos: at, radius: 2.6, prompt: o.prompt || 'Trade', onUse: () => { if (G.shop?.open) G.shop.open(id); else { G.bus.emit('ui:toast', { text: 'The shop is closed', kind: 'warn' }); return false; } } });
    return s;
  };

  // ---- data registrations ------------------------------------------------------------------------------
  /** Named point for missions, spawns and cameras. G.world.anchor(name) -> { pos, yaw (radians), pitch }. */
  kit.anchor = (name, pos, yawDeg = 0, extra = {}) => { const a = { pos: core.V3(pos), yaw: core.yaw(yawDeg) * DEG, pitch: (extra.pitchDeg || 0) * DEG, ...extra }; reg.anchors[name] = a; return a; };
  /** Trigger volume. box = [x0, y0, z0, x1, y1, z1]. The world emits trigger:enter / trigger:exit { id }. */
  kit.trigger = (o = {}) => { const b = o.box, t = { id: o.id, box: aabb([[b[0], b[1], b[2]], [b[3], b[4], b[5]], [b[0], b[1], b[5]], [b[3], b[4], b[2]]]), once: !!o.once, inside: false, fired: false, data: o.data || null }; reg.triggers.push(t); return t; };
  /**
   * Named area. rect = [x0, z0, x1, z1]; opts { ambience, y0, y1, label, power, interior }. The smallest zone that
   * contains the player wins. ambience: street | interior | hall | underground | rooftop | waterfront | industrial.
   */
  kit.zone = (name, rect, o = {}) => {
    const b = aabb([[rect[0], o.y0 ?? -1, rect[1]], [rect[2], o.y1 ?? 60, rect[3]], [rect[0], o.y0 ?? -1, rect[3]], [rect[2], o.y0 ?? -1, rect[1]]]);
    const z = { name, id: name, box: b, rect: [b.min.x, b.min.z, b.max.x, b.max.z], y0: b.min.y, y1: b.max.y, ambience: o.ambience || 'street', label: o.label || null, sector: core.sector,
      area: (b.max.x - b.min.x) * (b.max.z - b.min.z) * (b.max.y - b.min.y > 20 ? 4 : 1), power: o.power || core.zoneDefault(), interior: o.interior ?? (/interior|hall|underground/.test(o.ambience || '') ? 1 : 0) };
    reg.zones.push(z); if (z.label && o.mapLabel !== false) reg.map.labels.push({ text: z.label, x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, kind: o.labelKind || 'area' });
    return z;
  };
  /** Enemy spawn point. G.world.spawns(group) -> [{ group, type, pos, yaw, patrol:[anchor names], ... }]. */
  kit.spawn = (group, type, pos, o = {}) => { const s = { group, type, pos: core.V3(pos), yaw: core.yaw(o.yawDeg || 0) * DEG, patrol: o.patrol || [], ...o }; delete s.yawDeg; reg.spawns.push(s); return s; };
  /** Cover point hint for the AI. */
  kit.cover = (pos) => { const c = core.V3(pos); reg.covers.push(c); return c; };
  /** World pickup (persistent until collected). kind: cell | medkit | credits | core | weapon | item. */
  kit.pickup = (kind, o = {}) => { const p = { kind, amount: o.amount, pos: core.V3(o.pos), id: o.id, weapon: o.weapon, item: o.item }; reg.pickups.push(p); G.pickups?.spawn?.({ kind, amount: o.amount, id: o.id, weapon: o.weapon, item: o.item, def: o.def, label: o.label, pos: [p.pos.x, p.pos.y, p.pos.z] }); return p; };
  /** Stranded civilian marker: data for the life and campaign systems (G.world.civilians). */
  kit.civilian = (o = {}) => { const c = { id: o.id, pos: core.V3(o.pos), yaw: core.yaw(o.yawDeg || 0) * DEG, pose: o.pose || 'stand', name: o.name || null, get rescued() { return !!G.flags.get('civ.' + o.id); } }; reg.civilians.push(c); return c; };

  // ---- breakables ----------------------------------------------------------------------------------------
  const BREAK = { crate: { hp: 2, size: [0.9, 0.9, 0.9], prop: 'crate', surface: 'wood', debris: 'wood_crate' }, barrel: { hp: 3, size: [0.6, 0.9, 0.6], prop: 'barrel', surface: 'metal', debris: 'metal_rust' }, cardboard: { hp: 1, size: [0.6, 0.5, 0.5], prop: 'cardboard_box', surface: 'wood', debris: 'cardboard' }, glass: { hp: 1, size: [1.2, 1.2, 0.04], surface: 'glass', debris: 'glass' } };
  const bMeshes = new Map(), _m4 = new THREE.Matrix4(), _zero = new THREE.Matrix4().makeScale(0, 0, 0);
  /**
   * Breakable object. kind: crate | barrel | cardboard | glass ({ size:[w, h] }). Shots break it (hit:world);
   * loot: [{ kind, amount }] drops through G.pickups. Broken state is flag broken.<id>.
   */
  kit.breakable = (kind, o = {}) => {
    const k = BREAK[kind] || BREAK.crate, sz = kind === 'glass' && o.size ? [o.size[0], o.size[1], 0.04] : k.size, id = o.id || `${kind}@${Math.round(o.pos[0] * 2)},${Math.round(o.pos[1] * 2)},${Math.round(o.pos[2] * 2)}`;
    core.push({ pos: o.pos, rotY: yawOf(o.rotY ?? o.facing ?? 0) });
    const b = { id, kind, k, matrix: core.matrix().multiply(new THREE.Matrix4().makeScale(sz[0] / k.size[0], sz[1] / k.size[1], 1)), pos: core.V3([0, sz[1] / 2, 0]), box: aabb([[-sz[0] / 2, 0, -sz[2] / 2], [sz[0] / 2, sz[1], sz[2] / 2], [-sz[0] / 2, 0, sz[2] / 2], [sz[0] / 2, sz[1], -sz[2] / 2]]), hp: k.hp, loot: o.loot || null, broken: false, index: 0 };
    core.pop(); reg.breakables.push(b);
    G.physics?.addDynamicBox('brk:' + id, b.box, { enabled: true, surface: k.surface, data: { breakable: b } });
    return b;
  };
  function setBroken(b, broken, effects) {
    if (b.broken === broken) return; b.broken = broken; b.hp = broken ? 0 : b.k.hp;
    for (const im of bMeshes.get(b.kind) || []) { im.setMatrixAt(b.index, broken ? _zero : b.matrix); im.instanceMatrix.needsUpdate = true; }
    G.physics?.setDynamicEnabled('brk:' + b.id, !broken);
    if (broken && effects) {
      G.vfx?.debris?.(b.pos, 8, b.k.debris); G.bus.emit('breakable:broken', { id: b.id, kind: b.kind, pos: b.pos }); G.bus.emit('noise', { pos: b.pos, radius: 14, kind: 'impact' });
      for (const l of b.loot || []) G.pickups?.spawn({ kind: l.kind, amount: l.amount, pos: [b.pos.x, b.pos.y, b.pos.z], pop: true, tag: 'drop' });
    }
  }
  /** Damage breakables at a world point (the kit listens to hit:world; explosions can call this too). */
  core.hitBreakables = (point, damage = 1, radius = 0.12) => {
    for (const b of reg.breakables) { if (b.broken) continue; const bx = b.box; if (point.x < bx.min.x - radius || point.x > bx.max.x + radius || point.y < bx.min.y - radius || point.y > bx.max.y + radius || point.z < bx.min.z - radius || point.z > bx.max.z + radius) continue; b.hp -= damage; if (b.hp <= 0) { G.flags.set('broken.' + b.id, true); setBroken(b, true, true); } }
  };
  core.buildBreakables = () => {
    const byKind = new Map(); for (const b of reg.breakables) { if (!byKind.has(b.kind)) byKind.set(b.kind, []); b.index = byKind.get(b.kind).length; byKind.get(b.kind).push(b); }
    for (const [kind, list] of byKind) {
      const k = BREAK[kind], g = core.capture(() => { if (k.prop) kit.prop(k.prop, { pos: [0, 0, 0], standIn: true, collide: false }); else { core.quad(M('glass_dirty'), [-0.6, 0, 0], [0.6, 0, 0], [0.6, 1.2, 0], [-0.6, 1.2, 0], { double: true }); for (const x of [-0.6, 0.6]) core.box(M(DARK), x, 0.6, 0, 0.04, 1.2, 0.05, 0, F.ALL); } });
      const ims = [];
      for (const mesh of g.children) { const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length); list.forEach((b, i) => im.setMatrixAt(i, b.matrix)); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.matrixAutoUpdate = false; im.name = 'kit:breakable:' + kind; core.root.add(im); ims.push(im); }
      bMeshes.set(kind, ims);
    }
  };

  /** Animate cache lids. */
  core.updateCaches = (dt) => { for (const c of reg.caches.values()) { const want = c.opened ? 1 : 0; if (c.t === want) continue; c.t = want > c.t ? Math.min(1, c.t + dt * 2.5) : Math.max(0, c.t - dt * 2.5); c.lid.rotation.x = -c.t * 1.25; } };
}
