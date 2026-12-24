// ZERO HOUR math engine: what to ask next. Two jobs: the spaced-repetition queue for missed problems, and the
// weighted draw of a skill when nothing is due. Pure logic, node-safe; the caller passes the clock and the
// random source.
import { clamp } from './num.js';
import { SKILL, SKILLS, expectedSeconds, quickMax, parseId, stepProfile } from './catalog.js';
import { mastery, recentAccuracy, expectedLevel, abilityOffset, effectiveGrade, dayStart, MASTERED } from './learner.js';

/** Contexts that need a quick single-step problem (in slow motion: combat, and position checks on the move). */
export const QUICK = new Set(['overcharge', 'decrypt', 'travel']);
/** Contexts that may take a harder multi-step problem. */
export const DEEP = new Set(['terminal']);
/** Skill and strand preferences of a context when the caller names none. */
const AFFINITY = {
  deal: { strand: { percent: 5, decimals: 2.5, muldiv: 1.5 }, skill: { 'ratio.unitrate': 4, 'pct.discount': 2 } },
  shop: { strand: { percent: 5, decimals: 2.5, muldiv: 1.5 }, skill: { 'ratio.unitrate': 4, 'pct.discount': 2 } },
};

// ---------------------------------------------------------------------------------------------
// Spaced repetition. A missed problem comes back, further apart each time:
//   stage 1  a variant (same skill, same template, new numbers) after 2 to 4 other problems
//   stage 2  the very same problem 8 to 12 problems later
//   stage 3  a variant on the next calendar day
//   stage 4  a variant three days after that
//   stage 5  the very same problem a week after that
// A problem missed once retires after stage 3. One missed again along the way goes back to stage 1, is asked one
// level easier for each further miss, and then runs all five stages, so the review time goes to what the child
// finds hardest. A problem missed four times is let go: the skill's level has dropped by then and ordinary
// practice rebuilds it.
// Reviews take at most one question in three (the engine leaves two new problems between them). When more is due
// than fits, the first re-ask comes first, then reviews from earlier days, then the same-day second look.
export const STAGES = [null, { variant: true, gap: [2, 4] }, { variant: false, gap: [8, 12] }, { variant: true, days: 1 }, { variant: true, days: 3 }, { variant: false, days: 7 }];
const QUEUE_MAX = 40;
/** Misses after which a problem is dropped from the queue as too hard for now. */
const GIVE_UP = 4;
/** Last stage an item has to pass before it retires. */
export const lastStage = (item) => (item.misses >= 2 ? STAGES.length - 1 : 3);

/** Order in which due reviews are served: lower first. */
const serveRank = (it) => (it.stage === 1 ? 0 : it.dueT ? 1 : 2);
/** Which item to let go when the queue is full: higher goes first (same-day second looks, then the most reviewed, then the oldest). */
const dropRank = (it) => (it.stage === 2 ? 1e6 : it.stage * 1e5) + (it.stage === 1 ? it.misses * 1e4 : 0) - it.added / 1e9;

function schedule(S, item, now, rint) {
  const st = STAGES[item.stage];
  if (st.gap) { item.dueN = S.count + rint(st.gap[0], st.gap[1]); item.dueT = 0; }
  else { item.dueN = 0; item.dueT = dayStart(now, st.days); }
}

/**
 * Queue a missed problem for review (or send an existing item back to the start).
 * @param {object} S learner state
 * @param {object} problem the problem that was missed
 * @param {string[]} wrong what the child typed
 * @param {number} now epoch ms
 * @param {(a: number, b: number) => number} rint random integer in [a, b]
 * @returns {object|null} the queue item, or null when the problem cannot be re-asked
 */
