// Read-only adapters between the UI and the other systems (stream UI). Every peer may be missing or still
// settling its exact shapes, so the screens and the HUD read through these normalisers instead of touching
// G.missions, G.math, G.world and friends directly. Nothing here mutates another system's state except setPrefs.

export const PREF_DEFAULTS = { combat: 'standard', mathGrade: 4, mathAuto: true, mathDistance: 200, assist: 'auto', skills: [] };
export const GRADES = [2, 3, 4, 5, 6, 7, 8];
/** Metres on foot between LINK position checks (game/pacer.js). */
export const DISTANCES = [[0, 'Off'], [100, '100 m'], [200, '200 m'], [400, '400 m']];
export const COMBAT = [
  ['story', 'Story', 'Machines hit half as hard and go offline sooner. The best place to start for grades 2 to 4.'],
  ['standard', 'Standard', 'The intended fight. Cover matters, abilities matter.'],
  ['veteran', 'Veteran', 'Machines hit harder and take more to disable. For players who know their way around a shooter.'],
];
/** Story clock per mission, from the story bible. */
export const MISSION_CLOCK = ['19:40', '20:50', '22:00', '23:00', '23:40'];
/** "19:40" as it is shown to players: "7:40 PM". Anything else comes back unchanged. */
export function clock12(c) { const m = /^(\d\d?):(\d\d)$/.exec(c || ''); return m ? `${m[1] % 12 || 12}:${m[2]} ${m[1] % 24 < 12 ? 'AM' : 'PM'}` : c || ''; }

const arr = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
const call = (v) => (typeof v === 'function' ? v() : v);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const title = (id) => String(id || '').replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// ---------- profile and prefs -----------------------------------------------------------------------------
/** The active profile's prefs slice (creates the profile-less default without touching storage). */
export function prefs(G) {
  if (!G.save.active()) return { ...PREF_DEFAULTS, skills: [] };
  return G.save.slice('prefs', PREF_DEFAULTS);
}
/** Write per-profile game options and tell the systems that care. */
export function setPrefs(G, patch) {
  const p = G.save.slice('prefs', PREF_DEFAULTS);
  Object.assign(p, patch);
  if (G.prefs && G.prefs !== p) Object.assign(G.prefs, patch);
  G.save.commit();
  if ('mathGrade' in patch || 'mathAuto' in patch || 'skills' in patch) G.math?.setPrefs?.({ grade: p.mathGrade, auto: p.mathAuto, skills: p.skills });
  if ('combat' in patch && G.enemies && 'difficulty' in G.enemies) { try { G.enemies.difficulty = p.combat; } catch { /* read-only on their side */ } }
  G.bus.emit('prefs:changed', { prefs: p });
  return p;
}
/** Read another profile's saved slices without selecting it (summary lines on the profiles screen). */
export function peekProfile(G, id) {
  const active = G.save.active();
  if (active && active.id === id) return { prefs: G.save.hasSlice?.('prefs') ? G.save.slice('prefs', PREF_DEFAULTS) : null, raw: null, active: true };
  const raw = G.store?.get?.('profile.' + id, null);
  return { prefs: raw?.slices?.prefs || null, raw: raw?.slices || null, active: false };
}
/** True when the active profile has a game to continue. */
export function hasProgress(G) {
  if (!G.save.active()) return false;
  if (typeof G.checkpoints?.hasSave === 'function') return !!G.checkpoints.hasSave();
  if (G.checkpoints?.last) return true;
  try { if (missions(G).some((m) => m.state === 'done' || m.state === 'active')) return true; } catch { /* peer not ready */ }
  for (const name of ['campaign', 'checkpoint', 'checkpoints']) {
    if (!G.save.hasSlice?.(name)) continue;
    const s = G.save.slice(name, {});
    if (s && (s.mission || s.checkpoint || s.last || s.started || (s.flags && Object.keys(s.flags).length))) return true;
  }
  return false;
}

// ---------- missions --------------------------------------------------------------------------------------
function missionState(G, m, id) {
  let s = m.state ?? m.status ?? G.missions?.state?.(id);
  if (s && typeof s === 'object') s = s.state ?? s.status ?? (s.done || s.complete ? 'done' : s.active ? 'active' : s.unlocked || s.available ? 'available' : 'locked');
  s = String(s ?? '').toLowerCase();
  if (G.flags?.get('mission.' + id) === 'done' || /^(done|complete)/.test(s)) return 'done';
  const act = G.missions?.active;
  if ((act && (act.id ?? act) === id) || /^(active|current|progress|in)/.test(s)) return 'active';
  if (/^(avail|unlock|open|ready)/.test(s)) return 'available';
  return s === '' && m.unlocked ? 'available' : 'locked';
}
const CLOCK = /^\d{1,2}:\d{2}$/;
/**
 * Mission list for the select screen, story order:
 * [{ id, index, title, clock, location, brief, state, side, dev, completions, optional: [{ text, done }], canContinue }].
 * `index` counts story missions only; side jobs and drills have none.
 */
