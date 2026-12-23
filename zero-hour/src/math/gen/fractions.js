// ZERO HOUR math engine: fraction generators. Equivalence, comparing, simplifying, the four operations,
// fraction of a quantity and mixed numbers. Fractions print as a/b; mixed numbers as "2 1/3".
import { K, F, at, gcd, lcm, simp, fracS, mixedStr } from './util.js';

/** @type {Array<object>} skill definitions from this file */
export const skills = [];
const def = (id, name, grade, meta, gen) => skills.push({ id, name, strand: 'fractions', grade, ...meta, gen });
const tryFor = (make, ok, n = 80) => { let v; for (let i = 0; i < n; i++) { v = make(); if (ok(v)) break; } return v; };

/** A proper fraction in lowest terms with denominator in [dlo, dhi]. Returns [n, d]. */
function proper(r, dlo, dhi) { const d = r.int(dlo, dhi); const n = tryFor(() => r.int(1, d - 1), (v) => gcd(v, d) === 1); return [n, d]; }
/** Mixed number text for an improper fraction in lowest terms. */
const mix = (w, n, d) => `${w} ${n}/${d}`;
/** "7/5 = 1 2/5" tail for explanations when the result is improper. */
const alsoMixed = (n, d) => { const [a, b] = simp(n, d); return b !== 1 && a > b ? ` = ${mixedStr(a, b)}` : ''; };
const bar = (parts, filled) => ({ parts, filled });

def('frac.equiv', 'Equivalent fractions', 3, { tip: 'Multiply or divide the top and the bottom by the same number.', pace: [6, 20] }, (r, L, o) => {
  const k = K(r, o, L <= 3 ? ['up'] : L <= 5 ? [['up', 1], ['down', 2], ['upden', 2]] : L <= 7 ? [['up', 1], ['down', 2], ['upden', 1], ['downden', 2]] : [['cross', 3], ['down', 1], ['downden', 1]]);
  if (k === 'cross') {
    const [n, d] = proper(r, 2, at(L, [5, 5, 5, 5, 5, 5, 5, 6, 9, 12])), hi = at(L, [4, 4, 4, 4, 4, 4, 4, 6, 9, 12]);
    const a = r.int(2, hi), b = tryFor(() => r.int(2, hi), (v) => v !== a && v % a !== 0 && a % v !== 0);
    return { prompt: `${n * a}/${d * a} = ?/${d * b}`, answer: n * b,
      hints: [`${d * a} does not go into ${d * b} evenly, so simplify ${n * a}/${d * a} first.`, `Both ${n * a} and ${d * a} divide by ${a}.`, `In simplest form the denominator is ${d}. What takes ${d} up to ${d * b}?`],
      explain: `${n * a}/${d * a} = ${n}/${d} = ${n * b}/${d * b}`, visual: { type: 'fractionbar', bars: [bar(d * a, n * a), bar(d * b, null)] } };
  }
  const [dlo, dhi, mlo, mhi] = at(L, [[2, 5, 2, 3], [2, 6, 2, 4], [3, 8, 2, 5], [3, 8, 2, 6], [3, 10, 3, 8], [3, 12, 4, 10], [4, 12, 6, 12], [5, 12, 7, 12], [6, 15, 8, 12], [7, 15, 9, 15]]);
  const [n, d] = proper(r, dlo, dhi), m = r.int(mlo, mhi), N = n * m, Dd = d * m;
  const vis = Dd <= 24 ? { type: 'fractionbar', bars: [bar(d, k === 'up' || k === 'upden' ? n : null), bar(Dd, k === 'up' || k === 'upden' ? null : N)] } : undefined;
  if (k === 'up') return { prompt: `${n}/${d} = ?/${Dd}`, answer: N, hints: [`What was ${d} multiplied by to make ${Dd}?`, 'Multiply the numerator by that same number.', m === N ? `Split each of the ${d} parts so there are ${Dd} in all. How many small parts cover one big part?` : `${d} × ${m} = ${Dd}. Do the same to ${n}.`], explain: `${n}/${d} = ${N}/${Dd} (both × ${m})`, visual: vis };
  if (k === 'upden') return { prompt: `${n}/${d} = ${N}/?`, answer: Dd, hints: [`What was ${n} multiplied by to make ${N}?`, 'Multiply the denominator by that same number.', `${n} × ${m} = ${N}. Do the same to ${d}.`], explain: `${n}/${d} = ${N}/${Dd} (both × ${m})`, visual: vis };
  if (k === 'down') return { prompt: `${N}/${Dd} = ?/${d}`, answer: n, hints: [`What was ${Dd} divided by to make ${d}?`, 'Divide the numerator by that same number.', m === n ? `Group the ${Dd} parts into ${d} equal groups. How many groups do the ${N} parts fill?` : `${Dd} ÷ ${m} = ${d}. Do the same to ${N}.`], explain: `${N}/${Dd} = ${n}/${d} (both ÷ ${m})`, visual: vis };
  return { prompt: `${N}/${Dd} = ${n}/?`, answer: d, hints: [`What was ${N} divided by to make ${n}?`, 'Divide the denominator by that same number.', m === d ? `The ${N} parts make ${n} equal groups. Group all ${Dd} parts the same way and count the groups.` : `${N} ÷ ${m} = ${n}. Do the same to ${Dd}.`], explain: `${N}/${Dd} = ${n}/${d} (both ÷ ${m})`, visual: vis };
});

