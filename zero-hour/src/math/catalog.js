// ZERO HOUR math engine: the skill catalogue and the problem factory.
// 76 skills for grades 2 to 8, each with ten difficulty levels. Generators live in gen/*.js; this module turns
// their raw output into the Problem object of the contract (docs/CONTRACTS.md 5.10). Pure logic, node-safe.
import { rng, hash } from './rng.js';
import { clamp, rat, ratFromDecimal, ratEq } from './num.js';
import { skills as arith } from './gen/arith.js';
import { skills as fractions } from './gen/fractions.js';
import { skills as decimals } from './gen/decimals.js';
import { skills as geometry } from './gen/geometry.js';
import { skills as algebra } from './gen/algebra.js';
import { skills as grade8 } from './gen/grade8.js';

/** Strands in teaching order. `tip` is a numeral-free method reminder used as a last-resort hint. */
export const STRANDS = [
  { id: 'addsub', name: 'Addition and subtraction', tip: 'Work one place at a time, and check by doing the opposite operation.' },
  { id: 'tables', name: 'Times tables', tip: 'Skip-count, or start from a fact you know and adjust it.' },
  { id: 'muldiv', name: 'Multiplication and division', tip: 'Break the numbers into friendly parts and work on one part at a time.' },
  { id: 'place', name: 'Place value and rounding', tip: 'Name the place of each digit before you do anything else.' },
  { id: 'fractions', name: 'Fractions', tip: 'The denominator is the size of the pieces; the numerator counts them.' },
  { id: 'decimals', name: 'Decimals', tip: 'Line up the decimal points and think about the value of each place.' },
  { id: 'percent', name: 'Percentages', tip: 'Percent means out of a hundred: find an easy percentage first and build from it.' },
  { id: 'ratio', name: 'Ratios and proportions', tip: 'Whatever you do to one part of a ratio, do to the other.' },
  { id: 'geometry', name: 'Geometry', tip: 'Sketch the shape, label what you know, then pick the rule that fits.' },
  { id: 'measure', name: 'Measurement', tip: 'Write the units down and make them match before you calculate.' },
  { id: 'ops', name: 'Order of operations', tip: 'Brackets, then powers, then multiply and divide, then add and subtract.' },
  { id: 'negatives', name: 'Negative numbers', tip: 'Picture the number line and decide which way you are moving.' },
  { id: 'algebra', name: 'Algebra', tip: 'Keep both sides balanced: undo one operation at a time.' },
  { id: 'powers', name: 'Powers and roots', tip: 'A power is repeated multiplication; a root undoes it.' },
];
const STRAND = new Map(STRANDS.map((s) => [s.id, s]));

/** Every skill definition (with its generator), in teaching order. */
const ALL = [...arith, ...fractions, ...decimals, ...geometry, ...algebra, ...grade8];
const ORDER = new Map(STRANDS.map((s, i) => [s.id, i]));
const FIRST = new Set(['mul.mixed']);                    // listed ahead of the single tables: it is the one other systems should pick for "multiplication facts"
/** Every skill definition, grouped by strand in teaching order. */
export const SKILLS = ALL.map((s, i) => [s, i]).sort((a, b) => ORDER.get(a[0].strand) - ORDER.get(b[0].strand) || FIRST.has(b[0].id) - FIRST.has(a[0].id) || a[1] - b[1]).map((e) => e[0]);
/** Skill id -> definition. */
export const SKILL = new Map(SKILLS.map((s) => [s.id, s]));
/** Public skill list of the contract: [{ id, name, strand, grade }]. `strand` is the display name (menus group by it); `strandId` is the stable id. */
export const SKILL_LIST = SKILLS.map((s) => Object.freeze({ id: s.id, name: s.name, strand: STRAND.get(s.strand).name, strandId: s.strand, grade: s.grade }));

/** Seconds a fluent answer is expected to take for this skill at this level (drives "fast" and "slow"). */
export function expectedSeconds(skill, level) {
  const [a, b] = skill.pace || [6, 25];
  return a + ((b - a) * (clamp(level, 1, 10) - 1)) / 9;
}
/** Longest expected answer time, in seconds, of a problem asked in combat. */
export const QUICK_SECONDS = 18;
/** Highest level that still suits a quick question in combat: the skill's own cap, and never slower than QUICK_SECONDS. */
export function quickMax(skill) {
  let L = skill.quickMax || 10;
  while (L > 1 && expectedSeconds(skill, L) > QUICK_SECONDS) L--;
  return L;
}

