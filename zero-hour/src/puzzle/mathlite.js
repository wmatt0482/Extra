// Stream PUZZLES. Number handling shared by the LINK wrist computer, the terminals and the shop:
// forgiving parsing of what a player types, exact comparison, formatting, a seeded RNG, and a thin
// adapter over G.math (stream MATH). When G.math is missing the adapter falls back to a small internal
// generator so every feature still runs alone. No DOM, no three.

/** Greatest common divisor (always >= 0). */
export function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; }
/** Least common multiple. */
export const lcm = (a, b) => (a / (gcd(a, b) || 1)) * b;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** A number as a short string with no float noise: fmt(0.30000000000000004) -> "0.3", fmt(12) -> "12". */
export function fmt(v, dp = 3) {
  if (!Number.isFinite(v)) return '?';
  const s = (Math.round(v * 10 ** dp) / 10 ** dp).toFixed(dp);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}
/** Thousands separators: grp(12500) -> "12,500". */
export const grp = (n) => fmt(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** n/d in lowest terms as text: fracStr(2, 4) -> "1/2", fracStr(4, 2) -> "2". */
export function fracStr(n, d) {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1; n /= g; d /= g;
  return d === 1 ? String(n) : `${n}/${d}`;
}
/** Ordinal word for small counts: ord(1) -> "1st". */
export const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

/**
 * Parse what a player typed. Accepts "12", "-3.5", ".5", "1/2", "1 1/2", "1,200", "45%", "12 m", "−4".
 * @returns {{ value: number, n: number, d: number, kind: 'int'|'decimal'|'fraction'|'mixed' } | null} n/d is exact and reduced
 */
export function parseNum(raw) {
  if (raw == null) return null;
  let s = String(raw).trim().replace(/[−–—]/g, '-').replace(/,(?=\d{3}(?:\D|$))/g, '');
  s = s.replace(/^[^\d.\-]+/, '').replace(/[^\d]+$/, '');          // currency in front, units behind
  if (!s) return null;
  let m;
  if ((m = /^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s))) {
    const w = +m[2], a = +m[3], b = +m[4]; if (!b) return null;
    const sign = m[1] ? -1 : 1, n = sign * (w * b + a), g = gcd(n, b) || 1;
    return { value: n / b, n: n / g, d: b / g, kind: 'mixed' };
  }
  if ((m = /^(-?\d+)\s*\/\s*(\d+)$/.exec(s))) {
    const a = +m[1], b = +m[2]; if (!b) return null;
    const g = gcd(a, b) || 1;
    return { value: a / b, n: a / g, d: b / g, kind: 'fraction' };
  }
  if ((m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(s)) && (m[2] || m[3])) {
    const frac = (m[3] || '').slice(0, 9), k = frac.length;
    const d = 10 ** k, n = (m[1] ? -1 : 1) * (Number(m[2] || '0') * d + Number(frac || '0')), g = gcd(n, d) || 1;
    return { value: n / d, n: n / g, d: d / g, kind: k && Number(frac) ? 'decimal' : 'int' };
  }
  return null;
}
/** True when two parsed numbers (or plain numbers) are equal. Exact for rationals, tolerant for floats. */
export function same(a, b, tol = 1e-9) {
  const A = typeof a === 'number' ? { value: a } : a, B = typeof b === 'number' ? { value: b } : b;
  if (!A || !B) return false;
  if (A.d && B.d && Number.isSafeInteger(A.n * B.d) && Number.isSafeInteger(B.n * A.d)) return A.n * B.d === B.n * A.d;
  return Math.abs(A.value - B.value) <= tol * Math.max(1, Math.abs(B.value));
}
/** Parse `input` and compare with `expected` (number or string). */
export function checkNum(input, expected, tol) {
  const p = parseNum(input), e = typeof expected === 'number' ? { value: expected } : parseNum(expected);
  if (!p) return { ok: false, parsed: null, empty: !String(input ?? '').trim() };
  if (typeof expected === 'number') { const q = parseNum(fmt(expected, 6)); return { ok: same(p, q && Math.abs(q.value - expected) < 1e-9 ? q : e, tol), parsed: p }; }
  return { ok: same(p, e, tol), parsed: p };
}

