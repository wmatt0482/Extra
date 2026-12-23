// Squad coordination: who knows what, who may attack right now, who goes where.
//  - alert(): a machine that identifies the player tells its group (and anyone close enough to hear);
//  - shared last-known position, so a unit that lost sight can use a squadmate's fresher fix;
//  - attack tokens: only a few machines may be winding up or firing at the player at once (per difficulty),
//    which keeps fights readable and stops a squad from deleting a kid's shield in one volley;
//  - trooper roles (push / flank / suppress) re-dealt every few seconds, and cover spots reserved per unit.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** @param {object} A shared AI context */
export function createSquads(A) {
  const G = A.G;
  const groups = new Map();
  const fire = [], leap = [];
  const covers = new Map();
  const group = (name) => { let g = groups.get(name); if (!g) groups.set(name, (g = { name, members: [], lkp: new THREE.Vector3(), lkpT: -100, roleT: -100, size0: 0, flip: false })); return g; };
  const drop = (arr, e) => { const i = arr.indexOf(e); if (i >= 0) arr.splice(i, 1); };
  const byDist = (a, b) => a.tdist - b.tdist;
  const scratch = [];

  function assign(g) {
    g.roleT = A.now; scratch.length = 0;
    for (const m of g.members) if (m.alive && m.type === 'trooper' && m.state === 'combat' && !m.friendly) scratch.push(m);
    scratch.sort(byDist);
    const thin = g.size0 >= 3 && g.members.length * 2 <= g.size0;      // lost half the squad: stop pushing
    if (scratch.length === 1) { g.flip = !g.flip; scratch[0].role = thin ? 'suppress' : g.flip ? 'push' : 'suppress'; return; }
    for (let i = 0; i < scratch.length; i++) scratch[i].role = thin ? 'suppress' : i === 0 ? 'push' : i === 1 ? 'flank' : 'suppress';
  }

  const squads = {
    groups,
    add(e) { const g = group(e.group); g.members.push(e); g.size0++; e.squad = g; e.side = g.size0 % 2 ? 1 : -1; },
    remove(e) { const g = e.squad; if (g) { drop(g.members, e); if (!g.members.length) groups.delete(g.name); } squads.release(e); squads.unreserve(e); },
    /**
     * `e` has identified its target at `pos`: its whole group is ordered to engage, and other machines within
     * `radius` (half that through walls) join in. Orders land after a short, distance-based delay.
     */
    alert(e, pos, radius = 26) {
      const g = e.squad;
      if (g) { g.lkp.copy(pos); g.lkpT = A.now; }
      _a.set(e.pos.x, e.pos.y + e.cfg.eye, e.pos.z);
      for (let i = 0; i < A.list.length; i++) {
        const o = A.list[i];
        if (o === e || !o.alive || o.friendly !== e.friendly) continue;
        const same = o.squad === g, d = o.pos.distanceTo(e.pos);
        if (!same) {
          if (d > radius) continue;
          if (d > radius * 0.5 && !G.physics?.lineOfSight(_a, _b.set(o.pos.x, o.pos.y + o.cfg.eye, o.pos.z))) continue;
        }
        if (o.state === 'combat' || o.state === 'alert') { if (!o.sees) { o.lkp.copy(pos); o.hasLkp = true; } continue; }
        if (o.order === 'alert') continue;
        o.order = 'alert'; o.orderT = A.now + 0.3 + d * 0.02 + A.rnd() * 0.4; o.orderPos.copy(pos);
      }
    },
    /** `e` sees the target: refresh the group's shared fix. */
    report(e) { const g = e.squad; if (g) { g.lkp.copy(e.lkp); g.lkpT = A.now; } },
    /** Use the group's fix when it is fresher than this unit's own. Returns true when it was taken. */
    recall(e) {
      const g = e.squad;
      if (!g || g.lkpT <= e.seenT + 0.4 || g.lkpT < A.now - 5 || g.lkpT <= e.recallT) return false;
      e.lkp.copy(g.lkp); e.hasLkp = true; e.recallT = g.lkpT; e.lostT = Math.min(e.lostT, 1.5);
      return true;
    },
    /** Ask for permission to attack. kind: 'fire' or 'leap'. Aegis and turrets do not need one. */
    request(e, kind = 'fire') {
      const arr = kind === 'leap' ? leap : fire;
      if (arr.indexOf(e) >= 0) return true;
      if (e.friendly) return true;
      const max = Math.max(1, (kind === 'leap' ? A.diff.leapers : A.diff.tokens) - (A.mercy ? 1 : 0));
      if (arr.length >= max) return false;
      arr.push(e); e.tokenT = A.now;
      return true;
    },
    release(e) { drop(fire, e); drop(leap, e); },
    /** Current trooper role for `e`: 'push' | 'flank' | 'suppress'. */
    role(e) { const g = e.squad; if (!g) return 'suppress'; if (A.now - g.roleT > 4 || !e.role) assign(g); return e.role || 'suppress'; },
    coverFree(node, e) { const o = covers.get(node); return !o || o === e || !o.alive; },
    reserve(e, node) { squads.unreserve(e); if (node >= 0) { covers.set(node, e); e.coverNode = node; } },
    unreserve(e) { if (e.coverNode >= 0 && covers.get(e.coverNode) === e) covers.delete(e.coverNode); e.coverNode = -1; },
    /** Safety net: tokens held by units that are gone, stunned or stalled come back. */
    update() {
      for (let k = 0; k < 2; k++) for (let arr = k ? leap : fire, i = arr.length - 1; i >= 0; i--) {
        const e = arr[i];
        if (!e.alive || e.stunT > 0 || e.state !== 'combat' || A.now - e.tokenT > 6) arr.splice(i, 1);
      }
    },
    get firing() { return fire.length; },
    reset() { groups.clear(); fire.length = 0; leap.length = 0; covers.clear(); },
  };
  return squads;
}
