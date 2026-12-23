// Mission definitions: normalisation (fill defaults, give every step an id) and validation (catch typos and
// story-bible slips when a mission registers, not halfway through a playtest). The DSL itself: docs/MISSIONS.md.
import { validateCondition } from './conditions.js';

const MISSION_KEYS = new Set(['id', 'title', 'brief', 'order', 'time', 'timeAfter', 'clock', 'sector', 'start', 'trigger', 'requires', 'side', 'dev',
  'reward', 'ensure', 'optional', 'steps', 'setup', 'onStart', 'onComplete', 'onAbort', 'music']);
const STEP_KEYS = new Set(['id', 'text', 'marker', 'markerLabel', 'radio', 'enter', 'done', 'onDone', 'exit', 'checkpoint', 'sets', 'spawn', 'waves',
  'interact', 'pickups', 'ensure', 'music', 'time', 'clock', 'hint', 'hintAfter', 'timeLimit', 'fail', 'failText', 'pause', 'tasks', 'cinematic',
  'optional', 'at', 'skip', 'counter']);
const OPTIONAL_KEYS = new Set(['id', 'text', 'done', 'fail', 'from', 'until', 'marker', 'reward', 'onDone']);
const TASK_KEYS = new Set(['id', 'text', 'done', 'marker', 'onDone', 'checkpoint']);
const TIMES = new Set(['dusk', 'night', 'dawn']);
// Story bible: machines go offline, the player goes down and reboots. These words never reach the player.
const BANNED = /\b(kill(s|ed|ing|er|ers)?|die(s|d)?|dying|dead|death(s)?)\b/i;

function radioLines(r) {
  if (!r) return [];
  const src = Array.isArray(r) && typeof r[0] === 'string' ? [r] : Array.isArray(r) ? r : [r];
  const out = [];
  for (const l of src) {
    if (!l) continue;
    if (Array.isArray(l)) { const o = l[2] || {}; out.push({ who: l[0], text: String(l[1] ?? ''), at: o.at || 0, keep: !!o.keep, opts: o }); }
    else if (typeof l === 'object') out.push({ who: l.who, text: String(l.text ?? ''), at: l.at || 0, keep: !!l.keep, opts: l });
    else if (typeof l === 'string') out.push({ who: 'JUNO', text: l, at: 0, keep: false, opts: {} });
  }
  return out;
}

/** Fill in defaults. Returns a new object; hooks and condition specs are kept by reference. */
export function normalizeMission(def) {
  const m = { ...def };
  m.id = String(def.id);
  m.title = def.title || m.id;
  m.brief = def.brief || '';
  const num = parseInt((m.id.match(/\d+/) || [])[0], 10);
  m.order = def.order ?? (Number.isFinite(num) ? num : 99);
  m.time = def.time || 'night';
  m.start = def.start === undefined ? `${m.id}.start` : def.start;
  m.side = !!def.side; m.dev = !!def.dev;
  if (def.trigger === false) m.trigger = null;
  else { const t = def.trigger && typeof def.trigger === 'object' && !Array.isArray(def.trigger) && (def.trigger.at !== undefined || def.trigger.radius !== undefined || def.trigger.prompt !== undefined) ? def.trigger : { at: def.trigger };
    m.trigger = { at: t.at ?? m.start, radius: t.radius ?? 5, prompt: t.prompt || null }; }
  m.reward = def.reward || {};
  m.optional = (def.optional || []).map((o, i) => ({ ...o, id: o.id || `opt${i}` }));
  const seen = new Set();
  m.steps = (def.steps || []).map((s, i) => {
    const st = { ...s };
    st.id = s.id ? String(s.id) : `s${i}`;
    if (seen.has(st.id)) st.id = `${st.id}_${i}`;
    seen.add(st.id);
    st.text = s.text || '';
    st.radio = radioLines(s.radio);
    st.tasks = (s.tasks || []).map((t, k) => ({ ...t, id: t.id || `t${k}` }));
    st.interact = s.interact ? [].concat(s.interact) : [];
    st.pickups = s.pickups ? [].concat(s.pickups) : [];
    st.spawn = s.spawn ? (typeof s.spawn === 'string' ? [s.spawn] : Array.isArray(s.spawn) ? s.spawn : [s.spawn]) : [];
    st.hintAfter = s.hintAfter ?? 75;
    if (s.optional) for (const o of [].concat(s.optional)) m.optional.push({ ...o, id: o.id || `${st.id}.opt`, from: st.id, until: st.id });
    return st;
  });
  m.ready = m.steps.length > 0;          // a definition without steps is listed but cannot be started yet
  return m;
}