/** FNV-1a string hash to an unsigned 32-bit integer. */
export function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/**
 * Seeded random helper (mulberry32). Same seed, same puzzle.
 * @returns {{ next(): number, int(a: number, b: number): number, pick<T>(a: T[]): T, bool(p?: number): boolean, shuffle<T>(a: T[]): T[], sample<T>(a: T[], n: number): T[] }}
 */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => (hi <= lo ? lo : lo + Math.floor(next() * (hi - lo + 1)));
  const shuffle = (arr) => { const o = arr.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  return { next, int, pick: (arr) => arr[Math.floor(next() * arr.length)], bool: (p = 0.5) => next() < p, shuffle, sample: (arr, n) => shuffle(arr).slice(0, n) };
}

/** School grade (2 to 8) that a 1..10 level aims at. */
export const gradeOf = (level) => [2, 2, 3, 4, 5, 6, 6, 7, 8, 8][clamp(Math.round(level), 1, 10) - 1];
/** Level (1..10) a school grade starts at. */
export const levelOfGrade = (grade) => ({ 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 8, 8: 9 })[clamp(Math.round(grade), 2, 8)];

// ---------------------------------------------------------------------------------------------
// Fallback generator: used only while G.math is missing. Ten levels, grades 2 to 8.

let localId = 0;
function fallbackProblem(level, r) {
  const L = clamp(Math.round(level), 1, 10);
  const mk = (prompt, answer, hints, explain, answerType = 'int', unit) => ({ id: 'local-' + (++localId), skill: 'local', level: L, prompt, answer: String(answer), answerType, unit, hints, explain, local: true });
  if (L <= 2) {
    if (r.bool()) { const a = r.int(3, 9 + L * 4), b = r.int(2, 9); return mk(`${a} + ${b}`, a + b, [`Start at ${a} and count on ${b}.`, `Make a ten first if you can.`], `${a} + ${b} = ${a + b}`); }
    const b = r.int(2, 9), a = b + r.int(1, 9 + L * 3); return mk(`${a} − ${b}`, a - b, [`Count back ${b} from ${a}.`, `Or ask: ${b} plus what makes ${a}?`], `${a} − ${b} = ${a - b}`);
  }
  if (L === 3) { const a = r.int(2, 5), b = r.int(2, 10); return mk(`${a} × ${b}`, a * b, [`That is ${a} groups of ${b}.`, `Skip count by ${b}, ${a} times.`], `${a} × ${b} = ${a * b}`); }
  if (L === 4) {
    if (r.bool()) { const a = r.int(6, 12), b = r.int(6, 9); return mk(`${a} × ${b}`, a * b, [`Split it: ${a} × ${b} = ${a} × ${b - 1} + ${a}.`, `${a} × ${b - 1} = ${a * (b - 1)}.`], `${a} × ${b} = ${a * b}`); }
    const b = r.int(3, 9), q = r.int(4, 12); return mk(`${b * q} ÷ ${b}`, q, [`Which number times ${b} makes ${b * q}?`, `${b} × ${q - 1} = ${b * (q - 1)}. One more group.`], `${b * q} ÷ ${b} = ${q}`);
  }
  if (L === 5) {
    if (r.bool()) { const a = r.int(12, 48), b = r.int(3, 8); return mk(`${a} × ${b}`, a * b, [`Split ${a} into tens and ones.`, `${Math.floor(a / 10) * 10} × ${b} = ${Math.floor(a / 10) * 10 * b}, then add ${a % 10} × ${b}.`], `${a} × ${b} = ${a * b}`); }
    const d = r.pick([2, 3, 4, 5]), n = r.int(1, d - 1), q = r.int(3, 12); return mk(`${n}/${d} of ${d * q}`, n * q, [`Find 1/${d} of ${d * q} first.`, `1/${d} of ${d * q} is ${q}. Now take ${n} of those.`], `${d * q} ÷ ${d} = ${q}, and ${q} × ${n} = ${n * q}`);
  }
  if (L === 6) {
    if (r.bool()) { const p = r.pick([10, 20, 25, 50, 75]), base = r.pick([40, 60, 80, 120, 200]); return mk(`${p}% of ${base}`, (p * base) / 100, [`${p}% means ${p} out of every 100.`, `10% of ${base} is ${base / 10}.`], `${p}% of ${base} = ${(p * base) / 100}`, 'decimal'); }
    const a = r.int(12, 95) / 10, b = r.int(12, 95) / 10; return mk(`${fmt(a)} + ${fmt(b)}`, fmt(a + b), [`Line up the decimal points.`, `Add the tenths first, then the ones.`], `${fmt(a)} + ${fmt(b)} = ${fmt(a + b)}`, 'decimal');
  }
  if (L === 7) { const a = r.int(2, 9), b = r.int(2, 9), c = r.int(2, 9); return mk(`${a} + ${b} × ${c}`, a + b * c, [`Multiply before you add.`, `${b} × ${c} = ${b * c}. Now add ${a}.`], `${b} × ${c} = ${b * c}, then ${a} + ${b * c} = ${a + b * c}`); }
  if (L === 8) { const x = r.int(2, 12), b = r.int(1, 20); return mk(`x + ${b} = ${x + b}. Find x.`, x, [`Undo the + ${b}.`, `Take ${b} away from both sides.`], `x = ${x + b} − ${b} = ${x}`); }
  const a = r.int(2, 9), x = r.int(2, 12), b = r.int(1, 20);
  return mk(`${a}x + ${b} = ${a * x + b}. Find x.`, x, [`Undo the + ${b} first.`, `${a}x = ${a * x}. Now divide by ${a}.`], `${a}x = ${a * x + b} − ${b} = ${a * x}, so x = ${a * x} ÷ ${a} = ${x}`);
}

