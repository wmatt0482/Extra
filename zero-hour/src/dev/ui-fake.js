// Dev helper for the UI stream (play.html?uifake=1): stands in for systems that are not loaded, so every
// menu screen and the whole HUD can be exercised alone (for example ?only=hud,ui&uifake=1). It only fills gaps:
// a real system that is present is never replaced. Drive it from tests with G.uiFake.
//   G.uiFake.play()            start a fake session in 'play' with the virtual pointer lock
//   G.uiFake.scene('combat')   push a named HUD situation ('calm', 'combat', 'low', 'boss', 'radio', 'feed')
//   G.uiFake.set({ health: 20 })
import { schematicCanvas } from '../ui/mapdraw.js';

let installed = false;

const SKILLS = [
  ['add_100', 'Add within 100', 'Number', 2], ['sub_100', 'Subtract within 100', 'Number', 2], ['times_tables', 'Times tables to 10', 'Multiplication', 3], ['div_facts', 'Division facts', 'Multiplication', 3],
  ['mult_multi', 'Multi-digit multiplication', 'Multiplication', 4], ['frac_equiv', 'Equivalent fractions', 'Fractions', 4], ['frac_add', 'Add and subtract fractions', 'Fractions', 5], ['dec_ops', 'Decimal operations', 'Decimals', 5],
  ['order_ops', 'Order of operations', 'Algebra', 5], ['percent_of', 'Percent of a quantity', 'Percentages', 6], ['ratio_scale', 'Ratios and scaling', 'Ratios', 6], ['neg_ops', 'Negative numbers', 'Number', 6],
  ['area_perim', 'Area and perimeter', 'Geometry', 4], ['angles', 'Angles', 'Geometry', 7], ['solve_linear', 'Solve one-step equations', 'Algebra', 7], ['proportion', 'Proportions', 'Ratios', 7],
].map(([id, name, strand, grade]) => ({ id, name, strand, grade }));

function fakeReport() {
  const stat = { add_100: [38, 36, 6, 0.95], sub_100: [31, 28, 6, 0.9], times_tables: [64, 55, 7, 0.86], div_facts: [29, 22, 5, 0.7], mult_multi: [22, 15, 4, 0.55], frac_equiv: [26, 17, 4, 0.5],
    frac_add: [19, 9, 2, 0.25], dec_ops: [17, 12, 4, 0.6], order_ops: [14, 10, 4, 0.58], percent_of: [9, 4, 2, 0.2], area_perim: [12, 10, 5, 0.82], ratio_scale: [6, 4, 3, 0.4] };
  const skills = SKILLS.map((s) => { const [attempts = 0, correct = 0, level = 1, mastery = 0] = stat[s.id] || []; return { id: s.id, attempts, correct, level, mastery }; });
  const days = [];
  const pattern = [0, 12, 18, 0, 9, 22, 31, 0, 0, 15, 26, 19, 8, 24];
  for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const n = pattern[13 - i]; days.push({ date: d.toISOString().slice(0, 10), attempts: n, correct: Math.round(n * (0.68 + 0.02 * (13 - i))), ms: n * 21000 }); }
  return { totals: { timeMs: 96 * 60000, hints: 23, lastPlayed: Date.now() - 3600e3 }, skills, days,
    missed: [{ prompt: '3/4 + 1/8 = ?', answer: '7/8', skill: 'frac_add', misses: 4 }, { prompt: '15% of 240 = ?', answer: '36', skill: 'percent_of', misses: 3 }, { prompt: '7 \u00d7 8 = ?', answer: '56', skill: 'times_tables', misses: 3 },
      { prompt: '6 + 2 \u00d7 5 = ?', answer: '16', skill: 'order_ops', misses: 2 }, { prompt: '2/3 = ?/12', answer: '8', skill: 'frac_equiv', misses: 2 }],
    next: [{ skill: 'frac_add', reason: 'Right 9 times out of 19. Common denominators are the sticking point.' }, { skill: 'percent_of', reason: 'New this week and still shaky: 4 of 9.' }, { skill: 'mult_multi', reason: 'Accurate on two digits, slips on three.' }] };
}

