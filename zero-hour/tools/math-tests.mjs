#!/usr/bin/env node
// ZERO HOUR math engine tests (stream MATH). Run: node tools/math-tests.mjs [--n=2000] [--fast] [--skill=frac]
// Generates thousands of problems per skill and level and checks every one; checks the answer checker, the
// learner model and the scheduler with simulated learners and a fake clock. Exits non-zero on any failure.
import { SKILLS, SKILL, SKILL_LIST, STRANDS, makeProblem, problemFromId, parseId, expectedSeconds, quickMax } from '../src/math/catalog.js';
import { check, parseAnswer } from '../src/math/check.js';
import { rng } from '../src/math/rng.js';
import mathSystem, { createMath } from '../src/math/engine.js';
import { STAGES } from '../src/math/scheduler.js';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const FAST = process.argv.includes('--fast');
const N = Number(arg('n', FAST ? 200 : 2000)), N_MODE = Math.max(50, Math.round(N / 5)), ONLY = arg('skill', '');
const t0 = performance.now();

// ---------------------------------------------------------------------------------------------
// tiny harness
let checks = 0;
const failures = new Map();
const SHOW = Number(arg('show', 4));
let current = '';                    // skill under test, for the per-skill failure breakdown
function ok(cond, group, detail) {
  checks++;
  if (cond) return true;
  const f = failures.get(group) || { n: 0, first: [], by: new Map() };
  f.n++; if (f.first.length < SHOW) f.first.push(typeof detail === 'function' ? detail() : detail);
  if (current) f.by.set(current, (f.by.get(current) || 0) + 1);
  failures.set(group, f);
  return false;
}
const sections = [];
const SECTIONS = arg('only', '').split(',').filter(Boolean);
function section(name, fn) { if (SECTIONS.length && !SECTIONS.some((x) => name.includes(x))) return; const before = checks, bad = [...failures.values()].reduce((a, f) => a + f.n, 0); fn(); sections.push({ name, checks: checks - before, failed: [...failures.values()].reduce((a, f) => a + f.n, 0) - bad }); }

// ---------------------------------------------------------------------------------------------
// exact rationals and an independent expression evaluator (shares no code with the generators)
const G = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const Q = (n, d = 1n) => { n = BigInt(n); d = BigInt(d); if (d === 0n) throw new Error('div0'); if (d < 0n) { n = -n; d = -d; } const g = G(n, d) || 1n; return { n: n / g, d: d / g }; };
const qAdd = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d), qSub = (a, b) => Q(a.n * b.d - b.n * a.d, a.d * b.d), qMul = (a, b) => Q(a.n * b.n, a.d * b.d), qDiv = (a, b) => Q(a.n * b.d, a.d * b.n);
const qEq = (a, b) => a.n === b.n && a.d === b.d, qNum = (a) => Number(a.n) / Number(a.d);
function qPow(a, e) { if (e.d !== 1n || e.n < 0n || e.n > 40n) throw new Error('pow'); let r = Q(1); for (let i = 0n; i < e.n; i++) r = qMul(r, a); return r; }
function qParse(s) {
  s = String(s).replace(/,(?=\d{3})/g, '');
  let m = /^(-?)(\d+) (\d+)\/(\d+)$/.exec(s); if (m) { const v = Q(BigInt(m[2]) * BigInt(m[4]) + BigInt(m[3]), m[4]); return m[1] ? Q(-v.n, v.d) : v; }
  m = /^(-?\d+)\/(\d+)$/.exec(s); if (m) return Q(m[1], m[2]);
  m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s); if (m) { const v = Q(BigInt(m[2] + (m[3] || '')), 10n ** BigInt((m[3] || '').length)); return m[1] ? Q(-v.n, v.d) : v; }
  throw new Error('num ' + s);
}
/** Evaluate plain-text maths: + - × ÷ ^, brackets, |abs|, a/b fractions, mixed numbers, implicit products (3x, 2(x + 1), ab). */
function evaluate(src, vars = {}) {
  const toks = [];
  const re = /\s*(?:(\d+ \d+\/\d+)|(\d+\/\d+)|(\d[\d,]*(?:\.\d+)?)|([a-z?])|([+\-×÷^()|]))/gy;
  let m, pos = 0;
  while ((m = re.exec(src))) {
    pos = re.lastIndex;
    if (m[1] || m[2] || m[3]) toks.push({ t: 'n', v: qParse(m[1] || m[2] || m[3]) });
    else if (m[4]) { if (!(m[4] in vars)) throw new Error('var ' + m[4]); toks.push({ t: 'n', v: vars[m[4]], isVar: true }); }
    else toks.push({ t: m[5] });
  }
  if (src.slice(pos).trim()) throw new Error('lex ' + src.slice(pos));
  let i = 0, bars = 0;
  const peek = () => toks[i]?.t;
  const startsValue = () => peek() === 'n' || peek() === '(' || (peek() === '|' && bars === 0);
  function primary() {
    const k = toks[i++];
    if (!k) throw new Error('end');
    if (k.t === 'n') return k.v;
    if (k.t === '(') { const v = expr(); if (toks[i++]?.t !== ')') throw new Error(')'); return v; }
    if (k.t === '|') { bars++; const v = expr(); if (toks[i++]?.t !== '|') throw new Error('|'); bars--; return v.n < 0n ? Q(-v.n, v.d) : v; }
    throw new Error('tok ' + k.t);
  }
  function power() { const b = primary(); if (peek() === '^') { i++; return qPow(b, unary()); } return b; }
  function unary() { if (peek() === '-') { i++; const v = unary(); return Q(-v.n, v.d); } return power(); }
  function term() {
    let v = unary();
    for (;;) {
      if (peek() === '×') { i++; v = qMul(v, unary()); }
      else if (peek() === '÷') { i++; v = qDiv(v, unary()); }
      else if (startsValue() && (toks[i].isVar || toks[i].t === '(' || toks[i - 1].isVar)) v = qMul(v, power());   // implicit product
      else return v;
    }
  }
  function expr() { let v = term(); for (;;) { if (peek() === '+') { i++; v = qAdd(v, term()); } else if (peek() === '-') { i++; v = qSub(v, term()); } else return v; } }
  const v = expr();
  if (i !== toks.length) throw new Error('trailing');
  return v;
}

/**
 * Work out the answer to a prompt without the generator's help, when the prompt is plain enough.
 * @returns {true|false|null} true: independently confirmed, false: contradiction, null: not a form we can read
 */
