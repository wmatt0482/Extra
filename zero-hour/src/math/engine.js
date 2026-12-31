// ZERO HOUR math engine (stream MATH, docs/CONTRACTS.md 5.10). Publishes G.math: the skill catalogue, problem
// generation, answer checking, the adaptive learner model, spaced repetition and the parent report.
// Pure logic: no DOM, no three. `createMath()` also runs under node (tools/math-tests.mjs).
//
// Clock note: the engine never times gameplay. The `now` function (Date.now by default) is read only to date the
// day log and to space reviews across real calendar days, which is what a learning record needs.
import { clamp } from './num.js';
import { randomSeed } from './rng.js';
import { SKILLS, SKILL, SKILL_LIST, STRANDS, makeProblem, problemFromId, parseId } from './catalog.js';
import { check as checkAnswer } from './check.js';
import { defaults, repair, skillState, expectedLevel, mastery, applyAnswer, placementSignal, logDay, logMiss, effectiveGrade } from './learner.js';
import { QUICK, DEEP, addMiss, reviewAnswered, dueItem, reviewSpec, pickSkill, pickLevel } from './scheduler.js';
import { buildReport } from './report.js';

/** New problems asked between two reviews, so reviews never take more than a third of the questions. */
const REVIEW_GAP = 2;
const PREF_DEFAULTS = { combat: 'standard', mathGrade: 4, mathAuto: true, mathDistance: 200, assist: 'auto', skills: [] };
/** Ids other streams guessed before the catalogue existed, mapped to the real skill. */
const ALIASES = {
  'mul.facts': 'mul.mixed', 'mul.tables': 'mul.mixed', 'mul.multi': 'mul.multidigit', 'add.multi': 'add.3digit', 'add.column': 'add.3digit', 'sub.multi': 'sub.3digit',
  'frac.addsub': 'frac.addsub.like', 'frac.add': 'frac.addsub.like', 'frac.of': 'frac.ofquantity', 'frac.basic': 'frac.equiv', 'geo.angles': 'geo.angles.line', 'geom.angles': 'geo.angles.line',
  'geo.triangle': 'geo.angles.triangle', 'geo.area': 'geo.area.rect', 'pattern.seq': 'alg.sequences', 'alg.patterns': 'alg.sequences', 'pattern.rule': 'alg.sequences', 'ratio.share': 'ratio.equiv',
  'ratio.basic': 'ratio.equiv', 'meas.rates': 'ratio.unitrate', 'pct.of': 'pct.ofquantity', 'dec.mul': 'dec.multiply', 'dec.div': 'dec.divide', 'alg.equations': 'alg.onestep', 'ops.bodmas': 'ops.order', 'ops.pemdas': 'ops.order',
};
const STRAND_BY_NAME = new Map(STRANDS.flatMap((s) => [[s.id, s.id], [s.name.toLowerCase(), s.id]]));

/**
 * Create a math engine.
 * @param {object} [deps]
 * @param {object} [deps.save] G.save (profiles with slices). Missing or blocked storage: state lives in memory.
 * @param {object} [deps.bus] G.bus. Missing: no events.
 * @param {() => number} [deps.now] epoch milliseconds (injectable for tests)
 * @param {() => number} [deps.random] 0..1 (injectable for tests)
 * @returns {object} the G.math API
 */