def('frac.compare', 'Comparing fractions', 4, { tip: 'Give the fractions the same denominator, then compare the numerators.', pace: [6, 24], forms: { decimal: false }, pre: ['frac.equiv'] }, (r, L, o) => {
  const k = K(r, o, L <= 8 ? ['two'] : [['two', 1], ['three', 3, 2]]);
  const want = r.bool(L <= 2 ? 0.8 : 0.5) ? 'larger' : 'smaller';
  const pickBy = (fs) => fs.reduce((best, f) => ((want === 'larger' ? f[0] * best[1] > best[0] * f[1] : f[0] * best[1] < best[0] * f[1]) ? f : best));
  if (k === 'three') {
    const fs = tryFor(() => [proper(r, 3, 8), proper(r, 4, 10), proper(r, 5, 12)], (v) => new Set(v.map(([n, d]) => n / d)).size === 3 && new Set(v.map(([, d]) => d)).size === 3 && Math.max(...v.map(([n, d]) => n / d)) - Math.min(...v.map(([n, d]) => n / d)) < (L >= 10 ? 0.3 : 0.45));
    const L3 = fs.reduce((p, [, d]) => lcm(p, d), 1), win = pickBy(fs), word = want === 'larger' ? 'Largest' : 'Smallest';
    return { prompt: `${word}: ${fs.map(([n, d]) => `${n}/${d}`).join(', ')}?`, answer: `${win[0]}/${win[1]}`, type: 'fraction',
      hints: ['Compare each one with a half first: is it above or below?', L3 <= 120 ? `A common denominator of ${L3} works for all three.` : 'Compare them two at a time by cross-multiplying.', L3 <= 120 ? `The numerators become ${fs.map(([n, d]) => (n * L3) / d).join(', ')} in order.` : 'Cross-multiply: a/b is bigger than c/d when a × d is bigger than c × b.'],
      explain: `${fs.map(([n, d]) => `${n}/${d} is about ${(n / d).toFixed(2)}`).join(', ')}; ${word.toLowerCase()} is ${win[0]}/${win[1]}`, visual: { type: 'fractionbar', bars: fs.map(([n, d]) => bar(d, n)) } };
  }
  let a, b;
  if (L === 1) { const d = r.int(3, 10), x = r.int(1, d - 1), y = r.other(1, d - 1, x); a = [x, d]; b = [y, d]; }
  else if (L === 2) { const d1 = r.int(2, 8), d2 = r.other(2, 9, d1); a = [1, d1]; b = [1, d2]; }
  else if (L === 3) { const n = r.int(2, 5), d1 = r.int(n + 1, 10), d2 = r.other(n + 1, 12, d1); a = [n, d1]; b = [n, d2]; }
  else if (L === 4) { const d = r.int(2, 6), m = r.int(2, 3), x = r.int(1, d - 1), y = tryFor(() => r.int(1, d * m - 1), (v) => v !== x * m); a = [x, d]; b = [y, d * m]; }
  else if (L === 5) { a = tryFor(() => proper(r, 5, 12), ([n, d]) => n * 2 < d); b = tryFor(() => proper(r, 5, 12), ([n, d]) => n * 2 > d); }
  else if (L === 6) [a, b] = tryFor(() => [proper(r, 2, 5), proper(r, 3, 6)], ([x, y]) => x[1] !== y[1] && x[0] * y[1] !== y[0] * x[1] && gcd(x[1], y[1]) === 1);
  else if (L === 7) { const d1 = r.int(3, 9), d2 = r.other(4, 11, d1); a = [d1 - 1, d1]; b = [d2 - 1, d2]; }
  else [a, b] = tryFor(() => [proper(r, 5, 12), proper(r, 6, 15)], ([x, y]) => x[1] !== y[1] && x[0] * y[1] !== y[0] * x[1] && Math.abs(x[0] / x[1] - y[0] / y[1]) < 0.15);
  if (r.bool()) [a, b] = [b, a];
  const win = pickBy([a, b]), cd = lcm(a[1], b[1]);
  const hints = a[1] === b[1] ? ['The pieces are the same size, so compare how many pieces each has.', 'More pieces of the same size is the larger fraction.']
    : a[0] === b[0] ? ['Both have the same number of pieces. Which pieces are bigger?', 'A bigger denominator cuts the whole into more, smaller pieces.']
    : L === 5 ? ['Compare each fraction with a half.', 'A fraction is more than a half when the numerator is more than half the denominator.']
    : L === 7 ? ['Each fraction is one piece short of a whole.', 'The one missing the smaller piece is closer to a whole.']
    : ['Give both fractions the same denominator.', `Use ${cd} as the common denominator.`, `The numerators become ${(a[0] * cd) / a[1]} and ${(b[0] * cd) / b[1]}, in order.`];
  return { prompt: `Which is ${want}: ${a[0]}/${a[1]} or ${b[0]}/${b[1]}?`, answer: `${win[0]}/${win[1]}`, type: 'fraction', hints,
    explain: `With denominator ${cd}: ${(a[0] * cd) / a[1]}/${cd} and ${(b[0] * cd) / b[1]}/${cd}, so ${win[0]}/${win[1]} is ${want}`, visual: { type: 'fractionbar', bars: [bar(a[1], a[0]), bar(b[1], b[0])] } };
});

