// LIFE overheard talk: when the player comes within earshot of residents, they get two to four lines of a conversation
// as subtitles, chosen by the state of the story. It goes through G.radio at the lowest priority, one line at a time, so
// any mission line takes over at once and the rest is dropped. The street speakers make an announcement now and then
// in free roam: WARDEN until morning, a human voice after.
import { mulberry32 } from '../core/util.js';
import { EXCHANGES, ANNOUNCEMENTS, MORNING, NAMES } from './lines.js';

const EAR = 10.5, LEAVE = 19, GAP = 17, MISSION_GAP = 48, PA = 105, COLOR = '#d5c7a8';

/** @param {object} G @param {object} L */
export function createTalk(G, L) {
  const rnd = mulberry32(5150), heard = new Map(), near = []; let S = null, cur = null, quiet = 0, next = 6, pa = 40, paLast = null, tick = 0;
  const mission = () => !!G.missions?.active;
  function open() { return G.state?.mode === 'play' && G.radio && G.player?.alive !== false && !G.checkpoints?.rebooting && (G.enemies?.state ?? combat) !== 'combat'; }
  let combat = 'calm';
  const nameOf = (r) => { if (!r.name) { const d = r.p?.design || {}, l = NAMES[d.old ? (d.soft ? 'oldSoft' : 'oldHard') : d.soft ? 'soft' : 'hard']; r.name = l[(r.seed * 7) % l.length]; } return r.name; };

  /** The next thing people here have to say, or null: unheard ones first, those that fit this moment before general ones. */
  function choose(r, facing) {
    let best = null, bs = -1; const now = G.time.now;
    for (const e of EXCHANGES) { if (!e.if(S, r.zone) || (e.scared && !(r.shaken > now)) || (e.player && !facing)) continue; const h = heard.get(e.id); if (h !== undefined && now - h < 900) continue; const s = rnd() + (h === undefined ? 2 : 0) + (e.scared ? 3 : 0) + (e.player && facing ? 0.4 : 0); if (s > bs) { bs = s; best = e; } }
    return best;
  }
  function begin(e, r) { cur = { e, r, mate: r.kind === 'pair' && r.mate?.state === 'post' ? r.mate : null, k: 0, wait: 0, line: null, spoken: 0 }; return cur; }
  function sayNext() {
    const [who, text] = cur.e.lines[cur.k], r = who === 0 || !cur.mate ? cur.r : cur.mate, inside = who === 1 && !cur.mate, me = cur;
    const line = G.radio.say({ id: 'resident', name: inside ? 'Voice inside' : nameOf(r), color: COLOR }, text, { priority: 0, tag: 'overheard', onStart: () => { me.spoken++; if (!inside) L.residents.say(r, me.line?.duration || G.radio.duration?.(text) || 2.5); }, onEnd: (l, done) => { if (cur !== me) return; if (done && ++me.k < me.e.lines.length) { me.wait = 0.55; me.line = null; } else stop(done); } });
    if (cur === me) me.line = line;
  }
  function stop(done) { if (cur?.spoken) heard.set(cur.e.id, G.time.now); cur = null; next = done ? (mission() ? MISSION_GAP : GAP + rnd() * 8) : 9; }

  function announce(force) {
    const list = S.dawn ? MORNING : ANNOUNCEMENTS.filter((a) => a.if(S)), pick = list.filter((a) => a.id !== paLast); if (!pick.length) return false; const a = pick[Math.floor(rnd() * pick.length)], text = typeof a.text === 'function' ? a.text(S) : a.text;
    const l = G.radio.say(S.dawn ? { id: 'grid', name: 'Street speakers', color: '#9ad0e8' } : 'WARDEN', text, { priority: force ? 1 : 0, tag: 'pa' }); if (l.state === 'dropped') return false; paLast = a.id; return true;
  }

  const api = {
    count: EXCHANGES.length, announcements: ANNOUNCEMENTS.length + MORNING.length, heard, get current() { return cur; },
    ready() { S = L.story(); const f = (e) => { combat = e?.state || 'calm'; }; G.bus.on('combat:state', f); L.offs.push(['combat:state', f]); },
    resync() { S = L.story(); cur = null; next = 6; pa = 45; },
    onFlag(key) { if (/^(power|mission|story)\./.test(key)) S = L.story(); },
    /** Dev and tests: make an announcement now. */
    announce: () => announce(true),
    update(dt, now) {
      if (!S) return; const p = G.player?.pos; if (!p) return;
      for (const r of L.residents?.list || []) if (r.live && r.scare > 0) r.shaken = now + 40;
      if (cur) {
        const d = Math.hypot(cur.r.x - p.x, cur.r.z - p.z); if (!open() || cur.r.scare > 0 || d > LEAVE) { const l = cur.line; stop(false); l?.cancel?.(); return; }
        if (!cur.line && (cur.wait -= dt) <= 0) { if (G.radio.busy) { stop(false); return; } sayNext(); } return;
      }
      quiet = G.radio?.busy || !open() ? 0 : quiet + dt; next -= dt; if (!mission()) pa -= dt; if ((tick -= dt) > 0) return; tick = 0.4;
      if (quiet < (mission() ? 9 : 3)) return;
      if (next <= 0 && L.residents?.near) {
        L.residents.near(p.x, p.z, EAR, near); const r = near.find((q) => q.kind !== 'sweep' && q.kind !== 'walk' && Math.abs(q.y - p.y) < 3); if (r) { const yaw = G.player.yaw ?? 0, dx = r.x - p.x, dz = r.z - p.z, facing = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / (Math.hypot(dx, dz) || 1) > 0.5, e = choose(r, facing); if (e) { begin(e, r); return; } next = 12; }
      }
      if (pa <= 0 && !mission() && p.y > -1) { pa = PA + rnd() * 60; announce(false); }
    },
  };
  return api;
}