export function addMiss(S, problem, wrong, now, rint) {
  if (!SKILL.has(problem.skill)) return null;
  const q = parseId(problem.id);
  const level = clamp(Math.round(Number(problem.level) || 1), 1, 10);
  const kind = q ? problem.kind || null : null;
  const key = `${problem.skill}|${level}|${kind || '*'}`;
  let item = S.queue.find((it) => it.key === key);
  if (item) {
    item.misses++; item.stage = 1;
  } else {
    item = { key, skill: problem.skill, level, kind, steps: problem.steps || 1, mode: q ? (q.opts.quick ? 'q' : q.opts.deep ? 'd' : '') : '', seed: q ? q.seed : 0,
      stage: 1, dueN: 0, dueT: 0, misses: 1, prompt: String(problem.prompt || ''), answer: String(problem.answer ?? ''), unit: problem.unit || '', wrong: [], added: now };
    S.queue.push(item);
    if (S.queue.length > QUEUE_MAX) {                               // full: let go of the review that matters least
      let drop = 0;
      for (let i = 1; i < S.queue.length - 1; i++) if (dropRank(S.queue[i]) > dropRank(S.queue[drop])) drop = i;
      S.queue.splice(drop, 1);
    }
  }
  for (const w of wrong || []) { const t = String(w).trim().slice(0, 16); if (t && !item.wrong.includes(t)) item.wrong.push(t); }
  if (item.wrong.length > 6) item.wrong = item.wrong.slice(-6);
  schedule(S, item, now, rint);
  return item;
}

/**
 * A review problem was answered (first try). Moves the item along its schedule.
 * @returns {'advanced'|'retired'|'reset'|'dropped'}
 */
export function reviewAnswered(S, item, correct, wrong, now, rint) {
  if (!correct) {
    item.misses++; item.stage = 1;
    for (const w of wrong || []) { const t = String(w).trim().slice(0, 16); if (t && !item.wrong.includes(t)) item.wrong.push(t); }
    if (item.misses >= GIVE_UP) { const i = S.queue.indexOf(item); if (i >= 0) S.queue.splice(i, 1); return 'dropped'; }
    schedule(S, item, now, rint);
    return 'reset';
  }
  item.stage++;
  if (item.stage > lastStage(item)) {
    const i = S.queue.indexOf(item);
    if (i >= 0) S.queue.splice(i, 1);
    S.retired++;
    return 'retired';
  }
  schedule(S, item, now, rint);
  return 'advanced';
}

/** Is this item due at `now`? */
export const isDue = (S, item, now) => (item.dueT ? now >= item.dueT : S.count >= item.dueN);

/**
 * The review item to ask now, or null.
 * @param {object} S learner state
 * @param {number} now epoch ms
 * @param {{ quick?: boolean, skill?: string, strand?: string, skip?: (item: object) => boolean }} f
 */
export function dueItem(S, now, f = {}) {
  let best = null;
  for (const it of S.queue) {
    if (!isDue(S, it, now)) continue;
    const skill = SKILL.get(it.skill);
    if (!skill) continue;
    if (f.skill && it.skill !== f.skill) continue;
    if (f.strand && skill.strand !== f.strand) continue;
    if (f.quick && (it.steps > 1 || it.level > quickMax(skill))) continue;
    if (f.skip && f.skip(it)) continue;
    if (!best || serveRank(it) < serveRank(best) || (serveRank(it) === serveRank(best) && (it.dueN || it.dueT) < (best.dueN || best.dueT))) best = it;
  }
  return best;
}

/**
 * How to build the problem for a review item: { skill, level, seed|null (null = new numbers), opts }.
 * The first re-ask is at the level the problem was missed at. Each further miss makes it one level easier, and
 * it never sits more than one level above the child's current level for the skill.
 * @param {object} item queue item
 * @param {object} [st] the skill's learner record
 */
export function reviewSpec(item, st) {
  const stage = STAGES[item.stage] || STAGES[1];
  const cap = st ? clamp(Math.round(st.lvl) + 1, 1, 10) : 10;
  const level = Math.min(clamp(item.level - (item.misses - 1), 1, 10), cap);
  const same = !stage.variant && item.seed > 0 && level === item.level;
  return { skill: item.skill, level, seed: same ? item.seed : null, opts: { quick: item.mode === 'q', deep: item.mode === 'd', kind: same ? null : item.kind || null } };
}