function strings(m) {
  const out = [['title', m.title], ['brief', m.brief]];
  m.steps.forEach((s, i) => {
    out.push([`step ${i} text`, s.text]);
    if (typeof s.hint === 'string') out.push([`step ${i} hint`, s.hint]); else if (Array.isArray(s.hint)) out.push([`step ${i} hint`, s.hint[1]]);
    if (s.failText) out.push([`step ${i} failText`, s.failText]);
    s.radio.forEach((l, k) => out.push([`step ${i} radio ${k}`, l.text]));
    s.tasks.forEach((t, k) => out.push([`step ${i} task ${k}`, t.text]));
    s.interact.forEach((t, k) => { if (typeof t.prompt === 'string') out.push([`step ${i} interact ${k}`, t.prompt]); });
  });
  m.optional.forEach((o, i) => out.push([`optional ${i}`, o.text]));
  return out;
}

/**
 * Check a normalised mission. Returns a list of problems; `errors` stop the mission from registering,
 * `warnings` are printed in dev.
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function validateMission(m, raw = m) {
  const errors = [], warnings = [];
  const w = `[${m.id}]`;
  if (!raw.id) errors.push('mission has no id');
  for (const k of Object.keys(raw)) if (!MISSION_KEYS.has(k)) warnings.push(`${w} unknown mission key "${k}"`);
  if (!TIMES.has(m.time)) warnings.push(`${w} time "${m.time}" is not one of dusk, night, dawn`);
  const ids = new Set(m.steps.map((s) => s.id));
  (raw.steps || []).forEach((s, i) => {
    const at = `${w} step ${i}${s.id ? ' (' + s.id + ')' : ''}`;
    for (const k of Object.keys(s)) if (!STEP_KEYS.has(k)) warnings.push(`${at}: unknown key "${k}"`);
    if (!s.text) warnings.push(`${at}: no objective text`);
    errors.push(...validateCondition(s.done, `${at} done`), ...validateCondition(s.fail, `${at} fail`));
    for (const t of s.tasks || []) { for (const k of Object.keys(t)) if (!TASK_KEYS.has(k)) warnings.push(`${at}: unknown task key "${k}"`); errors.push(...validateCondition(t.done, `${at} task ${t.id || ''}`)); if (!t.done) errors.push(`${at}: task "${t.id || t.text}" has no done condition`); }
    const auto = s.done !== undefined || s.waves || s.spawn || s.interact || s.cinematic || s.radio || (s.tasks || []).length;
    if (!auto) warnings.push(`${at}: nothing completes this step (no done, tasks, waves, spawn, interact, cinematic or radio). It needs ctx.complete()`);
    if (s.waves && !(s.waves.waves || s.waves.groups)?.length) errors.push(`${at}: waves needs a "waves" (or "groups") array`);
    if (s.time && !TIMES.has(s.time)) warnings.push(`${at}: time "${s.time}" is not one of dusk, night, dawn`);
    for (const fn of ['enter', 'onDone', 'exit', 'skip']) if (s[fn] !== undefined && typeof s[fn] !== 'function') errors.push(`${at}: ${fn} must be a function`);
  });
  m.optional.forEach((o, i) => {
    const at = `${w} optional ${i} (${o.id})`;
    for (const k of Object.keys(o)) if (!OPTIONAL_KEYS.has(k)) warnings.push(`${at}: unknown key "${k}"`);
    if (!o.text) warnings.push(`${at}: no text`);
    if (!o.done) errors.push(`${at}: no done condition`); else errors.push(...validateCondition(o.done, `${at} done`));
    if (o.from && !ids.has(o.from)) errors.push(`${at}: from "${o.from}" is not a step id`);
    if (o.until && !ids.has(o.until)) errors.push(`${at}: until "${o.until}" is not a step id`);
  });
  // pacing checks from docs/MISSIONS.md: a checkpoint before every fight and every puzzle
  let sinceCp = 0;
  m.steps.forEach((s, i) => {
    if (s.checkpoint || i === 0) sinceCp = 0; else sinceCp++;
    const fight = s.waves || s.spawn.length;
    if (fight && !s.checkpoint && i > 0) warnings.push(`${w} step ${i} (${s.id}) starts a fight without "checkpoint: true"`);
    if (sinceCp >= 5) { warnings.push(`${w} step ${i} (${s.id}): five steps since the last checkpoint`); sinceCp = 0; }
  });
  for (const [where, text] of strings(m)) if (typeof text === 'string' && BANNED.test(text)) errors.push(`${w} ${where}: "${text.match(BANNED)[0]}" is not allowed in player-facing text (story bible: machines go offline, the player goes down)`);
  return { errors, warnings };
}