export function missions(G) {
  const list = arr(G.missions?.list?.());
  let story = 0;
  return list.map((m) => {
    const id = typeof m === 'string' ? m : m.id;
    const o = typeof m === 'string' ? {} : m;
    const side = !!(o.side || o.dev);
    const i = side ? -1 : story++;
    return { id, index: side ? null : i + 1, title: o.title || o.name || title(id), side: !!o.side, dev: !!o.dev,
      clock: CLOCK.test(o.clock || '') ? o.clock : CLOCK.test(o.time || '') ? o.time : MISSION_CLOCK[i] || '',
      location: o.location || o.place || (o.sector ? zoneName(G, o.sector) : ''), brief: o.brief || o.description || o.desc || o.summary || '',
      state: (o.canContinue || o.held) && missionState(G, o, id) === 'available' ? 'active' : missionState(G, o, id), held: !!o.held,
      completions: num(o.completions), optional: arr(o.optional).map((x) => ({ text: x.text || '', done: !!x.done })).filter((x) => x.text), canContinue: !!o.canContinue };
  });
}
/** 'Mission 02', 'Side job' or 'Field drill'. */
export const missionTag = (m) => (m?.index ? 'Mission ' + String(m.index).padStart(2, '0') : m?.dev ? 'Field drill' : 'Side job');
/** Two-character list index: '02', or a dash for side jobs and drills. */
export const missionNo = (m) => (m?.index ? String(m.index).padStart(2, '0') : '\u2013');
/** What Continue would load, for the title screen: { text, clock } or null. */
export function continueInfo(G) {
  let sum = null; try { sum = G.checkpoints?.summary?.() || null; } catch { sum = null; }
  const list = G.missions?.list ? missions(G) : [];
  const m = (sum?.mission && list.find((x) => x.id === sum.mission)) || activeMission(G) || list.find((x) => x.state === 'active') || null;
  if (m) return { text: `${missionTag(m)} \u00a0${m.title}`, clock: m.clock || '' };
  if (sum) return { text: sum.title || 'Free roam', clock: '' };
  const next = list.find((x) => x.state === 'available' && !x.side && !x.dev);
  return next && list.some((x) => x.state === 'done') ? { text: `${missionTag(next)} \u00a0${next.title}`, clock: next.clock || '' } : null;
}
/** The mission in progress: { id, title, index } or null. */
export function activeMission(G) {
  const a = G.missions?.active;
  if (!a) return null;
  const id = a.id ?? a;
  const m = missions(G).find((x) => x.id === id);
  const def = typeof a === 'object' ? a : {};
  return { id, title: def.title || def.name || m?.title || title(id), index: m?.index ?? null, clock: (typeof G.missions.clock === 'string' && G.missions.clock) || m?.clock || '', side: !!m?.side, dev: !!m?.dev };
}
const oneObjective = (o) => (typeof o === 'string' ? { text: o, optional: false, done: false } : { text: o.text || o.title || o.label || '', optional: o.optional === true || !!o.bonus, done: !!(o.done || o.complete || o.completed), failed: !!o.failed, detail: typeof o.detail === 'string' ? o.detail : '' });
/** Current objectives, main first, then its tasks, then optional ones: [{ text, optional, task, done, failed, detail }]. */
export function objectives(G) {
  const m = G.missions;
  if (!m) return [];
  const raw = call(m.objectives) ?? m.objective;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean).map(oneObjective).filter((o) => o.text);
  const main = oneObjective(raw);
  if (raw.counter && raw.counter.total) main.detail = `${raw.counter.label ? raw.counter.label + ' ' : ''}${raw.counter.n} / ${raw.counter.total}`;
  const tasks = arr(raw.tasks).map((o) => ({ ...oneObjective(o), task: true }));
  const extra = arr(raw.optionals || raw.side || (Array.isArray(raw.optional) ? raw.optional : null)).map((o) => ({ ...oneObjective(o), optional: true }));
  return [main, ...tasks, ...extra].filter((o) => o.text);
}
/**
 * Copy marker i of G.missions.markers into `out` ({ x, y, z, label, kind, id, distance }) without allocating.
 * Returns false when there is no such marker or it is hidden. kind: 'objective' | 'optional' | 'enemy' | 'mission' | 'info'.
 */