// ---------------------------------------------------------------------------------------------
// Choosing a skill when no review is due.

/** Share of the draw given to each grade distance (skill grade minus working grade). */
const bandShare = (d, auto, behind) => (d === 0 ? 0.5 : d === -1 ? 0.25 : d === -2 ? 0.12 : d < -2 ? 0.08 : d === 1 ? (auto ? (behind ? 0.02 : 0.08) : 0.012) : 0);
/** Per-skill band weight when one strand is forced: the same preference, but no skill of the strand is ruled out. */
const strandBand = (d, auto, behind) => Math.max(bandShare(d, auto, behind), d > 0 ? 0.02 / d : 0.02);
const far = (st) => !!st && st.n >= 3 && st.lvl <= 1.5 && (recentAccuracy(st, 8) ?? 1) < 0.5;       // far too hard right now
const struggling = (st) => !!st && st.n >= 4 && st.lvl <= 2 && (recentAccuracy(st, 8) ?? 1) < 0.6;
/** Highest level at or below L (and the quick cap) that has a single-step template; 0 when the skill has none. */
export function quickLevel(skill, L) {
  const single = stepProfile(skill.id).single;
  for (let l = Math.min(Math.round(L), quickMax(skill)); l >= 1; l--) if (single[l]) return l;
  return 0;
}

/**
 * Weighted draw of the next skill.
 * @param {object} S learner state
 * @param {object} o
 * @param {number} o.grade grade chosen by the parent (2..8)
 * @param {boolean} o.auto adapt the grade band automatically
 * @param {string[]} o.chosen parent-selected skill ids (empty: use the grade band)
 * @param {string} [o.strand] restrict to one strand id
 * @param {string} [o.context] calling context
 * @param {string[]} [o.lastSkills] skills of the most recent problems, newest first
 * @param {number} o.now epoch ms
 * @param {() => number} o.random
 * @returns {{ skill: object, weights: Array<[string, number]> }}
 */