// ---------------------------------------------------------------------------------------------
// Hints must never hand over the answer. Any hint that states it is dropped and replaced by a method tip.

const NUM = /(?<![\d.])(\d+) (\d+)\/(\d+)(?![\d/])|(?<![\d./])(\d+)\/(\d+)(?![\d/])|(?<![\d.])\d+(?:\.\d+)?/g;
/**
 * Every number written in a text, as exact rationals: integers, decimals, a/b fractions and mixed numbers.
 * A fraction also yields its top and bottom, a mixed number its whole part. A minus sign glued to a number makes it negative.
 */
export function numbersIn(text) {
  const t = String(text).replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  const out = [];
  const signed = (v, at) => (t[at - 1] === '-' && (at < 2 || /[\s(=:,]/.test(t[at - 2])) ? { n: -v.n, d: v.d } : v);
  for (const m of t.matchAll(NUM)) {
    if (m[1] !== undefined) {
      const d = BigInt(m[3]);
      if (d === 0n) continue;
      out.push(signed(rat(BigInt(m[1]) * d + BigInt(m[2]), d), m.index), rat(BigInt(m[1])), rat(BigInt(m[2]), d), rat(BigInt(m[2])), rat(d));
    } else if (m[4] !== undefined) {
      if (BigInt(m[5]) !== 0n) out.push(signed(rat(BigInt(m[4]), BigInt(m[5])), m.index), rat(BigInt(m[4])), rat(BigInt(m[5])));
    } else out.push(signed(ratFromDecimal(m[0]), m.index));
  }
  return out;
}
/** Does the text show a number equal in value to the answer (whatever its form: 1/2, 0.5, 2/4)? */
export function mentions(text, answer) {
  const want = answerValue(String(answer));
  if (!want) return String(text).toLowerCase().includes(String(answer).toLowerCase());
  return numbersIn(text).some((v) => ratEq(v, want));
}
/** A letter set equal to a finished number ("x = 3.", not "x = 6 - 3"). */
const SOLVED = /(?<![\w.])[a-z] = \(?(-?\d+(?:\.\d+)?(?:\/\d+)?)\)?(?!\s*[-+×÷/^(\da-z])/g;
/** The answer as an exact rational, or null when it is not a number. */
function answerValue(answer) {
  const m = /^(-?\d+)\/(\d+)$/.exec(answer);
  return m ? rat(BigInt(m[1]), BigInt(m[2])) : ratFromDecimal(String(answer));
}
/**
 * Drop every hint that would hand over the answer. A hint may repeat a number that is printed in the prompt
 * (that tells the player nothing new); any other number equal to the answer removes the hint.
 */
function cleanHints(hints, answer, skill, stats, prompt) {
  const want = answerValue(answer), given = want && numbersIn(prompt).some((v) => ratEq(v, want));
  const stated = (h) => [...h.matchAll(SOLVED)].some((m) => { const v = answerValue(m[1]); return v && ratEq(v, want); });   // "x = 3." spells the answer out
  const leaks = (h) => (want ? (given ? stated(h) : numbersIn(h).some((v) => ratEq(v, want))) : mentions(h, answer));
  const out = [];
  for (const h of hints || []) {
    if (!h || typeof h !== 'string') continue;
    if (leaks(h)) { if (stats) stats.dropped++; continue; }
    if (!out.includes(h)) out.push(h);
  }
  for (const extra of [skill.tip, STRAND.get(skill.strand).tip, 'Read the question once more and say what it is asking for.']) {
    if (out.length >= 2) break;
    if (extra && !out.includes(extra) && !leaks(extra)) out.push(extra);
  }
  return out.slice(0, 3);
}

// ---------------------------------------------------------------------------------------------
// Problem ids carry everything needed to rebuild the problem: "skill~level~seed~flags".

/** Build a problem id. flags: 'q' quick, 'd' deep, then '.kind' when a template was forced. */
function makeId(skillId, level, seed, o) {
  const flags = (o.quick ? 'q' : o.deep ? 'd' : '') + (o.kind ? `.${o.kind}` : '');
  return `${skillId}~${level}~${seed.toString(36)}${flags ? `~${flags}` : ''}`;
}
/** Parse a problem id back into { skill, level, seed, opts }, or null when it is not one of ours. */
export function parseId(id) {
  const parts = String(id || '').split('~');
  if (parts.length < 3 || !SKILL.has(parts[0])) return null;
  const level = Number(parts[1]), seed = parseInt(parts[2], 36);
  if (!Number.isInteger(level) || !Number.isFinite(seed)) return null;
  const flags = parts[3] || '', dot = flags.indexOf('.');
  const mode = dot < 0 ? flags : flags.slice(0, dot);
  return { skill: parts[0], level, seed, opts: { quick: mode === 'q', deep: mode === 'd', kind: dot < 0 ? null : flags.slice(dot + 1) } };
}

const numText = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(Number(v.toFixed(6)))) : String(v));

