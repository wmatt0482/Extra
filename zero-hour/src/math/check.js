// ZERO HOUR math engine: answer checking. Forgiving about form, strict about value.
// Accepts stray spaces, leading zeros, trailing decimal zeros, a leading plus, thousands separators, units,
// equivalent fractions, mixed numbers and decimal-versus-fraction where the problem allows it. Values are compared
// as exact rationals, never as floats. Pure logic, node-safe.
import { rat, ratFromDecimal, ratEq, ratNeg, ratMul, ratNum } from './num.js';

const MINUS = /[\u2212\u2012\u2013\u2014\uFE63\uFF0D]/g;        // minus sign and dashes a keyboard or IME may produce
const SLASH = /[\u2044\u2215\u00F7]/g;                          // fraction slash, division slash, ÷
const SPACES = /[\u00A0\u2000-\u200B\u202F\u205F\u3000\t]/g;

/**
 * Parse what a player typed into an exact value.
 * @param {string|number} input
 * @param {string} [unit] the problem's unit, accepted after the number
 * @returns {{ kind: 'empty'|'invalid'|'int'|'decimal'|'fraction'|'mixed', value?: {n: bigint, d: bigint}, lowest?: boolean, text: string }}
 */
export function parseAnswer(input, unit) {
  let s = String(input ?? '').replace(MINUS, '-').replace(SLASH, '/').replace(SPACES, ' ').trim();
  if (s === '') return { kind: 'empty', text: '' };
  if (s.length > 40) return { kind: 'invalid', text: s.slice(0, 40) };
  const typed = s;
  s = s.replace(/^[a-zA-Z?]\s*=\s*/, '').replace(/^=\s*/, '');                       // "x = 5", "= 5"
  s = s.replace(/^\$\s*/, '');
  if (unit && s.toLowerCase().endsWith(String(unit).toLowerCase())) s = s.slice(0, s.length - String(unit).length);   // the problem's own unit
  s = s.replace(/\s*(?:[a-zA-Zµ°%²³πμ]+[²³]?(?:\s*\/\s*[a-zA-Z]+)?(?:\s+[a-zA-Z]+)?)\s*$/, '');   // any other trailing unit: m, kW, km/h, %, °, m²
  s = s.replace(/\s+/g, ' ').trim();
  if (s.startsWith('+')) s = s.slice(1).trim();
  if (s.startsWith('- ')) s = '-' + s.slice(2).trim();
  const text = s;
  if (s === '') return { kind: /\d/.test(typed) ? 'empty' : 'invalid', text: typed };

  // mixed number: "1 1/2", "1_1/2", "1+1/2" and the wrist form "1-1/2" (the wrist has no space key)
  let m = /^(-?)(\d+)\s*[ _+-]\s*(\d+)\s*\/\s*(\d+)$/.exec(s);
  if (m) {
    const w = BigInt(m[2]), n = BigInt(m[3]), d = BigInt(m[4]);
    if (d === 0n || n >= d) return { kind: 'invalid', text };
    const v = rat(w * d + n, d);
    if (m[1]) v.n = -v.n;
    return { kind: 'mixed', value: v, lowest: rat(n, d).d === d, text };
  }
  m = /^(-?)\s*(\d+)\s*\/\s*(-?)\s*(\d+)$/.exec(s);
  if (m) {
    const n = BigInt(m[2]), d = BigInt(m[4]);
    if (d === 0n) return { kind: 'invalid', text };
    const v = rat(n, d);
    if ((m[1] === '-') !== (m[3] === '-')) v.n = -v.n;
    return { kind: 'fraction', value: v, lowest: v.d === d && d !== 1n, text };
  }
  if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s) || /^-?[1-9]\d{0,2}( \d{3})+(\.\d+)?$/.test(s)) s = s.replace(/[, ]/g, '');   // 1,250 or 1 250
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');                                                       // decimal comma: 2,5
  if (/^-?(\d+\.?\d*|\.\d+)$/.test(s)) {
    const v = ratFromDecimal(s);
    if (!v) return { kind: 'invalid', text };
    return { kind: s.includes('.') && !/\.0*$/.test(s) ? 'decimal' : 'int', value: v, text };
  }
  return { kind: 'invalid', text };
}

