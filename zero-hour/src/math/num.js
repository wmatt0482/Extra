// ZERO HOUR math engine: exact number helpers. Pure logic (no DOM, no three), runs in the browser and under node.
// Decimals are handled as scaled integers and fractions as integer pairs, so no answer ever carries float noise.

/** Greatest common divisor of two integers (always >= 0). */
export function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a; }
/** Least common multiple of two positive integers. */
export const lcm = (a, b) => (a / gcd(a, b)) * b;

/** Reduce n/d to lowest terms with a positive denominator. Returns [n, d]. */
export function simp(n, d) {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  return [n / g, d / g];
}
/** "n/d" as written (no reduction); whole numbers print without a denominator when d is 1. */
export const frac = (n, d) => (d === 1 ? String(n) : `${n}/${d}`);
/** n/d reduced to lowest terms, as a string. */
export function fracS(n, d) { const [a, b] = simp(n, d); return frac(a, b); }
/** Improper fraction as a mixed number string: 7/2 -> "3 1/2". Proper fractions and whole numbers print plainly. */
export function mixedStr(n, d) {
  const [a, b] = simp(n, d);
  if (b === 1) return String(a);
  const sign = a < 0 ? '-' : '', abs = Math.abs(a), w = Math.floor(abs / b), rem = abs % b;
  return w === 0 ? `${sign}${rem}/${b}` : `${sign}${w} ${rem}/${b}`;
}
/** Decimal string of the scaled integer v / 10^k with trailing zeros removed: dstr(1250, 3) -> "1.25". */
export function dstr(v, k = 0) {
  v = Math.round(v);
  if (k <= 0) return String(v * 10 ** -k);
  const neg = v < 0; let s = String(Math.abs(v)).padStart(k + 1, '0');
  let int = s.slice(0, -k), fr = s.slice(-k).replace(/0+$/, '');
  return (neg && (Number(int) !== 0 || fr) ? '-' : '') + int + (fr ? '.' + fr : '');
}
/** Decimal string with exactly k places kept (for prompts such as money or aligned sums): dfix(125, 2) -> "1.25", dfix(120, 2) -> "1.20". */
export function dfix(v, k) {
  v = Math.round(v);
  if (k <= 0) return String(v);
  const neg = v < 0; const s = String(Math.abs(v)).padStart(k + 1, '0');
  return (neg ? '-' : '') + s.slice(0, -k) + '.' + s.slice(-k);
}
/** Thousands separators for prompts: grp(12500) -> "12,500". */
export const grp = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** Signed number in brackets when negative, the way worksheets print it: neg(-4) -> "(-4)". */
export const par = (n) => (n < 0 ? `(${n})` : String(n));
/** Clamp helper. */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------------------------------------
// Exact rationals on BigInt, used by the answer checker so equivalence is never a float comparison.

const bgcd = (a, b) => { if (a < 0n) a = -a; if (b < 0n) b = -b; while (b) { const t = a % b; a = b; b = t; } return a; };
/** Rational { n, d } (BigInt, d > 0, lowest terms). */
export function rat(n, d = 1n) {
  n = BigInt(n); d = BigInt(d);
  if (d === 0n) return null;
  if (d < 0n) { n = -n; d = -d; }
  const g = bgcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}
/** Parse a plain decimal or integer string (digits with at most one point, optional sign) into a rational. */
export function ratFromDecimal(s) {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[2] === '' && (m[3] === undefined || m[3] === ''))) return null;
  const digits = (m[2] || '0') + (m[3] || '');
  const k = (m[3] || '').length;
  const r = rat(BigInt(digits), 10n ** BigInt(k));
  if (m[1] === '-') r.n = -r.n;
  return r;
}
/** Exact fraction helpers on `{ n, d }` BigInt pairs in lowest terms: equality, negation, product, sum, and the float value. */
export const ratEq = (a, b) => a.n === b.n && a.d === b.d;
export const ratNeg = (a) => ({ n: -a.n, d: a.d });
export const ratMul = (a, b) => rat(a.n * b.n, a.d * b.d);
export const ratAdd = (a, b) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const ratNum = (a) => Number(a.n) / Number(a.d);