def('frac.simplify', 'Simplifying fractions', 4, { tip: 'Divide the top and the bottom by a number that goes into both, until nothing else does.', pace: [6, 24], pre: ['frac.equiv'] }, (r, L, o) => {
  K(r, o, ['simplify']);
  const [dlo, dhi, glo, ghi] = at(L, [[2, 5, 2, 2], [2, 6, 2, 3], [2, 8, 2, 6], [3, 8, 4, 8], [3, 10, 4, 9], [2, 6, 3, 8], [5, 12, 6, 9], [3, 8, 8, 12], [5, 12, 10, 14], [5, 12, 12, 18]]);
  let [n, d] = proper(r, dlo, dhi);
  if (L === 6 && r.bool(0.6)) n = r.bool() ? d * r.int(2, 5) : n + d * r.int(1, 2);     // whole numbers and improper fractions
  const g = r.int(glo, ghi), N = n * g, Dd = d * g, small = [2, 3, 5, 7, 11, 13, 17].find((p) => N % p === 0 && Dd % p === 0);
  const [sn, sd] = simp(N, Dd), G = gcd(N, Dd);
  return { prompt: `Simplify ${N}/${Dd}`, answer: fracS(N, Dd), type: 'fraction', simplest: true,
    hints: ['Find a number that divides both the top and the bottom.', small === 2 ? 'Both numbers are even, so start by halving them.' : `Both ${N} and ${Dd} divide by ${small}.`, `Keep going until nothing divides both. The biggest common factor here is ${G}.`],
    explain: `${N} ÷ ${G} = ${sn} and ${Dd} ÷ ${G} = ${sd}, so ${N}/${Dd} = ${fracS(N, Dd)}`, visual: Dd <= 24 && N < Dd ? { type: 'fractionbar', bars: [bar(Dd, N)] } : undefined };
});

def('frac.addsub.like', 'Add and subtract like fractions', 4, { tip: 'The denominator names the piece size: add or subtract only the numerators.', pace: [6, 26] }, (r, L, o) => {
  const k = K(r, o, L <= 2 ? ['add'] : L <= 4 ? [['add', 1], ['sub', 2]] : L === 5 ? ['fromone'] : L === 6 ? ['over'] : L === 7 ? ['three'] : L === 8 ? ['fromwhole'] : L === 9 ? [['mixadd', 1, 2]] : [['mixsub', 1, 2]]);
  const d = r.int(at(L, [3, 4, 5, 5, 5, 6, 5, 4, 4, 4]), at(L, [6, 10, 10, 12, 12, 12, 12, 9, 8, 9]));
  if (k === 'three') {
    const a = r.int(1, d - 2), b = r.int(1, d - 1), c = r.int(1, d - 1), s = a + b + c;
    return { prompt: `${a}/${d} + ${b}/${d} + ${c}/${d} = ?`, answer: fracS(s, d), type: 'fraction', hints: ['Same denominators: add all three numerators.', `${a} + ${b} + ${c} = ?  Put that over ${d}.`], explain: `${a} + ${b} + ${c} = ${s}, so ${s}/${d}${alsoMixed(s, d)}` };
  }
  if (k === 'fromone' || k === 'fromwhole') {
    const w = k === 'fromone' ? 1 : r.int(2, 4), a = tryFor(() => r.int(1, d - 1), (v) => gcd(v, d) === 1), n = w * d - a;
    const f = F(r, 0.35, `${w} - ${a}/${d} = ?`, [[`${w} m of cable, cut off ${a}/${d} m. Left?`, 'm'], [`${w} tank${w > 1 ? 's' : ''} full, ${a}/${d} used. Left?`, 'tanks']]);
    return { ...f, answer: fracS(n, d), type: 'fraction', hints: [`Write ${w} as a fraction with denominator ${d}.`, `${w} = ${w * d}/${d}. Now subtract the numerators.`], explain: `${w * d}/${d} - ${a}/${d} = ${n}/${d}${alsoMixed(n, d)}`, visual: { type: 'fractionbar', bars: [bar(d, d), bar(d, a)] } };
  }
  if (k === 'mixadd' || k === 'mixsub') {
    const w1 = r.int(1, 3), w2 = r.int(1, 2);
    const a = k === 'mixadd' ? r.int(2, d - 1) : r.int(1, d - 2), b = k === 'mixadd' ? r.int(d - a + 1, d - 1) : r.int(a + 1, d - 1);
    if (k === 'mixadd') {
      const n = (w1 + w2) * d + a + b;
      return { prompt: `${mix(w1, a, d)} + ${mix(w2, b, d)} = ?`, answer: fracS(n, d), type: 'fraction', hints: ['Add the whole numbers, then add the fractions.', `Wholes: ${w1} + ${w2} = ${w1 + w2}. Fractions: ${a}/${d} + ${b}/${d} = ${a + b}/${d}.`, `${a + b}/${d} is more than one whole. Regroup it.`], explain: `${w1 + w2} + ${a + b}/${d} = ${mixedStr(n, d)} = ${fracS(n, d)}` };
    }
    const W = w1 + w2, n = W * d + a - (w2 * d + b);
    return { prompt: `${mix(W, a, d)} - ${mix(w2, b, d)} = ?`, answer: fracS(n, d), type: 'fraction', hints: [`${a}/${d} is smaller than ${b}/${d}, so regroup one whole as ${d}/${d}.`, `Or turn both into improper fractions: ${W * d + a}/${d} and ${w2 * d + b}/${d}.`], explain: `${W * d + a}/${d} - ${w2 * d + b}/${d} = ${n}/${d}${alsoMixed(n, d)}` };
  }
  if (k === 'over') {
    const a = r.int(Math.ceil(d / 2), d - 1), b = r.int(d - a + 1, d - 1), s = a + b;
    return { prompt: `${a}/${d} + ${b}/${d} = ?`, answer: fracS(s, d), type: 'fraction', hints: ['Same denominators: add the numerators and keep the denominator.', 'The total is more than one whole. That is fine: write it as a fraction.'], explain: `${a} + ${b} = ${s}, so ${s}/${d}${alsoMixed(s, d)}` };
  }
  if (k === 'sub') {
    const a = r.int(2, d - 1), b = r.int(1, a - 1), n = a - b;
    const f = F(r, 0.3, `${a}/${d} - ${b}/${d} = ?`, [[`Tank ${a}/${d} full. Use ${b}/${d}. Left?`, 'tank'], [`${a}/${d} m of cable, cut ${b}/${d} m. Left?`, 'm']]);
    return { ...f, answer: fracS(n, d), type: 'fraction', hints: ['Same denominators: subtract the numerators and keep the denominator.', `${a} - ${b} = ?  Put that over ${d}.`], explain: `${a} - ${b} = ${n}, so ${n}/${d}${gcd(n, d) > 1 ? ` = ${fracS(n, d)}` : ''}`, visual: { type: 'fractionbar', bars: [bar(d, a)], remove: b } };
  }
  const a = r.int(1, d - 2), b = r.int(1, d - a - (L >= 3 ? 0 : 1)) || 1, s = a + b;
  const f = F(r, 0.3, `${a}/${d} + ${b}/${d} = ?`, [[`Tank ${a}/${d} full. Add ${b}/${d}. Now?`, 'tank'], [`Cable: ${a}/${d} m + ${b}/${d} m. Total m?`, 'm']]);
  return { ...f, answer: fracS(s, d), type: 'fraction', hints: ['Same denominators: add the numerators and keep the denominator.', `${a} + ${b} = ?  Put that over ${d}.`], explain: `${a} + ${b} = ${s}, so ${s}/${d}${gcd(s, d) > 1 ? ` = ${fracS(s, d)}` : ''}`, visual: { type: 'fractionbar', bars: [bar(d, a), bar(d, b)] } };
});

