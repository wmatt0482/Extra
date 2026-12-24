// ZERO HOUR math engine: the learner model. One plain JSON object per profile (save slice 'math') holding, for
// every skill, attempts, first-try accuracy, streak, pace, an adaptive level and a mastery estimate, plus a day
// log, the review queue and the most-missed problems. Pure logic, node-safe; nothing here reads a clock or
// random source by itself.
import { clamp } from './num.js';
import { SKILL, expectedSeconds } from './catalog.js';

/** Version of the saved `math` slice layout. */
export const VERSION = 1;
/** Level at which a skill counts as fluent; levels above it are stretch. */
export const FLUENT_LEVEL = 7;
/** Mastery estimate at or above which a skill is reported as mastered. */
export const MASTERED = 0.8;

/** Fresh learner state (the default value of the 'math' slice). */
export const defaults = () => ({
  v: VERSION,
  skills: {},        // id -> { n, c, streak, best, avgMs, acc, lvl, last, recent, hist, fixed, assisted }
  days: {},          // 'YYYY-MM-DD' -> { n, c, ms, h }
  queue: [],         // spaced-repetition items (scheduler.js)
  missed: {},        // 'skill|prompt' -> { skill, prompt, answer, unit, n, wrong: [], last }
  ctx: {},           // context -> { n, c }
  other: { n: 0, c: 0 },   // answers recorded against skills this engine does not know (other streams' puzzles)
  count: 0,          // first-try answers recorded (drives "after N other problems")
  correct: 0,
  fixed: 0,          // problems missed at first and then corrected
  hints: 0,
  ms: 0,
  streak: 0,
  best: 0,
  last: 0,           // epoch ms of the last recorded answer
  retired: 0,        // review items that completed their whole schedule
  shift: 0,          // running placement signal, in levels: how far first answers on new skills land from the starting guess
});

/** Make sure a loaded slice has every field (older or hand-edited saves). Returns the same object. */
export function repair(S) {
  const d = defaults();
  for (const k of Object.keys(d)) if (S[k] == null || typeof S[k] !== typeof d[k] || Array.isArray(S[k]) !== Array.isArray(d[k])) S[k] = d[k];
  return S;
}

/** Local calendar day of an epoch-ms time as 'YYYY-MM-DD'. */
export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Epoch ms of local midnight `days` days after the day containing `ms`. */
export function dayStart(ms, days = 0) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

/** Level a skill starts at for a child in `grade`: easy skills start high, new ones start low. */
export const startLevel = (skill, grade) => clamp(3 + 2 * (grade - skill.grade), 1, 8);

/**
 * How far this child's levels sit from the grade-based starting guess, in levels. Negative for a child working
 * below the chosen grade, positive for one working above it. It blends the quick placement signal (S.shift, moved
 * by every first answer on a new skill) with the mean gap of skills that have at least three answers; the settled
 * skills take over as they accumulate.
 */
export function abilityOffset(S, grade) {
  let sum = 0, n = 0;
  for (const id of Object.keys(S.skills)) {
    const st = S.skills[id], skill = SKILL.get(id);
    if (!skill || st.n < 3) continue;
    sum += st.lvl - (3 + 2 * (grade - skill.grade));
    n++;
  }
  return clamp((sum + 3 * (S.shift || 0)) / (n + 3), -4, 5);
}
/**
 * Feed one first answer on a skill still being placed into the placement signal. Four right answers balance one
 * miss, so the signal settles where new skills start at about four in five right.
 */
export function placementSignal(S, correct, pace, hints) {
  const d = correct ? (hints ? 0 : pace === 'fast' ? 0.2 : 0.1) : -0.4;
  S.shift = clamp((S.shift || 0) + d, -4, 3);
}
/** Level to expect for a skill: its stored level, or the starting guess moved by what other skills have shown. */
export function expectedLevel(S, skill, grade, offset = abilityOffset(S, grade)) {
  return S.skills[skill.id]?.lvl ?? clamp(startLevel(skill, grade) + offset, 1, 8);
}

/**
 * The record for one skill, created on first use.
 * @param {object} S learner state
 * @param {string} id skill id
 * @param {number} grade the child's grade (2..8), used only when the record is created
 * @param {boolean} [create] false: return a throwaway record instead of storing one
 */