/**
 * Adapter over G.math. Every call survives a missing or throwing engine.
 * @param {object} G game context
 */
export function mathFor(G) {
  const r = makeRng((Date.now() ^ 0x9e3779b9) >>> 0);
  const local = { level: 4, run: 0 };
  const warn = (what, e) => console.warn(`[puzzle] G.math.${what} failed; using the built-in fallback`, e);
  const ids = () => { try { return (G.math?.skills || []).map((s) => (typeof s === 'string' ? s : s.id)); } catch { return []; } };
  const api = {
    /** True when the real engine is present. */
    get live() { return !!G.math; },
    /** First of `candidates` that the engine knows, or null. A candidate may also be a RegExp. */
    skill(candidates = []) {
      const have = ids();
      for (const c of candidates) { const hit = c instanceof RegExp ? have.find((id) => c.test(id)) : have.includes(c) ? c : null; if (hit) return hit; }
      return null;
    },
    /** The engine's own level 1..10 for one skill id (its difficulty scale inside that skill), or null. */
    skillLevel(id) {
      if (!id || !G.math?.levelFor) return null;
      try { const v = G.math.levelFor(id); return Number.isFinite(v) ? clamp(Math.round(v), 1, 10) : null; } catch (e) { warn('levelFor', e); return null; }
    },
    /**
     * Terminal level 1..10 for a skill (or candidate list). A terminal's ten levels climb through grades 2 to 8, so
     * the level starts from the grade the player is working at and is then nudged by the engine's level for the
     * skill: one down when the player is behind where that grade normally starts, up to two up when ahead. A skill
     * that school teaches in a later grade (percent or ratio for a 4th grader) starts one level lower for each grade.
     */
    level(candidates, dflt) {
      const id = Array.isArray(candidates) ? api.skill(candidates) : candidates;
      let prefs = null;
      try { prefs = G.math?.prefs?.() || null; } catch (e) { warn('prefs', e); }
      const grade = prefs?.workingGrade ?? prefs?.grade;
      const lv = api.skillLevel(id);
      if (Number.isFinite(grade)) {
        let bias = 0;
        const def = id ? (G.math.skills || []).find((s) => s.id === id) : null;
        if (lv != null && Number.isFinite(def?.grade)) bias = clamp(Math.round((lv - clamp(3 + 2 * (prefs.grade - def.grade), 1, 8)) / 2), -1, 2);
        const early = Number.isFinite(def?.grade) ? Math.max(0, def.grade - Math.max(grade, prefs.grade ?? 0)) : 0;
        return clamp(levelOfGrade(grade) + bias - early, 1, 10);
      }
      if (lv != null) return lv;
      return dflt ?? (G.math ? 4 : local.level);
    },
    /** Next problem for a context ('overcharge' | 'decrypt' | 'cache' | 'deal' | 'custom' | 'shop'). */
    next(opts = {}) {
      if (G.math?.next) { try { const p = G.math.next(opts); if (p && p.prompt != null) return p; } catch (e) { warn('next', e); } }
      return fallbackProblem(local.level + (opts.context === 'decrypt' ? 1 : 0), r);
    },
    /** @returns {{ correct: boolean, canonical: string, close?: boolean|string }} */
    check(problem, input) {
      if (!problem.local && G.math?.check) { try { const res = G.math.check(problem, input); if (res && typeof res.correct === 'boolean') return res; } catch (e) { warn('check', e); } }
      if (problem.answerType === 'text') return { correct: String(input).trim().toLowerCase() === String(problem.answer).trim().toLowerCase(), canonical: String(problem.answer) };
      return { correct: checkNum(input, String(problem.answer)).ok, canonical: String(problem.answer) };
    },
    /** Record one answer. Terminal steps pass their own Problem-shaped object. */
    record(problem, data) {
      if (G.math?.record) { try { G.math.record(problem, data); return; } catch (e) { warn('record', e); } }
      if (problem.local) { local.run = data.correct ? Math.max(1, local.run + 1) : Math.min(-1, local.run - 1); if (local.run >= 3) { local.level = Math.min(10, local.level + 1); local.run = 0; } if (local.run <= -2) { local.level = Math.max(1, local.level - 1); local.run = 0; } }
      G.bus?.emit('math:answered', { problem, correct: data.correct, ms: data.ms, hints: data.hints, context: data.context });
    },
    /** Hint text for a miss (0 = first hint) or null. */
    hint(problem, step) {
      if (!problem.local && G.math?.hint) { try { const t = G.math.hint(problem, step); if (t) return t; } catch (e) { warn('hint', e); } }
      const hs = problem.hints || [];
      return hs.length ? hs[Math.min(step, hs.length - 1)] : null;
    },
  };
  return api;
}