export function createMath({ save = null, bus = null, now = Date.now, random = Math.random } = {}) {
  let memory = defaults(), memoryPrefs = structuredClone(PREF_DEFAULTS);
  let sess, warned = false;
  const newSession = () => { sess = { asked: 0, lastSkills: [], prompts: [], sinceReview: REVIEW_GAP, asks: new Map(), links: new Map(), out: new Map() }; };
  newSession();
  const rint = (a, b) => a + Math.floor(random() * (b - a + 1));
  const hasProfile = () => { try { return !!(save && (!save.active || save.active())); } catch { return false; } };

  /** Learner state of the active profile (memory when there is no profile or no save system). */
  function state() {
    if (hasProfile()) {
      try { return repair(save.slice('math', defaults())); }
      catch (e) { if (!warned) { warned = true; console.warn('[math] save unavailable, keeping progress in memory:', e?.message || e); } }
    }
    return memory;
  }
  function prefSlice() {
    if (hasProfile()) { try { return save.slice('prefs', PREF_DEFAULTS); } catch { /* fall through */ } }
    return memoryPrefs;
  }
  const commit = () => { try { save?.commit?.(); } catch { /* storage blocked: progress stays in memory */ } };

  /** Parent preferences: { grade 2..8, auto, skills: [ids], workingGrade }. */
  function prefs() {
    const p = prefSlice();
    const grade = clamp(Math.round(Number(p.mathGrade) || 5), 2, 8), auto = p.mathAuto !== false;
    const skills = Array.isArray(p.skills) ? p.skills.filter((id) => SKILL.has(id)) : [];
    return { grade, auto, skills, workingGrade: effectiveGrade(state(), grade, auto, SKILLS) };
  }
  /**
   * Change parent preferences. Only the keys given are changed.
   * @param {{ grade?: number, auto?: boolean, skills?: string[] }} patch
   */
  function setPrefs(patch = {}) {
    const p = prefSlice();
    if (patch.grade != null && Number.isFinite(Number(patch.grade))) p.mathGrade = clamp(Math.round(Number(patch.grade)), 2, 8);
    if (patch.auto != null) p.mathAuto = !!patch.auto;
    if (Array.isArray(patch.skills)) p.skills = [...new Set(patch.skills.map(resolveSkill).filter(Boolean))];
    commit();
    return prefs();
  }

  /** Real skill id for an id or a known alias, or null. */
  function resolveSkill(id) {
    if (typeof id !== 'string') return null;
    if (SKILL.has(id)) return id;
    return ALIASES[id] || null;
  }
  const resolveStrand = (s) => (typeof s === 'string' ? STRAND_BY_NAME.get(s.toLowerCase()) || null : null);

  /** Current level 1..10 of a skill for the active profile. */
  function levelFor(skillId) {
    const id = resolveSkill(skillId), p = prefs();
    if (!id) return clamp(p.workingGrade - 1, 1, 10);
    return clamp(Math.round(expectedLevel(state(), SKILL.get(id), p.grade)), 1, 10);
  }

  /**
   * A problem for a skill at a level. Deterministic for a given seed; does not touch the learner model.
   * @param {string} skillId
   * @param {number} [level] 1..10 (default: the profile's level for the skill)
   * @param {number} [seed] (default: random)
   * @param {{ quick?: boolean, deep?: boolean, kind?: string }} [opts]
   */
  function generate(skillId, level, seed, opts) {
    const id = resolveSkill(skillId);
    if (!id) throw new Error(`[math] unknown skill "${skillId}"`);
    return makeProblem(id, level ?? levelFor(id), seed ?? randomSeed(random), opts);
  }

  function fresh(skillId, level, opts, avoid) {
    let p = null;
    for (let i = 0; i < 7; i++) {
      p = makeProblem(skillId, level, randomSeed(random), opts);
      if (p.prompt !== avoid && !sess.prompts.includes(p.prompt)) break;
    }
    return p;
  }

  /**
   * The next problem to ask.
   * @param {object} [o]
   * @param {string} [o.context] 'overcharge' | 'decrypt' (quick, single step), 'terminal' (may be multi-step), or 'cache' | 'deal' | 'shop' | 'custom'
   * @param {string} [o.skill] ask this skill
   * @param {string} [o.strand] ask from this strand (id or display name)
   * @param {number} [o.level] force a level (default: adaptive)
   * @param {boolean} [o.review] false: never return a spaced-repetition review
   * @returns {object} Problem
   */
  function next(o = {}) {
    const context = typeof o.context === 'string' && o.context ? o.context : 'custom';
    const S = state(), p = prefs(), t = now();
    const quick = QUICK.has(context), deep = DEEP.has(context);
    const wantSkill = resolveSkill(o.skill), wantStrand = wantSkill ? null : resolveStrand(o.strand);
    let problem = null;

    if (o.review !== false && o.level == null && sess.sinceReview >= REVIEW_GAP) {
      const item = dueItem(S, t, { quick, skill: wantSkill, strand: wantStrand, skip: (it) => sess.out.has(it.key) && sess.asked - sess.out.get(it.key) < 3 });
      if (item) {
        const spec = reviewSpec(item, S.skills[item.skill]);
        problem = spec.seed ? makeProblem(spec.skill, spec.level, spec.seed, spec.opts) : fresh(spec.skill, spec.level, spec.opts, item.prompt);
        problem.review = { stage: item.stage, misses: item.misses, key: item.key };
        sess.links.set(problem.id, item.key);
        sess.out.set(item.key, sess.asked);
      }
    }
    if (!problem) {
      const skill = wantSkill ? SKILL.get(wantSkill)
        : pickSkill(S, { grade: p.grade, auto: p.auto, chosen: p.skills, strand: wantStrand, context, lastSkills: sess.lastSkills, now: t, random }).skill;
      const level = o.level != null ? clamp(Math.round(Number(o.level) || 1), 1, 10) : pickLevel(S, skill, p.grade, context, random);
      problem = fresh(skill.id, level, { quick, deep });
      sess.sinceReview++;
    } else sess.sinceReview = 0;

    sess.asked++;
    sess.lastSkills.unshift(problem.skill); sess.lastSkills.length = Math.min(sess.lastSkills.length, 4);
    sess.prompts.push(problem.prompt); if (sess.prompts.length > 12) sess.prompts.shift();
    sess.asks.set(problem.id, { n: 0, wrong: [], lastMs: 0, hints: 0, done: false });
    problem.context = context;
    bus?.emit?.('math:asked', { problem, context });
    return problem;
  }

  function askOf(problem) {
    const id = String(problem?.id ?? '');
    let a = sess.asks.get(id);
    if (!a || a.done) {
      a = { n: 0, wrong: [], lastMs: 0, hints: 0, done: false };
      sess.asks.set(id, a);
      if (sess.asks.size > 300) for (const k of sess.asks.keys()) { sess.asks.delete(k); if (sess.asks.size <= 200) break; }   // oldest first
    }
    return a;
  }

  /**
   * Check a typed answer. Forgiving about form, strict about value.
   * @returns {{ correct: boolean, canonical: string, close?: string, near?: string, nudge?: string, empty?: boolean, invalid?: boolean }}
   *   close: right value in the wrong form (a sentence to show; not a miss). near: wrong, but one slip away.
   */
  function check(problem, input) {
    const res = checkAnswer(problem, input);
    if (!res.correct && !res.close && !res.empty && !res.invalid && problem?.id != null) {
      const a = askOf(problem), text = String(input ?? '').trim().slice(0, 16);
      if (text && !a.wrong.includes(text)) a.wrong.push(text);
    }
    return res;
  }

  /**
   * Record an answer. Call it for every submitted answer: the first one per problem counts toward accuracy and
   * moves the level; a later correct one marks the problem as corrected.
   * @param {object} problem the Problem that was asked (one of ours, or another stream's Problem-shaped object)
   * @param {{ correct: boolean, ms?: number, hints?: number, context?: string, input?: string }} r
   *   ms: time since the problem was shown; hints: hints shown so far; input: what was typed (optional)
   * @returns {{ first: boolean, level: number, levelChange: number, mastery: number, streak: number, review: string|null }}
   *   review: 'queued' (a miss was put on the review list), or what happened to the review item: 'advanced' | 'retired' | 'reset' | 'dropped'
   */
  function record(problem, r = {}) {
    if (!problem || typeof problem !== 'object') return null;
    const S = state(), p = prefs(), t = now();
    const correct = !!r.correct, context = r.context || problem.context || 'custom';
    const ms = Number.isFinite(r.ms) && r.ms > 0 ? r.ms : 0, hints = Math.max(0, r.hints | 0);
    const a = askOf(problem), first = a.n === 0;
    a.n++;
    if (!correct && r.input != null) { const text = String(r.input).trim().slice(0, 16); if (text && !a.wrong.includes(text)) a.wrong.push(text); }
    const stepMs = clamp(ms >= a.lastMs ? ms - a.lastMs : ms, 0, 300000), stepHints = Math.max(0, hints - a.hints);
    a.lastMs = ms; a.hints = Math.max(a.hints, hints);

    const skillId = resolveSkill(problem.skill), skill = skillId ? SKILL.get(skillId) : null;
    const mine = !!parseId(problem.id);
    const st = skill ? skillState(S, skillId, p.grade) : null;
    let change = 0, review = null;

    if (first) {
      S.count++; if (correct) S.correct++;
      S.streak = correct ? S.streak + 1 : 0; if (S.streak > S.best) S.best = S.streak;
      const c = (S.ctx[context] ||= { n: 0, c: 0 }); c.n++; if (correct) c.c++;
      const key = sess.links.get(String(problem.id)), item = key ? S.queue.find((it) => it.key === key) : null;
      if (st) {
        const placing = st.n < 4 && mine && !item;
        const res = applyAnswer(st, skill, { correct, ms, hints, level: problem.level, timed: mine && !DEEP.has(context) }, t);
        change = res.delta;
        if (placing) placementSignal(S, correct, res.pace, hints);
      } else { S.other.n++; if (correct) S.other.c++; }
      if (key) { sess.links.delete(String(problem.id)); sess.out.delete(key); }
      if (item) review = reviewAnswered(S, item, correct, a.wrong, t, rint);
      else if (!correct && skill) review = addMiss(S, { ...problem, skill: skillId }, a.wrong, t, rint) ? 'queued' : null;
      if (!correct && problem.prompt) logMiss(S, { ...problem, skill: skillId || String(problem.skill || 'other') }, a.wrong, t);
      if (correct) a.done = true;
    } else if (correct) {
      S.fixed++; if (st) st.fixed = (st.fixed || 0) + 1;
      a.done = true;
    } else if (problem.prompt && a.wrong.length) {
      const m = S.missed[`${skillId || String(problem.skill || 'other')}|${problem.prompt}`];
      if (m) for (const w of a.wrong) if (!m.wrong.includes(w)) m.wrong.push(w);
    }
    S.hints += stepHints; S.ms += stepMs; S.last = t;
    logDay(S, t, { first, correct, ms: stepMs, hints: stepHints });
    commit();

    const out = { first, level: st ? clamp(Math.round(st.lvl), 1, 10) : levelFor(null), levelChange: change, mastery: mastery(st), streak: S.streak, review };
    bus?.emit?.('math:answered', { problem, correct, ms, hints, context, first, skill: skillId, level: out.level, mastery: out.mastery, streak: out.streak });
    return out;
  }

  /** Hint number `step` (0 is the first) for a problem, or null when there are no more. */
  function hint(problem, step = 0) {
    const h = problem?.hints, i = Math.floor(Number(step) || 0);
    return Array.isArray(h) && i >= 0 && i < h.length ? h[i] : null;
  }

  /** Dashboard data for parents (see README.md). */
  function report() {
    const p = prefs();
    return buildReport(state(), { now: now(), grade: p.grade, auto: p.auto, chosen: p.skills });
  }

  /** Erase the active profile's learning record (levels, history, review queue). Preferences are kept. */
  function reset() {
    newSession();
    memory = defaults();
    if (hasProfile()) { try { save.resetSlice('math', defaults()); } catch { /* storage blocked */ } }
  }

  bus?.on?.('profile:changed', newSession);

  return {
    /** [{ id, name, strand, strandId, grade }]: `strand` is the display name. */
    skills: SKILL_LIST,
    /** [{ id, name }] in teaching order. */
    strands: STRANDS.map((s) => ({ id: s.id, name: s.name })),
    next, generate, check, record, hint, levelFor, prefs, setPrefs, report, reset,
    /** Rebuild a problem from its id (saved puzzles, review items). Null for ids that are not ours. */
    fromId: problemFromId,
    /** Forget the in-memory session (recent problems, pending links). Saved progress is untouched. */
    newSession,
  };
}

/** The system registered in src/main.js. */
export default {
  name: 'math',
  always: false,
  /** Publish G.math. Needs nothing but (optionally) G.save and G.bus. */
  init(G) { G.math = createMath({ save: G.save, bus: G.bus }); },
  start(G) { G.math?.newSession(); },
  reset(G) { G.math?.newSession(); },
};