/** Install stand-ins for every missing system. Safe to call more than once. */
export function install(G) {
  if (installed) return G.uiFake;
  installed = true;
  const vec = (x, y, z) => ({ x, y, z });
  const st = { health: 76, shield: 48, cores: 3, ammo: 9, reloading: false, spread: 0.45, charge: 0, reboot: 0, target: null, shielded: null, objective: 0, weapon: 'sidearm', owned: ['sidearm', 'carbine'], reserve: { carbine: 120, scatter: 24, lance: 8 }, mags: { sidearm: 12, carbine: 30, scatter: 6, lance: 4 } };

  G.player ||= { pos: vec(-58, 0, 41), vel: vec(0, 0, 0), yaw: -1.2, pitch: 0, eye: vec(-58, 1.65, 41), get health() { return st.health; }, maxHealth: 100, get shield() { return st.shield; }, maxShield: 100, alive: true, grounded: true, crouched: false, sprinting: false, ads: 0, surface: 'asphalt', _fake: true };
  const WDEF = { sidearm: { id: 'sidearm', name: 'VOLT-9', kind: 'Arc sidearm', slot: 1, magSize: 12 }, carbine: { id: 'carbine', name: 'PULSE', kind: 'Pulse carbine', slot: 2, magSize: 30 },
    scatter: { id: 'scatter', name: 'ARC', kind: 'Arc scattergun', slot: 3, magSize: 6 }, lance: { id: 'lance', name: 'RAIL', kind: 'Rail lance', slot: 4, magSize: 4 } };
  const info = {};
  // same shapes as src/player/weapons.js: spread is the cone half-angle in degrees, current is a reused object
  G.weapons ||= { defs: WDEF, order: ['sidearm', 'carbine', 'scatter', 'lance'], get owned() { return st.owned; }, has: (id) => st.owned.includes(id), scope: 0, scoped: false, target: null,
    equip(id) { if (st.owned.includes(id)) { const from = st.weapon; st.weapon = id; st.ammo = WDEF[id].magSize; G.bus.emit('weapon:switch', { id, from }); } return st.owned.includes(id); },
    get current() { const d = WDEF[st.weapon]; info.id = st.weapon; info.name = d.name; info.kind = d.kind; info.slot = d.slot; info.ammo = st.ammo; info.magSize = d.magSize; info.reserve = st.weapon === 'sidearm' ? Infinity : st.reserve[st.weapon]; info.reloading = st.reloading; info.heat = 0; info.charge = st.charge || 0; return info; },
    snapshot: () => ({ owned: st.owned.slice(), current: st.weapon, ammo: { sidearm: [12, -1], carbine: [30, st.reserve.carbine], scatter: [6, st.reserve.scatter], lance: [4, st.reserve.lance] } }),
    get spread() { return st.spread; }, _fake: true };
  const ADEF = { overcharge: { id: 'overcharge', name: 'Overcharge', action: 'abilityOvercharge', cost: 1, duration: 10 }, shield: { id: 'shield', name: 'Shield', action: 'abilityShield', cost: 1, duration: 0 },
    focus: { id: 'focus', name: 'Focus', action: 'abilityFocus', cost: 2, duration: 6 }, nova: { id: 'nova', name: 'Nova', action: 'abilityNova', cost: 2, duration: 0 } };
  const active = { overcharge: 0, shield: 0, focus: 0, nova: 0 }, aout = {};
  G.abilities ||= { defs: ADEF, order: ['overcharge', 'shield', 'focus', 'nova'],
    state(id) { aout.active = active[id] > 0; aout.remaining = active[id]; aout.cost = ADEF[id].cost; aout.duration = ADEF[id].duration; aout.ready = !aout.active && G.charge.cores >= ADEF[id].cost; return aout; },
    use(id) { if (!G.charge.spend(ADEF[id].cost)) return false; active[id] = ADEF[id].duration; G.bus.emit('ability:used', { id, duration: ADEF[id].duration }); return true; }, _fake: true };
  // same shapes as src/game/missions.js
  const MISSIONS = [
    { id: 'm1', title: 'Lights Out', sector: 'oldtown', time: 'dusk', clock: '19:40', brief: 'Reach the courtyard transformer in Old Town and get one block of the Breakwater lit again. Juno will talk you in.', state: 'done', completions: 1, optional: [{ id: 'o1', text: 'Find the shift note in the corner shop', done: true }] },
    { id: 'm2', title: 'Dead Air', sector: 'comms', time: 'night', clock: '20:50', brief: 'The relay tower is jamming every channel but ours. Climb it, realign the dish and find out who is still inside Helix Control.', state: 'available', canContinue: true, optional: [{ id: 'o1', text: 'Cross Marrow Street without raising the alarm', done: false }] },
    { id: 'm3', title: 'Low Tide', sector: 'warehouse', time: 'night', clock: '22:00', brief: 'Stranded dock workers, a flooded pump house and a crane that will not answer.', state: 'available', optional: [] },
    { id: 'm4', title: 'Switchyard', sector: 'substation', time: 'night', clock: '23:00', state: 'locked', optional: [] }, { id: 'm5', title: 'Zero Hour', sector: 'control', time: 'night', clock: '23:40', state: 'locked', optional: [] },
    { id: 's1', title: 'Okafor Delivery', sector: 'warehouse', time: 'night', clock: null, side: true, brief: 'Tess needs three crates checked against the manifest before she will open the shutters.', state: 'available', optional: [] },
  ];
  const OBJ = [
    { text: 'Reach the Meridian Relay Station gate', done: false, optional: [], tasks: [], counter: null, timer: null, hint: null, mission: 'm2', title: 'Dead Air', step: 1, steps: 7, roam: false,
      _m: [{ id: 1, pos: vec(-60, 1.2, -49), label: 'Relay gate', kind: 'objective', distance: 90, visible: true }] },
    { text: 'Restore power to the relay tower', done: false, optional: [{ id: 'o1', text: 'Cross Marrow Street without raising the alarm', done: false, failed: false }], tasks: [{ id: 't1', text: 'Close breaker A', done: true }, { id: 't2', text: 'Close breaker B', done: false }],
      counter: { n: 1, total: 2, label: 'Breakers', next: 0 }, timer: null, hint: null, mission: 'm2', title: 'Dead Air', step: 3, steps: 7, roam: false,
      _m: [{ id: 2, pos: vec(-70, 9, -96), label: 'Breaker B', kind: 'objective', distance: 140, visible: true }, { id: 3, pos: vec(-30, 1.2, 70), label: 'Shift note', kind: 'optional', distance: 40, visible: true }, { id: 4, pos: vec(-48, 1.4, 28), label: '', kind: 'enemy', distance: 16, visible: true }] },
  ];
  const mk = [];
  const RADIO = [{ who: 'JUNO', text: 'Relay, you there? Power is out across the Breakwater.', mission: 'm1', at: Date.now() - 4e6 }, { who: 'WARDEN', text: 'This district is under protective lockdown. Remain where you are.', mission: 'm1', at: Date.now() - 39e5 }];
  const LOGS = [{ id: 'venn1', title: 'Shift note 17:40', text: 'Firmware 4.2 goes out at 17:50. Demand table attached. Somebody please check the units on row 9 before it ships.\n\n- A. Venn', at: 1 }, { id: 'cast1', title: 'Castellan service bulletin', text: 'Custodian units will treat any person inside a protected perimeter as an intruder while the grid reports a state of attack. This is by design.', at: 2 }];
  G.journal ||= { radioLog: () => RADIO, dataLogs: () => LOGS, logCount: () => ({ found: LOGS.length, total: 12 }), _fake: true };
  G.bus.on('radio', (e) => { if (G.journal._fake) RADIO.push({ who: e.who, text: e.text, mission: 'm2', at: Date.now() }); });
  G.missions ||= { list: () => MISSIONS.map((m) => ({ ...m, state: G.session.active && m.id === 'm2' ? 'active' : m.state })), state: (id) => MISSIONS.find((m) => m.id === id)?.state,
    get active() { return G.session.active ? { id: 'm2', title: 'Dead Air', step: OBJ[st.objective].step, steps: 7, text: OBJ[st.objective].text } : null; }, get clock() { return G.session.active ? '20:50' : null; },
    get objective() { return G.session.active ? OBJ[st.objective] : null; }, get markers() { mk.length = 0; if (G.session.active) for (const m of OBJ[st.objective]._m) mk.push(m); return mk; },
    get journal() { return G.journal; }, restart() {}, restartCheckpoint() {}, start() {}, complete() {}, _fake: true };
  G.checkpoints ||= { get last() { return { id: 'm2:gate', mission: 'm2', at: Date.now() }; }, hasSave: () => true, summary: () => ({ mission: 'm2', title: 'Dead Air', step: 1, text: OBJ[0].text, at: Date.now() }),
    load() { G.bus.emit('checkpoint', { id: 'm2:gate', mission: 'm2' }); return true; }, save() {}, rebooting: false, get rebootProgress() { return st.reboot || 0; }, _fake: true };
  G.interact ||= { get target() { return st.target; }, add: () => ({ remove() {} }), _fake: true };
  const wp = { action: 'overcharge', label: 'OVERCHARGE', key: 'Q', target: null, full: false, open: false };
  G.wrist ||= { isOpen: false, get prompt() { wp.key = G.input.label('wrist') || 'Q'; wp.target = st.shielded; wp.action = st.shielded ? 'decrypt' : 'overcharge'; wp.label = st.shielded ? 'DECRYPT AEGIS-01' : 'OVERCHARGE'; wp.full = G.charge.cores >= G.charge.max; return wp; }, _fake: true };
  G.enemies ||= { list: [{ pos: vec(-48, 0, 28), alive: true, type: 'trooper' }, { pos: vec(-70, 0, 52), alive: true, type: 'aegis' }, { pos: vec(-40, 0, 60), alive: true, type: 'drone' }], shieldedTarget: () => st.shielded, alive: () => 3, _fake: true };
  G.economy ||= { credits: 420, add() {}, spend: () => true, _fake: true };
  G.inventory ||= { items: { medkit: 2, relay_key: 1 }, list: () => [{ id: 'medkit', name: 'Medkit', desc: 'Restores 60 health.', kind: 'consumable', count: 2, max: 3 }, { id: 'relay_key', name: 'Relay Station Keycard', desc: 'Opens the staff door on Kessler Avenue.', kind: 'key', count: 1, max: 99 }], count: (id) => ({ medkit: 2, relay_key: 1 })[id] || 0, _fake: true };
  G.achievements ||= { list: () => [
    { id: 'first_light', title: 'First Light', desc: 'Restore power to one zone.', unlocked: true }, { id: 'sharp', title: 'Clean Sheet', desc: 'Answer ten LINK problems in a row.', unlocked: true },
    { id: 'ghost', title: 'Unseen', desc: 'Cross Harbor Street without a machine raising the alarm.', unlocked: false }, { id: 'aegis', title: 'Key Breaker', desc: 'Decrypt an Aegis shield.', unlocked: false },
    { id: 'logs', title: 'Paper Trail', desc: 'Find every data log.', unlocked: false, progress: 3, goal: 6 }, { id: 'secret', title: 'Secret', desc: 'Hidden.', unlocked: false, hidden: true }], unlock() {}, _fake: true };
  G.math ||= { skills: SKILLS, report: fakeReport, setPrefs() {}, reset() {}, levelFor: () => 4, prefs: () => ({}), _fake: true };
  G.world ||= {};
  if (!G.world.map) G.world.map = { canvas: schematicCanvas(1024), bounds: [-128, -128, 128, 140], labels: [] };
  G.world.powered ||= (zone) => zone === 'oldtown' || zone === 'streets';
  G.world.zoneAt ||= (p) => (p.z > 31 && p.z < 49 ? 'streets' : p.z < -49 ? 'comms' : 'oldtown');
  if (G.charge.cores === 0) G.charge.set(st.cores);

  const fake = G.uiFake = {
    state: st,
    /** Patch fake state: set({ health, shield, ammo, spread, reloading, objective, weapon }). */
    set(patch) { Object.assign(st, patch); if ('cores' in patch) G.charge.set(patch.cores); return st; },
    /** Start a fake session in play mode with the virtual pointer lock (headless screenshots of the HUD). */
    play() { G.input.setVirtualLock(true); G.input.setContext('game'); if (!G.session.active) G.session.start({ dev: true }); else G.setMode('play'); },
    /** Named HUD situations for screenshots. */
    scene(name) {
      const b = G.bus, p = G.player;
      if (name === 'calm') { fake.set({ health: 100, shield: 100, ammo: 12, target: { id: 'door', prompt: 'Open the service door', key: G.input.label('interact'), hold: 0, progress: 0, locked: false } }); b.emit('zone:enter', { zone: 'oldtown' }); }
      if (name === 'combat') {
        fake.set({ health: 64, shield: 0, ammo: 4, spread: 1.6, target: null, shielded: { id: 9, type: 'aegis' }, objective: 1 });
        b.emit('player:shield', { state: 'broken' });
        b.emit('combat:state', { state: 'combat', hostiles: 3 });
        b.emit('player:damage', { amount: 14, from: vec(p.pos.x + 12, 1, p.pos.z - 2), kind: 'bullet', shield: 0, health: 64 });
        b.emit('player:damage', { amount: 6, from: vec(p.pos.x - 6, 1, p.pos.z + 9), kind: 'bullet', shield: 0, health: 64 });
        b.emit('hit:enemy', { enemy: {}, damage: 22, crit: true, shielded: false, destroyed: false });
        b.emit('pickup', { kind: 'credits', amount: 35, label: 'Credits' }); b.emit('pickup', { kind: 'ammo', amount: 12, label: 'Pulse cells' });
      }
      if (name === 'low') { fake.set({ health: 18, shield: 0, ammo: 0, reloading: true }); b.emit('player:damage', { amount: 20, from: vec(p.pos.x, 1, p.pos.z + 10), kind: 'melee', shield: 0, health: 18 }); b.emit('weapon:reload', { id: st.weapon }); }
      if (name === 'boss') { G.hud?.boss?.show({ name: 'AEGIS-01', sub: 'Castellan heavy unit', value: 0.62, shielded: true }); b.emit('combat:state', { state: 'combat', hostiles: 1 }); }
      if (name === 'radio') b.emit('radio', { who: 'JUNO', text: 'Relay, the tower panel is on the north face. Watch the drones on the roof, they hear everything.', duration: 6, color: '#ffb224' });
      if (name === 'feed') {
        b.emit('ui:toast', { text: 'Power restored: Old Town', kind: 'good' }); b.emit('checkpoint', { id: 'm2.gate', mission: 'm2' });
        b.emit('objective', { text: OBJ[1].text }); b.emit('achievement', { id: 'first_light', title: 'First Light' });
      }
      if (name === 'mission') b.emit('mission:start', { id: 'm2', title: 'Dead Air', brief: MISSIONS[1].brief });
      if (name === 'complete') b.emit('mission:complete', { id: 'm2', title: 'Dead Air', reward: { credits: 250 }, optional: { done: 1, total: 1 }, downs: 0 });
      if (name === 'down') { fake.set({ health: 0, reboot: 0.45 }); b.emit('player:down', { pos: p.pos }); b.emit('checkpoint:reboot', { seconds: 3, kind: 'down', text: null }); }
      if (name === 'cinematic') { b.emit('cinematic:start', { letterbox: true, skippable: true }); b.emit('radio', { who: 'DR. VENN', text: 'If anyone can hear this: the demand table is wrong. It is not an attack.', duration: 6, color: '#5fd4ff' }); }
      return name;
    },
  };
  return fake;
}
