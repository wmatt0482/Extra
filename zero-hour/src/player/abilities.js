// The four charge-core abilities: overcharge, shield, focus and nova. Cores are earned on the LINK wrist
// computer (G.charge) and spent here. Publishes G.abilities.
import * as THREE from 'three';

export const ABILITIES = {
  overcharge: { id: 'overcharge', name: 'Overcharge', action: 'abilityOvercharge', cost: 1, duration: 10, color: 0xffe08a, text: 'Double damage for 10 seconds' },
  shield: { id: 'shield', name: 'Shield', action: 'abilityShield', cost: 1, duration: 0, amount: 60, color: 0x7fd8ff, text: 'Adds 60 shield at once' },
  focus: { id: 'focus', name: 'Focus', action: 'abilityFocus', cost: 2, duration: 6, scale: 0.35, color: 0xc9b8ff, text: 'Slows the world for 6 seconds' },
  nova: { id: 'nova', name: 'Nova', action: 'abilityNova', cost: 2, duration: 0, radius: 9, damage: 80, stun: 3, decrypt: 4, cooldown: 1.2, color: 0x8ff0ff, text: '9 m pulse: damage, stun and shield break' },
};
const ORDER = ['overcharge', 'shield', 'focus', 'nova'];

export default {
  name: 'abilities', always: false,
  /** @param {object} G */
  init(G) {
    const bus = G.bus;
    const remaining = { overcharge: 0, shield: 0, focus: 0, nova: 0 }, cooldown = { overcharge: 0, shield: 0, focus: 0, nova: 0 };
    const out = { active: false, remaining: 0, cost: 0, ready: false, duration: 0 };
    const _pos = new THREE.Vector3(), _a = new THREE.Vector3(), _d = new THREE.Vector3();
    let slowFx = 0, lastToast = -9;

    function deny(id, reason) {
      bus.emit('ability:denied', { id, reason });
      if (reason === 'cores' && G.time.real - lastToast > 2.5) { lastToast = G.time.real; bus.emit('ui:toast', { text: `Not enough charge cores for ${ABILITIES[id].name}. Solve on the LINK (${G.input?.label?.('wrist') || 'Q'}) to earn more.`, kind: 'warn', icon: 'core' }); }
      return false;
    }
    function endFocus() { remaining.focus = 0; G.time.clearScale('focus'); bus.emit('ability:end', { id: 'focus' }); }

    const abilities = G.abilities = {
      defs: ABILITIES, order: ORDER,
      /** True while overcharge doubles weapon damage. */
      get overcharged() { return remaining.overcharge > 0; },
      /** True while focus slows the world. */
      get focusActive() { return remaining.focus > 0; },
      /**
       * Spend cores and trigger an ability. @param {'overcharge'|'shield'|'focus'|'nova'} id
       * @returns {boolean} false when it could not be used (not enough cores, already active, player down)
       */
      use(id) {
        const def = ABILITIES[id], P = G.player;
        if (!def) return false;
        if (P && !P.alive) return deny(id, 'down');
        if (remaining[id] > 0) return deny(id, 'active');
        if (cooldown[id] > 0) return deny(id, 'cooldown');
        if (id === 'shield' && P && P.shield >= P.maxShield + (P.VITALS?.overShield ?? 60) - 1) return deny(id, 'full');
        if (!G.charge.spend(def.cost)) return deny(id, 'cores');
        _pos.copy(P ? P.pos : G.camera.position); if (P) _pos.y += 1;
        if (id === 'overcharge') remaining.overcharge = def.duration;
        else if (id === 'shield') { P?.addShield(def.amount, true); G.gfx?.flash?.(def.color, 0.25, 0.3); }
        else if (id === 'focus') { remaining.focus = def.duration; G.time.setScale('focus', def.scale); }
        else if (id === 'nova') nova(def);
        cooldown[id] = def.cooldown || 0.3;
        bus.emit('ability:used', { id, pos: _pos, duration: def.duration });
        return true;
      },
      /**
       * @param {string} id @returns {{ active:boolean, remaining:number, cost:number, ready:boolean, duration:number }} (object reused)
       */
      state(id) {
        const def = ABILITIES[id]; if (!def) return null;
        out.active = remaining[id] > 0; out.remaining = remaining[id]; out.cost = def.cost; out.duration = def.duration;
        out.ready = !out.active && cooldown[id] <= 0 && G.charge.cores >= def.cost && (G.player ? G.player.alive : true);
        return out;
      },
      /** Checkpoint data. Running abilities are not carried across a checkpoint: cores are (G.charge saves them). */
      snapshot() { return { v: 1 }; },
      restore() { abilities.cancel(); for (const k of ORDER) cooldown[k] = 0; },
      /** End every running ability (respawn, session end). */
      cancel() { if (remaining.focus > 0) endFocus(); if (remaining.overcharge > 0) { remaining.overcharge = 0; bus.emit('ability:end', { id: 'overcharge' }); } },
    };

    function nova(def) {
      const P = G.player, R = def.radius;
      const list = G.enemies?.inRadius?.(_pos, R) || [];
      let arcs = 0;
      for (const e of list) {
        if (e.alive === false) continue;
        _a.copy(e.pos); if (_a.y < _pos.y - 0.6) _a.y += 0.8;
        _d.subVectors(_a, _pos).normalize();
        G.enemies.decrypt?.(e, def.decrypt);
        G.enemies.stun?.(e, def.stun);
        const before = e.hp;
        G.enemies.damage(e, def.damage, { point: _a, dir: _d, weapon: 'nova', crit: false });
        const dealt = typeof before === 'number' && typeof e.hp === 'number' ? Math.max(0, before - e.hp) : def.damage;
        bus.emit('hit:enemy', { enemy: e, point: _a, damage: dealt, crit: false, shielded: false, destroyed: e.alive === false, weapon: 'nova' });
        G.vfx?.textPop?.(_a, String(Math.round(dealt)), 0x9ff3ff);
        if (arcs++ < 8) G.vfx?.arc?.(_pos, _a, def.color, { life: 0.35, width: 0.035, jitter: 0.5 });
      }
      // the pulse also wipes hostile bolts out of the air
      const pool = G.projectiles?.pool;
      if (pool) for (const p of pool) if (p.active && p.owner === 'enemy' && p.pos.distanceToSquared(_pos) < R * R) { G.vfx?.sparks?.(p.pos, _d.set(0, 1, 0), 5, def.color); p.life = 0; }
      G.vfx?.shockwave?.(P ? P.pos : _pos, R, def.color);
      G.gfx?.flash?.(def.color, 0.45, 0.3); G.gfx?.shake?.(0.55);
      bus.emit('noise', { pos: _pos, radius: 45, kind: 'explosion' });
    }

    this.start = (G, opts) => { abilities.cancel(); for (const k of ORDER) { remaining[k] = 0; cooldown[k] = 0; } if (opts?.dev && !opts?.mission) G.charge.set(G.charge.max); };
    this.reset = () => { abilities.cancel(); slowFx = 0; G.gfx?.setSlowmoFx?.(0); };
    bus.on('player:down', () => abilities.cancel());

    this.update = (dt, G) => {
      const input = G.input, P = G.player, time = G.time;
      if (G.state.mode === 'play' && input.context === 'game' && (!P || (P.alive && P.control !== false))) {
        for (const id of ORDER) if (input.pressed(ABILITIES[id].action)) abilities.use(id);
      }
      // timers run on the player's clock: real seconds while playing, slowed with the game while the LINK is open
      const adt = time.scale < 0.3 ? dt : time.unscaledDt;
      for (const id of ORDER) if (cooldown[id] > 0) cooldown[id] -= adt;
      if (remaining.overcharge > 0) { remaining.overcharge -= adt; if (remaining.overcharge <= 0) { remaining.overcharge = 0; bus.emit('ability:end', { id: 'overcharge' }); } }
      if (remaining.focus > 0) { remaining.focus -= adt; if (remaining.focus <= 0) endFocus(); }
      const target = remaining.focus > 0 ? Math.min(1, remaining.focus / 0.5) : 0;
      const next = slowFx + (target - slowFx) * Math.min(1, time.unscaledDt * 8);
      if (Math.abs(next - slowFx) > 0.002 || (next !== 0 && target === 0 && next < 0.01)) { slowFx = target === 0 && next < 0.01 ? 0 : next; G.gfx?.setSlowmoFx?.(slowFx); }
    };
  },
};