const normText = (s) => String(s ?? '').toLowerCase().replace(/[\s.,;:!?'"]+/g, ' ').trim();
const terminating = (v) => { let d = v.d; while (d % 2n === 0n) d /= 2n; while (d % 5n === 0n) d /= 5n; return d === 1n; };

/**
 * Check an answer.
 * @param {object} problem a Problem from the engine (needs answer, answerType; honours simplest, forms, unit, accept)
 * @param {string|number} input what the player typed
 * @returns {{ correct: boolean, canonical: string, close?: string, near?: 'sign'|'place'|'flipped', nudge?: string, empty?: boolean, invalid?: boolean }}
 *   close: the right value in the wrong form (unsimplified, a decimal where a fraction was asked, a rounded
 *     decimal, a percent typed as a decimal). It is the sentence to show the player and should not count as a miss.
 *   near: the value is wrong but one slip away (sign, place value, fraction upside down). It is a miss; `nudge`
 *     says what to look at.
 */
export function check(problem, input) {
  const canonical = String(problem.answer);
  if (problem.answerType === 'text') {
    const got = normText(input);
    if (!got) return { correct: false, canonical, empty: true };
    const ok = [canonical, ...(problem.accept || [])].some((a) => normText(a) === got);
    return { correct: ok, canonical };
  }
  const got = parseAnswer(input, problem.unit);
  if (got.kind === 'empty') return { correct: false, canonical, empty: true };
  if (got.kind === 'invalid') return { correct: false, canonical, invalid: true, nudge: 'Type a number, like 12, 0.5 or 3/4.' };
  const want = parseAnswer(canonical);
  if (!want.value) return { correct: false, canonical, invalid: true };
  const forms = { decimal: true, fraction: true, mixed: true, ...(problem.forms || {}) };
  const isFrac = got.kind === 'fraction' || got.kind === 'mixed';

  const close = (nudge) => ({ correct: false, canonical, close: nudge, nudge });
  const near = (kind, nudge) => ({ correct: false, canonical, near: kind, nudge });

  if (ratEq(got.value, want.value)) {
    if (got.kind === 'mixed' && !forms.mixed) return close('Right value. Write it as one fraction, top over bottom.');
    if (isFrac && !forms.fraction) return close('Right value. Now write it as a decimal.');
    if (got.kind === 'decimal' && !forms.decimal) return close('Right value. Now write it as a fraction.');
    if (problem.simplest && isFrac && !got.lowest) return close('Right value. Now simplify: divide top and bottom by a common factor.');
    return { correct: true, canonical };
  }

  const w = want.value, g = got.value;
  if (problem.unit === '%' && w.n !== 0n && ratEq(ratMul(g, rat(100n)), w)) return close('That is the decimal. Multiply by 100 to make it a percent.');
  if (got.kind === 'decimal' && !terminating(w) && Math.abs(ratNum(g) - ratNum(w)) < 0.006) return close('That decimal is rounded. Type the exact fraction instead.');
  // the value is wrong: name the common slips so the screen can say more than "no"
  if (w.n !== 0n && ratEq(g, ratNeg(w))) return near('sign', 'Check the sign.');
  if (w.n !== 0n && g.n !== 0n) {
    for (const k of [10n, 100n, 1000n]) {
      if (ratEq(ratMul(g, rat(k)), w) || ratEq(g, ratMul(w, rat(k)))) return near('place', 'The digits are right. Check the place value.');
    }
  }
  if (isFrac && w.d !== 1n && g.n !== 0n && ratEq(rat(g.d, g.n), w)) return near('flipped', 'Check which number goes on top.');
  return { correct: false, canonical };
}