export function skillState(S, id, grade, create = true) {
  let st = S.skills[id];
  if (!st) {
    const skill = SKILL.get(id);
    st = { n: 0, c: 0, streak: 0, best: 0, avgMs: 0, acc: 0.5, lvl: skill ? expectedLevel(S, skill, grade) : 3, last: 0, recent: '', hist: [], fixed: 0, assisted: 0 };
    if (create) S.skills[id] = st;
  }
  return st;
}

/** How much the numbers can be trusted yet: 0 with no answers, 0.86 after eight, 0.95 after twelve. */
export const confidence = (n) => 1 - Math.exp(-n / 4);
/** Mastery estimate 0..1: mostly the level reached, partly recent first-try accuracy, scaled by confidence. */
export function mastery(st) {
  if (!st || !st.n) return 0;
  const reach = clamp((st.lvl - 1) / (FLUENT_LEVEL - 1), 0, 1);
  return clamp(confidence(st.n) * (0.6 * reach + 0.4 * st.acc), 0, 1);
}
/** Share of the last answers (up to twelve) that were right on the first try, or null with no answers. */
export function recentAccuracy(st, span = 12) {
  const r = (st?.recent || '').slice(-span);
  if (!r.length) return null;
  let c = 0;
  for (const ch of r) if (ch === '1') c++;
  return c / r.length;
}
/** 'up' | 'flat' | 'down' from the level history and recent answers. */
export function trend(st) {
  const h = st?.hist || [];
  if (h.length < 4) return 'flat';
  const half = Math.floor(h.length / 2);
  const avg = (a) => a.reduce((p, c) => p + c, 0) / a.length;
  const d = avg(h.slice(half)) - avg(h.slice(0, half));
  return d > 0.35 ? 'up' : d < -0.35 ? 'down' : 'flat';
}
/** Plain status word for the dashboard. */
export function status(st) {
  if (!st || !st.n) return 'new';
  const m = mastery(st), ra = recentAccuracy(st, 8);
  if (m >= MASTERED) return 'mastered';
  if (st.n >= 4 && ra != null && ra < 0.6) return 'practice';
  return 'learning';
}

// Staircase steps, in levels. A miss costs about four ordinary right answers, so the level settles where about
// four answers in five are right. Fast answers push harder, slow or hinted ones barely at all.
const STEP = { fast: 0.22, steady: 0.14, slow: 0.06, hinted: 0.02, miss: -0.78, slip: -0.65 };
/** Answer time as a share of the expected time: under `fast` counts as fast, over `slow` as slow. */
export const PACE = { fast: 0.6, slow: 1.8 };

/**
 * Fold one first-try answer into a skill's record and move its level.
 * @param {object} st skill record (from skillState)
 * @param {object} skill skill definition
 * @param {{ correct: boolean, ms?: number, hints?: number, level?: number, timed?: boolean }} a
 *   level: the level the problem was asked at; timed false: ignore the pace (terminal steps)
 * @param {number} now epoch ms
 * @returns {{ delta: number, pace: 'fast'|'steady'|'slow'|null, from: number, to: number }}
 */
export function applyAnswer(st, skill, a, now) {
  const from = st.lvl;
  const asked = clamp(Number(a.level) || Math.round(st.lvl), 1, 10);
  const hints = Math.max(0, a.hints | 0);
  const expMs = expectedSeconds(skill, asked) * 1000;
  const ms = Number.isFinite(a.ms) && a.ms > 0 ? a.ms : null;
  const pace = !a.correct || ms == null || a.timed === false ? null : ms <= expMs * PACE.fast ? 'fast' : ms > expMs * PACE.slow ? 'slow' : 'steady';
  let delta;
  if (a.correct) {
    delta = hints > 0 ? STEP.hinted : STEP[pace || 'steady'];
    if (!hints) {
      if (st.n < 4) delta *= 2.5;                                  // placement: find the right level quickly
      else if (st.streak >= 6 && pace !== 'slow') delta *= 1.3;    // clearly too easy
    }
    if (asked < Math.round(st.lvl) - 1) delta *= 0.4;              // an easier-than-usual problem proves less
  } else {
    delta = st.streak >= 3 ? STEP.slip : STEP.miss;                // one slip after a good run costs less
    if (st.n < 4) delta = -1;
    if (asked > Math.round(st.lvl) + 1) delta *= 0.4;              // missing a stretch problem is no surprise
  }
  st.lvl = clamp(st.lvl + delta, 1, 10);
  st.n++;
  if (a.correct) st.c++;
  if (a.correct && hints) st.assisted = (st.assisted || 0) + 1;
  st.streak = a.correct ? Math.max(1, st.streak + 1) : Math.min(-1, st.streak - 1);
  if (st.streak > st.best) st.best = st.streak;
  const x = a.correct ? (hints ? 0.7 : 1) : 0;
  st.acc += Math.max(0.2, 1 / st.n) * (x - st.acc);
  if (a.correct && ms != null) st.avgMs = st.avgMs ? Math.round(st.avgMs + 0.25 * (Math.min(ms, expMs * 6) - st.avgMs)) : Math.round(Math.min(ms, expMs * 6));
  st.recent = (st.recent + (a.correct ? '1' : '0')).slice(-12);
  st.hist.push(Math.round(st.lvl * 10) / 10);
  if (st.hist.length > 12) st.hist.shift();
  st.last = now;
  return { delta: st.lvl - from, pace, from, to: st.lvl };
}