export function readMarker(G, i, out) {
  const list = call(G.missions?.markers);
  const m = list && (Array.isArray(list) ? list[i] : null);
  if (!m) return false;
  const p = m.pos || m.position || m;
  if (Array.isArray(p)) { out.x = p[0]; out.y = p[1]; out.z = p[2]; } else { out.x = num(p.x); out.y = num(p.y); out.z = num(p.z); }
  out.label = m.label || m.text || m.title || '';
  out.kind = m.kind || m.type || (m.optional ? 'optional' : 'objective');
  if (out.kind === 'main') out.kind = 'objective';
  out.id = m.id || i;
  out.distance = typeof m.distance === 'number' ? m.distance : -1;
  return m.hidden !== true && m.enabled !== false && m.visible !== false;
}
export function markerCount(G) { const list = call(G.missions?.markers); return Array.isArray(list) ? list.length : 0; }

// ---------- journal ---------------------------------------------------------------------------------------
/** Radio lines kept by the UI itself (session only), newest last. Filled by menus.js from 'radio' events. */
export const radioLog = [];
export function pushRadio(who, text, clock) { radioLog.push({ who: String(who || ''), text: String(text || ''), clock: clock || '' }); if (radioLog.length > 80) radioLog.shift(); }
/** { radio: [{ who, text, clock }], logs: [{ id, title, text, found }] } */
export function journal(G) {
  const j = G.journal || call(G.missions?.journal) || {};
  const fn = (name) => (typeof j[name] === 'function' ? j[name]() : null);
  const stamp = (at) => (typeof at === 'number' ? new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
  const radio = arr(fn('radioLog') || j.radio || j.transcript || j.lines).map((r) => ({ who: r.who || r.speaker || '', text: r.text || '', clock: r.clock || stamp(r.at) }));
  let logs = arr(fn('dataLogs') || j.logs || j.data).map((l) => ({ id: l.id, title: l.title || title(l.id), text: l.text || l.body || '', found: l.found !== false }));
  const count = fn('logCount');
  if (!logs.length) {
    const defs = arr(G.world?.logs || G.kit?.logs);
    const flags = G.flags?.all?.() || {};
    const ids = Object.keys(flags).filter((k) => k.startsWith('log.') && flags[k]).map((k) => k.slice(4));
    logs = ids.map((id) => { const d = defs.find((x) => x.id === id) || {}; return { id, title: d.title || title(id), text: d.text || '', found: true }; });
  }
  return { radio: radio.length ? radio : radioLog, logs: logs.filter((l) => l.found), total: num(count?.total ?? j.logTotal ?? j.totalLogs, arr(G.world?.logs).length || logs.length) };
}

// ---------- loadout ---------------------------------------------------------------------------------------
const WEAPON_INFO = {
  sidearm: ['VOLT-9', 'Semi-automatic arc sidearm. The cell recharges, so it never runs dry.'],
  carbine: ['PULSE', 'Automatic carbine. Ten shots a second, best in short bursts.'],
  scatter: ['ARC', 'Eight arcs per shot. Devastating up close, useless across a street.'],
  lance: ['RAIL', 'Charged, scoped shot. One hit that counts, from far away.'],
};
export const WEAPON_ORDER = ['sidearm', 'carbine', 'scatter', 'lance'];
/** [{ id, slot, name, desc, owned, current, ammo, mag, reserve }] in slot order. */
export function weapons(G) {
  const w = G.weapons;
  if (!w) return [];
  const defs = w.defs || {};
  const ids = [...new Set([...WEAPON_ORDER.filter((id) => defs[id] || w.has?.(id)), ...Object.keys(Array.isArray(defs) ? {} : defs)])];
  const owned = w.owned;
  const has = (id) => (w.has ? !!w.has(id) : Array.isArray(owned) ? owned.includes(id) : owned instanceof Set ? owned.has(id) : !!owned?.[id]);
  const cur = w.current;
  let snap = null; try { snap = w.snapshot?.()?.ammo || null; } catch { snap = null; }     // [ammo, reserve or -1 for a recharging cell]
  return ids.map((id, i) => {
    const d = (Array.isArray(defs) ? defs.find((x) => x.id === id) : defs[id]) || {};
    const st = cur && cur.id === id ? cur : (typeof w.state === 'function' ? w.state(id) : null) || (snap?.[id] ? { ammo: snap[id][0], reserve: snap[id][1] < 0 ? Infinity : snap[id][1] } : {});
    return { id, slot: d.slot || i + 1, name: d.name || WEAPON_INFO[id]?.[0] || title(id), kind: d.kind || '', desc: d.desc || d.description || WEAPON_INFO[id]?.[1] || '', owned: has(id), current: cur?.id === id,
      ammo: st.ammo ?? null, mag: st.magSize ?? d.magSize ?? d.mag ?? null, reserve: st.reserve ?? null };
  });
}
const ABILITY_INFO = {
  overcharge: ['Overcharge', 'Double damage for 10 seconds.', 'abilityOvercharge', 1],
  shield: ['Shield', 'Restores 60 points of shield at once.', 'abilityShield', 1],
  focus: ['Focus', 'Slows time for 6 seconds. You still move at full speed.', 'abilityFocus', 2],
  nova: ['Nova', 'A 9 meter pulse: stuns machines and drops encrypted shields.', 'abilityNova', 2],
};
export const ABILITY_ORDER = ['overcharge', 'shield', 'focus', 'nova'];
/** [{ id, name, desc, action, cost, ready, active, remaining }] */
export function abilities(G) {
  const a = G.abilities;
  if (!a) return [];
  const defs = a.defs || {};
  return ABILITY_ORDER.filter((id) => defs[id] || !Object.keys(defs).length).map((id) => {
    const d = defs[id] || {};
    const st = a.state?.(id) || {};
    return { id, name: d.name || ABILITY_INFO[id][0], desc: d.desc || d.description || ABILITY_INFO[id][1], action: d.action || ABILITY_INFO[id][2], cost: st.cost ?? d.cost ?? ABILITY_INFO[id][3],
      ready: !!st.ready, active: !!st.active, remaining: num(st.remaining) };
  });
}
const ITEM_ICON = [[/med|health|patch/i, 'medkit'], [/key|card|pass/i, 'key'], [/ammo|cell|mag/i, 'ammo'], [/core|charge/i, 'core'], [/log|data|chip|drive/i, 'log'], [/credit|scrap/i, 'credits'], [/shield/i, 'shield']];
/** [{ id, name, desc, count, icon }] for items the player holds. */
export function inventory(G) {
  const inv = G.inventory;
  if (!inv) return [];
  const raw = call(inv.items);
  const defs = inv.defs || G.shop?.catalog || {};
  const entries = Array.isArray(raw) ? raw.map((x) => (typeof x === 'string' ? { id: x, count: inv.count?.(x) ?? 1 } : x))
    : raw instanceof Map ? [...raw].map(([id, v]) => (typeof v === 'object' ? { id, ...v } : { id, count: v }))
    : Object.entries(raw || {}).map(([id, v]) => (typeof v === 'object' && v ? { id, ...v } : { id, count: v }));
  return entries.map((e) => {
    const d = (Array.isArray(defs) ? defs.find((x) => x.id === e.id) : defs[e.id]) || {};
    const name = e.name || d.name || title(e.id);
    return { id: e.id, name, desc: e.desc || d.desc || d.description || '', count: num(e.count ?? e.n ?? e.qty, 1), icon: e.icon || d.icon || (ITEM_ICON.find(([re]) => re.test(e.id + ' ' + name)) || [0, 'core'])[1] };
  }).filter((e) => e.count > 0);
}
/** [{ id, title, desc, unlocked, hidden, progress, goal }] (progress and goal only for counted ones) */
export function achievements(G) {
  return arr(G.achievements?.list?.()).map((a) => ({ id: a.id, title: a.title || a.name || title(a.id), desc: a.desc || a.description || a.text || '', unlocked: !!(a.unlocked || a.done || a.earned || a.at),
    hidden: !!(a.hidden || a.secret), progress: num(a.progress), goal: num(a.goal) > 1 ? a.goal : 0 }));
}

// ---------- map -------------------------------------------------------------------------------------------
/** Streets and sectors of the Breakwater (docs/CONTRACTS.md section 7): labels and a schematic fallback map. */
export const DISTRICT = {
  bounds: [-128, -128, 128, 140],
  streets: [
    { name: 'Marrow Street', rect: [-128, -49, 128, -31], horizontal: true }, { name: 'Harbor Street', rect: [-128, 31, 128, 49], horizontal: true },
    { name: 'Kessler Avenue', rect: [-9, -128, 9, 104] }, { name: 'Tanner Row', rect: [-124, -128, -112, 104] }, { name: 'Foundry Lane', rect: [112, -128, 124, 104] },
    { name: 'Breakwater Quay', rect: [-128, 96, 128, 104], horizontal: true },
  ],
  sectors: [
    { id: 'comms', name: 'Meridian Relay Station', rect: [-112, -128, -9, -49] }, { id: 'control', name: 'Helix Control', rect: [9, -128, 112, -49] },
    { id: 'oldtown', name: 'Old Town', rect: [-112, -31, -9, 31] }, { id: 'garage', name: 'Kessler Parking', rect: [9, -31, 52, 31] },
    { id: 'substation', name: 'Breakwater Substation', rect: [56, -31, 112, 31] }, { id: 'warehouse', name: 'Pier 9 Warehouses', rect: [-112, 49, -9, 96] },
    { id: 'waterfront', name: 'Breakwater Works', rect: [9, 49, 112, 96] },
  ],
  zones: ['oldtown', 'streets', 'comms', 'warehouse', 'waterfront', 'garage', 'substation', 'control'],
};
/** Display name for a zone or sector id. */
export function zoneName(G, id) {
  if (!id) return '';
  const key = typeof id === 'object' ? id.name || id.id : id;
  const z = G.world?.zones && (Array.isArray(G.world.zones) ? G.world.zones.find((x) => (x.name || x.id) === key) : G.world.zones[key]);
  return z?.label || z?.title || DISTRICT.sectors.find((s) => s.id === key)?.name || (key === 'streets' ? 'The Breakwater' : key === 'underground' ? 'Conduit 7' : title(key));
}
/** { canvas, x0, z0, x1, z1, labels: [{ text, x, z, kind }] } from G.world.map, or null. */
export function mapInfo(G) {
  const m = G.world?.map;
  if (!m || !m.canvas) return null;
  const b = m.bounds || DISTRICT.bounds;
  const [x0, z0, x1, z1] = Array.isArray(b) ? b : [b.x0 ?? b.minX ?? b.min?.x, b.z0 ?? b.minZ ?? b.min?.z ?? b.min?.y, b.x1 ?? b.maxX ?? b.max?.x, b.z1 ?? b.maxZ ?? b.max?.z ?? b.max?.y];
  const labels = arr(m.labels).map((l) => ({ text: l.text || l.name || l.label || '', x: num(l.x ?? l.pos?.[0] ?? l.pos?.x), z: num(l.z ?? l.pos?.[2] ?? l.pos?.z ?? l.y), kind: l.kind || l.type || 'place' }));
  return { canvas: m.canvas, x0, z0, x1, z1, labels };
}
/** Player position and yaw for map and HUD, with the camera as a stand-in when there is no player system. */
export function playerPose(G, out) {
  const p = G.player;
  if (p?.pos) { out.x = p.pos.x; out.y = p.pos.y; out.z = p.pos.z; out.yaw = num(p.yaw); out.pitch = num(p.pitch); return out; }
  const c = G.camera;
  if (c) { out.x = c.position.x; out.y = c.position.y - 1.65; out.z = c.position.z; out.yaw = c.rotation.y; out.pitch = c.rotation.x; return out; }
  out.x = out.y = out.z = out.yaw = out.pitch = 0; return out;
}

// ---------- learning report -------------------------------------------------------------------------------
const frac = (v) => (v == null ? null : v > 1 ? v / 100 : v);
/**
 * Normalised dashboard data from G.math.report():
 * { totals: { attempts, correct, accuracy, timeMs, mastered, skillsSeen, days, lastPlayed },
 *   strands: [{ name, attempts, correct, accuracy, mastery, skills }],
 *   skills: [{ id, name, strand, grade, attempts, correct, accuracy, level, mastery, status }],
 *   missed: [{ prompt, answer, skill, misses }], next: [{ name, reason }], days: [{ label, correct, missed, ms }] }
 */
export function report(G) {
  const r = G.math?.report?.();
  if (!r) return null;
  const defs = new Map(arr(G.math.skills).map((s) => [s.id, s]));
  const skillsIn = r.skills || r.bySkill || {};
  const skills = (Array.isArray(skillsIn) ? skillsIn : Object.entries(skillsIn).map(([id, s]) => ({ id, ...s }))).map((s) => {
    const id = s.id || s.skill;
    const d = defs.get(id) || {};
    const attempts = num(s.attempts ?? s.answered ?? s.total ?? s.n ?? s.seen);
    const correct = num(s.correct ?? s.right);
    const accuracy = frac(s.accuracy) ?? (attempts ? correct / attempts : null);
    const mastery = frac(s.mastery ?? s.score) ?? null;
    const level = s.level ?? G.math.levelFor?.(id) ?? null;
    let status = s.status || (s.mastered ? 'mastered' : null);
    if (!status) status = !attempts ? 'new' : (mastery ?? 0) >= 0.8 ? 'mastered' : accuracy != null && accuracy < 0.6 && attempts >= 4 ? 'practice' : 'learning';
    status = /master/i.test(status) ? 'mastered' : /pract|strug|weak|need/i.test(status) ? 'practice' : /new|unseen|not/i.test(status) ? 'new' : 'learning';
    return { id, name: s.name || d.name || title(id), strand: s.strand || d.strand || 'Other', grade: s.grade ?? d.grade ?? null, attempts, correct, accuracy, level, mastery, status, avgMs: s.avgMs ?? s.ms ?? null };
  });
  const byStrand = new Map();
  for (const s of skills) { if (!byStrand.has(s.strand)) byStrand.set(s.strand, []); byStrand.get(s.strand).push(s); }
  const strandsIn = arr(r.strands || r.byStrand).length ? (Array.isArray(r.strands || r.byStrand) ? (r.strands || r.byStrand) : Object.entries(r.strands || r.byStrand).map(([name, v]) => ({ name, ...v }))) : null;
  const strands = [...byStrand].map(([name, list]) => {
    const given = strandsIn?.find((x) => (x.name || x.strand || x.id) === name) || {};
    const attempts = num(given.attempts ?? given.answered, list.reduce((a, s) => a + s.attempts, 0));
    const correct = num(given.correct, list.reduce((a, s) => a + s.correct, 0));
    const seen = list.filter((s) => s.attempts > 0);
    return { name, attempts, correct, accuracy: frac(given.accuracy) ?? (attempts ? correct / attempts : null),
      mastery: frac(given.mastery) ?? (seen.length ? seen.reduce((a, s) => a + (s.mastery ?? 0), 0) / list.length : 0), skills: list };
  });
  const t = r.totals || r.summary || r.overall || {};
  const attempts = num(t.attempts ?? t.answered ?? t.total, skills.reduce((a, s) => a + s.attempts, 0));
  const correct = num(t.correct, skills.reduce((a, s) => a + s.correct, 0));
  const daysIn = arr(r.days || r.daily || r.history || r.activity);
  const days = daysIn.map((d) => {
    const c = num(d.correct ?? d.right), a = num(d.attempts ?? d.answered ?? d.total, c + num(d.missed ?? d.wrong));
    return { date: d.date || d.day || d.label || '', correct: c, missed: Math.max(0, a - c), ms: num(d.ms ?? d.timeMs ?? d.time) };
  });
  return {
    totals: { attempts, correct, accuracy: frac(t.accuracy) ?? (attempts ? correct / attempts : null), timeMs: num(t.timeMs ?? t.ms ?? t.time ?? t.timeOnTask, days.reduce((a, d) => a + d.ms, 0)),
      mastered: num(t.mastered, skills.filter((s) => s.status === 'mastered').length), skillsSeen: skills.filter((s) => s.attempts > 0).length, skillsTotal: skills.length,
      days: num(t.days ?? t.daysActive, days.filter((d) => d.correct + d.missed > 0).length), lastPlayed: t.lastPlayed ?? t.last ?? null, hints: num(t.hints) },
    strands, skills, days,
    missed: arr(r.missed || r.mostMissed || r.misses).map((m) => ({ prompt: m.prompt || m.problem?.prompt || m.text || '', answer: String(m.answer ?? m.canonical ?? m.problem?.answer ?? ''), unit: m.unit || m.problem?.unit || '',
      skill: defs.get(m.skill || m.problem?.skill)?.name || m.skillName || title(m.skill || ''), misses: num(m.misses ?? m.count ?? m.wrong, 1) })).filter((m) => m.prompt),
    next: arr(r.next || r.practiceNext || r.recommend || r.recommended || r.practice).map((n) => (typeof n === 'string' ? { name: defs.get(n)?.name || title(n), reason: '' }
      : { name: n.name || defs.get(n.skill || n.id)?.name || title(n.skill || n.id), reason: n.reason || n.why || n.text || '' })),
  };
}