function verify(p) {
  const s = p.prompt, ans = qParse(p.answer);
  try {
    let m;
    if ((m = /^(.+) = \?$/.exec(s)) && !/[a-zA-Z?%:]/.test(m[1])) return qEq(evaluate(m[1]), ans);
    const lt = (a, b) => a.n * b.d < b.n * a.d;
    if ((m = /^(\?|\d+)\/(\?|\d+) = (\?|\d+)\/(\?|\d+)$/.exec(s))) { const v = m.slice(1, 5).map((x) => (x === '?' ? ans : qParse(x))); return qEq(qMul(v[0], v[3]), qMul(v[1], v[2])); }
    if ((m = /^Simplify (\d+\/\d+)$/.exec(s))) { const q = qParse(m[1]); return qEq(q, ans) && p.answer === (q.d === 1n ? `${q.n}` : `${q.n}/${q.d}`); }
    if ((m = /^Which is (larger|smaller): (\S+) or (\S+)\?$/.exec(s))) { const a = qParse(m[2]), b = qParse(m[3]); return qEq(ans, (m[1] === 'larger') === lt(a, b) ? b : a); }
    if ((m = /^(Smallest|Largest): (.+)\?$/.exec(s))) { const xs = m[2].split(', ').map(qParse); return xs.some((x) => qEq(x, ans)) && xs.every((x) => (m[1] === 'Smallest' ? !lt(x, ans) : !lt(ans, x))); }
    if ((m = /^(\d+\/\d+) as a decimal\?$/.exec(s)) || (m = /^([\d.]+) as a fraction(?: \(simplest\))?\?$/.exec(s))) return qEq(qParse(m[1]), ans);
    if ((m = /^(\d+) ÷ (\d+) = (\d+) r \?$/.exec(s))) return BigInt(m[1]) === BigInt(m[2]) * BigInt(m[3]) + ans.n && ans.d === 1n && ans.n >= 0n && ans.n < BigInt(m[2]);
    if ((m = /^Remainder of (\d+) ÷ (\d+)\?$/.exec(s))) return ans.d === 1n && BigInt(m[1]) % BigInt(m[2]) === ans.n;
    if ((m = /^(\d+\/\d+) of (\d+\/\d+) of ([\d,.]+) = \?$/.exec(s))) return qEq(qMul(qMul(qParse(m[1]), qParse(m[2])), qParse(m[3])), ans);
    if ((m = /^(\d+(?:\.\d+)?)% of ([\d,.]+) = \?$/.exec(s))) return qEq(qDiv(qMul(qParse(m[1]), qParse(m[2])), Q(100)), ans);
    if ((m = /^(\d+\/\d+|\d+ \d+\/\d+) of ([\d,.]+) = \?$/.exec(s))) return qEq(qMul(qParse(m[1]), qParse(m[2])), ans);
    if ((m = /^([^a-zA-Z%:]+) = ([^a-zA-Z%:]+)$/.exec(s)) && (s.match(/\?/g) || []).length === 1) {
      const mixed = (t) => t.replace(/\? (\d+\/\d+)/, '(? + $1)');                   // "? 3/5" is a mixed number with the whole part missing
      return qEq(evaluate(mixed(m[1]), { '?': ans }), evaluate(mixed(m[2]), { '?': ans }));
    }
    if ((m = /^(.+) = (.+) and (.+) = (.+)\. ([xy]) = \?$/.exec(s))) {               // two equations in x and y: search the integer grid
      const sols = [];
      for (let x = -40; x <= 40; x++) for (let y = -40; y <= 40; y++) { const v = { x: Q(x), y: Q(y) }; if (qEq(evaluate(m[1], v), evaluate(m[2], v)) && qEq(evaluate(m[3], v), evaluate(m[4], v))) sols.push(v); }
      return sols.length === 1 && qEq(sols[0][m[5]], ans);
    }
    if ((m = /^y = (.+)\. When x = (-?\d+), y = \?$/.exec(s))) return qEq(evaluate(m[1], { x: qParse(m[2]) }), ans);
    if ((m = /^y = (.+)\. When y = (-?\d+), x = \?$/.exec(s))) return qEq(evaluate(m[1], { x: ans }), qParse(m[2]));
    if ((m = /^Line through \((-?\d+), (-?\d+)\) and \((-?\d+), (-?\d+)\)\. Slope = \?$/.exec(s))) return qEq(qDiv(qSub(qParse(m[4]), qParse(m[2])), qSub(qParse(m[3]), qParse(m[1]))), ans);
    if ((m = /^y = (.+) and y = (.+) cross at ([xy]) = \?$/.exec(s))) { for (let x = -60; x <= 60; x++) { const v = { x: Q(x) }; if (qEq(evaluate(m[1], v), evaluate(m[2], v))) return qEq(m[3] === 'x' ? Q(x) : evaluate(m[1], v), ans); } return false; }
    if ((m = /^(.+) = (.+)\. x = \?$/.exec(s))) return qEq(evaluate(m[1], { x: ans }), evaluate(m[2], { x: ans }));
    if ((m = /^If ([a-z]) = (-?[\d.]+)(?:(?:,| and) ([a-z]) = (-?[\d.]+))?, (.+) = \?$/.exec(s))) { const vars = { [m[1]]: qParse(m[2]) }; if (m[3]) vars[m[3]] = qParse(m[4]); return qEq(evaluate(m[5], vars), ans); }
    if ((m = /^(\??\d*):(\??\d*) = (\??\d*):(\??\d*)$/.exec(s))) { const v = m.slice(1, 5).map((x) => (x === '?' ? ans : qParse(x))); return qEq(qMul(v[0], v[3]), qMul(v[1], v[2])); }
    if ((m = /^Square root of ([\d,.]+|\d+\/\d+)\?$/.exec(s))) return ans.n >= 0n && qEq(qMul(ans, ans), qParse(m[1]));
    if ((m = /^Square root of \((.+)\)\?$/.exec(s))) return ans.n >= 0n && qEq(qMul(ans, ans), evaluate(m[1]));
    if ((m = /^Cube root of ([\d,]+)\?$/.exec(s))) return qEq(qMul(qMul(ans, ans), ans), qParse(m[1]));
    if ((m = /^Round ([\d,.]+) to the nearest ([\d,.]+)$/.exec(s))) { const x = qParse(m[1]), u = qParse(m[2]); const k = qDiv(x, u); const fl = Q(k.n / k.d); const up = qSub(k, fl).n * 2n >= qSub(k, fl).d; return qEq(qMul(up ? qAdd(fl, Q(1)) : fl, u), ans); }
    if ((m = /^((?:-?[\d.]+, ){3,})\?$/.exec(s))) {
      const xs = m[1].split(', ').filter(Boolean).map(qParse).concat(ans), d = xs.slice(1).map((x, i) => qSub(x, xs[i]));
      if (d.every((x) => qEq(x, d[0]))) return true;
      if (xs.every((x) => x.n !== 0n) && xs.slice(1).every((x, i) => qEq(qDiv(x, xs[i]), qDiv(xs[1], xs[0])))) return true;
      const d2 = d.slice(1).map((x, i) => qSub(x, d[i]));
      if (d2.every((x) => qEq(x, d2[0]))) return true;
      if (xs.slice(2).every((x, i) => qEq(x, qAdd(xs[i], xs[i + 1])))) return true;
      return false;
    }
  } catch { return null; }
  return null;
}

/** Number tokens of a text as rationals (independent of the engine's own hint filter). */
function numbers(text) {
  const t = String(text).replace(/(\d),(?=\d{3}(?!\d))/g, '$1'), out = [];
  const re = /(\d+) (\d+)\/(\d+)|(\d+)\/(\d+)|\d+(?:\.\d+)?/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 2), m.index), neg = /(^|[\s(=:,])-$/.test(before);
    try {
      let v = m[1] ? qParse(`${m[1]} ${m[2]}/${m[3]}`) : m[4] ? qParse(`${m[4]}/${m[5]}`) : qParse(m[0]);
      out.push(neg ? Q(-v.n, v.d) : v);
      if (m[1]) out.push(Q(m[1]), Q(m[2], m[3]), Q(m[2]), Q(m[3]));
      if (m[4]) out.push(Q(m[4]), Q(m[5]));                       // the top and bottom of a fraction are numbers on show too
    } catch { /* x/0 in a text is not a number */ }
  }
  return out;
}

// Concept tiers. For most skills a level is harder because its numbers are (more digits, more operations), and
// the text score below sees that. Ten skills instead climb a ladder of ideas with small numbers throughout
// ("310° and x" is easier than "x, 2x and 4x" whatever the digit count). For those, each template is given a
// concept tier here, by hand, from the order the topic is taught; the tier is added to the text score. A template
// without a tier fails the test, so a new one has to be ranked before it ships.
const TIERS = {
  'frac.addsub.like': { add: 0, sub: 0, fromone: 1, over: 1, three: 1, fromwhole: 2, mixadd: 2, mixsub: 3 },
  'dec.place': { name: 0, compose: 0, digit: 1, round: 2, times: 2, count: 3 },
  'ratio.unitrate': { unit: 0, unitdec: 1, scale: 1, better: 2, inverse: 3, together: 3, jointwork: 4 },
  'ratio.scaling': { recipe: 0, unitary: 1, prop: 1, factor: 1, nonunit: 2, propden: 2, similar: 2, shadow: 2, decimal: 3, inverse: 3, double: 4 },
  'geo.angles.triangle': { two: 0, right: 1, equi: 1, isotop: 2, isobase: 2, exterior: 3, mult: 3, quad: 3, algebra: 4, ratio: 4 },
  'geo.angles.point': { two: 0, three: 1, four: 1, right: 1, equal: 2, pair: 2, turn: 2, clock: 3, mult: 3, sector: 3, algebra: 4, clockhalf: 4 },
  'geo.cylinder': { prism: 0, triprism: 1, cyl: 1, cyld: 2, cylh: 2, curved: 2, cone: 3, total: 3, cylr: 3, spherearea: 3, cyl314: 3, sphere: 4, partfull: 4 },
  'meas.time': { units: 0, hmin: 0, within: 1, split: 1, across: 2, midnight: 2, sum: 2, long: 3, frac: 3, decimal: 3, days: 3, overnight: 4, rate: 4 },
  'meas.scale': { map: 0, real: 1, mapdec: 1, ratio: 2, find: 2, ratioreal: 3, km: 3, model: 3, findratio: 4, area: 4 },
  'alg.sequences': { add: 0, sub: 0, double: 1, gap: 1, triple: 1, grow: 2, squares: 2, nth: 2, decimal: 2, halve: 2, term: 3, fib: 3, cross: 3, nthsq: 3, which: 4 },
};
const TIER_WEIGHT = 3;