/** Last non-zero digit of a number's whole part (1 when there is none): the single "result value" a solved terminal reports. */
export function resultDigit(n) {
  let v = Math.round(Math.abs(Number(n) || 0));
  if (v === 0) v = Math.round(Math.abs(Number(n) || 0) * 100);
  while (v > 0 && v % 10 === 0) v /= 10;
  return v > 0 ? v % 10 : 1;
}

/**
 * Split `total` into `k` positive parts on a grid of `g`, each at least `min`, shuffled. Parts differ where possible.
 * @returns {number[]}
 */
export function splitSum(r, total, k, min, g = 1) {
  const units = Math.round(total / g), m = Math.max(1, Math.round(min / g));
  let best = null;
  for (let tries = 0; tries < 40; tries++) {
    const parts = new Array(k).fill(m);
    let rest = units - k * m;
    if (rest < 0) { const even = Math.floor(units / k); parts.fill(even); parts[0] += units - even * k; return parts.map((p) => p * g); }
    for (let i = 0; i < k - 1; i++) { const take = r.int(0, Math.floor((rest * 2) / (k - i))); const t = Math.min(rest, take); parts[i] += t; rest -= t; }
    parts[k - 1] += rest;
    best = parts;
    if (new Set(parts).size === k && Math.max(...parts) <= units * 0.72) break;
  }
  return r.shuffle(best).map((p) => Math.round(p * g * 1000) / 1000);
}