/**
 * Generate one problem. Deterministic: the same skill, level, seed and options always give the same problem.
 * @param {string} skillId id from SKILL_LIST
 * @param {number} level 1..10
 * @param {number} seed unsigned integer
 * @param {{ quick?: boolean, deep?: boolean, kind?: string, stats?: { dropped: number } }} [opts] quick: single-step
 *   templates only (combat); deep: favour multi-step templates (terminals); kind: force a template (used to re-ask
 *   a variant); stats: counter of hints withheld because they showed the answer (tests)
 * @returns {object} Problem (see README.md)
 */
export function makeProblem(skillId, level, seed, opts = {}) {
  const skill = SKILL.get(skillId);
  if (!skill) throw new Error(`[math] unknown skill "${skillId}"`);
  level = clamp(Math.round(Number(level) || 1), 1, 10);
  seed = (Number(seed) >>> 0) || 1;
  const o = { quick: !!opts.quick, deep: !!opts.deep && !opts.quick, kind: opts.kind || null };
  const r = rng((hash(skill.id) ^ Math.imul(seed, 0x9e3779b1) ^ Math.imul(level, 0x85ebca6b)) >>> 0);
  const gen = { ...o };                                   // K() records the chosen template on this object
  const raw = skill.gen(r, level, gen);
  const answer = numText(raw.answer);
  const p = {
    id: makeId(skill.id, level, seed, o),
    skill: skill.id,
    level,
    prompt: raw.prompt,
    answer,
    answerType: raw.type || (answer.includes('/') ? 'fraction' : answer.includes('.') ? 'decimal' : 'int'),
    hints: cleanHints(raw.hints, answer, skill, opts.stats, raw.prompt),
    explain: raw.explain,
    seed,
    strand: STRAND.get(skill.strand).name,
    strandId: skill.strand,
    grade: skill.grade,
    kind: gen._kind || 'main',
    steps: gen._steps || 1,
    secs: Math.round(expectedSeconds(skill, level)),
  };
  if (raw.unit) p.unit = raw.unit;
  if (raw.visual) p.visual = raw.visual;
  if (raw.simplest) p.simplest = true;
  const forms = { ...(skill.forms || {}), ...(raw.forms || {}) };
  if (Object.keys(forms).length) p.forms = forms;
  return p;
}

const PROFILE = new Map();
/**
 * Which levels of a skill have single-step and multi-step templates. Probed once per skill and cached.
 * @param {string} skillId
 * @returns {{ single: boolean[], multi: boolean[] }} arrays indexed by level (1..10)
 */
export function stepProfile(skillId) {
  let prof = PROFILE.get(skillId);
  if (prof) return prof;
  prof = { single: [false], multi: [false] };
  for (let L = 1; L <= 10; L++) {
    let single = false, multi = false;
    for (let seed = 1; seed <= 6; seed++) {
      if (makeProblem(skillId, L, seed, { quick: true }).steps <= 1) single = true;
      if (makeProblem(skillId, L, seed, { deep: true }).steps > 1) multi = true;
    }
    prof.single.push(single); prof.multi.push(multi);
  }
  PROFILE.set(skillId, prof);
  return prof;
}

/** Rebuild a problem from its id (for saved terminals and review items). Returns null for unknown ids. */
export function problemFromId(id) {
  const q = parseId(id);
  return q ? makeProblem(q.skill, q.level, q.seed, q.opts) : null;
}