/** Rough mental-load score of a problem: digits to hold, operations, awkward number types, answer size, steps, concept tier. */
function load(p) {
  const s = p.prompt;
  let digits = 0;
  for (const t of s.match(/\d[\d,]*(?:\.\d+)?/g) || []) digits += t.replace(/\D/g, '').replace(/0+$/, '').length || 1;
  const ops = (s.match(/[+×÷^(|]| - /g) || []).length;
  const fr = (s.match(/\d\/\d/g) || []).length, dec = (s.match(/\d\.\d/g) || []).length, neg = (s.match(/(^|[\s(=,])-\d/g) || []).length;
  const unknown = /[a-z?]/.test(s.replace(/ = \?$/, '').replace(/[A-Za-z]{2,}/g, '')) ? 1 : 0;
  return digits + 1.5 * ops + 2 * fr + 1.5 * dec + 1.5 * neg + 1.5 * p.answer.replace(/\D/g, '').length + 2 * unknown + 3 * (p.steps - 1) + TIER_WEIGHT * (TIERS[p.skill]?.[p.kind] ?? 0);
}
function spearman(xs, ys) {
  const rank = (a) => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = []; for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
  const rx = rank(xs), ry = rank(ys), n = xs.length, mx = (n + 1) / 2;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { num += (rx[i] - mx) * (ry[i] - mx); dx += (rx[i] - mx) ** 2; dy += (ry[i] - mx) ** 2; }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}

const TYPEABLE = /^-?(?:\d+|\d+\.\d+|\d+\/\d+)$/;
const PROMPT_CHARS = /^[\x20-\x7E×÷°²³π]+$/;
const BANNED = /\b(kill|kills|killed|killing|die|dies|died|dying|dead|death|deaths)\b/i;
const TYPES = new Set(['int', 'decimal', 'fraction', 'text']);
const REQUIRED_TOPICS = ['add.facts', 'sub.facts', 'add.2digit', 'sub.2digit', 'add.3digit', 'sub.3digit', 'mul.t2', 'mul.t3', 'mul.t4', 'mul.t5', 'mul.t6', 'mul.t7', 'mul.t8', 'mul.t9', 'mul.t10', 'mul.t11', 'mul.t12', 'mul.mixed',
  'div.facts', 'div.remainders', 'mul.multidigit', 'div.long', 'place.value', 'place.round', 'frac.equiv', 'frac.compare', 'frac.simplify', 'frac.addsub.like', 'frac.addsub.unlike', 'frac.multiply', 'frac.divide', 'frac.ofquantity', 'frac.mixed',
  'dec.place', 'dec.compare', 'dec.add', 'dec.sub', 'dec.multiply', 'dec.divide', 'dec.fraction', 'pct.ofquantity', 'pct.discount', 'pct.change', 'pct.partwhole', 'ratio.equiv', 'ratio.unitrate', 'ratio.scaling',
  'geo.perimeter', 'geo.area.rect', 'geo.area.triangle', 'geo.area.circle', 'geo.volume', 'geo.angles.line', 'geo.angles.triangle', 'geo.angles.point', 'geo.pythagoras', 'meas.convert', 'meas.time', 'meas.speed', 'meas.scale',
  'ops.order', 'neg.numberline', 'neg.add', 'neg.sub', 'neg.mul', 'neg.div', 'alg.onestep', 'alg.twostep', 'alg.evaluate', 'alg.sequences', 'pow.squares', 'pow.roots'];

// ---------------------------------------------------------------------------------------------
section('catalogue', () => {
  ok(SKILLS.length >= 50 && SKILLS.length <= 80, 'catalogue: 50 to 80 skills', `${SKILLS.length} skills`);
  ok(new Set(SKILLS.map((s) => s.id)).size === SKILLS.length, 'catalogue: ids are unique');
  const strandIds = new Set(STRANDS.map((s) => s.id));
  for (const s of SKILLS) {
    ok(/^[a-z]+(\.[a-z0-9]+)+$/.test(s.id), 'catalogue: id format', s.id);
    ok(typeof s.name === 'string' && s.name.length >= 4 && s.name.length <= 40, 'catalogue: name', s.id);
    ok(strandIds.has(s.strand), 'catalogue: strand exists', `${s.id} ${s.strand}`);
    ok(Number.isInteger(s.grade) && s.grade >= 2 && s.grade <= 8, 'catalogue: grade 2 to 8', s.id);
    ok(typeof s.tip === 'string' && s.tip.length > 10 && s.tip.length <= 110, 'catalogue: every skill has a method tip', `${s.id}: ${s.tip}`);
    ok(Array.isArray(s.pace) && s.pace[0] > 0 && s.pace[1] >= s.pace[0], 'catalogue: pace', s.id);
    for (const p of s.pre || []) ok(SKILL.has(p) && SKILL.get(p).grade <= s.grade, 'catalogue: prerequisite exists at or below the grade', `${s.id} needs ${p}`);
  }
  for (const id of REQUIRED_TOPICS) ok(SKILL.has(id), 'catalogue: required topic present', id);
  for (let g = 2; g <= 8; g++) ok(SKILLS.filter((s) => s.grade === g).length >= 4, 'catalogue: every grade has at least four skills', `grade ${g}`);
  for (let g = 2; g <= 8; g++) ok(SKILLS.filter((s) => s.grade === g).length >= 3 && new Set(SKILLS.filter((s) => s.grade === g).map((s) => s.strand)).size >= 3, 'catalogue: every grade 2 to 8 has skills in at least three strands', `grade ${g}: ${SKILLS.filter((s) => s.grade === g).map((s) => s.id).join(' ')}`);
  for (const sd of STRANDS) ok(SKILLS.some((s) => s.strand === sd.id) && !/\d/.test(sd.tip), 'catalogue: every strand is used', sd.id);
  ok(SKILL_LIST.every((s) => Object.keys(s).join() === 'id,name,strand,strandId,grade'), 'catalogue: public list shape');
});

// ---------------------------------------------------------------------------------------------
const singleStepCache = new Map();
const rows = [];
section('generators', () => {
  for (const skill of SKILLS) {
    if (ONLY && !skill.id.startsWith(ONLY)) continue;
    current = skill.id;
    const row = { id: skill.id, grade: skill.grade, n: 0, maxLen: 0, minDistinct: Infinity, verified: 0, contradicted: 0, loads: [], fallback: 0, exempt: 0, kinds: new Set() };
    for (let L = 1; L <= 10; L++) {
      const prompts = new Set();
      let sum = 0, cnt = 0;
      for (const [mode, count] of [['', N], ['q', N_MODE], ['d', N_MODE]]) {
        const opts = { quick: mode === 'q', deep: mode === 'd' };
        for (let i = 0; i < count; i++) {
          const seed = ((i + 1) * 2654435761 + L * 97 + mode.length) >>> 0 || 1;
          let p;
          const stats = { dropped: 0 };
          try { p = makeProblem(skill.id, L, seed, { ...opts, stats }); } catch (e) { ok(false, 'generate: no exceptions', `${skill.id} L${L} seed ${seed}: ${e.message}`); continue; }
          const where = () => `${p.id}  "${p.prompt}" -> ${p.answer}`;
          row.n++;
          row.kinds.add(p.kind);
          if (TIERS[skill.id]) ok(p.kind in TIERS[skill.id], 'difficulty: every template of a concept-ladder skill has a tier', () => `${skill.id} ${p.kind}`);
          // shape
          ok(p.skill === skill.id && p.level === L && typeof p.id === 'string' && TYPES.has(p.answerType), 'problem: shape', where);
          ok(typeof p.prompt === 'string' && p.prompt.trim() === p.prompt && p.prompt.length >= 3 && !/undefined|NaN|null|\[object|  /.test(p.prompt), 'prompt: well formed', where);
          ok(p.prompt.length <= 60, 'prompt: fits the wrist screen (60 characters)', () => `${where()} [${p.prompt.length}]`);
          ok(PROMPT_CHARS.test(p.prompt), 'prompt: plain text characters only', where);
          if (p.prompt.length > row.maxLen) row.maxLen = p.prompt.length;
          // the answer is a value a child can type
          const typeable = TYPEABLE.test(p.answer) && p.answer.length <= 9;
          ok(typeable, 'answer: typeable on the wrist (digits - . /)', where);
          if (!typeable) continue;
          const val = qParse(p.answer);
          ok(!/^-?0\d/.test(p.answer) && !/\.\d*0$/.test(p.answer) && p.answer !== '-0', 'answer: canonical form (no padding zeros)', where);
          ok(!p.answer.includes('/') || (val.d !== 1n && p.answer === `${val.n}/${val.d}`) || p.prompt.includes(p.answer), 'answer: fractions are in lowest terms (or quoted from the prompt)', where);
          ok(!p.answer.includes('.') || p.answer.split('.')[1].length <= 3, 'answer: at most three decimal places', where);
          ok(p.answerType === (p.answer.includes('/') ? 'fraction' : p.answer.includes('.') ? 'decimal' : 'int') || (p.answerType !== 'text' && !/[./]/.test(p.answer)), 'answer: type matches the value', () => `${where()} (${p.answerType})`);
          ok(Math.abs(qNum(val)) <= 1e7, 'answer: sensible size', where);
          // hints and explanation
          ok(Array.isArray(p.hints) && p.hints.length >= 2 && p.hints.length <= 3 && p.hints.every((h) => typeof h === 'string' && h.length >= 6 && h.length <= 110 && !/undefined|NaN|\[object/.test(h)), 'hints: two or three well-formed hints', () => `${where()} ${JSON.stringify(p.hints)}`);
          ok(new Set(p.hints).size === p.hints.length, 'hints: no repeats', where);
          // A hint may repeat a number printed in the prompt (nothing new is revealed), but must never state the result.
          const inPrompt = numbers(p.prompt).some((v) => qEq(v, val));
          for (const h of p.hints || []) {
            const shown = numbers(h).some((v) => qEq(v, val));
            const stated = [...h.matchAll(/(?:^|[^\w.])[a-z] = \(?(-?\d+(?:\.\d+)?(?:\/\d+)?)\)?(?=[.,;:!?]?(?:\s[A-Z]|$))/g)].some((m) => qEq(qParse(m[1]), val));
            ok(inPrompt ? !stated : !shown, 'hints: never contain the answer', () => `${where()}  hint: "${h}"`);
            if (inPrompt && shown) row.exempt++;
          }
          ok(typeof p.explain === 'string' && p.explain.length >= 5 && p.explain.length <= 110 && !p.explain.includes('\n') && !/undefined|NaN|\[object/.test(p.explain), 'explain: one line', () => `${where()}  explain: "${p.explain}"`);
          ok(numbers(p.explain).some((v) => qEq(v, val) || (val.n < 0n && qEq(v, Q(-val.n, val.d)))), 'explain: shows the answer', () => `${where()}  explain: "${p.explain}"`);
          ok(!BANNED.test(`${p.prompt} ${p.hints.join(' ')} ${p.explain}`), 'text: no banned words', where);
          if (stats.dropped) row.fallback++;
          if (p.visual) ok(typeof p.visual === 'object' && typeof p.visual.type === 'string', 'visual: has a type', where);
          // independent arithmetic
          const v = verify(p);
          if (v === true) row.verified++;
          else if (v === false) { row.contradicted++; ok(false, 'answer: agrees with an independent evaluation of the prompt', where); }
          // the checker on this very problem
          const c = check(p, p.answer);
          ok(c.correct === true && c.canonical === p.answer, 'check: accepts the canonical answer', where);
          if ((i & 7) === 0) checkForms(p, val, where);
          // determinism
          if ((i & 15) === 0) {
            ok(JSON.stringify(makeProblem(skill.id, L, seed, opts)) === JSON.stringify(p), 'seed: same seed gives the same problem', where);
            const again = problemFromId(p.id);
            ok(again && again.prompt === p.prompt && again.answer === p.answer, 'id: a problem can be rebuilt from its id', where);
          }
          if (mode === 'q') ok(p.steps === 1 || !skillHasSingleStep(skill, L), 'quick mode: single-step templates only', where);
          if (mode === '') { prompts.add(p.prompt); sum += load(p); cnt++; }
        }
      }
      row.minDistinct = Math.min(row.minDistinct, prompts.size);
      ok(prompts.size >= Math.min(8, N / 10), 'variety: at least 8 different prompts per level', `${skill.id} L${L}: ${prompts.size}`);
      row.loads.push(sum / cnt);
    }
    // difficulty rises with level
    const lv = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    row.rho = spearman(lv, row.loads);
    row.low = (row.loads[0] + row.loads[1] + row.loads[2]) / 3; row.high = (row.loads[7] + row.loads[8] + row.loads[9]) / 3;
    ok(row.rho >= 0.6, 'difficulty: load rises with level (rank correlation at least 0.6)', `${skill.id}: rho ${row.rho.toFixed(2)} loads ${row.loads.map((x) => x.toFixed(1)).join(' ')}`);
    ok(row.high >= row.low * 1.15, 'difficulty: levels 8 to 10 carry at least 15% more load than levels 1 to 3', `${skill.id}: ${row.low.toFixed(1)} -> ${row.high.toFixed(1)}`);
    ok(expectedSeconds(skill, 10) > expectedSeconds(skill, 1), 'difficulty: expected time rises with level', skill.id);
    rows.push(row);
  }
  current = '';
});

function skillHasSingleStep(skill, L) {
  const key = `${skill.id}|${L}`;
  if (!singleStepCache.has(key)) { let any = false; for (let i = 1; i <= 60 && !any; i++) any = makeProblem(skill.id, L, i * 31, {}).steps === 1; singleStepCache.set(key, any); }
  return singleStepCache.get(key);
}

/** Equivalent forms must be accepted, near misses rejected. */
function checkForms(p, val, where) {
  const A = p.answer, forms = { decimal: true, fraction: true, mixed: true, ...(p.forms || {}) };
  const yes = (input, why) => ok(check(p, input).correct === true, `check: accepts ${why}`, () => `${where()}  typed "${input}" -> ${JSON.stringify(check(p, input))}`);
  const no = (input, why) => { const r = check(p, input); ok(r.correct === false && !r.close, `check: rejects ${why}`, () => `${where()}  typed "${input}" -> ${JSON.stringify(r)}`); };
  const closeOnly = (input, why) => { const r = check(p, input); ok(r.correct === false && typeof r.close === 'string' && r.close.length > 10, `check: flags ${why} as close with a nudge`, () => `${where()}  typed "${input}" -> ${JSON.stringify(r)}`); };
  const neg = A.startsWith('-'), abs = neg ? A.slice(1) : A, sign = neg ? '-' : '';
  yes(`  ${A} `, 'surrounding spaces');
  if (!neg) yes(`+${A}`, 'a leading plus sign');
  if (neg) yes(`\u2212${abs}`, 'a typographic minus sign');
  if (p.unit) yes(`${A} ${p.unit}`, 'the unit typed after the number');
  if (p.answerType === 'int' || /^-?\d+$/.test(A)) {
    yes(`${sign}00${abs}`, 'leading zeros');
    yes(`${A}.0`, 'a trailing .0'); yes(`${A}.00`, 'trailing decimal zeros');
    if (abs.length > 3) yes(`${sign}${abs.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`, 'thousands separators');
    if (forms.fraction && !p.simplest) yes(`${sign}${BigInt(abs) * 2n}/2`, 'an equivalent fraction for a whole number');
    no(String(BigInt(A) + 1n), 'the answer plus one'); no(String(BigInt(A) - 1n), 'the answer minus one');
    if (val.n !== 0n) { no(String(-BigInt(A)), 'the wrong sign'); no(`${A}0`, 'ten times the answer'); }
  } else if (A.includes('.')) {
    const [w, f] = abs.split('.');
    yes(`${A}0`, 'a trailing decimal zero'); yes(`${sign}0${abs}`, 'a leading zero');
    if (w === '0') yes(`${sign}.${f}`, 'a decimal without the leading zero');
    if (w === '0' || f.length !== 3) yes(`${sign}${w},${f}`, 'a decimal comma');      // 1,250 reads as one thousand two hundred and fifty
    const asFrac = `${sign}${BigInt(w + f)}/${10n ** BigInt(f.length)}`;
    if (forms.fraction) yes(asFrac, 'the same value as a fraction'); else closeOnly(asFrac, 'a fraction where a decimal is wanted');
    const ulp = Q(1n, 10n ** BigInt(f.length)), up = qAdd(val, ulp), dn = qSub(val, ulp);
    const dec = (q) => { const k = BigInt(f.length), scaled = q.n * 10n ** k / q.d, a = scaled < 0n ? -scaled : scaled, sI = a.toString().padStart(Number(k) + 1, '0'); return `${scaled < 0n ? '-' : ''}${sI.slice(0, -Number(k))}.${sI.slice(-Number(k))}`; };
    no(dec(up), 'one unit more in the last place'); no(dec(dn), 'one unit less in the last place');
    no(`${sign}${w}${f}`, 'the digits without the decimal point'); no(String(Math.round(qNum(val)) === qNum(val) ? qNum(val) + 1 : Math.round(qNum(val))), 'the answer rounded to a whole number');
  } else {
    const [n, d] = abs.split('/').map(BigInt);
    const double = `${sign}${n * 2n}/${d * 2n}`, triple = `${sign}${n * 3n}/${d * 3n}`;
    if (p.simplest) { closeOnly(double, 'an unsimplified fraction'); closeOnly(triple, 'an unsimplified fraction'); } else { yes(double, 'an equivalent fraction'); yes(triple, 'an equivalent fraction'); }
    yes(`${sign}${n} / ${d}`, 'spaces around the fraction bar');
    if (n > d) {
      const mixed = [`${sign}${n / d} ${n % d}/${d}`, `${sign}${n / d}-${n % d}/${d}`];
      for (const mx of mixed) { if (forms.mixed) yes(mx, 'a mixed number'); else closeOnly(mx, 'a mixed number where one fraction is wanted'); }
    }
    let dd = d; while (dd % 2n === 0n) dd /= 2n; while (dd % 5n === 0n) dd /= 5n;
    if (dd === 1n) { const decimal = String(Number(n) / Number(d)); if (forms.decimal) yes(`${sign}${decimal}`, 'the same value as a decimal'); else closeOnly(`${sign}${decimal}`, 'a decimal where a fraction is wanted'); }
    else closeOnly(`${sign}${(Number(n) / Number(d)).toFixed(2)}`, 'a rounded decimal of an exact fraction');
    no(`${sign}${n + 1n}/${d}`, 'a numerator one too big'); no(`${sign}${n}/${d + 1n}`, 'a denominator one too big');
    if (n !== d) no(`${sign}${d}/${n}`, 'the fraction upside down');
    no(`${neg ? '' : '-'}${abs}`, 'the wrong sign');
  }
  no('', 'an empty answer'); no('abc', 'letters'); no('1/0', 'a zero denominator');
}

// ---------------------------------------------------------------------------------------------
section('answer checker', () => {
  const P = (answer, extra = {}) => ({ id: 'case', answer, answerType: answer.includes('/') ? 'fraction' : answer.includes('.') ? 'decimal' : 'int', ...extra });
  const T = true, F = false, C = 'close', N_ = 'near';
  const cases = [
    [P('12'), ' 12 ', T], [P('12'), '012', T], [P('12'), '+12', T], [P('12'), '12.0', T], [P('12'), '12.00', T], [P('12'), '24/2', T], [P('12'), '13', F], [P('12'), '-12', N_], [P('12'), '1.2', N_], [P('12'), '120', N_], [P('12'), '21', F],
    [P('1250'), '1,250', T], [P('1250'), '1 250', T], [P('1250'), '1250 m', T], [P('1250', { unit: 'kW' }), '1250kW', T], [P('1250'), '1,25', N_], [P('1000000'), '1,000,000', T], [P('1250'), '12,50', N_], [P('0.953'), '0,953', T], [P('1.25'), '1,25', T],
    [P('0.5'), '.5', T], [P('0.5'), '0.50', T], [P('0.5'), '1/2', T], [P('0.5'), '0,5', T], [P('0.5'), '5/10', T], [P('0.5', { forms: { fraction: false } }), '1/2', C], [P('0.5'), '5', N_], [P('0.5'), '0.6', F], [P('0.5'), '0.05', N_],
    [P('3/4'), '6/8', T], [P('3/4'), '0.75', T], [P('3/4'), '.75', T], [P('3/4', { simplest: true }), '6/8', C], [P('3/4', { simplest: true }), '3/4', T], [P('3/4', { simplest: true }), '0.75', T], [P('3/4'), '4/3', N_], [P('3/4', { forms: { decimal: false } }), '0.75', C], [P('3/4'), '3/5', F],
    [P('7/2'), '3 1/2', T], [P('7/2'), '3-1/2', T], [P('7/2'), '3.5', T], [P('7/2'), '14/4', T], [P('7/2', { forms: { mixed: false } }), '3 1/2', C], [P('7/2', { simplest: true }), '3 2/4', C], [P('7/2', { simplest: true }), '3 1/2', T], [P('7/2'), '3 1/3', F], [P('7/2'), '3 3/2', F],
    [P('1/3'), '0.33', C], [P('1/3'), '0.333', C], [P('1/3'), '2/6', T], [P('1/3'), '0.3', F], [P('1/3'), '0.34', F],
    [P('-7'), '-7', T], [P('-7'), '\u22127', T], [P('-7'), '7', N_], [P('-7'), '- 7', T], [P('-7'), '-07', T], [P('-3/4'), '-6/8', T], [P('-3/4'), '3/-4', T], [P('-3/2'), '-1 1/2', T], [P('-3/2'), '-1-1/2', T], [P('-3/2'), '1 1/2', N_],
    [P('25', { unit: '%' }), '25%', T], [P('25', { unit: '%' }), '25 %', T], [P('25', { unit: '%' }), '0.25', C], [P('90', { unit: '°' }), '90°', T], [P('5'), 'x=5', T], [P('5'), 'x = 5', T], [P('3'), '3 km/h', T], [P('3'), '3 m²', T], [P('12'), '$12', T],
    [P('5'), '', F], [P('5'), '   ', F], [P('5'), 'abc', F], [P('5'), '5/0', F], [P('5'), '5..0', F], [P('5'), '--5', F], [P('12'), '1/2', F], [P('0'), '0', T], [P('0'), '-0', T], [P('0'), '0.0', T], [P('0'), '0/5', T], [P('2.5'), '2,5', T],
    [P('1/2'), '2/4', T], [P('1/2'), '1 / 2', T], [P('6'), '5 1/1', F], [P('8'), '8.', T], [P('0.125'), '1/8', T], [P('0.125'), '0.13', F], [P('4'), null, F], [P('4'), 4, T], [P('4'), 4.0, T],
    [{ id: 't', answer: 'north', answerType: 'text', accept: ['N'] }, ' North ', T], [{ id: 't', answer: 'north', answerType: 'text', accept: ['N'] }, 'n', T], [{ id: 't', answer: 'north', answerType: 'text' }, 'south', F],
  ];
  for (const [p, input, want] of cases) {
    const r = check(p, input), got = r.correct ? T : r.close ? C : r.near ? N_ : F;
    ok(got === want, 'checker: case table', `${p.answer} typed ${JSON.stringify(input)}: want ${want}, got ${got}`);
    ok(r.canonical === p.answer, 'checker: returns the canonical answer', p.answer);
    if (r.close || r.near) ok(typeof r.nudge === 'string' && r.nudge.length > 8 && !/\d/.test(r.nudge.replace('100', '')), 'checker: nudges explain the slip without the answer', r.nudge);
  }
  ok(parseAnswer('1 1/2').kind === 'mixed' && parseAnswer('3/4').kind === 'fraction' && parseAnswer('0.50').kind === 'decimal' && parseAnswer('5.0').kind === 'int' && parseAnswer('x').kind === 'invalid' && parseAnswer('abc').kind === 'invalid' && parseAnswer(' ').kind === 'empty', 'checker: parseAnswer kinds');
});

// ---------------------------------------------------------------------------------------------
// helpers for engine tests
function fakeSave(initial) {
  const profiles = initial || { p1: { slices: {} } };
  let active = 'p1', blocked = false;
  return {
    commits: 0, active: () => (active ? { id: active } : null),
    slice(name, d = {}) { if (blocked) throw new Error('storage blocked'); const s = profiles[active].slices; if (!s[name]) s[name] = structuredClone(d); else for (const k of Object.keys(d)) if (!(k in s[name])) s[name][k] = structuredClone(d[k]); return s[name]; },
    resetSlice(name, v = {}) { profiles[active].slices[name] = structuredClone(v); return profiles[active].slices[name]; },
    commit() { this.commits++; }, flush() {},
    select(id) { if (id && !profiles[id]) profiles[id] = { slices: {} }; active = id; }, block(v) { blocked = v; }, dump: () => JSON.parse(JSON.stringify(profiles)),
  };
}
function fakeBus() { const log = [], subs = {}; return { log, emit(name, payload) { log.push([name, payload]); for (const f of subs[name] || []) f(payload); }, on(name, f) { (subs[name] ||= []).push(f); return () => {}; } }; }
const DAY = 86400000, START = new Date(2031, 2, 3, 16, 0, 0).getTime();
function world(seed = 1, extra = {}) { const w = { t: START, R: rng(seed) }; w.m = createMath({ now: () => w.t, random: w.R.next, ...extra }); return w; }
const wrongFor = (p) => (p.answer.includes('/') ? `${p.answer.split('/')[0]}/${Number(p.answer.split('/')[1]) + 1}` : p.answer.includes('.') ? `${p.answer}7` : String(Number(p.answer) + 1));
/** Answer a problem the way the wrist does: a miss is recorded, then the corrected answer. */
function answer(w, p, right, ms = 6000, context = p.context) {
  if (right) { ok(w.m.check(p, p.answer).correct, 'engine: check accepts the canonical answer'); return w.m.record(p, { correct: true, ms, hints: 0, context }); }
  const bad = wrongFor(p);
  ok(!w.m.check(p, bad).correct, 'engine: check rejects a wrong answer', `${p.prompt} ${bad}`);
  const r = w.m.record(p, { correct: false, ms, hints: 0, context });
  w.m.record(p, { correct: true, ms: ms + 4000, hints: 1, context });
  return r;
}

section('engine API', () => {
  const bus = fakeBus(), save = fakeSave(), w = world(7, { save, bus });
  const m = w.m;
  for (const k of ['next', 'generate', 'check', 'record', 'hint', 'levelFor', 'prefs', 'setPrefs', 'report', 'reset']) ok(typeof m[k] === 'function', 'api: contract functions exist', k);
  ok(Array.isArray(m.skills) && m.skills.length === SKILLS.length && m.skills.every((s) => s.id && s.name && s.strand && s.grade), 'api: skills list');
  const p = m.next({ context: 'overcharge' });
  for (const k of ['id', 'skill', 'level', 'prompt', 'answer', 'answerType', 'hints', 'explain']) ok(p[k] != null, 'api: Problem fields', k);
  ok(bus.log.at(-1)[0] === 'math:asked' && bus.log.at(-1)[1].problem === p && bus.log.at(-1)[1].context === 'overcharge', 'events: math:asked { problem, context }');
  ok(m.hint(p, 0) === p.hints[0] && m.hint(p, 1) === p.hints[1] && m.hint(p, p.hints.length) === null && m.hint(p, -1) === null && m.hint({}, 0) === null, 'api: hint(problem, step) walks the hints, then null');
  const r = m.record(p, { correct: true, ms: 4000, hints: 0, context: 'overcharge' });
  const ev = bus.log.at(-1);
  ok(ev[0] === 'math:answered' && ev[1].problem === p && ev[1].correct === true && ev[1].ms === 4000 && ev[1].hints === 0 && ev[1].context === 'overcharge', 'events: math:answered { problem, correct, ms, hints, context }');
  ok(r.first === true && r.levelChange > 0 && save.commits > 0, 'api: record returns the outcome and commits the save');
  ok(m.levelFor(p.skill) >= 1 && m.levelFor(p.skill) <= 10 && Number.isInteger(m.levelFor(p.skill)) && Number.isInteger(m.levelFor('no.such.skill')), 'api: levelFor is an integer 1..10');
  const g1 = m.generate('frac.simplify', 5, 42), g2 = m.generate('frac.simplify', 5, 42), g3 = m.generate('frac.simplify', 5, 43);
  ok(JSON.stringify(g1) === JSON.stringify(g2) && g1.prompt !== g3.prompt && g1.level === 5, 'api: generate(skill, level, seed) is deterministic');
  ok(m.generate('mul.t7').skill === 'mul.t7' && m.generate('mul.t7').level === m.levelFor('mul.t7'), 'api: generate defaults to the adaptive level');
  let threw = false; try { m.generate('no.such.skill', 3, 1); } catch { threw = true; }
  ok(threw, 'api: generate rejects an unknown skill');
  ok(m.next({ skill: 'geo.pythagoras' }).skill === 'geo.pythagoras' && m.next({ skill: 'mul.facts' }).skill === 'mul.mixed', 'api: next({ skill }) honours the skill (and known aliases)');
  ok(m.next({ strand: 'fractions', review: false }).strandId === 'fractions' && m.next({ strand: 'Negative numbers', review: false }).strandId === 'negatives', 'api: next({ strand }) honours the strand by id or name');
  ok(m.next({ context: 'cache', skill: 'no.such.skill' }).prompt.length > 0, 'api: an unknown skill falls back to the normal draw');
  // prefs live in the prefs slice
  ok(m.prefs().grade === 5 && m.prefs().auto === true && m.prefs().skills.length === 0, 'prefs: defaults (grade 5, auto, no selection)');
  m.setPrefs({ grade: 3, auto: false, skills: ['mul.t7', 'mul.t8', 'bogus'] });
  const ps = save.slice('prefs', {});
  ok(ps.mathGrade === 3 && ps.mathAuto === false && ps.skills.join() === 'mul.t7,mul.t8' && ps.combat === 'standard', 'prefs: setPrefs writes mathGrade, mathAuto, skills to the prefs slice');
  m.setPrefs({ grade: 99 }); ok(m.prefs().grade === 8 && m.prefs().auto === false, 'prefs: partial updates, grade clamped to 2..8');
  // the default export is a system
  const Gx = { bus: fakeBus(), save: fakeSave() };
  mathSystem.init(Gx); mathSystem.start(Gx); mathSystem.reset(Gx);
  ok(mathSystem.name === 'math' && Gx.math && typeof Gx.math.next === 'function' && Gx.math.next({ context: 'decrypt' }).prompt, 'system: init publishes G.math');
  const alone = {}; mathSystem.init(alone);
  const pa = alone.math.next({});
  ok(pa.prompt && alone.math.record(pa, { correct: true, ms: 1000 }).first && alone.math.report().totals.attempts === 1, 'system: runs with no save and no bus');
  // a Problem-shaped object from another stream (repair terminals)
  const foreign = { id: 'terminal:battery:9:4:0', skill: 'ratio.equiv', level: 4, prompt: 'Set the mix to 3:5', answer: '15', answerType: 'int', hints: [], explain: '' };
  const before = m.report().totals.attempts;
  ok(m.record(foreign, { correct: false, ms: 9000, hints: 0, context: 'terminal' }).first && m.record(foreign, { correct: true, ms: 15000, hints: 1, context: 'terminal' }).first === false, 'foreign problems: first answer counts, the retry does not');
  ok(m.report().totals.attempts === before + 1 && m.report().skills.find((s) => s.id === 'ratio.equiv').attempts === 1, 'foreign problems: recorded against the named skill');
  m.record({ id: 'terminal:x:1:1:0', skill: 'terminal.keypad', level: 3, prompt: 'Code?', answer: '7' }, { correct: true, ms: 100, context: 'terminal' });
  ok(m.report().totals.otherAnswers === 1 && m.report().totals.attempts === before + 2, 'foreign problems: unknown skills still count in the totals');
  ok(m.record(null, {}) === null, 'api: record ignores a missing problem');
});

section('persistence', () => {
  const save = fakeSave(), w = world(11, { save });
  const seen = [];
  for (let i = 0; i < 40; i++) { const p = w.m.next({ context: 'cache' }); seen.push(p.skill); answer(w, p, i % 4 !== 0); w.t += 20000; }
  const rep = w.m.report();
  const copy = fakeSave(save.dump()), w2 = world(12, { save: copy });
  const rep2 = w2.m.report();
  ok(rep2.totals.attempts === 40 && rep2.totals.correct === rep.totals.correct && JSON.stringify(rep2.skills) === JSON.stringify(rep.skills) && rep2.due.length === rep.due.length && rep.due.length > 0, 'save: progress survives a reload through JSON');
  ok(seen.every((id) => w2.m.levelFor(id) === w.m.levelFor(id)), 'save: levels survive a reload');
  copy.select('p2');
  ok(w2.m.report().totals.attempts === 0 && w2.m.prefs().grade === 5, 'save: another profile starts clean');
  copy.select('p1'); ok(w2.m.report().totals.attempts === 40, 'save: switching back restores the first profile');
  w2.m.reset(); ok(w2.m.report().totals.attempts === 0 && w2.m.report().due.length === 0 && copy.slice('prefs', {}).mathGrade === 5, 'reset: clears the learning record, keeps preferences');
  save.block(true);
  const p = w.m.next({ context: 'overcharge' });
  ok(p.prompt && w.m.record(p, { correct: true, ms: 3000 }).first && w.m.report().totals.attempts === 1, 'save: blocked storage falls back to memory');
  save.block(false); save.select(null);
  ok(w.m.next({}).prompt && w.m.report().totals.attempts >= 0, 'save: no active profile does not create one');
  ok(JSON.stringify(save.dump()).length < 60000, 'save: the slice stays small', `${JSON.stringify(save.dump()).length} bytes`);
});

// ---------------------------------------------------------------------------------------------
section('spaced repetition', () => {
  const w = world(21), m = w.m;
  m.setPrefs({ grade: 5, auto: false });
  const step = (right = true, ctx = 'cache') => { const p = m.next({ context: ctx }); answer(w, p, right); w.t += 15000; return p; };
  /** Ask until a review turns up; returns how many other problems came first. */
  const untilReview = (max) => { for (let i = 0; i < max; i++) { const p = m.next({ context: 'cache' }); if (p.review) return { p, gap: i }; answer(w, p, true); w.t += 15000; } return { p: null, gap: max }; };
  for (let i = 0; i < 5; i++) step(true);
  const missed = m.next({ context: 'cache', review: false });
  answer(w, missed, false); w.t += 15000;
  ok(m.report().due.length === 1 && m.report().due[0].prompt === missed.prompt && m.report().due[0].stage === 1 && m.report().due[0].wrong.includes(wrongFor(missed)), 'review: a miss is queued with the wrong answer typed');
  let r = untilReview(10);
  ok(r.p && r.gap >= STAGES[1].gap[0] && r.gap <= STAGES[1].gap[1], 'review: a variant comes back after 2 to 4 other problems', `gap ${r.gap}`);
  ok(r.p && r.p.skill === missed.skill && r.p.kind === missed.kind && r.p.level === missed.level && r.p.prompt !== missed.prompt && r.p.review.stage === 1, 'review: the variant has the same skill, template and level but new numbers', r.p && `${missed.prompt} / ${r.p.prompt}`);
  answer(w, r.p, true); w.t += 15000;
  r = untilReview(20);
  ok(r.p && r.gap >= STAGES[2].gap[0] && r.gap <= STAGES[2].gap[1] && r.p.prompt === missed.prompt && r.p.answer === missed.answer, 'review: the original problem is asked again 8 to 12 problems later', `gap ${r.gap}`);
  answer(w, r.p, true); w.t += 15000;
  r = untilReview(40);
  ok(!r.p, 'review: nothing more the same day');
  ok(m.report().due[0].when === new Date(START + DAY).toLocaleDateString('en-CA'), 'review: the next one is dated tomorrow', m.report().due[0].when);
  w.t = new Date(2031, 2, 4, 9, 0, 0).getTime();
  r = untilReview(3);
  ok(r.p && r.p.review.stage === 3 && r.p.skill === missed.skill && r.p.prompt !== missed.prompt, 'review: a variant returns the next calendar day');
  answer(w, r.p, true);
  ok(m.report().due.length === 0 && m.report().totals.reviewsRetired === 1, 'review: a problem missed once retires after three clean passes');
  w.t += 9 * DAY; ok(!untilReview(12).p, 'review: a retired problem does not come back');

  // a miss during review starts the item over, and it then runs all five stages
  const again = m.next({ context: 'cache', review: false }); answer(w, again, false); w.t += 15000;
  r = untilReview(10); answer(w, r.p, false); w.t += 15000;
  ok(m.report().due.length === 1 && m.report().due[0].stage === 1 && m.report().due[0].misses === 2 && m.report().due[0].stages === 5, 'review: missing the review sends it back to stage 1');
  r = untilReview(10);
  ok(r.p && r.gap >= 2 && r.gap <= 4 && r.p.review.misses === 2, 'review: and it comes back again after 2 to 4 problems', `gap ${r.gap}`);
  answer(w, r.p, true); w.t += 15000;
  r = untilReview(20); ok(r.p && r.p.review.stage === 2, 'review: twice-missed, stage 2 the same day'); answer(w, r.p, true);
  w.t = new Date(new Date(w.t).getFullYear(), new Date(w.t).getMonth(), new Date(w.t).getDate() + 1, 9, 0, 0).getTime();
  r = untilReview(3); ok(r.p && r.p.review.stage === 3, 'review: twice-missed, stage 3 the next day'); answer(w, r.p, true);
  w.t += 2 * DAY; ok(!untilReview(12).p, 'review: not yet due two days later');
  w.t += DAY; r = untilReview(3);
  ok(r.p && r.p.review.stage === 4 && r.p.skill === again.skill, 'review: a twice-missed problem is due again three days later');
  answer(w, r.p, true);
  w.t += 6 * DAY; ok(!untilReview(12).p, 'review: not yet due six days later');
  w.t += DAY; r = untilReview(3);
  ok(r.p && r.p.review.stage === 5, 'review: and once more a week after that');
  answer(w, r.p, true);
  ok(m.report().due.length === 0 && m.report().totals.reviewsRetired === 2, 'review: after five clean passes it retires');

  // many misses at once: reviews never crowd out new problems, and every missed problem is re-asked
  const w3 = world(22), m3 = w3.m; m3.setPrefs({ grade: 6, auto: false });
  const missedKeys = new Set();
  for (let i = 0; i < 8; i++) { const p = m3.next({ context: 'cache', review: false }); answer(w3, p, false); missedKeys.add(`${p.skill}|${p.kind}`); }
  let since = 9, minGap = 9, reviews = 0; const reasked = new Set();
  for (let i = 0; i < 45; i++) { const p = m3.next({ context: 'cache' }); if (p.review) { minGap = Math.min(minGap, since); since = 0; reviews++; reasked.add(`${p.skill}|${p.kind}`); } else since++; answer(w3, p, true); }
  ok(minGap >= 2 && reviews <= 15, 'review: at least two new problems between reviews', `gap ${minGap}, ${reviews} reviews in 45`);
  ok([...missedKeys].every((k) => reasked.has(k)), 'review: every missed problem is re-asked', `${reasked.size} of ${missedKeys.size}`);
  // quick contexts never get a multi-step review
  const w4 = world(23), m4 = w4.m; m4.setPrefs({ grade: 7, auto: false });
  let multi = null;
  for (let i = 0; i < 400 && !multi; i++) { const p = m4.next({ context: 'terminal', review: false }); if (p.steps > 1) multi = p; else answer(w4, p, true); }
  ok(!!multi, 'review: found a multi-step terminal problem to miss');
  if (multi) {
    answer(w4, multi, false);
    let leaked = false; for (let i = 0; i < 12; i++) { const p = m4.next({ context: 'overcharge' }); if (p.review && p.steps > 1) leaked = true; answer(w4, p, true); }
    ok(!leaked, 'review: multi-step reviews wait for a calm context');
    let came = false; for (let i = 0; i < 4 && !came; i++) { const p = m4.next({ context: 'terminal' }); came = !!p.review; answer(w4, p, true); }
    ok(came, 'review: and are asked at the next terminal');
  }
});

// ---------------------------------------------------------------------------------------------
section('selection', () => {
  const draw = (w, n, opts) => { const out = []; for (let i = 0; i < n; i++) { const p = w.m.next(opts(i)); out.push(p); answer(w, p, w.R.next() < 0.85); w.t += 12000; } return out; };
  // parent-selected skills
  let w = world(31); w.m.setPrefs({ grade: 4, skills: ['mul.t7', 'frac.equiv', 'geo.perimeter'] });
  let ps = draw(w, 240, () => ({ context: 'overcharge' }));
  const counts = {}; for (const p of ps) counts[p.skill] = (counts[p.skill] || 0) + 1;
  ok(Object.keys(counts).sort().join() === 'frac.equiv,geo.perimeter,mul.t7', 'selection: only parent-selected skills are asked', JSON.stringify(counts));
  ok(Object.values(counts).every((c) => c >= 40), 'selection: every selected skill gets a fair share', JSON.stringify(counts));
  ok(ps.filter((p, i) => i && p.skill === ps[i - 1].skill && !p.review).length / ps.length < 0.2, 'selection: selected skills are interleaved');
  // grade band, auto off
  for (const g of [2, 3, 5, 8]) {
    w = world(40 + g); w.m.setPrefs({ grade: g, auto: false });
    ps = draw(w, 300, (i) => ({ context: ['overcharge', 'decrypt', 'terminal', 'cache'][i % 4] }));
    const grades = ps.map((p) => SKILL.get(p.skill).grade);
    ok(grades.every((x) => x <= g + 1), `selection: grade ${g} never reaches past grade ${g + 1}`, `max ${Math.max(...grades)}`);
    ok(grades.filter((x) => x === g).length / grades.length >= (g === 2 ? 0.6 : 0.3) && grades.filter((x) => x > g).length / grades.length <= 0.1, `selection: grade ${g} draws mostly from its own grade band`, `${grades.filter((x) => x === g).length} at grade, ${grades.filter((x) => x > g).length} above`);
    const strands = new Set(ps.map((p) => p.strandId));
    ok(strands.size >= (g === 2 ? 3 : 5), `selection: grade ${g} covers several strands`, [...strands].join());
    const same = ps.filter((p, i) => i && !p.review && !ps[i - 1].review && p.strandId === ps[i - 1].strandId).length / ps.length;
    ok(same < (g === 2 ? 0.45 : 0.25), `selection: strands are interleaved at grade ${g}`, same.toFixed(2));
    ok(ps.filter((p, i) => i && !p.review && p.prompt === ps[i - 1].prompt).length === 0, `selection: no problem is repeated back to back at grade ${g}`);
  }
  // context awareness
  w = world(51); w.m.setPrefs({ grade: 6, auto: false });
  const by = { overcharge: [], decrypt: [], terminal: [], cache: [] };
  for (let i = 0; i < 1200; i++) { const ctx = Object.keys(by)[i % 4]; const p = w.m.next({ context: ctx, review: false }); by[ctx].push(p); w.m.record(p, { correct: w.R.next() < 0.8, ms: 5000, context: ctx }); }
  const mean = (a, f) => a.reduce((s, p) => s + f(p), 0) / a.length;
  for (const q of ['overcharge', 'decrypt']) {
    ok(by[q].every((p) => p.steps === 1), `context: ${q} asks single-step problems only`);
    ok(by[q].every((p) => p.level <= quickMax(SKILL.get(p.skill))), `context: ${q} respects each skill's quick-level cap`);
    ok(mean(by[q], (p) => p.secs) < mean(by.terminal, (p) => p.secs) * 0.85, `context: ${q} problems are quicker than terminal ones`, `${mean(by[q], (p) => p.secs).toFixed(1)}s vs ${mean(by.terminal, (p) => p.secs).toFixed(1)}s`);
  }
  ok(by.terminal.filter((p) => p.steps > 1).length / by.terminal.length > 0.15 && by.terminal.filter((p) => p.steps > 1).length > by.cache.filter((p) => p.steps > 1).length, 'context: terminals get multi-step problems', `${by.terminal.filter((p) => p.steps > 1).length} of ${by.terminal.length}`);
  w = world(52); w.m.setPrefs({ grade: 6, auto: false });
  ps = []; for (let i = 0; i < 200; i++) ps.push(w.m.next({ context: 'deal', review: false }));
  ok(ps.filter((p) => ['percent', 'decimals', 'muldiv', 'ratio'].includes(p.strandId)).length / ps.length > 0.6, 'context: shop deals lean on percentages, decimals and rates');
});

// ---------------------------------------------------------------------------------------------
// simulated learners: `skill` is the grade the child can really work at
const sims = [];
function simulate({ label, trueGrade, grade = 5, auto = true, n = 700, seed }) {
  const w = world(seed), m = w.m, R = rng(seed * 7 + 1);
  m.setPrefs({ grade, auto });
  const gauss = () => Math.sqrt(-2 * Math.log(1 - R.next())) * Math.cos(2 * Math.PI * R.next());
  const theta = new Map(SKILLS.map((s) => [s.id, 5 + 2 * (trueGrade - s.grade) + 0.8 * gauss()]));     // ability on the 1..10 level scale
  const pRight = (id, L) => 0.03 + 0.95 / (1 + Math.exp(1.3 * (L - theta.get(id))));
  const log = [];
  let maxDrop = 0, reasks = 0, misses = 0, firstTry = 0;
  const pendingMiss = [];
  for (let i = 0; i < n; i++) {
    const ctx = ['overcharge', 'decrypt', 'terminal', 'cache'][i % 4];
    const p = m.next({ context: ctx });
    const right = R.next() < pRight(p.skill, p.level);
    const ms = Math.round(p.secs * 1000 * Math.exp(0.22 * (p.level - theta.get(p.skill))) * Math.exp(0.3 * gauss()));
    const res = answer(w, p, right, Math.max(800, ms), ctx);
    if (!right) maxDrop = Math.max(maxDrop, -res.levelChange);
    const key = `${p.skill}|${p.level}|${p.kind}`;
    if (p.review) { reasks++; const j = pendingMiss.findIndex((x) => x.key === p.review.key); if (j >= 0) pendingMiss.splice(j, 1); }
    if (!right && !p.review) { misses++; if (!pendingMiss.some((x) => x.key === key)) pendingMiss.push({ key, at: i }); }
    if (right) firstTry++;
    log.push({ skill: p.skill, level: p.level, right, review: !!p.review, quick: i % 4 < 2, grade: SKILL.get(p.skill).grade });
    w.t += ms + 9000;
    if (i % 50 === 49) w.t = new Date(new Date(w.t).getFullYear(), new Date(w.t).getMonth(), new Date(w.t).getDate() + 1, 16, 0, 0).getTime();
  }
  const tail = log.slice(Math.floor(n * 0.4));
  const rep = m.report();
  const tried = rep.skills.filter((s) => s.attempts >= 10);
  const levelErr = tried.map((s) => s.level - (theta.get(s.id) - 1.07));        // the staircase should sit where 80% are right: about one level under ability
  const share = (a) => (a.length ? a.filter((x) => x.right).length / a.length : NaN);
  const out = { label, trueGrade, grade, rate: share(tail), fresh: share(tail.filter((x) => !x.review)), review: share(tail.filter((x) => x.review)), reviewShare: tail.filter((x) => x.review).length / tail.length, quickRate: share(tail.filter((x) => x.quick)), calmRate: share(tail.filter((x) => !x.quick)), meanLevelAtGrade: avg(rep.skills.filter((s) => s.grade === grade && s.attempts >= 5).map((s) => s.level)),
    meanAbsErr: avg(levelErr.map(Math.abs)), bias: avg(levelErr), attainment: avg(rep.skills.filter((s) => s.attempts >= 5).map((s) => 2 * s.grade + s.level)), tried: tried.length, mastered: rep.totals.mastered, working: rep.workingGrade, maxDrop, reasks, misses, stale: pendingMiss.filter((x) => x.at < n - 30).length, queue: rep.due.length, rep, w };
  sims.push(out);
  return out;
}
function avg(a) { return a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN; }

section('adaptive learner model', () => {
  const runs = [
    simulate({ label: 'two grades behind', trueGrade: 3, seed: 101 }),
    simulate({ label: 'one grade behind', trueGrade: 4, seed: 102 }),
    simulate({ label: 'at grade', trueGrade: 5, seed: 103 }),
    simulate({ label: 'one grade ahead', trueGrade: 6, seed: 104 }),
    simulate({ label: 'two grades ahead', trueGrade: 7, seed: 105 }),
  ];
  for (let i = 1; i < runs.length; i++) ok(runs[i].meanLevelAtGrade > runs[i - 1].meanLevelAtGrade + 0.3, 'adaptive: stronger learners settle at higher levels', `${runs[i - 1].label} ${runs[i - 1].meanLevelAtGrade.toFixed(2)} vs ${runs[i].label} ${runs[i].meanLevelAtGrade.toFixed(2)}`);
  for (const r of runs) {
    ok(r.rate >= 0.72 && r.rate <= 0.88, 'adaptive: first-try success settles near 80% (72% to 88%)', `${r.label}: ${(r.rate * 100).toFixed(1)}%`);
    ok(r.fresh >= 0.74 && r.fresh <= 0.88, 'adaptive: new (non-review) problems are answered right about 80% of the time (74% to 88%)', `${r.label}: ${(r.fresh * 100).toFixed(1)}%`);
    ok(r.reviewShare <= 0.34, 'adaptive: reviews take at most a third of the questions', `${r.label}: ${(r.reviewShare * 100).toFixed(1)}%`);
    ok(r.maxDrop <= 1.0001, 'adaptive: a miss never costs more than one level', `${r.label}: ${r.maxDrop.toFixed(2)}`);
    ok(r.meanAbsErr <= 1.5, 'adaptive: levels track each skill\'s true ability (mean error at most 1.5 levels)', `${r.label}: ${r.meanAbsErr.toFixed(2)} over ${r.tried} skills`);
    ok(r.reasks > 0 && r.stale === 0, 'adaptive: every missed problem is re-asked', `${r.label}: ${r.reasks} reviews, ${r.stale} never re-asked`);
    ok(r.queue <= 40, 'adaptive: the review queue stays bounded', `${r.label}: ${r.queue}`);
  }
  ok(runs[0].working < 5 && runs[4].working > 5 && runs[2].working >= 5, 'adaptive: the grade band moves down for a struggling learner and up for a strong one', runs.map((r) => r.working).join(' '));
  // attainment = grade of the skill (two levels to a grade) plus the level reached, averaged over the skills practised
  for (let i = 1; i < runs.length; i++) ok(runs[i].attainment > runs[i - 1].attainment + 0.5, 'adaptive: stronger learners work on harder material at higher levels', runs.map((r) => r.attainment.toFixed(1)).join(' '));
  ok(runs[2].mastered > runs[0].mastered && runs[4].mastered >= 5, 'adaptive: mastery is recorded', runs.map((r) => r.mastered).join(' '));
  // with auto off the grade band stays put but levels still adapt
  const fixed = simulate({ label: 'ahead, auto off', trueGrade: 7, auto: false, seed: 106 });
  // a child two grades ahead with the grade pinned by the parent runs into the top level of the easy skills, so success sits above the target
  ok(fixed.working === 5 && fixed.rate >= 0.72 && fixed.rate <= 0.96 && fixed.meanLevelAtGrade >= 7, 'adaptive: with auto off the grade stays where the parent set it and levels still climb', `${fixed.working}, ${(fixed.rate * 100).toFixed(1)}%, level ${fixed.meanLevelAtGrade.toFixed(1)}`);
  // levels fall gently and recover: a run of misses then a run of fast right answers
  const w = world(61), m = w.m; m.setPrefs({ grade: 5, auto: false });
  const lv = () => w.m.report().skills.find((s) => s.id === 'dec.add');
  for (let i = 0; i < 12; i++) { const p = m.next({ skill: 'dec.add', review: false }); m.record(p, { correct: true, ms: 2500, hints: 0 }); }
  const high = lv().level;
  for (let i = 0; i < 3; i++) { const p = m.next({ skill: 'dec.add', review: false }); m.record(p, { correct: false, ms: 9000, hints: 0 }); }
  const low = lv().level;
  ok(high >= 7 && low < high && low >= high - 3, 'adaptive: fast right answers raise the level; three misses lower it by at most three', `${high} -> ${low}`);
  const slow = world(62); slow.m.setPrefs({ grade: 5, auto: false });
  for (let i = 0; i < 12; i++) { const p = slow.m.next({ skill: 'dec.add', review: false }); slow.m.record(p, { correct: true, ms: p.secs * 4000, hints: 0 }); }
  const hinted = world(63); hinted.m.setPrefs({ grade: 5, auto: false });
  for (let i = 0; i < 12; i++) { const p = hinted.m.next({ skill: 'dec.add', review: false }); hinted.m.record(p, { correct: true, ms: 5000, hints: 2 }); }
  const sl = slow.m.report().skills.find((s) => s.id === 'dec.add').level, hl = hinted.m.report().skills.find((s) => s.id === 'dec.add').level;
  ok(sl < high && hl < sl, 'adaptive: slow answers raise the level less, hinted answers least', `fast ${high}, slow ${sl}, hinted ${hl}`);
});

section('report', () => {
  const sim = sims.find((x) => x.label === 'at grade') || simulate({ label: 'at grade', trueGrade: 5, seed: 103 });   // reuse the adaptive section's run when it ran
  const r = sim.rep, w = sim.w;
  for (const k of ['totals', 'streaks', 'skills', 'strands', 'days', 'missed', 'due', 'next', 'strengths', 'contexts', 'summary']) ok(r[k] != null, 'report: sections present', k);
  ok(r.skills.length === SKILLS.length && r.skills.every((s) => s.attempts >= s.correct && (s.attempts === 0 ? s.accuracy === null && s.status === 'new' : Math.abs(s.accuracy - s.correct / s.attempts) < 1e-9) && s.level >= 1 && s.level <= 10 && s.mastery >= 0 && s.mastery <= 1 && ['up', 'flat', 'down'].includes(s.trend) && ['new', 'learning', 'practice', 'mastered'].includes(s.status)), 'report: per-skill attempts, accuracy, level, mastery, trend, status');
  const sumA = r.skills.reduce((a, s) => a + s.attempts, 0), sumC = r.skills.reduce((a, s) => a + s.correct, 0);
  ok(sumA === r.totals.attempts && sumC === r.totals.correct && r.totals.attempts === 700, 'report: totals equal the sum over skills', `${sumA} ${r.totals.attempts}`);
  ok(r.strands.length === STRANDS.length && r.strands.reduce((a, s) => a + s.attempts, 0) === sumA && r.strands.every((s) => s.accuracy === null || (s.accuracy >= 0 && s.accuracy <= 1)), 'report: per-strand figures add up');
  ok(r.days.length === 14 && r.days.reduce((a, d) => a + d.attempts, 0) === 700 && r.days.reduce((a, d) => a + d.ms, 0) === r.totals.timeMs && r.days.every((d) => /^\d{4}-\d\d-\d\d$/.test(d.date) && d.ms > 0 && d.correct + d.missed === d.attempts), 'report: time on task and answers per day', `${r.days.length} days`);
  ok(r.streaks.best >= r.streaks.current && r.streaks.best >= 5 && r.streaks.days === 14, 'report: streaks (answers in a row, days in a row)', JSON.stringify(r.streaks));
  ok(r.missed.length > 0 && r.missed.every((x) => x.prompt && x.answer && x.misses >= 1 && Array.isArray(x.wrong) && x.wrong.length >= 1 && x.wrong.every((t) => t !== x.answer)) && r.missed.every((x, i) => !i || x.misses <= r.missed[i - 1].misses), 'report: most-missed problems carry the wrong answers typed, worst first');
  ok(r.due.every((d) => d.skill && d.prompt && d.stage >= 1 && d.stage <= 5 && (d.when === 'now' || d.when === 'soon' || /^\d{4}-\d\d-\d\d$/.test(d.when))) && r.totals.reviewsQueued === r.due.length, 'report: skills due for review');
  ok(r.next.length >= 1 && r.next.length <= 5 && r.next.every((x) => SKILL.has(x.skill) && x.name && x.reason.length > 10), 'report: what to practise next, with reasons');
  ok(typeof r.summary === 'string' && r.summary.length > 60 && /right on the first try/.test(r.summary) && !BANNED.test(r.summary + JSON.stringify(r.next) + JSON.stringify(r.strengths)), 'report: plain-language summary', r.summary);
  ok(['overcharge', 'decrypt', 'terminal', 'cache'].every((c) => r.contexts[c]?.attempts === 175), 'report: accuracy by context (combat and calm kept apart)', JSON.stringify(r.contexts));
  const strong = sims.find((x) => x.label === 'two grades ahead') || simulate({ label: 'two grades ahead', trueGrade: 7, seed: 105 });
  const weak = sims.find((x) => x.label === 'two grades behind') || simulate({ label: 'two grades behind', trueGrade: 3, seed: 101 });
  ok(strong.rep.strengths.length >= 1 && strong.rep.totals.mastered >= 5, 'report: strengths listed for a strong learner');
  ok(weak.rep.next.some((x) => /level \d+ of 10/.test(x.reason)), 'report: a struggling learner gets concrete practice advice');
  const empty = createMath().report();
  ok(empty.totals.attempts === 0 && empty.totals.accuracy === null && /No problems answered yet/.test(empty.summary) && empty.skills.length === SKILLS.length, 'report: an empty profile reads sensibly');
  ok(JSON.stringify(r).length < 120000, 'report: serialisable and modest in size');
  void w;
});

// ---------------------------------------------------------------------------------------------
// summary
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
if (rows.length) {
  console.log(`\nGENERATORS  (${N} problems per skill and level, plus ${N_MODE} quick and ${N_MODE} deep)`);
  console.log(`${pad('skill', 22)}${pad('gr', 3)}${lpad('problems', 9)}${lpad('kinds', 6)}${lpad('min distinct', 13)}${lpad('max len', 8)}${lpad('verified', 9)}${lpad('tip used', 9)}${lpad('load 1-3', 9)}${lpad('8-10', 6)}${lpad('rho', 6)}`);
  for (const r of rows) console.log(`${pad(r.id + (TIERS[r.id] ? ' *' : ''), 22)}${pad(r.grade, 3)}${lpad(r.n, 9)}${lpad(r.kinds.size, 6)}${lpad(r.minDistinct, 13)}${lpad(r.maxLen, 8)}${lpad(`${Math.round((r.verified / r.n) * 100)}%`, 9)}${lpad(`${Math.round((r.fallback / r.n) * 100)}%`, 9)}${lpad(r.low.toFixed(1), 9)}${lpad(r.high.toFixed(1), 6)}${lpad(r.rho.toFixed(2), 6)}`);
  const tot = rows.reduce((a, r) => a + r.n, 0), ver = rows.reduce((a, r) => a + r.verified, 0);
  console.log(`${pad('TOTAL', 25)}${lpad(tot, 9)}${lpad('', 19)}${lpad(Math.max(...rows.map((r) => r.maxLen)), 8)}${lpad(`${Math.round((ver / tot) * 100)}%`, 9)}`);
  console.log('verified = answers confirmed by an independent evaluation of the prompt text (word problems cannot be read this way)');
  console.log('tip used = problems where a generic method tip replaced a hint that would have shown the answer');
  console.log('load = text-based mental-load score, mean of levels 1-3 and 8-10; rho = rank correlation of load with level');
  console.log(`* = concept-ladder skill: the load includes a hand-ranked tier per template (${Object.keys(TIERS).length} skills, see TIERS in this file)`);
  const ex = rows.reduce((a, r) => a + r.exempt, 0);
  console.log(`hints that repeat a number already printed in the prompt, where that number equals the answer: ${ex}`);
}
if (sims.length) {
  console.log('\nSIMULATED LEARNERS  (700 problems each, set to grade 5)');
  console.log(`${pad('learner', 20)}${lpad('1st-try', 8)}${lpad('new', 7)}${lpad('review', 7)}${lpad('combat', 7)}${lpad('calm', 7)}${lpad('lvl@gr5', 8)}${lpad('lvl err', 8)}${lpad('bias', 7)}${lpad('works at', 9)}${lpad('mastered', 9)}${lpad('misses', 7)}${lpad('reviews', 8)}${lpad('queued', 7)}`);
  const pc = (x) => `${(x * 100).toFixed(0)}%`;
  for (const s of sims) console.log(`${pad(s.label, 20)}${lpad(`${(s.rate * 100).toFixed(1)}%`, 8)}${lpad(pc(s.fresh), 7)}${lpad(pc(s.review), 7)}${lpad(pc(s.quickRate), 7)}${lpad(pc(s.calmRate), 7)}${lpad(s.meanLevelAtGrade.toFixed(1), 8)}${lpad(s.meanAbsErr.toFixed(2), 8)}${lpad(s.bias.toFixed(2), 7)}${lpad(`grade ${s.working}`, 9)}${lpad(s.mastered, 9)}${lpad(s.misses, 7)}${lpad(s.reasks, 8)}${lpad(s.queue, 7)}`);
}
console.log('\nSECTIONS');
for (const s of sections) console.log(`${pad(s.name, 24)}${lpad(s.checks, 10)} checks${lpad(s.failed, 8)} failed`);
const failed = [...failures.values()].reduce((a, f) => a + f.n, 0);
if (failed) {
  console.log('\nFAILURES');
  for (const [group, f] of [...failures].sort((a, b) => b[1].n - a[1].n)) {
    console.log(`  ${lpad(f.n, 7)} x  ${group}`);
    if (f.by.size) console.log(`             by skill: ${[...f.by].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    for (const d of f.first) if (d) console.log(`             ${d}`);
  }
}
console.log(`\n${checks} checks, ${failed} failed, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
console.log(failed ? 'FAIL' : 'ALL TESTS PASSED');
process.exit(failed ? 1 : 0);