export function pickSkill(S, o) {
  const g = effectiveGrade(S, o.grade, o.auto, SKILLS), offset = abilityOffset(S, o.grade), behind = offset <= -0.75;   // behind: stop probing the grade above
  const chosen = (o.chosen || []).filter((id) => SKILL.has(id));
  const quick = QUICK.has(o.context), deep = DEEP.has(o.context);
  const level = (s) => expectedLevel(S, s, o.grade, offset);
  let pool = SKILLS, mode = 'band';
  if (o.strand) { pool = SKILLS.filter((s) => s.strand === o.strand); mode = 'strand'; }
  else if (chosen.length) { pool = chosen.map((id) => SKILL.get(id)); mode = 'chosen'; }
  if (!pool.length) { pool = SKILLS; mode = 'band'; }
  if (quick) { const ok = pool.filter((s) => quickLevel(s, level(s)) > 0); if (ok.length) pool = ok; }   // combat: skills with a single-step question at the child's level

  // static weights: the grade band (each grade distance gets a fixed share, however many skills it holds) and,
  // inside it, strands with many skills (the times tables) scaled back so they do not crowd out the rest
  const perStrand = new Map(), groupSum = new Map(), stat = new Map();
  for (const s of pool) if (mode !== 'band' || bandShare(s.grade - g, o.auto, behind) > 0) perStrand.set(s.strand, (perStrand.get(s.strand) || 0) + 1);
  for (const s of pool) {
    const d = s.grade - g;
    let w = mode === 'chosen' ? 1 : mode === 'strand' ? strandBand(d, o.auto, behind) : bandShare(d, o.auto, behind);
    if (w <= 0) continue;
    if (mode !== 'chosen') w /= Math.sqrt(perStrand.get(s.strand) || 1);
    stat.set(s.id, w);
    if (mode === 'band') { const key = Math.max(d, -3); groupSum.set(key, (groupSum.get(key) || 0) + w); }
  }
  if (mode === 'band') for (const s of pool) if (stat.has(s.id)) { const d = s.grade - g; stat.set(s.id, (stat.get(s.id) / groupSum.get(Math.max(d, -3))) * bandShare(d, o.auto, behind)); }

  const boost = new Map();                               // prerequisites of skills that are a struggle
  for (const s of pool) if (struggling(S.skills[s.id])) for (const p of s.pre || []) boost.set(p, 2);
  const last = o.lastSkills || [];
  const lastStrands = last.map((id) => SKILL.get(id)?.strand);
  const aff = AFFINITY[o.context];

  const weights = [];
  let total = 0;
  for (const s of pool) {
    let w = stat.get(s.id) || 0;
    if (w <= 0) continue;
    const st = S.skills[s.id], lvl = level(s);
    if (!st || !st.n) {
      w *= 0.9;
      if ((s.pre || []).some((p) => { const ps = S.skills[p], pd = SKILL.get(p); return pd && pd.grade >= g - 1 && (!ps || ps.n < 3 || mastery(ps) < 0.3); })) w *= 0.5;   // meet the groundwork first
    } else {
      const m = mastery(st);
      w *= 0.3 + 0.7 * (1 - m);
      if (far(st)) w *= 0.12; else if (struggling(st)) w *= 0.4;                // far too hard right now: ease off
      if (m >= MASTERED && o.now - st.last > 7 * 86400000) w *= 1.6;            // keep mastered skills alive
      if ((s.pre || []).some((p) => struggling(S.skills[p]))) w *= 0.4;
    }
    w *= boost.get(s.id) || 1;
    if (pool.length > 1) {
      if (last[0] === s.id) w *= 0.08; else if (last.slice(1, 3).includes(s.id)) w *= 0.35;
      if (!o.strand && perStrand.size > 1) { if (lastStrands[0] === s.strand) w *= 0.25; else if (lastStrands[1] === s.strand) w *= 0.6; }
    }
    if (quick) {
      const ql = quickLevel(s, lvl) || Math.min(Math.round(lvl), quickMax(s));
      w *= clamp((8 / expectedSeconds(s, ql)) ** 2, 0.05, 1.5);                 // short problems for combat
      if (lvl - ql > 1.5) w *= 0.3;                                             // capped far below the child's level: too easy to be worth asking
    } else if (deep) {
      w *= clamp(expectedSeconds(s, lvl) / 14, 0.6, 1.4);
      const multi = stepProfile(s.id).multi, L = clamp(Math.round(lvl), 1, 10);
      if (multi[L] || multi[Math.min(10, L + 1)]) w *= 2.5;                     // terminals favour multi-step work
    }
    if (aff && mode === 'band') w *= (aff.strand[s.strand] || 1) * (aff.skill[s.id] || 1);
    weights.push([s.id, w]);
    total += w;
  }
  if (!weights.length) {                                 // nothing in band (cannot happen with the shipped catalogue): nearest grade
    const s = pool.slice().sort((a, b) => Math.abs(a.grade - g) - Math.abs(b.grade - g))[0];
    return { skill: s, weights: [[s.id, 1]] };
  }
  let x = o.random() * total, pick = weights[weights.length - 1][0];
  for (const [id, w] of weights) { x -= w; if (x < 0) { pick = id; break; } }
  return { skill: SKILL.get(pick), weights };
}

/**
 * Level to ask a skill at. The stored level is a fraction; 4.3 means level 4 most of the time and level 5 the rest.
 * Combat contexts step down to the nearest level that has a quick single-step question.
 * @returns {number} 1..10
 */
export function pickLevel(S, skill, grade, context, random) {
  const lvl = expectedLevel(S, skill, grade);
  const lo = Math.floor(lvl);
  let L = clamp(lo + (random() < lvl - lo ? 1 : 0), 1, 10);
  if (QUICK.has(context)) L = quickLevel(skill, L) || Math.min(L, quickMax(skill));
  return L;
}
