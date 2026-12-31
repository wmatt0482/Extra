// Firing logic for the four energy weapons: semi, auto, pellets and charged shots; spread that blooms and
// recovers, recoil, reloads, switching, aim-down-sights and a light aim assist. Hits are resolved against the
// world (G.physics.raycast) and machines (G.enemies.raycast); the nearest wins. Publishes G.weapons.
import * as THREE from 'three';
import { WEAPONS, WEAPON_ORDER } from './weapondefs.js';
import viewmodel from './viewmodel.js';

const RAD = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => t * t * (3 - 2 * t);
const OVER_COLOR = 0xfff2b0;
/** The close-quarters shove: `hit` is when it lands and `time` when the hands are free again (seconds). */
const SHOVE = { id: 'shove', range: 2.5, damage: 40, stun: 0.9, hit: 0.13, time: 0.5, rest: 0.25, mode: 'semi', color: 0x9fe8ff };
const SHOVE_RAYS = [[0, 0], [0, -0.22], [0, 0.18], [-0.24, 0], [0.24, 0], [-0.2, -0.24], [0.2, -0.24], [0, -0.45], [-0.42, -0.1], [0.42, -0.1]];

export default {
  name: 'weapons', always: false,
  /** @param {object} G */
  init(G) {
    const bus = G.bus;
    const st = {}; for (const id of WEAPON_ORDER) st[id] = { ammo: WEAPONS[id].magSize, reserve: WEAPONS[id].startReserve };
    const owned = [];
    let cur = 'sidearm', pending = null, phase = 'none', switchT = 0, reloadT = -1, cooldown = 0, bloom = 0, sinceShot = 9;
    let heat = 0, charge = 0, charging = false, adsT = 0, adsOn = false, adsLatch = false, fireBuf = 0, burst = 0, sprintBlock = 0, autoReload = -1, enabled = true;
    let shoveT = -1, shoveRest = 0, shoveHit = false;
    const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _muz = new THREE.Vector3(), _end = new THREE.Vector3();
    const _pt = new THREE.Vector3(), _n = new THREE.Vector3(), _o = new THREE.Vector3(), _aim = new THREE.Vector3(), _try = new THREE.Vector3(), _vel = new THREE.Vector3();
    const UPV = new THREE.Vector3(0, 1, 0);
    const pop = { enemy: null, sum: 0, crit: false, t: 0, point: new THREE.Vector3(), shielded: false, streakOn: null, streak: 0, streakT: -10 };
    const info = { id: cur, name: '', kind: '', slot: 1, ammo: 0, magSize: 0, reserve: 0, reloading: false, heat: 0, charge: 0, color: 0xffffff, scoped: false };
    const view = { id: cur, phase: 'none', switchT: 0, next: null, reload: -1, ads: 0, charge: 0, heat: 0, ammo: 0, magSize: 1, overcharged: false, shots: 0, shove: -1 };
    const stats = { shots: 0, hits: 0, crits: 0, destroyed: 0, damage: 0 };
    let lastEncrypted = -9;

    const weapons = G.weapons = {
      defs: WEAPONS, order: WEAPON_ORDER, owned, stats, view,
      /** Current total spread in degrees (half-angle of the cone). The crosshair should open with it. */
      spread: 0,
      /** Look sensitivity multiplier from aim assist (1 = none) and move speed multiplier from aiming/charging. */
      lookScale: 1, moveScale: 1,
      /** Scope amount 0..1 and whether the lance scope fills the view (hide the crosshair, the viewmodel draws the scope). */
      scope: 0, scoped: false,
      /** Enemy under the crosshair, or null. */
      target: null,
      /** The equipped weapon: { id, name, ammo, magSize, reserve, reloading, heat, charge, ... } (object reused). */
      get current() {
        const d = WEAPONS[cur], s = st[cur];
        info.id = cur; info.name = d.name; info.kind = d.kind; info.slot = d.slot; info.ammo = s.ammo; info.magSize = d.magSize; info.reserve = s.reserve;
        info.reloading = reloadT >= 0; info.heat = d.mode === 'charge' ? charge : heat; info.charge = charge; info.color = d.color; info.scoped = !!d.scoped;
        return info;
      },
      /** True while holstering or drawing. */
      get switching() { return phase !== 'none'; },
      /** Add a weapon to the loadout. @param {string} id @param {{ equip?:boolean, ammo?:number }} [o] @returns {boolean} newly added */
      give(id, o = {}) {
        if (!WEAPONS[id]) return false;
        const isNew = !owned.includes(id);
        if (isNew) { owned.push(id); owned.sort((a, b) => WEAPONS[a].slot - WEAPONS[b].slot); st[id].ammo = WEAPONS[id].magSize; st[id].reserve = WEAPONS[id].startReserve; bus.emit('weapon:pickup', { id, name: WEAPONS[id].name }); }
        if (o.ammo) weapons.addAmmo(id, o.ammo);
        if (isNew && o.equip !== false) weapons.equip(id);
        return isNew;
      },
      has: (id) => owned.includes(id),
      /** Switch to an owned weapon (plays the holster and draw). @returns {boolean} */
      equip(id) {
        if (!owned.includes(id)) return false;
        if (id === cur && !pending) return true;
        if (id === cur) { pending = null; phase = 'draw'; switchT = 0; return true; }
        pending = id; cancelReload(); stopCharge(false);
        if (phase !== 'holster') { phase = 'holster'; switchT = phase === 'draw' ? 0 : 0; }
        return true;
      },
      /** Add reserve ammo. @returns {number} amount actually added */
      addAmmo(id, n) {
        const d = WEAPONS[id]; if (!d || !isFinite(d.reserveMax)) return 0;
        const s = st[id], before = s.reserve; s.reserve = Math.min(d.reserveMax, s.reserve + Math.max(0, n));
        const add = s.reserve - before; if (add > 0) bus.emit('weapon:ammo', { id, amount: add, reserve: s.reserve });
        return add;
      },
      /** Ammo state of any weapon: { ammo, reserve }. */
      ammo: (id) => st[id],
      /** { ammo, magSize, reserve } of any weapon, and its spare ammunition alone (Infinity for the sidearm). */
      state: (id) => (WEAPONS[id] ? { ammo: st[id].ammo, magSize: WEAPONS[id].magSize, reserve: st[id].reserve } : null),
      reserveOf: (id) => (st[id] ? st[id].reserve : 0),
      /** Allow or block firing (shops, scripted moments). */
      setEnabled(on) { enabled = !!on; if (!on) stopCharge(false); },
      /** Checkpoint data (plain JSON). */
      snapshot() { const a = {}; for (const id of WEAPON_ORDER) a[id] = [st[id].ammo, isFinite(st[id].reserve) ? st[id].reserve : -1]; return { owned: owned.slice(), current: cur, ammo: a }; },
      restore(o) {
        if (!o) return;
        owned.length = 0; for (const id of o.owned || ['sidearm']) if (WEAPONS[id] && !owned.includes(id)) owned.push(id);
        if (!owned.length) owned.push('sidearm');
        owned.sort((a, b) => WEAPONS[a].slot - WEAPONS[b].slot);
        for (const id of WEAPON_ORDER) { const v = o.ammo?.[id]; if (v) { st[id].ammo = clamp(v[0], 0, WEAPONS[id].magSize); st[id].reserve = v[1] < 0 ? Infinity : v[1]; } }
        cur = owned.includes(o.current) ? o.current : owned[0];
        pending = null; phase = 'draw'; switchT = 0; reloadT = -1; charge = 0; charging = false; cooldown = 0; bloom = 0; heat = 0; autoReload = -1;
        bus.emit('weapon:switch', { id: cur, from: null });
      },
      /** Called by the projectile manager when a player bolt hits a machine. */
      onProjectileHit(e) { registerHit(e.enemy, e.point, e.damage, e.crit, e.shielded, e.destroyed); },
    };

    function cancelReload() { if (reloadT >= 0) { reloadT = -1; bus.emit('weapon:reloadcancel', { id: cur }); } autoReload = -1; }
    function stopCharge(fired) { if (charging) { charging = false; bus.emit('weapon:charge', { id: cur, on: false, fired }); } charge = 0; }
    function tryReload() {
      const d = WEAPONS[cur], s = st[cur];
      if (reloadT >= 0 || phase !== 'none' || s.ammo >= d.magSize || s.reserve <= 0) return false;
      stopCharge(false); reloadT = 0; autoReload = -1;
      bus.emit('weapon:reload', { id: cur, time: d.reload });
      return true;
    }
    function finishReload() {
      const d = WEAPONS[cur], s = st[cur], take = Math.min(d.magSize - s.ammo, s.reserve);
      s.ammo += take; if (isFinite(s.reserve)) s.reserve -= take;
      reloadT = -1;
      bus.emit('weapon:reloaded', { id: cur, ammo: s.ammo, reserve: s.reserve });
    }
    function dry() {
      bus.emit('weapon:empty', { id: cur });
      if (st[cur].reserve > 0) tryReload();
      else if (cur !== 'sidearm' && owned.includes('sidearm')) weapons.equip('sidearm');
    }

    // --- hit bookkeeping: one damage number per target per volley ---------------------------------------
    const popOpts = { scale: 1, key: null };
    function flushPop() {
      if (!pop.enemy) return;
      if (pop.shielded && pop.sum < 0.5) { if (G.time.now - lastEncrypted > 0.9) { lastEncrypted = G.time.now; G.vfx?.textPop?.(pop.point, 'ENCRYPTED', 0x7fd8ff, { scale: 0.8 }); } }
      else {
        // sustained fire on one machine shows a single running total instead of a pile of numbers
        if (pop.streakOn !== pop.enemy || G.time.now - pop.streakT > 0.7) pop.streak = 0;
        pop.streakOn = pop.enemy; pop.streak += pop.sum; pop.streakT = G.time.now; popOpts.scale = pop.crit ? 1.25 : 1; popOpts.key = pop.enemy;
        G.vfx?.textPop?.(pop.point, String(Math.max(1, Math.round(pop.streak))), pop.crit ? 0xffd34d : 0xffffff, popOpts);
      }
      pop.enemy = null; pop.sum = 0; pop.crit = false; pop.shielded = false;
    }
    function registerHit(enemy, point, dealt, crit, shielded, destroyed) {
      stats.hits++; stats.damage += dealt; if (crit) stats.crits++; if (destroyed) stats.destroyed++;
      if (pop.enemy && pop.enemy !== enemy) flushPop();
      if (!pop.enemy) { pop.enemy = enemy; pop.t = 0.05; }
      pop.sum += dealt; pop.crit = pop.crit || crit; pop.shielded = shielded; pop.point.copy(point);
    }

    /** Random direction inside a cone of `deg` half-angle around `axis` (uses _right/_up). */
    function cone(axis, deg, out) {
      if (deg <= 0) return out.copy(axis);
      const r = Math.tan(deg * RAD) * Math.sqrt(Math.random()), a = Math.random() * Math.PI * 2;
      return out.copy(axis).addScaledVector(_right, Math.cos(a) * r).addScaledVector(_up, Math.sin(a) * r).normalize();
    }

    /** The shove lands: the first machine within arm's reach of the centre of the view takes it. */
    function shoveLands(P) {
      const o = P.eye;
      _right.crossVectors(P.forward, UPV).normalize(); _up.crossVectors(_right, P.forward).normalize();
      for (const [x, y] of SHOVE_RAYS) {
        _aim.copy(P.forward).addScaledVector(_right, x).addScaledVector(_up, y).normalize();
        const e = G.enemies?.raycast?.(o, _aim, SHOVE.range); if (!e?.enemy || e.enemy.friendly) continue;
        const w = G.physics?.raycast?.(o, _aim, e.distance); if (w) continue;
        const en = e.enemy;
        if (trace(o, _aim, SHOVE, SHOVE.damage / (e.mult || 1), SHOVE.color, null, 0) === 2) {
          if (en.alive !== false && !en.shielded && en.type !== 'aegis' && !en.external) G.enemies.stun(en, SHOVE.stun);
          G.gfx?.shake?.(0.22); return true;
        }
      }
      const w = G.physics?.raycast?.(o, P.forward, 1.5);
      if (w) { bus.emit('hit:world', { point: w.point, normal: w.normal, surface: w.surface, source: 'player', weapon: SHOVE.id }); G.gfx?.shake?.(0.1); }
      return false;
    }

    /**
     * One hitscan ray. Returns 0 (nothing), 1 (world) or 2 (machine); _end is where it stopped.
     */
    function trace(origin, dir, def, dmg, color, skip, travelled) {
      const range = def.range - travelled;
      let wd = Infinity, wSurface = 'concrete', wDyn = false;
      const w = G.physics?.raycast?.(origin, dir, range);
      if (w) { wd = w.distance; _pt.copy(w.point); _n.copy(w.normal); wSurface = w.surface; wDyn = !!w.dynamic; }
      const reach = Math.min(range, wd);
      let e = G.enemies?.raycast?.(origin, dir, reach), off = 0;
      // a piercing shot starts inside the machine it just went through: step past it
      for (let i = 0; e && e.enemy === skip && i < 4; i++) {
        off += e.distance + 0.4;
        e = off < reach ? G.enemies.raycast(_try.copy(origin).addScaledVector(dir, off), dir, reach - off) : null;
        if (e) e.distance += off;
      }
      if (e && e.enemy && e.distance <= wd && e.enemy !== skip) {
        const en = e.enemy, m = e.mult || 1, crit = m > 1.01, dist = travelled + e.distance;
        let fall = 1; if (def.falloff) fall = 1 - (1 - def.falloff[2]) * clamp((dist - def.falloff[0]) / (def.falloff[1] - def.falloff[0]), 0, 1);
        const amount = dmg * m * fall, before = en.hp;
        _end.copy(e.point);
        G.enemies.damage(en, amount, { point: _end, dir, weapon: def.id, crit });
        const dealt = typeof before === 'number' && typeof en.hp === 'number' ? Math.max(0, before - en.hp) : amount;
        const shielded = !!en.shielded && dealt <= 0.01, destroyed = en.alive === false;
        bus.emit('hit:enemy', { enemy: en, point: _end, damage: dealt, crit, shielded, destroyed, weapon: def.id });
        _n.copy(dir).negate();
        G.vfx?.impact?.(_end, _n, shielded ? 'shield' : 'robot', { color, scale: crit ? 1.35 : 1, decal: false });
        registerHit(en, _end, dealt, crit, shielded, destroyed);
        trace.enemy = en;
        return 2;
      }
      if (w) {
        _end.copy(_pt);
        bus.emit('hit:world', { point: _end, normal: _n, surface: wSurface, source: 'player', weapon: def.id });
        G.vfx?.impact?.(_end, _n, wSurface, { color, scale: def.mode === 'charge' ? 1.8 : 1, decal: !wDyn });
        return 1;
      }
      _end.copy(origin).addScaledVector(dir, range);
      return 0;
    }

    /** "Fire by itself" (settings.autoFire): true while a machine that can be hurt is under the crosshair or close to it, checked ten times a second. */
    let autoT = 0, autoOn = false, autoFor = 0;
    function autoAim(dt, def) {
      autoT -= dt; if (autoOn) autoFor += dt; else autoFor = 0;
      if (autoT > 0) return autoOn && autoFor > 0.12;
      autoT = 0.1; autoOn = false;
      const P = G.player, o = P.eye; if (!G.enemies?.raycast) return false;
      _aim.copy(P.forward); _right.crossVectors(_aim, UPV).normalize(); _up.crossVectors(_right, _aim);
      let e = G.enemies.raycast(o, _aim, Math.min(def.range, 60));
      if (!e?.enemy && magnet(o, _aim, def, _dir)) e = G.enemies.raycast(o, _dir, Math.min(def.range, 60));
      const en = e?.enemy; if (!en || en.friendly || en.shielded || en.alive === false) return false;
      _dir.copy(e.point).sub(o); const d = _dir.length(); _dir.divideScalar(d || 1);
      autoOn = !G.physics?.raycast?.(o, _dir, d - 0.05);
      return autoOn && autoFor > 0.12;
    }
    /** Aim assist strength: the player's setting, or more when extra help is on. */
    const aimHelp = () => { const own = G.settings.get('aimAssist') ?? 0; return G.assist ? G.assist.aim(own) : own; };
    /** Bullet magnetism: if the aim line passes close to a machine, bend the shot onto it. */
    function magnet(origin, aim, def, out) {
      const assist = aimHelp();
      if (!(assist > 0) || !G.enemies?.raycast || def.pellets) return false;
      const theta = Math.min(5, 1.9 * (assist / 0.35)) * (adsT > 0.5 ? (def.scoped ? 0.45 : 0.7) : 1) * RAD;
      let best = Infinity, found = false;
      for (let ring = 1; ring <= 3; ring++) {
        const r = Math.tan((theta * ring) / 3), n = 4 + ring * 2;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + ring;
          _try.copy(aim).addScaledVector(_right, Math.cos(a) * r).addScaledVector(_up, Math.sin(a) * r).normalize();
          const e = G.enemies.raycast(origin, _try, def.range);
          if (e && e.enemy && e.distance < best) { best = e.distance; out.copy(e.point).sub(origin).normalize(); found = true; }
        }
        if (found) return true;
      }
      return false;
    }

    function shoot(def, power) {
      const P = G.player, s = st[cur], over = !!G.abilities?.overcharged;
      const color = over ? OVER_COLOR : def.color, mult = over ? 2 : 1;
      s.ammo--; sinceShot = 0; stats.shots++; view.shots++;
      _aim.copy(P.forward);
      _right.crossVectors(_aim, UPV).normalize(); _up.crossVectors(_right, _aim);
      if (!G.viewmodel?.muzzleWorld?.(_muz)) _muz.copy(P.eye).addScaledVector(_aim, 0.7).addScaledVector(_right, 0.13 * (1 - P.ads)).addScaledVector(_up, -0.11 * (1 - P.ads));
      const spread = weapons.spread;
      bus.emit('weapon:fire', { id: cur, pos: _muz, dir: _aim, overcharged: over, power });

      if (def.pellets) {
        const ps = def.pelletSpreadAds + (def.pelletSpread - def.pelletSpreadAds) * (1 - P.ads) + spread * 0.4;
        for (let i = 0; i < def.pellets; i++) {
          cone(_aim, i === 0 ? ps * 0.25 : ps, _dir);
          _o.copy(P.eye).addScaledVector(_dir, 0.2); _vel.copy(_dir).multiplyScalar(def.projectile.speed * (0.94 + Math.random() * 0.12));
          G.projectiles?.spawn({ pos: _o, vel: _vel, owner: 'player', damage: def.damage, mult, radius: def.projectile.radius, color, life: def.projectile.life, weapon: cur, visFrom: _muz, trail: 1.3 });
        }
      } else if (def.mode === 'charge') {
        const k = clamp((power - def.minCharge) / (1 - def.minCharge), 0, 1), dmg = (def.minDamage + (def.damage - def.minDamage) * k) * mult;
        cone(_aim, spread, _dir);
        _o.copy(P.eye);
        let res = trace(_o, _dir, def, dmg, color, null, 0);
        if (res !== 2 && magnet(_o, _aim, def, _dir)) res = trace(_o, _dir, def, dmg, color, null, 0);
        // punch through machines: keep going from just behind each one
        let left = def.pierce - 1, travelled = _end.distanceTo(P.eye), falloff = 0.75;
        while (res === 2 && left-- > 0 && travelled < def.range - 1) {
          const hitEnemy = trace.enemy; _o.copy(_end).addScaledVector(_dir, 0.45); travelled += 0.45;
          res = trace(_o, _dir, def, dmg * falloff, color, hitEnemy, travelled); travelled = _end.distanceTo(P.eye); falloff *= 0.75;
          if (res === 2 && trace.enemy === hitEnemy) break;
        }
        G.vfx?.tracer?.(_muz, _end, color, { kind: 'rail', width: def.tracerWidth * (0.6 + 0.4 * k) });
        G.vfx?.arc?.(_muz, _try.copy(_end).lerp(_muz, 0.6), color, { life: 0.16, jitter: 0.12 });
      } else {
        cone(_aim, spread, _dir);
        _o.copy(P.eye);
        let res = trace(_o, _dir, def, def.damage * mult, color, null, 0);
        if (res !== 2 && magnet(_o, _aim, def, _dir)) res = trace(_o, _dir, def, def.damage * mult, color, null, 0);
        G.vfx?.tracer?.(_muz, _end, color, { kind: 'bolt', width: def.tracerWidth * (over ? 1.5 : 1), length: cur === 'sidearm' ? 5 : 7 });
        if (over && res) G.vfx?.arc?.(_end, _o.copy(_end).addScaledVector(_up, 0.5).addScaledVector(_right, Math.random() - 0.5), color, { life: 0.12, jitter: 0.1 });
      }

      // feedback
      const r = def.recoil, adsK = 1 - (1 - r.ads) * P.ads, crouchK = P.crouched ? 0.8 : 1, pw = def.mode === 'charge' ? 0.5 + 0.5 * power : 1;
      let side = (Math.random() * 2 - 1) * r.side;
      if (r.pattern) side = r.pattern[burst % r.pattern.length] * 1.6 + side * 0.35;
      P.addRecoil?.(r.up * RAD * adsK * crouchK * pw * (0.9 + Math.random() * 0.2), side * RAD * adsK * crouchK);
      burst++; bloom = Math.min(def.spread.max, bloom + def.spread.perShot);
      if (def.heatPerShot) heat = Math.min(1, heat + def.heatPerShot);
      G.gfx?.shake?.(def.shake * (over ? 1.3 : 1) * pw);
      G.gfx?.muzzleFlash?.(color, def.flash * pw * (over ? 1.25 : 1));
      bus.emit('noise', { pos: P.pos, radius: def.noise, kind: 'shot' });
      sprintBlock = 0.3;
      if (s.ammo <= 0 && s.reserve > 0) autoReload = 0.28;
    }

    function reset(dev) {
      owned.length = 0; owned.push('sidearm');
      if (dev) for (const id of WEAPON_ORDER) if (!owned.includes(id)) owned.push(id);
      for (const id of WEAPON_ORDER) { st[id].ammo = WEAPONS[id].magSize; st[id].reserve = WEAPONS[id].startReserve; }
      cur = 'sidearm'; pending = null; phase = 'draw'; switchT = 0; reloadT = -1; cooldown = 0; bloom = 0; heat = 0; charge = 0; charging = false; adsT = 0; adsOn = false; adsLatch = false; autoReload = -1; enabled = true; burst = 0;
      for (const k of Object.keys(stats)) stats[k] = 0;
    }
    reset(false);

    this.start = (G, opts) => { reset(!!opts?.dev && !opts?.mission); bus.emit('weapon:switch', { id: cur, from: null }); };
    this.reset = () => { reset(false); pop.enemy = pop.streakOn = popOpts.key = null; pop.sum = pop.streak = 0; if (G.player) { G.player.ads = 0; G.player.adsZoom = 1; } };

    this.update = (dt, G) => {
      const P = G.player; if (!P) return;
      const pdt = P.dt || dt, input = G.input, set = G.settings;
      const live = enabled && P.alive && P.control !== false && G.state.mode === 'play' && input.context === 'game';
      cooldown -= pdt; sinceShot += pdt; sprintBlock -= pdt; if (fireBuf > 0) fireBuf -= pdt;
      if (pop.enemy) { pop.t -= pdt; if (pop.t <= 0) flushPop(); }

      // switching
      if (live) {
        for (let i = 0; i < WEAPON_ORDER.length; i++) if (input.pressed('weapon' + (i + 1))) weapons.equip(WEAPON_ORDER[i]);
        const step = (input.pressed('weaponNext') ? 1 : 0) - (input.pressed('weaponPrev') ? 1 : 0);
        if (step && owned.length > 1) { const from = pending || cur, i = owned.indexOf(from); weapons.equip(owned[(i + step + owned.length) % owned.length]); }
      }
      if (phase === 'holster') {
        switchT += pdt;
        if (switchT >= WEAPONS[cur].holster) { const from = cur; cur = pending || cur; pending = null; phase = 'draw'; switchT = 0; bloom = 0; burst = 0; heat = 0; cooldown = Math.min(cooldown, 0); bus.emit('weapon:switch', { id: cur, from }); }
      } else if (phase === 'draw') { switchT += pdt; if (switchT >= WEAPONS[cur].draw) { phase = 'none'; switchT = 0; } }
      const def = WEAPONS[cur], s = st[cur];
      const busy = phase !== 'none', blocked = P.mantling || P.climbing;

      // reload
      if (reloadT >= 0) { reloadT += pdt; if (reloadT >= def.reload) finishReload(); }
      if (autoReload >= 0 && reloadT < 0) { autoReload -= pdt; if (autoReload < 0) { autoReload = -1; if (s.ammo <= 0 && !busy) tryReload(); } }
      if (live && input.pressed('reload') && shoveT < 0) tryReload();

      // shove: works with an empty weapon and breaks off a reload
      if (shoveRest > 0) shoveRest -= pdt;
      if (live && input.pressed('melee') && shoveT < 0 && shoveRest <= 0 && !busy && !blocked) {
        cancelReload(); stopCharge(false); fireBuf = 0; shoveT = 0; shoveHit = false;
        bus.emit('weapon:shove', { id: cur });
      }
      if (shoveT >= 0) {
        shoveT += pdt;
        if (!shoveHit && shoveT >= SHOVE.hit) { shoveHit = true; if (P.alive) shoveLands(P); }
        if (shoveT >= SHOVE.time) { shoveT = -1; shoveRest = SHOVE.rest; }
      }

      // aim down sights
      if (set.get('toggleAds')) { if (live && input.pressed('ads')) adsLatch = !adsLatch; if (!live || busy || reloadT >= 0) adsLatch = false; }
      else adsLatch = false;
      const wantAds = live && (set.get('toggleAds') ? adsLatch : input.down('ads')) && !busy && reloadT < 0 && shoveT < 0 && !blocked;
      if (wantAds !== adsOn) { adsOn = wantAds; bus.emit('weapon:ads', { id: cur, on: adsOn, scoped: !!def.scoped }); }
      adsT = clamp(adsT + (wantAds ? pdt : -pdt * 1.25) / def.adsTime, 0, 1);
      P.ads = smooth(adsT); P.adsZoom = def.adsZoom;
      weapons.scope = def.scoped ? clamp((adsT - 0.55) / 0.35, 0, 1) : 0; weapons.scoped = weapons.scope > 0.5;

      // spread
      if (sinceShot > 0.09) bloom = Math.max(0, bloom - def.spread.recover * pdt);
      if (sinceShot > 0.35) burst = 0;
      if (heat > 0 && sinceShot > 0.22) heat = Math.max(0, heat - (def.cool || 0.5) * pdt);
      const sp = def.spread, moveK = clamp(P.speed / 4.6, 0, 1.6);
      weapons.spread = (sp.ads + (sp.hip - sp.ads) * (1 - P.ads)) * (P.crouched ? sp.crouch : 1) + sp.move * moveK * (1 - 0.6 * P.ads) + (P.grounded || P.climbing ? 0 : sp.air) + bloom * (1 - 0.35 * P.ads) + heat * 0.5;

      // fire
      const self = live && set.get('autoFire') && autoAim(pdt, def);
      const fireDown = live && (input.down('fire') || (self && !(def.mode === 'charge' && charge >= 1))), firePressed = live && (input.pressed('fire') || (self && cooldown <= 0 && def.mode === 'semi'));
      const canFire = live && !busy && reloadT < 0 && shoveT < 0 && !blocked;
      if (def.mode === 'charge') {
        if (canFire && s.ammo > 0 && cooldown <= 0) {
          if (fireDown) { if (!charging) { charging = true; charge = 0; bus.emit('weapon:charge', { id: cur, on: true }); } charge = Math.min(1, charge + pdt / def.chargeTime); }
          else if (charging) { const pw = charge; if (pw >= def.minCharge) { cooldown = def.interval; shoot(def, pw); stopCharge(true); } else stopCharge(false); }
        } else { if (charging) stopCharge(false); if (firePressed && canFire && s.ammo <= 0) dry(); }
      } else if (def.mode === 'semi') {
        if (firePressed) fireBuf = 0.14;
        if (fireBuf > 0 && canFire && cooldown <= 0) { fireBuf = 0; if (s.ammo > 0) { cooldown = def.interval; shoot(def, 1); } else dry(); }
      } else {
        if (cooldown < 0 && !(fireDown && canFire)) cooldown = 0;
        if (fireDown && canFire) {
          if (s.ammo <= 0) { if (firePressed) dry(); }
          else { let n = 0; while (cooldown <= 0 && s.ammo > 0 && n++ < 3) { cooldown += def.interval; shoot(def, 1); } }
        }
      }

      // aim assist friction and the target under the crosshair
      let tgt = null;
      if (G.enemies?.raycast && P.alive) {
        const e = G.enemies.raycast(P.eye, P.forward, 80);
        if (e && e.enemy) { const d = e.distance, en = e.enemy; const w = G.physics?.raycast?.(P.eye, P.forward, d); if (!w) tgt = en; }
      }
      weapons.target = tgt;
      const assist = aimHelp();
      weapons.lookScale = tgt ? 1 - Math.min(0.4, 0.3 * (assist / 0.35)) * (0.55 + 0.45 * P.ads) : 1;
      weapons.moveScale = (1 + (def.adsMove - 1) * P.ads) * (charging ? 0.86 : 1) * (sprintBlock > 0 || fireDown ? 0.89 : 1);

      view.id = cur; view.phase = phase; view.switchT = phase === 'holster' ? switchT / WEAPONS[cur].holster : phase === 'draw' ? switchT / def.draw : 0; view.next = pending;
      view.reload = reloadT >= 0 ? reloadT / def.reload : -1; view.ads = P.ads; view.charge = charge; view.heat = heat; view.ammo = s.ammo; view.magSize = def.magSize; view.overcharged = !!G.abilities?.overcharged; view.shove = shoveT >= 0 ? shoveT / SHOVE.time : -1;
    };

    if (!G.viewmodel) { viewmodel.init(G); G.loop.add(viewmodel); }
  },
};