def('frac.addsub.unlike', 'Add and subtract unlike fractions', 5, { tip: 'Rewrite both fractions with a common denominator first, then add or subtract.', pace: [10, 40], quickMax: 7, pre: ['frac.addsub.like', 'frac.equiv'] }, (r, L, o) => {
  const k = K(r, o, L <= 7 ? ['two'] : L === 8 ? [['three', 2, 2], ['two', 1]] : [['mixed', 1, 2]]);
  const mk = () => {
    if (L === 1) { const d = r.pick([2, 4]); return [[1, d], [r.pick([1, 3]), d * 2]]; }
    if (L <= 3) { const d = r.int(2, 5), m = r.int(2, 3); return [proper(r, d, d), proper(r, d * m, d * m)]; }
    if (L === 4) { const [d1, d2] = r.pick([[2, 3], [2, 5], [3, 4], [3, 5], [2, 7]]); return [[1, d1], [1, d2]]; }
    if (L === 5) { const [d1, d2] = r.pick([[2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [2, 7], [3, 7]]); return [proper(r, d1, d1), proper(r, d2, d2)]; }
    if (L === 6) { const [d1, d2] = r.pick([[4, 6], [6, 8], [6, 9], [4, 10], [8, 12], [9, 12], [6, 10]]); return [proper(r, d1, d1), proper(r, d2, d2)]; }
    const [d1, d2] = r.pick([[3, 4], [4, 5], [5, 6], [3, 8], [6, 8], [4, 9], [5, 12], [8, 12], [7, 10]]); return [proper(r, d1, d1), proper(r, d2, d2)];
  };
  if (k === 'three') {
    const [d1, d2, d3] = r.pick([[2, 3, 6], [2, 4, 8], [2, 3, 4], [3, 4, 6], [2, 5, 10], [3, 6, 12], [2, 4, 3]]), a = [1, d1], b = proper(r, d2, d2), c = proper(r, d3, d3);
    const cd = lcm(lcm(d1, d2), d3), n = (a[0] * cd) / d1 + (b[0] * cd) / d2 + (c[0] * cd) / d3;
    return { prompt: `${a[0]}/${d1} + ${b[0]}/${d2} + ${c[0]}/${d3} = ?`, answer: fracS(n, cd), type: 'fraction', hints: [`Find one denominator all three share: ${cd} works.`, `The numerators become ${(a[0] * cd) / d1}, ${(b[0] * cd) / d2} and ${(c[0] * cd) / d3}.`, 'Add the numerators, then simplify if you can.'], explain: `${(a[0] * cd) / d1}/${cd} + ${(b[0] * cd) / d2}/${cd} + ${(c[0] * cd) / d3}/${cd} = ${n}/${cd}${gcd(n, cd) > 1 ? ` = ${fracS(n, cd)}` : ''}` };
  }
  if (k === 'mixed') {
    const sub = L >= 10 || r.bool(0.4), [d1, d2] = r.pick([[2, 4], [2, 3], [3, 4], [4, 6], [2, 5], [3, 6], [4, 8]]);
    let a = proper(r, d1, d1), b = proper(r, d2, d2), w2 = r.int(1, 2), w1 = sub ? w2 + r.int(1, 2) : r.int(1, 3);
    if (sub && L >= 10 && a[0] * d2 > b[0] * d1) { const t = a; a = [b[0], b[1]]; b = t; }     // force regrouping at level 10
    const cd = lcm(a[1], b[1]), n1 = (w1 * a[1] + a[0]) * (cd / a[1]), n2 = (w2 * b[1] + b[0]) * (cd / b[1]), n = sub ? n1 - n2 : n1 + n2;
    return { prompt: `${mix(w1, a[0], a[1])} ${sub ? '-' : '+'} ${mix(w2, b[0], b[1])} = ?`, answer: fracS(n, cd), type: 'fraction',
      hints: ['Turn both mixed numbers into improper fractions.', `They are ${w1 * a[1] + a[0]}/${a[1]} and ${w2 * b[1] + b[0]}/${b[1]}. Now use the common denominator ${cd}.`, `With denominator ${cd} the numerators are ${n1} and ${n2}.`], explain: `${n1}/${cd} ${sub ? '-' : '+'} ${n2}/${cd} = ${n}/${cd}${gcd(n, cd) > 1 ? ` = ${fracS(n, cd)}` : ''}${alsoMixed(n, cd)}` };
  }
  const sub = L === 3 || (L >= 5 && r.bool());
  let [a, b] = tryFor(mk, ([x, y]) => x[0] * y[1] !== y[0] * x[1] && (L !== 7 || x[0] * y[1] + y[0] * x[1] > x[1] * y[1]));
  if (L === 7 ? false : sub && a[0] * b[1] < b[0] * a[1]) [a, b] = [b, a];
  const op = sub && L !== 7 ? '-' : '+', cd = lcm(a[1], b[1]), x = (a[0] * cd) / a[1], y = (b[0] * cd) / b[1], n = op === '-' ? x - y : x + y;
  const f = F(r, 0.25, `${a[0]}/${a[1]} ${op} ${b[0]}/${b[1]} = ?`, op === '+' ? [[`Cable: ${a[0]}/${a[1]} m + ${b[0]}/${b[1]} m. Total m?`, 'm'], [`Tank ${a[0]}/${a[1]} full. Add ${b[0]}/${b[1]}. Now?`, 'tank']] : [[`Tank ${a[0]}/${a[1]} full. Use ${b[0]}/${b[1]}. Left?`, 'tank'], [`${a[0]}/${a[1]} m of cable, cut ${b[0]}/${b[1]} m. Left?`, 'm']]);
  const hints = [`The denominators differ. Use ${cd} as a common denominator.`];
  hints.push(a[1] === cd ? `Only ${b[0]}/${b[1]} needs changing: it becomes ${y}/${cd}.` : b[1] === cd ? `Only ${a[0]}/${a[1]} needs changing: it becomes ${x}/${cd}.` : `${a[0]}/${a[1]} becomes ${x}/${cd} and ${b[0]}/${b[1]} becomes ${y}/${cd}.`);
  hints.push(`Now ${op === '+' ? 'add' : 'subtract'} the numerators and keep ${cd} underneath.`);
  return { ...f, answer: fracS(n, cd), type: 'fraction', hints, explain: `${x}/${cd} ${op} ${y}/${cd} = ${n}/${cd}${gcd(n, cd) > 1 ? ` = ${fracS(n, cd)}` : ''}${alsoMixed(n, cd)}`, visual: cd <= 24 ? { type: 'fractionbar', bars: [bar(a[1], a[0]), bar(b[1], b[0])], common: cd } : undefined };
});

def('frac.multiply', 'Multiplying fractions', 5, { tip: 'Multiply the numerators together and the denominators together, then simplify.', pace: [7, 36], quickMax: 8 }, (r, L, o) => {
  const k = K(r, o, L <= 3 ? ['two'] : L === 4 ? ['whole'] : L <= 6 ? ['two'] : L === 7 ? ['mixedone'] : L === 8 ? [['three', 1, 2]] : [['mixed', 1, 2]]);
  const imp = (w, [n, d]) => [w * d + n, d];
  if (k === 'whole') {
    const [n, d] = proper(r, 3, 9), w = tryFor(() => r.int(2, 9), (v) => v % d !== 0), p = w * n;
    return { prompt: r.bool() ? `${w} × ${n}/${d} = ?` : `${n}/${d} × ${w} = ?`, answer: fracS(p, d), type: 'fraction', hints: [`${w} lots of ${n}/${d}: the piece size stays as it is.`, `Multiply only the numerator: ${w} × ${n}. Keep ${d} underneath.`], explain: `${w} × ${n} = ${p}, so ${p}/${d}${gcd(p, d) > 1 ? ` = ${fracS(p, d)}` : ''}${alsoMixed(p, d)}` };
  }
  if (k === 'three') {
    const a = proper(r, 2, 4), b = proper(r, 3, 5), c = proper(r, 2, 6), n = a[0] * b[0] * c[0], d = a[1] * b[1] * c[1];
    return { prompt: `${a[0]}/${a[1]} × ${b[0]}/${b[1]} × ${c[0]}/${c[1]} = ?`, answer: fracS(n, d), type: 'fraction', hints: ['Multiply all the numerators, then all the denominators.', `Numerators: ${a[0]} × ${b[0]} × ${c[0]} = ${n}. Denominators: ${a[1]} × ${b[1]} × ${c[1]} = ${d}.`, 'Now simplify the result.'], explain: `Tops: ${a[0]} × ${b[0]} × ${c[0]} = ${n}. Bottoms: ${a[1]} × ${b[1]} × ${c[1]} = ${d}${gcd(n, d) > 1 ? `. ${n}/${d} = ${fracS(n, d)}` : `. So ${n}/${d}`}` };
  }
  if (k === 'mixedone' || k === 'mixed') {
    const a = imp(r.int(1, L >= 10 ? 3 : 2), proper(r, 2, L >= 10 ? 5 : 4)), b = k === 'mixed' ? imp(r.int(1, 2), proper(r, 2, 5)) : proper(r, 2, 6);
    const n = a[0] * b[0], d = a[1] * b[1], sa = mixedStr(a[0], a[1]), sb = k === 'mixed' ? mixedStr(b[0], b[1]) : `${b[0]}/${b[1]}`;
    return { prompt: `${sa} × ${sb} = ?`, answer: fracS(n, d), type: 'fraction', hints: ['Turn each mixed number into an improper fraction first.', `${sa} = ${a[0]}/${a[1]}${k === 'mixed' ? ` and ${sb} = ${b[0]}/${b[1]}` : ''}.`, 'Multiply the tops, multiply the bottoms, then simplify.'], explain: `${a[0]}/${a[1]} × ${b[0]}/${b[1]} = ${n}/${d}${gcd(n, d) > 1 ? ` = ${fracS(n, d)}` : ''}${alsoMixed(n, d)}` };
  }
  let a, b;
  if (L === 1) { a = [1, r.int(2, 5)]; b = [1, r.int(2, 5)]; }
  else if (L === 2) { a = [1, r.int(2, 6)]; b = proper(r, 3, 6); }
  else if (L === 3) [a, b] = tryFor(() => [proper(r, 3, 6), proper(r, 3, 7)], ([x, y]) => x[0] > 1 && y[0] > 1 && gcd(x[0] * y[0], x[1] * y[1]) === 1);
  else if (L === 5) [a, b] = tryFor(() => [proper(r, 3, 8), proper(r, 3, 8)], ([x, y]) => gcd(x[0] * y[0], x[1] * y[1]) > 1);
  else [a, b] = tryFor(() => [proper(r, 5, 12), proper(r, 5, 12)], ([x, y]) => gcd(x[0] * y[0], x[1] * y[1]) > 2);
  const n = a[0] * b[0], d = a[1] * b[1];
  const f = F(r, 0.2, `${a[0]}/${a[1]} × ${b[0]}/${b[1]} = ?`, [[`${a[0]}/${a[1]} of a ${b[0]}/${b[1]} full tank is?`, 'tank'], [`${a[0]}/${a[1]} of ${b[0]}/${b[1]} m of cable. Metres?`, 'm']]);
  return { ...f, answer: fracS(n, d), type: 'fraction', hints: ['Multiply the numerators together, then the denominators together.', `Tops: ${a[0]} × ${b[0]}. Bottoms: ${a[1]} × ${b[1]}.`, gcd(n, d) > 1 ? 'Then simplify: the top and bottom share a factor.' : 'This one is already in simplest form.'], explain: `${a[0]} × ${b[0]} = ${n} and ${a[1]} × ${b[1]} = ${d}, so ${n}/${d}${gcd(n, d) > 1 ? ` = ${fracS(n, d)}` : ''}` };
});

def('frac.divide', 'Dividing fractions', 6, { tip: 'Dividing by a fraction is the same as multiplying by its reciprocal: flip it, then multiply.', pace: [8, 38], quickMax: 8, pre: ['frac.multiply'] }, (r, L, o) => {
  const k = K(r, o, at(L, [['unitbywhole'], ['wholebyunit'], ['fracbywhole'], ['wholebyfrac'], ['fracbyunit'], ['two'], ['two'], ['two'], [['mixedbyfrac', 1, 2]], [['mixed', 1, 2]]]));
  const done = (prompt, n, d, hints, explain, extra) => ({ prompt, answer: fracS(n, d), type: 'fraction', hints, explain: explain + (gcd(n, d) > 1 ? ` = ${fracS(n, d)}` : '') + alsoMixed(n, d), ...extra });
  if (k === 'unitbywhole' || k === 'fracbywhole') {
    const [n, d] = k === 'unitbywhole' ? [1, r.int(2, 6)] : tryFor(() => proper(r, 3, 9), (v) => v[0] > 1), w = tryFor(() => r.int(2, 6), (v) => k === 'unitbywhole' || gcd(v, n) === 1 || r.bool(0.3));
    return done(`${n}/${d} ÷ ${w} = ?`, n, d * w, [`Sharing ${n}/${d} into ${w} equal parts makes each piece ${w} times smaller.`, `Multiply the denominator by ${w}: ${d} × ${w}.`], `${n}/${d} ÷ ${w} = ${n}/${d * w}`);
  }
  if (k === 'wholebyunit') {
    const d = r.int(2, 8), w = r.int(2, 9);
    const f = F(r, 0.5, `${w} ÷ 1/${d} = ?`, [[`How many 1/${d} m pieces in ${w} m of cable?`, 'pieces'], [`${w} L in 1/${d} L doses. How many doses?`, 'doses']]);
    return { ...f, answer: w * d, hints: [`How many 1/${d}s fit in one whole?`, `There are ${d} in each whole, and you have ${w} wholes.`], explain: `${w} ÷ 1/${d} = ${w} × ${d} = ${w * d}` };
  }
  if (k === 'wholebyfrac') {
    const [n, d] = tryFor(() => proper(r, 3, 8), (v) => v[0] > 1), w = n * r.int(1, 4);
    const f = F(r, 0.4, `${w} ÷ ${n}/${d} = ?`, [[`How many ${n}/${d} m pieces in ${w} m of cable?`, 'pieces']]);
    return { ...f, answer: fracS(w * d, n), hints: [`Flip ${n}/${d} to get its reciprocal, then multiply.`, `${w} × ${d} = ${w * d}. Now divide by ${n}.`], explain: `${w} × ${d}/${n} = ${w * d}/${n} = ${fracS(w * d, n)}` };
  }
  if (k === 'fracbyunit') {
    const [n, d] = proper(r, 3, 8), u = r.int(2, 6);
    return done(`${n}/${d} ÷ 1/${u} = ?`, n * u, d, [`Dividing by 1/${u} is the same as multiplying by ${u}.`, `Multiply the numerator: ${n} × ${u}. Keep ${d} underneath.`], `${n}/${d} × ${u} = ${n * u}/${d}`);
  }
  if (k === 'mixedbyfrac' || k === 'mixed') {
    const a = proper(r, 2, 5), w = r.int(1, 3), A = [w * a[1] + a[0], a[1]];
    const b = k === 'mixed' ? (() => { const p = proper(r, 2, 4); return [p[1] + p[0], p[1]]; })() : proper(r, 2, 6);
    const sb = k === 'mixed' ? mixedStr(b[0], b[1]) : `${b[0]}/${b[1]}`;
    return done(`${mix(w, a[0], a[1])} ÷ ${sb} = ?`, A[0] * b[1], A[1] * b[0], ['Turn the mixed numbers into improper fractions first.', `${mix(w, a[0], a[1])} = ${A[0]}/${A[1]}${k === 'mixed' ? ` and ${sb} = ${b[0]}/${b[1]}` : ''}. Now flip the second fraction and multiply.`, `${A[0]}/${A[1]} × ${b[1]}/${b[0]}: multiply tops, multiply bottoms.`], `${A[0]}/${A[1]} × ${b[1]}/${b[0]} = ${A[0] * b[1]}/${A[1] * b[0]}`);
  }
  let a, b;
  if (L === 6) { const d = r.int(4, 10); [a, b] = tryFor(() => [proper(r, d, d), proper(r, d, d)], ([x, y]) => x[0] !== y[0] && y[0] > 1); }
  else if (L === 7) [a, b] = tryFor(() => [proper(r, 2, 6), proper(r, 3, 7)], ([x, y]) => x[1] !== y[1] && y[0] > 1);
  else [a, b] = tryFor(() => [proper(r, 4, 12), proper(r, 4, 12)], ([x, y]) => x[1] !== y[1] && y[0] > 1 && gcd(x[0] * y[1], x[1] * y[0]) > 1);
  return done(`${a[0]}/${a[1]} ÷ ${b[0]}/${b[1]} = ?`, a[0] * b[1], a[1] * b[0], ['Keep the first fraction, flip the second, then multiply.', `It becomes ${a[0]}/${a[1]} × ${b[1]}/${b[0]}.`, 'Multiply tops, multiply bottoms, then simplify.'], `${a[0]}/${a[1]} × ${b[1]}/${b[0]} = ${a[0] * b[1]}/${a[1] * b[0]}`);
});

def('frac.ofquantity', 'Fraction of a quantity', 4, { tip: 'Divide by the denominator to find one part, then multiply by the numerator.', pace: [6, 28] }, (r, L, o) => {
  const k = K(r, o, L <= 6 ? ['of'] : L <= 8 ? [['reverse', 3], ['of', 1]] : [['left', 3, 2], ['chain', 2, 2], ['reverse', 1]]);
  if (k === 'reverse') {
    const [n, d] = L === 7 ? [1, r.int(2, 8)] : tryFor(() => proper(r, 3, 8), (v) => v[0] > 1), part = r.int(2, L >= 9 ? 15 : 9), val = n * part, whole = d * part;
    return { prompt: `${n}/${d} of ? = ${val}`, answer: whole, hints: n === 1 ? [`${val} is one of ${d} equal parts.`, `Multiply ${val} by ${d} to rebuild the whole.`] : [`${val} is ${n} parts. Find one part first.`, `${val} ÷ ${n} = ${part}. The whole has ${d} parts.`], explain: `One part is ${part}, and ${d} parts make ${whole}`, visual: { type: 'fractionbar', bars: [bar(d, n)], label: val } };
  }
  if (k === 'left') {
    const [n, d] = proper(r, 3, 8), part = r.int(5, 40), whole = d * part, used = n * part, f = r.pick([[`Battery ${whole} Ah. ${n}/${d} used. Ah left?`, 'Ah'], [`${whole} m of cable. ${n}/${d} used. Metres left?`, 'm'], [`${whole} crates. ${n}/${d} shipped. Left?`, 'crates']]);
    return { prompt: f[0], unit: f[1], answer: whole - used, hints: [`First find ${n}/${d} of ${whole}, or go straight to the fraction that is left.`, `What is left is ${d - n}/${d} of ${whole}.`, `One part is ${whole} ÷ ${d} = ${part}.`], explain: `${d - n}/${d} of ${whole}: ${part} × ${d - n} = ${whole - used}`, visual: { type: 'fractionbar', bars: [bar(d, n)], label: whole } };
  }
  if (k === 'chain') {
    const d1 = r.int(2, 4), [n2, d2] = proper(r, 2, 5), base = r.int(2, 12), whole = d1 * d2 * base, ans = n2 * base;
    return { prompt: `1/${d1} of ${n2}/${d2} of ${whole} = ?`, answer: ans, hints: ['Work from the right: find the second fraction of the number first.', `${n2}/${d2} of ${whole} is ${(whole / d2) * n2}. Now find 1/${d1} of that.`], explain: `${n2}/${d2} of ${whole} = ${(whole / d2) * n2}, and 1/${d1} of that is ${ans}` };
  }
  let n, d, part;
  if (L === 1) { n = 1; d = 2; part = r.int(2, 10); }
  else if (L === 2) { n = 1; d = r.int(3, 5); part = r.int(2, 10); }
  else if (L === 3) { n = 1; d = r.int(4, 10); part = r.int(4, 12); }
  else if (L === 4) { [n, d] = tryFor(() => proper(r, 3, 5), (v) => v[0] > 1); part = r.int(2, 9); }
  else if (L === 5) { [n, d] = tryFor(() => proper(r, 4, 9), (v) => v[0] > 1); part = r.int(4, 12); }
  else { [n, d] = tryFor(() => proper(r, 4, 12), (v) => v[0] > 1); part = r.int(8, 40); }
  const whole = d * part, ans = n * part;
  const f = F(r, L >= 2 ? 0.45 : 0.2, `${n}/${d} of ${whole} = ?`, [[`${n}/${d} of a ${whole} Ah battery. Ah?`, 'Ah'], [`${n}/${d} of ${whole} crates shipped. How many?`, 'crates'], [`${n}/${d} of ${whole} m of cable. Metres?`, 'm'], [`Grid at ${n}/${d} of ${whole} kW. kW?`, 'kW']]);
  const hints = n === 1 ? [`Split ${whole} into ${d} equal parts.`, `That is ${whole} ÷ ${d}.`] : [`Find one part first: ${whole} ÷ ${d}.`, `One part is ${part}. You need ${n} parts.`];
  return { ...f, answer: ans, hints, explain: n === 1 ? `${whole} ÷ ${d} = ${ans}` : `${whole} ÷ ${d} = ${part}, and ${part} × ${n} = ${ans}`, visual: { type: 'fractionbar', bars: [bar(d, n)], label: whole } };
});

def('frac.mixed', 'Mixed numbers', 5, { tip: 'Wholes times the denominator, plus the numerator, gives the improper numerator.', pace: [6, 26], pre: ['frac.equiv'] }, (r, L, o) => {
  const k = K(r, o, at(L, [[['wholes', 2], ['rem', 1]], [['tofrac', 2], ['rem', 1]], [['improper', 2], ['wholes', 1]], [['rem', 1], ['tofrac', 1], ['improper', 1]], [['whole', 1], ['improper', 2]], [['improper', 2], ['tofrac', 1]], [['units', 2], ['improper', 1]], [['simp', 2], ['units', 1]], [['units', 1], ['pieces', 2]], [['pieces', 3], ['simp', 1]]]));
  const [n, d] = proper(r, at(L, [2, 2, 2, 3, 3, 4, 3, 4, 3, 3]), at(L, [4, 5, 6, 8, 8, 10, 8, 6, 8, 6])), w = r.int(1, at(L, [3, 3, 4, 5, 6, 9, 6, 6, 5, 6])), N = w * d + n;
  const m = mix(w, n, d);
  if (k === 'wholes') return { prompt: `How many whole ones in ${N}/${d}?`, answer: w, hints: [`Every ${d} pieces make one whole.`, `How many whole ${d}s fit in ${N}?`], explain: `${N} ÷ ${d} = ${w} remainder ${n}, so ${N}/${d} = ${m}`, visual: { type: 'fractionbar', pieces: N, per: d } };
  if (k === 'rem') return { prompt: `${N}/${d} = ${w} ?/${d}`, answer: n, hints: [`${w} whole${w > 1 ? 's use' : ' uses'} up ${w} × ${d} pieces.`, `Take ${w * d} away from ${N}. What is left over?`], explain: `${N} - ${w * d} = ${n}, so ${N}/${d} = ${m}` };
  if (k === 'whole') return { prompt: `${N}/${d} = ? ${n}/${d}`, answer: w, hints: [`Every ${d} pieces make one whole.`, `Take the ${n} spare pieces away: ${N - n} pieces make how many wholes?`], explain: `${N} ÷ ${d} = ${w} remainder ${n}, so ${N}/${d} = ${m}` };
  if (k === 'tofrac') return { prompt: `${m} = ?/${d}`, answer: N, hints: [`Each whole is ${d}/${d}.`, `${w} wholes are ${w} × ${d} pieces. Then add the ${n} extra.`], explain: `${w} × ${d} + ${n} = ${N}, so ${m} = ${N}/${d}` };
  if (k === 'improper') return { prompt: `${m} as an improper fraction?`, answer: `${N}/${d}`, type: 'fraction', forms: { mixed: false, decimal: false }, hints: [`Each whole is ${d}/${d}.`, `${w} wholes are ${w} × ${d} pieces. Then add the ${n} extra.`], explain: `${w} × ${d} + ${n} = ${N}, so ${m} = ${N}/${d}` };
  if (k === 'units') return { prompt: `How many 1/${d}s make ${m}?`, answer: N, hints: [`One whole is ${d} of them.`, `${w} wholes are ${w} × ${d}. Then add the ${n} extra.`], explain: `${w} × ${d} + ${n} = ${N}` };
  if (k === 'simp') {
    const g = r.int(2, 4);
    return { prompt: `${N * g}/${d * g} = ${w} ${n}/?`, answer: d, hints: [`Simplify ${N * g}/${d * g} first: both divide by ${g}.`, 'Then split off the wholes. The denominator of what is left is your answer.'], explain: `${N * g}/${d * g} = ${N}/${d} = ${m}` };
  }
  // pieces: how many pn/pd-sized pieces come out of a mixed length
  const pd = r.pick([2, 3, 4]), pn = pd === 2 ? 1 : r.int(1, pd - 1), q = r.int(3, 9), tn = pn * q, tw = Math.floor(tn / pd), tr = tn % pd;
  const total = tr ? (tw ? mix(tw, tr, pd) : `${tr}/${pd}`) : String(tw);
  return { prompt: `How many ${pn}/${pd} m pieces from ${total} m of cable?`, unit: 'pieces', answer: q, hints: [`Write ${total} in ${pd === 2 ? 'halves' : pd === 3 ? 'thirds' : 'quarters'}.`, `${total} = ${tn}/${pd}. How many lots of ${pn}/${pd} is that?`], explain: `${total} = ${tn}/${pd}, and ${tn} ÷ ${pn} = ${q}` };
});