/** Add one answer to the day log. `first` false means a retry of a problem already counted. */
export function logDay(S, now, { first, correct, ms, hints }) {
  const key = dayKey(now);
  const d = (S.days[key] ||= { n: 0, c: 0, ms: 0, h: 0 });
  if (first) { d.n++; if (correct) d.c++; }
  d.ms += ms; d.h += hints;
  const keys = Object.keys(S.days);
  if (keys.length > 120) for (const k of keys.sort().slice(0, keys.length - 120)) delete S.days[k];
}

/** Remember a missed problem and what was typed, for the "most missed" list. */
export function logMiss(S, problem, wrong, now) {
  const key = `${problem.skill}|${problem.prompt}`;
  const m = (S.missed[key] ||= { skill: problem.skill, prompt: problem.prompt, answer: String(problem.answerText || problem.answer), unit: problem.unit || '', n: 0, wrong: [], last: 0 });
  m.n++; m.last = now;
  for (const w of wrong || []) { const t = String(w).trim().slice(0, 16); if (t && !m.wrong.includes(t)) m.wrong.push(t); }
  if (m.wrong.length > 6) m.wrong = m.wrong.slice(-6);
  const keys = Object.keys(S.missed);
  if (keys.length > 80) { keys.sort((a, b) => S.missed[a].last - S.missed[b].last); for (const k of keys.slice(0, keys.length - 80)) delete S.missed[k]; }
}

/** Consecutive calendar days with at least one answer, ending today or yesterday. */
export function dayStreak(S, now) {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const d = S.days[dayKey(dayStart(now, -i) + 43200000)];
    if (d && d.n > 0) n++;
    else if (i > 0) break;
  }
  return n;
}

/**
 * The grade the child is really working at. With auto off it is the grade the parent chose. With auto on it
 * moves at most two grades either way, on two kinds of evidence:
 *  - the ability offset: levels run two to a grade, so a child whose levels sit a level and a half or more away
 *    from the starting guess is working a grade away (three and a half: two grades);
 *  - the record at the grade itself: up while most of its skills are mastered, down while most of the skills
 *    tried are stuck at the bottom levels (and back up once the grade below is mastered).
 */
export function effectiveGrade(S, grade, auto, skills) {
  grade = clamp(Math.round(Number(grade) || 5), 2, 8);
  if (!auto) return grade;
  const at = (g) => skills.filter((s) => s.grade === g);
  const mastered = (g) => { const list = at(g); return list.length > 0 && list.filter((s) => mastery(S.skills[s.id]) >= 0.72).length / list.length >= 0.7; };
  const hard = (st) => st.lvl <= 2 && st.c / st.n < 0.65;                      // stuck at the bottom levels and still missing
  const struggle = (g) => { const tried = at(g).filter((s) => (S.skills[s.id]?.n || 0) >= 4); return tried.length >= 3 && tried.filter((s) => hard(S.skills[s.id])).length / tried.length >= 0.6; };
  let down = 0, up = 0;
  while (down < 2 && grade - down > 2 && struggle(grade - down) && !mastered(grade - down - 1)) down++;
  if (!down) while (up < 2 && grade + up < 8 && mastered(grade + up)) up++;
  const off = abilityOffset(S, grade), byOffset = off >= 3.5 ? 2 : off >= 1.5 ? 1 : off <= -3.5 ? -2 : off <= -1.5 ? -1 : 0;
  const step = byOffset > 0 ? Math.max(byOffset, up) : byOffset < 0 ? Math.min(byOffset, -down) : up - down;
  return clamp(grade + step, 2, 8);
}
