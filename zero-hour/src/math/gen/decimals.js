// ZERO HOUR math engine: decimal and percentage generators.
// Decimals are built as scaled integers (value = v / 10^k) so every answer is exact and typeable.
import { K, F, at, gcd, fracS, mixedStr, dstr } from './util.js';

/** @type {Array<object>} skill definitions from this file */
export const skills = [];
const def = (id, name, strand, grade, meta, gen) => skills.push({ id, name, strand, grade, ...meta, gen });
const tryFor = (make, ok, n = 80) => { let v; for (let i = 0; i < n; i++) { v = make(); if (ok(v)) break; } return v; };
const P10 = [1, 10, 100, 1000, 10000, 100000];
const PLACE = ['ones', 'tenths', 'hundredths', 'thousandths'];
const PLACE1 = ['whole number', 'tenth', 'hundredth', 'thousandth'];
/** Number of decimal places of the scaled integer v at scale k once trailing zeros are dropped. */
const places = (v, k) => { while (k > 0 && v % 10 === 0) { v /= 10; k--; } return k; };

// ------------------------------------------------------------------------------------------------
// Decimals

def('dec.place', 'Decimal place value', 'decimals', 4, { tip: 'After the point come tenths, then hundredths, then thousandths: each ten times smaller.', pace: [5, 18] }, (r, L, o) => {
  const k = K(r, o, at(L, [[['name', 2], ['compose', 1]], [['digit', 2], ['name', 1]], [['name', 1], ['compose', 2]], [['digit', 2], ['compose', 1]], [['round', 3], ['digit', 1]],
    [['times', 3], ['round', 1]], [['compose', 1], ['digit', 2], ['name', 1]], [['round', 2], ['times', 2]], [['count', 3], ['times', 1]], [['round', 1], ['times', 2], ['count', 1]]]));
  const dp = L <= 2 ? 1 : L <= 6 ? 2 : 3;
  if (k === 'name') {
    const m = L === 1 ? r.int(1, 9) : L === 2 ? tryFor(() => r.int(11, 49), (v) => v % 10) : tryFor(() => r.int(dp === 2 ? 1 : 11, dp === 2 ? 99 : 999), (v) => v % 10);
    return { prompt: `${m} ${PLACE[dp]} as a decimal?`, answer: dstr(m, dp), type: 'decimal', forms: { fraction: false },
      hints: [`The ${PLACE[dp]} place is ${dp} place${dp > 1 ? 's' : ''} after the decimal point.`, `Write ${m} so that its last digit lands in the ${PLACE[dp]} place.`], explain: `${m} ${PLACE[dp]} = ${m}/${P10[dp]} = ${dstr(m, dp)}` };
  }
  if (k === 'compose') {
    const w = r.int(1, L >= 7 ? 12 : 9), ds = Array.from({ length: dp }, (_, i) => (i === dp - 1 ? r.int(1, 9) : r.int(dp === 3 && i === 1 ? 0 : 1, 9)));
    const v = w * P10[dp] + ds.reduce((p, c, i) => p + c * P10[dp - 1 - i], 0), parts = [String(w), ...ds.map((x, i) => (x ? dstr(x, i + 1) : null)).filter(Boolean)];
    return { prompt: `${parts.join(' + ')} = ?`, answer: dstr(v, dp), type: 'decimal', hints: ['Put each digit in its own place: ones, tenths, hundredths.', ds.includes(0) ? 'One place has nothing in it. Hold it with a zero.' : 'Write the whole number, the point, then the digits in order.'], explain: `${parts.join(' + ')} = ${dstr(v, dp)}`,
      visual: { type: 'placevalue', number: dstr(v, dp) } };
  }
  if (k === 'digit') {
    const s = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, dp + 1).join(''), text = s[0] + '.' + s.slice(1), i = r.int(L <= 2 ? 0 : 1, dp), dg = Number(s[i]);
    return { prompt: `Value of the ${dg} in ${text}?`, answer: dstr(dg, i), type: 'decimal', hints: ['Name the places after the point: tenths, hundredths, thousandths.', `The ${dg} sits in the ${PLACE[i]} place.`], explain: `The ${dg} is in the ${PLACE[i]} place, so it is worth ${dstr(dg, i)}`,
      visual: { type: 'placevalue', number: text, highlight: i === 0 ? 0 : i + 1 } };
  }
  if (k === 'round') {
    const from = L <= 6 ? 2 : 3, to = L <= 6 ? r.int(0, 1) : L === 8 ? 2 : r.int(1, 2), unit = P10[from - to];
    let v = tryFor(() => r.int(1 * P10[from] + 1, 20 * P10[from]), (x) => x % unit !== 0);
    if (L >= 10 && r.bool(0.4)) v = r.int(1, 9) * P10[from] + (P10[from] - r.int(1, unit / 2));          // rolls over into the next whole
    const ans = Math.floor((v + unit / 2) / unit), look = Math.floor((v % unit) / (unit / 10));
    return { prompt: `Round ${dstr(v, from)} to the nearest ${PLACE1[to]}`, answer: dstr(ans, to), type: 'decimal',
      hints: [to === 0 ? 'Look at the tenths digit: five or more rounds up.' : `Find the ${PLACE[to]} digit, then look at the digit to its right.`, `That digit is ${look}. Five or more rounds up, four or less stays.`], explain: `${dstr(v, from)} rounds to ${dstr(ans, to)} because the next digit is ${look}`,
      visual: { type: 'numberline', min: Math.floor(v / unit) / P10[to], max: (Math.floor(v / unit) + 1) / P10[to], marks: [v / P10[from]] } };
  }
  if (k === 'times') {
    const e = L <= 6 ? r.int(1, 2) : L === 8 ? r.int(2, 3) : r.int(2, 3), mul = L <= 6 ? r.bool(0.65) : r.bool(), sd = L >= 10 ? 3 : r.int(1, 2);
    const v = tryFor(() => r.int(2, L >= 10 ? 999 : 999), (x) => x % 10 !== 0), p = P10[e];
    const a = dstr(v, sd), ans = mul ? dstr(v, sd - e) : dstr(v, sd + e);
    if (!mul && sd + e > 3) return { prompt: `${a} × ${p} = ?`, answer: dstr(v, sd - e), type: 'decimal', hints: [`Multiplying by ${p} moves every digit ${e} place${e > 1 ? 's' : ''} to the left.`, 'Fill any empty whole-number places with zeros.'], explain: `${a} × ${p} = ${dstr(v, sd - e)}` };
    return mul ? { prompt: `${a} × ${p} = ?`, answer: ans, type: 'decimal', hints: [`Multiplying by ${p} moves every digit ${e} place${e > 1 ? 's' : ''} to the left.`, 'Fill any empty whole-number places with zeros.'], explain: `${a} × ${p} = ${ans}` }
      : { prompt: `${a} ÷ ${p} = ?`, answer: ans, type: 'decimal', hints: [`Dividing by ${p} moves every digit ${e} place${e > 1 ? 's' : ''} to the right.`, 'Fill any empty places after the point with zeros.'], explain: `${a} ÷ ${p} = ${ans}` };
  }
  // count: how many tenths / hundredths make a number
  const unit = L >= 10 ? r.int(2, 3) : r.int(1, 2), sd = r.int(1, unit), v = tryFor(() => r.int(2, 95), (x) => x % 10 !== 0), n = v * P10[unit - sd];
  return { prompt: `How many ${PLACE[unit]} make ${dstr(v, sd)}?`, answer: n, hints: [`One whole is ${P10[unit]} ${PLACE[unit]}.`, `Multiply ${dstr(v, sd)} by ${P10[unit]}.`], explain: `${dstr(v, sd)} × ${P10[unit]} = ${n}` };
});

def('dec.compare', 'Comparing decimals', 'decimals', 4, { tip: 'Line up the decimal points and compare place by place from the left.', pace: [5, 20], forms: { fraction: false }, pre: ['dec.place'] }, (r, L, o) => {
  const k = K(r, o, L <= 5 ? ['two'] : L === 6 || L === 8 ? [['three', 3], ['two', 1]] : L === 7 ? ['two'] : L === 9 ? [['between', 3], ['three', 1]] : [['three', 2], ['between', 1]]);
  const S = (x) => dstr(x[0], x[1]), val = (x) => x[0] / P10[x[1]];
  const want = r.bool(L <= 2 ? 0.8 : 0.5) ? 'larger' : 'smaller';
  if (k === 'between') {
    const dp = L >= 10 ? 2 : r.int(1, 2), gap = r.pick([1, 1, 3]), a = tryFor(() => r.int(1, dp === 1 ? 9 : 900), (v) => v % 10 !== 0 && (v + gap) % 10 !== 0), b = a + gap, mid = a * 10 + gap * 5;
    return { prompt: `Halfway between ${dstr(a, dp)} and ${dstr(b, dp)}?`, answer: dstr(mid, dp + 1), type: 'decimal', hints: [`Write both with one more decimal place: ${dstr(a, dp)}0 and ${dstr(b, dp)}0.`, 'Add the two numbers and halve the total.'], explain: `(${dstr(a, dp)} + ${dstr(b, dp)}) ÷ 2 = ${dstr(mid, dp + 1)}`,
      visual: { type: 'numberline', min: a / P10[dp], max: b / P10[dp] } };
  }
  if (k === 'three') {
    const base = r.int(0, L >= 8 ? 4 : 2);
    const xs = tryFor(() => [[base * 10 + r.int(1, 9), 1], [base * 100 + r.int(1, 99), 2], L >= 8 ? [base * 1000 + r.int(1, 999), 3] : [base * 100 + r.int(1, 99), 2]], (v) => new Set(v.map(val)).size === 3 && v.every((x) => x[0] % 10 !== 0));
    const order = r.shuffle(xs), win = order.reduce((b, x) => ((want === 'larger' ? val(x) > val(b) : val(x) < val(b)) ? x : b));
    return { prompt: `${want === 'larger' ? 'Largest' : 'Smallest'}: ${order.map(S).join(', ')}?`, answer: S(win), type: 'decimal', hints: ['Give every number the same number of decimal places by adding zeros.', 'Compare the tenths first. Only look at hundredths if the tenths tie.'], explain: `In order: ${order.slice().sort((p, q) => val(p) - val(q)).map(S).join(' < ')}` };
  }
  let a, b;
  if (L === 1) { a = [r.int(1, 9), 1]; b = [r.other(1, 9, a[0]), 1]; }
  else if (L === 2) { const w = r.int(1, 8); a = [w * 10 + r.int(1, 9), 1]; b = [(w + 1) * 10 + r.int(1, 8), 1]; }
  else if (L === 3) { const t = r.int(2, 8); a = [t, 1]; b = [tryFor(() => (t - 1) * 10 + r.int(2, 9), (v) => v % 10), 2]; }           // 0.4 against 0.35
  else if (L === 4) { const t = r.int(1, 9) * 10, h = r.int(1, 8); a = [t + h, 2]; b = [t + r.other(1, 9, h), 2]; }
  else if (L === 5) { const t = r.int(1, 9); a = [t, 1]; b = r.bool() ? [t, 2] : [t * 10 + r.int(1, 9), 2]; }                            // 0.6 against 0.06 or 0.63
  else { const t = r.int(1, 9), h = r.int(1, 9); a = [t * 100 + h, 3]; b = r.bool() ? [t * 10 + h, 2] : [t * 100 + h * 10 + r.int(1, 9), 3]; } // 0.305 against 0.35
  if (r.bool()) [a, b] = [b, a];
  const win = (want === 'larger' ? val(a) > val(b) : val(a) < val(b)) ? a : b, dp = Math.max(a[1], b[1]);
  return { prompt: `Which is ${want}: ${S(a)} or ${S(b)}?`, answer: S(win), type: 'decimal',
    hints: [a[1] === b[1] ? 'Compare place by place, starting from the left.' : 'Give both numbers the same number of decimal places by adding zeros.', `Compare the ${Math.floor(val(a)) !== Math.floor(val(b)) ? 'whole numbers' : 'tenths'} first. A longer decimal is not always larger.`],
    explain: `${(a[0] * P10[dp - a[1]] / P10[dp]).toFixed(dp)} and ${(b[0] * P10[dp - b[1]] / P10[dp]).toFixed(dp)}: ${S(win)} is ${want}`, visual: { type: 'numberline', min: Math.floor(Math.min(val(a), val(b))), max: Math.floor(Math.max(val(a), val(b))) + 1, marks: [val(a), val(b)] } };
});

/** Operands for decimal addition and subtraction as [v, k] scaled integers, by level. */
function decPair(r, L, sub) {
  const big = (lo, hi, k) => [tryFor(() => r.int(lo, hi), (v) => v % 10), k];
  if (L === 1) { const a = r.int(sub ? 3 : 1, sub ? 9 : 7); return [[a, 1], [sub ? r.int(1, a - 1) : r.int(1, 9 - a), 1]]; }
  if (L === 2) { const a = r.int(sub ? 11 : 4, sub ? 18 : 9); return [[a, 1], [sub ? r.int(a - 9, 9) : r.int(11 - a, 9), 1]]; }
  if (L === 3) return [big(21, 98, 1), big(12, 89, 1)];
  if (L === 4) return [big(210, 890, 2), big(101, 590, 2)];
  if (L === 5) return [big(310, 990, 2), big(125, 890, 2)];
  if (L === 6) return r.bool() ? [big(15, 98, 1), big(105, 895, 2)] : [big(205, 995, 2), big(12, 89, 1)];
  if (L === 7) return [[r.int(sub ? 10 : 3, 20), 0], big(105, 995, 2)];
  if (L === 8) return r.bool() ? [big(1005, 8995, 3), big(105, 895, 2)] : [big(105, 995, 3), big(11, 99, 2)];
  return r.bool() ? [big(105, 1895, 2), big(1005, 9995, 3)] : [[r.int(sub ? 10 : 5, 30), 0], big(1005, 9995, 3)];
}
const scaleTo = (x, k) => x[0] * P10[k - x[1]];

def('dec.add', 'Adding decimals', 'decimals', 5, { tip: 'Line up the decimal points, fill gaps with zeros, then add as usual.', pace: [6, 30], quickMax: 8, pre: ['dec.place'] }, (r, L, o) => {
  const k = K(r, o, L <= 6 ? ['sum'] : L <= 8 ? [['sum', 3], ['three', 1, 2]] : [['three', 3, 2], ['sum', 1]]);
  if (k === 'three') {
    const xs = [[tryFor(() => r.int(12, 98), (v) => v % 10), 1], [tryFor(() => r.int(105, 695), (v) => v % 10), 2], L >= 10 ? [tryFor(() => r.int(1005, 3995), (v) => v % 10), 3] : [tryFor(() => r.int(11, 89), (v) => v % 10), 1]];
    const kk = Math.max(...xs.map((x) => x[1])), s = xs.reduce((p, x) => p + scaleTo(x, kk), 0), T = xs.map((x) => dstr(x[0], x[1]));
    const f = F(r, 0.4, `${T.join(' + ')} = ?`, [[`Loads ${T.join(', ')} kW. Total kW?`, 'kW'], [`Cable ${T.join(', ')} m. Total m?`, 'm']]);
    return { ...f, answer: dstr(s, kk), type: 'decimal', hints: ['Line up the decimal points and pad with zeros so every number has the same places.', `Add two first: ${T[0]} + ${T[1]} = ${dstr(scaleTo(xs[0], kk) + scaleTo(xs[1], kk), kk)}.`], explain: `${T.join(' + ')} = ${dstr(s, kk)}` };
  }
  let [a, b] = decPair(r, L, false);
  if (L >= 7 && r.bool()) [a, b] = [b, a];
  const kk = Math.max(a[1], b[1]), s = scaleTo(a, kk) + scaleTo(b, kk), A = dstr(a[0], a[1]), B = dstr(b[0], b[1]);
  const f = F(r, L >= 3 ? 0.4 : 0.2, `${A} + ${B} = ?`, [[`Loads: ${A} kW + ${B} kW. Total kW?`, 'kW'], [`Cable: ${A} m + ${B} m. Total m?`, 'm'], [`Tank: ${A} L + ${B} L. Total L?`, 'L']]);
  const hints = [a[1] === b[1] ? 'Line up the decimal points and add each column, carrying as usual.' : `Line up the decimal points. Write ${a[1] < b[1] ? A : B} with extra zeros so both have ${kk} decimal places.`];
  hints.push(L <= 2 ? `Think in tenths: ${a[0]} tenths + ${b[0]} tenths.` : `Add the whole numbers first: ${Math.floor(a[0] / P10[a[1]])} + ${Math.floor(b[0] / P10[b[1]])}. Then add the decimal parts.`);
  return { ...f, answer: dstr(s, kk), type: 'decimal', hints, explain: `${A} + ${B} = ${dstr(s, kk)}` };
});

def('dec.sub', 'Subtracting decimals', 'decimals', 5, { tip: 'Line up the decimal points, fill gaps with zeros, then subtract as usual.', pace: [6, 32], quickMax: 8, pre: ['dec.place'] }, (r, L, o) => {
  const k = K(r, o, L <= 8 ? ['diff'] : [['chain', 3, 2], ['diff', 2]]);
  if (k === 'chain') {
    const a = [r.int(12, 30), 0], b = [tryFor(() => r.int(15, 95), (v) => v % 10), 1], c = [tryFor(() => r.int(105, 495), (v) => v % 10), L >= 10 ? 3 : 2];
    const kk = c[1], d = scaleTo(a, kk) - scaleTo(b, kk) - scaleTo(c, kk), T = [a, b, c].map((x) => dstr(x[0], x[1]));
    const f = F(r, 0.4, `${T[0]} - ${T[1]} - ${T[2]} = ?`, [[`${T[0]} m of cable. Cut ${T[1]} m and ${T[2]} m. Left?`, 'm'], [`Tank ${T[0]} L. Drain ${T[1]} L, then ${T[2]} L. Left?`, 'L']]);
    return { ...f, answer: dstr(d, kk), type: 'decimal', hints: ['Add the two amounts taken away, then subtract once.', `${T[1]} + ${T[2]} = ${dstr(scaleTo(b, kk) + scaleTo(c, kk), kk)}.`], explain: `${T[0]} - ${dstr(scaleTo(b, kk) + scaleTo(c, kk), kk)} = ${dstr(d, kk)}` };
  }
  let [a, b] = decPair(r, L, true);
  const kk = Math.max(a[1], b[1]);
  if (scaleTo(a, kk) < scaleTo(b, kk)) [a, b] = [b, a];
  if (scaleTo(a, kk) === scaleTo(b, kk)) a = [a[0] + P10[a[1]], a[1]];
  const d = scaleTo(a, kk) - scaleTo(b, kk), A = dstr(a[0], a[1]), B = dstr(b[0], b[1]);
  const f = F(r, L >= 3 ? 0.4 : 0.2, `${A} - ${B} = ?`, [[`${A} m of cable, ${B} m used. Left?`, 'm'], [`Tank ${A} L, ${B} L drained. Left?`, 'L'], [`Load falls from ${A} kW by ${B} kW. Now?`, 'kW']]);
  const hints = [a[1] === b[1] ? 'Line up the decimal points and subtract each column, regrouping as usual.' : `Line up the decimal points. Write ${a[1] < b[1] ? A : B} with extra zeros so both have ${kk} decimal places.`];
  hints.push(L <= 2 ? `Think in tenths: ${a[0]} tenths - ${b[0]} tenths.` : `Or count up from ${B} to ${A} in easy jumps.`);
  return { ...f, answer: dstr(d, kk), type: 'decimal', hints, explain: `${A} - ${B} = ${dstr(d, kk)}` };
});

def('dec.multiply', 'Multiplying decimals', 'decimals', 5, { tip: 'Multiply as whole numbers, then place the point: count the decimal places in both factors.', pace: [6, 40], quickMax: 8, pre: ['dec.place'] }, (r, L, o) => {
  K(r, o, ['product']);
  const nz = (lo, hi) => tryFor(() => r.int(lo, hi), (v) => v % 10);
  let a, b;                                                    // [v, k]
  if (L === 1) { a = [r.int(1, 9), 1]; b = [r.int(2, 5), 0]; }
  else if (L === 2) { a = [nz(11, 35), 1]; b = [r.int(2, 6), 0]; }
  else if (L === 3) { a = [nz(11, 999), r.int(1, 2)]; b = [r.pick([10, 100]), 0]; }
  else if (L === 4) { a = [r.pick([25, 75, 125, 15, 35, 45, 105, 225]), 2]; b = [r.int(2, 8), 0]; }
  else if (L === 5) { a = [r.int(2, 9), 1]; b = [r.int(2, 9), 1]; }
  else if (L === 6) { a = [nz(11, 45), 1]; b = [r.pick([2, 3, 4, 5, 6, 8, 12, 15]), 1]; }
  else if (L === 7) { a = [r.int(12, 80), 0]; b = [r.pick([5, 25, 75, 15, 12, 125, 4, 2]), r.pick([1, 2])]; }
  else if (L === 8) { a = [r.pick([25, 75, 125, 35, 45, 15, 225]), 2]; b = [r.int(2, 9), 1]; }
  else if (L === 9) { a = [nz(21, 95), 1]; b = [nz(12, 45), 1]; }
  else { a = [r.pick([125, 225, 325, 175, 275, 375, 425]), 2]; b = [nz(12, 48), 1]; }
  if (L === 7 && b[1] === 2 && b[0] < 10) b = [b[0] * 10 + 5, 2];
  const kk = a[1] + b[1], p = a[0] * b[0], A = dstr(a[0], a[1]), B = dstr(b[0], b[1]);
  const f = F(r, 0.35, `${A} × ${B} = ?`, b[1] === 0 ? [[`${B} cells at ${A} kg each. Total kg?`, 'kg'], [`${B} runs of ${A} m cable. Total m?`, 'm']] : [[`${A} kW for ${B} hours. Energy in kWh?`, 'kWh'], [`${A} m at ${B} kg per metre. kg?`, 'kg']]);
  const hints = L === 3 ? [`Multiplying by ${B} moves every digit ${B === '10' ? 'one place' : 'two places'} to the left.`, 'The decimal point seems to jump to the right.']
    : [`Ignore the points for a moment: work out ${a[0]} × ${b[0]}.`, `${a[0]} × ${b[0]} = ${p}. The factors have ${kk} decimal place${kk === 1 ? '' : 's'} in total, so the answer needs ${kk} too.`];
  if (L !== 3 && a[0] >= P10[a[1]] && b[0] >= P10[b[1]]) hints.push(`Estimate to check: about ${Math.round(a[0] / P10[a[1]])} × ${Math.round(b[0] / P10[b[1]])}.`);
  return { ...f, answer: dstr(p, kk), type: 'decimal', hints, explain: `${a[0]} × ${b[0]} = ${p}; place the point ${kk} from the right: ${dstr(p, kk)}` };
});

def('dec.divide', 'Dividing decimals', 'decimals', 6, { tip: 'Make the divisor a whole number by multiplying both numbers by ten or a hundred, then divide.', pace: [7, 40], quickMax: 8, pre: ['dec.multiply', 'div.facts'] }, (r, L, o) => {
  K(r, o, ['quotient']);
  let q, d;                                                    // quotient and divisor as [v, k]; the dividend is their product
  if (L === 1) { d = [r.int(2, 4), 0]; q = [r.int(1, 4), 1]; }
  else if (L === 2) { d = [r.pick([10, 100]), 0]; q = [tryFor(() => r.int(12, 999), (v) => v % 10), r.int(2, 3)]; }
  else if (L === 3) { d = [r.int(3, 9), 0]; q = [r.int(2, 9), r.int(1, 2)]; }
  else if (L === 4) { const [n, dd] = r.pick([[1, 2], [3, 2], [5, 2], [7, 2], [1, 4], [3, 4], [5, 4], [1, 5], [2, 5], [3, 5], [4, 5], [7, 4], [9, 2], [6, 5], [9, 4]]); d = [dd, 0]; q = [(n * 100) / dd, 2]; }
  else if (L === 5) { d = [r.pick([1, 2, 5]), 1]; q = [r.int(4, 30), 0]; }
  else if (L === 6) { d = [r.int(2, 9), 1]; q = r.bool() ? [r.int(2, 12), 0] : [r.int(2, 9), 1]; }
  else if (L === 7) { d = [r.int(3, 8), 0]; q = [tryFor(() => r.int(112, 345), (v) => v % 10), 2]; }
  else if (L === 8) { d = [r.int(2, 9), 2]; q = [r.pick([5, 8, 9, 12, 15, 20, 30, 40, 60, 90]), 0]; }
  else if (L === 9) { d = [r.pick([15, 25, 12, 16, 24, 35]), 1]; q = [tryFor(() => r.int(12, 48), (v) => v % 10), 1]; }
  else { d = [tryFor(() => r.int(12, 48), (v) => v % 10), 1]; q = [tryFor(() => r.int(13, 96), (v) => v % 10), 1]; }
  const nk = q[1] + d[1], nv = q[0] * d[0], N = dstr(nv, nk), Dd = dstr(d[0], d[1]), Q = dstr(q[0], q[1]);
  const f = F(r, 0.35, `${N} ÷ ${Dd} = ?`, d[1] === 0 ? [[`${N} m of cable in ${Dd} equal runs. m each?`, 'm'], [`${N} kW shared by ${Dd} lines. kW each?`, 'kW']] : [[`How many ${Dd} m pieces in ${N} m of cable?`, 'pieces'], [`${N} L in ${Dd} L doses. How many doses?`, 'doses']]);
  let hints;
  if (L === 2) hints = [`Dividing by ${Dd} moves every digit ${Dd === '10' ? 'one place' : 'two places'} to the right.`, 'Fill empty places with zeros.'];
  else if (L === 4) hints = ['The answer is less tidy than a whole number: keep dividing past the decimal point.', `Write ${N} as ${N}.00 and divide by ${Dd} place by place.`];
  else if (d[1] === 0) hints = [`Divide as if ${N} were a whole number, then put the point back in the same column.`, `Think of ${N} as ${nv} ${PLACE[nk]}. Divide ${nv} by ${Dd}.`];
  else hints = [`Make ${Dd} a whole number: multiply both numbers by ${P10[d[1]]}.`, `It becomes ${dstr(nv, nk - d[1])} ÷ ${d[0]}.`];
  hints.push(`Check by multiplying: your answer × ${Dd} should give ${N}.`);
  return { ...f, answer: Q, type: 'decimal', hints, explain: `${Q} × ${Dd} = ${N}, so ${N} ÷ ${Dd} = ${Q}` };
});

def('dec.fraction', 'Fractions and decimals', 'decimals', 5, { tip: 'A decimal is a fraction over ten, a hundred or a thousand. A fraction is a division.', pace: [5, 26], pre: ['dec.place', 'frac.equiv'] }, (r, L, o) => {
  const k = K(r, o, L === 4 ? ['tofrac'] : L === 5 || L === 9 ? ['todec'] : L === 7 ? ['mixed'] : L === 10 ? [['mixed', 1], ['tofrac', 1]] : [['todec', 1], ['tofrac', 1]]);
  // [numerator, denominator] pools by level; every one terminates within three decimal places
  const pool = at(L, [[10], [2, 4, 5], [100], [2, 4, 5, 10], [20, 25, 50], [8, 20], [4, 5, 8], [8, 40], [40, 8, 125], [8, 40]]);
  const d = r.pick(pool), n = tryFor(() => r.int(1, (k === 'tofrac' && L >= 8 ? (L >= 10 ? 3 : 2) : 1) * d - 1), (v) => (d === 10 || d === 100 ? v % 10 !== 0 : gcd(v, d) === 1) && Number.isInteger((v * 1000) / d));
  if (k === 'mixed') {
    const w = r.int(1, L >= 10 ? 5 : 3), v = (w * d + n) * (1000 / d), text = `${w} ${n}/${d}`;
    return r.bool(0.6) ? { prompt: `${text} as a decimal?`, answer: dstr(v, 3), type: 'decimal', forms: { fraction: false, mixed: false }, hints: [`The whole number stays. Convert only ${n}/${d}.`, `${n}/${d} means ${n} ÷ ${d}.`], explain: `${n}/${d} = ${dstr((n * 1000) / d, 3)}, so ${text} = ${dstr(v, 3)}` }
      : { prompt: `${w * d + n}/${d} as a decimal?`, answer: dstr(v, 3), type: 'decimal', forms: { fraction: false, mixed: false }, hints: [`Split off the wholes: ${w * d + n}/${d} = ${text}.`, `Then convert ${n}/${d}: that is ${n} ÷ ${d}.`], explain: `${w * d + n}/${d} = ${text} = ${dstr(v, 3)}` };
  }
  const v = (n * 1000) / d, dec = dstr(v, 3), dp = places(v, 3);
  if (k === 'todec') {
    const hints = d === 10 || d === 100 ? [`${d === 10 ? 'Tenths' : 'Hundredths'} go ${d === 10 ? 'one place' : 'two places'} after the decimal point.`, `Write ${n} so its last digit lands in the ${d === 10 ? 'tenths' : 'hundredths'} place.`]
      : 100 % d === 0 ? ['Turn it into hundredths first.', `Multiply top and bottom by ${100 / d}: that gives ${n * (100 / d)}/100.`]
      : [`${n}/${d} means ${n} ÷ ${d}.`, d === 8 ? 'One eighth is half of a quarter: 0.25 ÷ 2.' : `Find an equal fraction over ${1000 % d === 0 ? 1000 : 10000}.`];
    return { prompt: `${n}/${d} as a decimal?`, answer: dec, type: 'decimal', forms: { fraction: false }, hints, explain: `${n} ÷ ${d} = ${dec}`, visual: d <= 10 ? { type: 'fractionbar', bars: [{ parts: d, filled: n }] } : undefined };
  }
  const simplest = L >= 4, den = P10[dp], num = v / P10[3 - dp];
  return { prompt: `${dec} as a fraction${simplest ? ' (simplest)' : ''}?`, answer: fracS(n, d), type: 'fraction', simplest, forms: { decimal: false },
    hints: [`${dp} decimal place${dp > 1 ? 's' : ''} means a denominator of ${den}.`, simplest ? `Start with ${num}/${den}, then simplify.` : `The digits after the point become the numerator.`, simplest && gcd(num, den) > 1 ? `Both ${num} and ${den} divide by ${gcd(num, den)}.` : null].filter(Boolean),
    explain: `${dec} = ${num}/${den}${gcd(num, den) > 1 ? ` = ${fracS(n, d)}` : ''}${n > d ? ` = ${mixedStr(n, d)}` : ''}` };
});

// ------------------------------------------------------------------------------------------------
// Percentages

/** Friendly [percent, base] pairs whose result is a whole number (or ends in .5 when half is allowed). */
function pctPair(r, pcts, lo, hi, step, half = false) {
  return tryFor(() => [r.pick(pcts), r.int(Math.ceil(lo / step), Math.floor(hi / step)) * step], ([p, b]) => { const x = (p * b) / 100; return Number.isInteger(x) || (half && Number.isInteger(x * 2)); }, 200);
}
/** A short mental-math route to p percent of b that never states the result. */
function pctRoute(p, b) {
  if (p === 50) return 'Fifty percent is one half.';
  if (p === 25) return 'Twenty-five percent is one quarter: halve it, then halve again.';
  if (p === 75) return `Find a quarter of ${b}, then take three of them.`;
  if (p === 10) return 'Ten percent is one tenth: divide by ten.';
  if (p === 20) return 'Find ten percent, then double it.';
  if (p === 5) return 'Find ten percent, then halve it.';
  if (p === 1) return 'One percent is one hundredth: divide by a hundred.';
  if (p % 10 === 0 && p < 100) return `Ten percent of ${b} is ${dstr(b, 1)}. You need ${p / 10} lots of that.`;
  if (p % 5 === 0 && p < 100) return `Ten percent of ${b} is ${dstr(b, 1)} and five percent is half of that. Build ${p}% from those.`;
  if (p > 100) return `One hundred percent is all of ${b}. Add the extra ${p - 100}% on top.`;
  return `One percent of ${b} is ${dstr(b, 2)}. Multiply that by ${p}.`;
}

def('pct.ofquantity', 'Percent of a quantity', 'percent', 6, { tip: 'Find ten percent or one percent first, then build the percentage you need.', pace: [6, 30], pre: ['frac.ofquantity'] }, (r, L, o) => {
  const k = K(r, o, L <= 8 ? ['of'] : [['reverse', 3], ['of', 1]]);
  if (k === 'reverse') {
    const [p, b] = pctPair(r, L >= 10 ? [15, 35, 45, 60, 70, 12, 8] : [10, 20, 25, 30, 40, 50, 75], 20, 400, L >= 10 ? 25 : 10), part = (p * b) / 100;
    return { prompt: `${p}% of ? = ${part}`, answer: b, hints: [`${part} is ${p}% of the whole. Find 1% or 10% first.`, p % 10 === 0 ? `Ten percent is ${part} ÷ ${p / 10} = ${dstr((part * 10) / p * 10, 1)}. The whole is ten of those.` : `One percent is ${part} ÷ ${p}. The whole is a hundred of those.`], explain: `${part} ÷ ${p} × 100 = ${b}`, visual: { type: 'percentbar', percent: p, part } };
  }
  const [p, b] = L === 1 ? [r.pick([50, 10]), r.int(2, 20) * 10] : L === 2 ? pctPair(r, [10, 25, 50], 20, 200, 4) : L === 3 ? pctPair(r, [20, 5, 75], 20, 200, 20) : L === 4 ? pctPair(r, [30, 40, 60, 70, 80, 90], 20, 200, 10)
    : L === 5 ? pctPair(r, [5, 15, 35, 45], 20, 400, 20) : L === 6 ? pctPair(r, [1, 15, 35, 45, 55, 65, 85, 95], 40, 600, 20) : L === 7 ? pctPair(r, [150, 120, 125, 15, 35, 45], 10, 90, 2, true) : pctPair(r, [12, 8, 4, 16, 24, 2.5, 17.5, 32], 50, 800, 50, L >= 10);
  const ans = dstr(Math.round(p * b * 10), 3);
  const f = F(r, 0.45, `${p}% of ${b} = ?`, [[`Grid at ${p}% of ${b} kW. kW?`, 'kW'], [`Battery at ${p}% of ${b} Ah. Ah?`, 'Ah'], [`${p}% of ${b} drones are offline. How many?`, 'drones'], [`${p}% of ${b} m of cable is used. Metres?`, 'm']]);
  return { ...f, answer: ans, hints: ['Percent means "out of a hundred". Break it into easy pieces.', Number.isInteger(p) ? pctRoute(p, b) : `Ten percent of ${b} is ${dstr(b, 1)}. Build ${p}% from tens, fives and halves.`], explain: `${p}% of ${b} = ${p} ÷ 100 × ${b} = ${ans}`, visual: { type: 'percentbar', percent: p, whole: b } };
});

def('pct.discount', 'Discounts and price changes', 'percent', 6, { tip: 'Work out the percentage of the price, then subtract it (or add it for an increase).', pace: [8, 34], quickMax: 8, pre: ['pct.ofquantity'] }, (r, L, o) => {
  const k = K(r, o, L <= 3 ? ['pay'] : L <= 5 ? [['pay', 2], ['saving', 1]] : L <= 7 ? [['pay', 2], ['rise', 2]] : L === 8 ? [['original', 3, 2], ['pay', 1]] : L === 9 ? [['twice', 2, 2], ['percentoff', 2, 2], ['pay', 1]] : [['originalrise', 2, 2], ['percentoff', 1, 2], ['twice', 1, 2], ['pay', 1]]);
  const item = r.pick(['Shield cell', 'Scope', 'Fuse kit', 'Battery', 'Cable reel', 'Med kit', 'Tool roll']);
  if (k === 'original' || k === 'originalrise') {
    const rise = k === 'originalrise', p = r.pick(rise ? [25, 20, 50, 10] : [20, 25, 10, 50, 40]), base = r.int(2, 20) * 20, now = (base * (100 + (rise ? p : -p))) / 100;
    return { prompt: rise ? `After a ${p}% rise the price is ${now}. Before?` : `After ${p}% off the price is ${now}. Original?`, unit: 'credits', answer: base,
      hints: [`${now} is ${rise ? 100 + p : 100 - p}% of the original price.`, `Find 1% (or 10%) of the original from that, then scale up to 100%.`], explain: `${now} ÷ ${rise ? 100 + p : 100 - p} × 100 = ${base}` };
  }
  if (k === 'percentoff') {
    const p = r.pick([10, 20, 25, 30, 40, 15, 35]), base = r.int(2, 15) * 20, now = (base * (100 - p)) / 100;
    return { prompt: `Was ${base} credits, now ${now}. Percent off?`, unit: '%', answer: p, hints: [`First find the saving: ${base} - ${now}.`, `The saving is ${base - now}. What fraction of ${base} is that?`], explain: `${base - now} ÷ ${base} = ${p}/100 = ${p}%` };
  }
  if (k === 'twice') {
    const p1 = r.pick([10, 20, 50]), p2 = r.pick([10, 50]), base = r.pick([100, 200, 300, 400, 500, 1000]), mid = (base * (100 - p1)) / 100, end = (mid * (100 - p2)) / 100;
    return { prompt: `${base} credits: ${p1}% off, then ${p2}% off. Pay?`, unit: 'credits', answer: end, hints: ['Do one discount at a time. The second is taken from the new, lower price.', `After the first discount the price is ${mid}.`], explain: `${base} to ${mid} to ${end}` };
  }
  const [p, base] = L === 1 ? [50, r.int(2, 20) * 10] : L === 2 ? pctPair(r, [10, 25], 20, 200, 20) : L === 3 ? pctPair(r, [20, 30], 20, 200, 10) : L <= 5 ? pctPair(r, [15, 35, 20, 40, 5], 40, 400, 20) : pctPair(r, [5, 15, 35, 45, 12, 8], 40, 600, L >= 7 ? 10 : 20, L >= 7);
  const cut = (p * base) / 100;
  if (k === 'saving') return { prompt: `${item}: ${base} credits, ${p}% off. Saving?`, unit: 'credits', answer: dstr(cut * 10, 1), hints: [`The saving is ${p}% of ${base}.`, pctRoute(p, base)], explain: `${p}% of ${base} = ${dstr(cut * 10, 1)}` };
  if (k === 'rise') return { prompt: `${item}: ${base} credits plus ${p}% fee. Total?`, unit: 'credits', answer: dstr((base + cut) * 10, 1), hints: [`Find ${p}% of ${base}, then add it on.`, pctRoute(p, base)], explain: `${p}% of ${base} = ${dstr(cut * 10, 1)}, and ${base} + ${dstr(cut * 10, 1)} = ${dstr((base + cut) * 10, 1)}` };
  return { prompt: `${item}: ${base} credits, ${p}% off. Pay?`, unit: 'credits', answer: dstr((base - cut) * 10, 1), hints: [`Find ${p}% of ${base}, then take it off the price.`, pctRoute(p, base), `Or go straight to what is left: ${100 - p}% of ${base}.`], explain: `${p}% of ${base} = ${dstr(cut * 10, 1)}, and ${base} - ${dstr(cut * 10, 1)} = ${dstr((base - cut) * 10, 1)}`, visual: { type: 'percentbar', percent: 100 - p, whole: base } };
});

def('pct.change', 'Percent change', 'percent', 7, { tip: 'Percent change is the change divided by the starting amount, times a hundred.', pace: [8, 36], quickMax: 8, pre: ['pct.ofquantity', 'pct.partwhole'] }, (r, L, o) => {
  const k = K(r, o, L <= 2 ? ['apply'] : L <= 7 ? ['find'] : L === 8 ? [['start', 3, 2], ['find', 1]] : L === 9 ? [['twice', 2, 2], ['start', 1, 2], ['find', 1]] : [['start', 2, 2], ['twice', 1, 2], ['find', 1]]);
  const what = r.pick([['Load', 'kW'], ['Output', 'kW'], ['Charge', 'Ah'], ['Flow', 'L/min'], ['Signal', 'units']]);
  if (k === 'apply') {
    const up = L === 1, [p, b] = pctPair(r, up ? [10, 20, 25, 50] : [10, 15, 20, 25, 30, 40, 5], 40, 400, 20), ch = (p * b) / 100, ans = up ? b + ch : b - ch;
    return { prompt: `${up ? 'Increase' : 'Decrease'} ${b} ${what[1]} by ${p}%`, unit: what[1], answer: ans, hints: [`Find ${p}% of ${b} first.`, pctRoute(p, b), up ? 'Then add it to the starting amount.' : 'Then take it away from the starting amount.'], explain: `${p}% of ${b} = ${ch}, so ${b} ${up ? '+' : '-'} ${ch} = ${ans}` };
  }
  if (k === 'start') {
    const up = L < 10 || r.bool(), p = r.pick(up ? [20, 25, 50, 10] : [15, 20, 25, 40]), b = r.int(2, 20) * 20, now = (b * (100 + (up ? p : -p))) / 100;
    return { prompt: `After ${up ? '+' : '-'}${p}% the ${what[0].toLowerCase()} is ${now}. Start?`, unit: what[1], answer: b, hints: [`${now} is ${up ? 100 + p : 100 - p}% of the starting value.`, 'Find 1% (or 10%) of the start from that, then scale up to 100%.'], explain: `${now} ÷ ${up ? 100 + p : 100 - p} × 100 = ${b}` };
  }
  if (k === 'twice') {
    const p1 = r.pick([10, 20, 50]), p2 = r.pick([10, 20, 50]), b = r.pick([100, 200, 400, 500, 1000]), mid = (b * (100 + p1)) / 100, end = (mid * (100 - p2)) / 100;
    return { prompt: `${b} ${what[1]}: up ${p1}%, then down ${p2}%. Now?`, unit: what[1], answer: end, hints: ['One change at a time. The second percentage is taken from the new value.', `After the rise the value is ${mid}.`], explain: `${b} to ${mid} to ${end}` };
  }
  const up = L === 4 ? false : L === 3 || L === 7 ? true : r.bool();
  const p = r.pick(L === 3 ? [50, 100, 10, 25, 20] : L === 4 ? [10, 20, 25, 50] : L === 5 ? [10, 25, 50, 20, 30, 40] : L === 6 ? [5, 15, 30, 40, 60, 35] : L === 7 ? [150, 200, 120, 125, 250] : [12, 8, 16, 35, 45, 4]);
  const b = tryFor(() => r.int(1, 20) * (L >= 10 ? 25 : 20), (v) => Number.isInteger((v * p) / 100)), now = (b * (100 + (up ? p : -p))) / 100;
  const f = F(r, 0.6, `From ${b} to ${now}. Percent ${up ? 'increase' : 'decrease'}?`, [[`${what[0]} goes from ${b} to ${now} ${what[1]}. Percent ${up ? 'rise' : 'drop'}?`, '%'], [`${what[0]}: ${b} to ${now} ${what[1]}. Percent ${up ? 'increase' : 'decrease'}?`, '%']], '%');
  return { ...f, answer: p, hints: [`First find the change: the difference between ${b} and ${now}.`, `The change is ${Math.abs(now - b)}. Compare it with the starting amount, ${b}, not the new one.`, `${Math.abs(now - b)}/${b} as a percentage.`], explain: `Change ${Math.abs(now - b)} ÷ start ${b} = ${dstr(p, 2)} = ${p}%` };
});

def('pct.partwhole', 'Part of a whole as a percent', 'percent', 6, { tip: 'Write the part over the whole as a fraction, then turn it into hundredths.', pace: [6, 30], pre: ['frac.equiv'] }, (r, L, o) => {
  const k = K(r, o, L <= 5 ? ['of'] : L === 6 ? [['convert', 3], ['of', 1]] : L === 7 ? ['of'] : L === 8 ? [['other', 3, 2], ['of', 1]] : L === 9 ? [['over', 3], ['of', 1]] : ['of']);
  if (k === 'convert') {
    if (r.bool()) { const [n, d] = r.pick([[1, 8], [3, 8], [5, 8], [7, 8], [1, 40], [3, 40], [7, 20], [9, 25], [1, 16]]); return { prompt: `${n}/${d} as a percent?`, unit: '%', answer: dstr((n * 10000) / d, 2), hints: [`${n}/${d} means ${n} ÷ ${d}.`, 'Turn the fraction into a decimal, then multiply by a hundred.'], explain: `${n} ÷ ${d} = ${dstr((n * 10000) / d, 4)} = ${dstr((n * 10000) / d, 2)}%` }; }
    const v = tryFor(() => r.int(1, 199), (x) => x % 10 !== 0), dp = r.int(2, 3);
    return { prompt: `${dstr(v, dp)} as a percent?`, unit: '%', answer: dstr(v, dp - 2), hints: ['Percent means hundredths: multiply the decimal by a hundred.', 'Every digit moves two places to the left.'], explain: `${dstr(v, dp)} × 100 = ${dstr(v, dp - 2)}%` };
  }
  const whole = r.pick(at(L, [[100], [10, 50, 20, 25], [5, 4, 2, 20], [40, 60, 80, 200, 30], [40, 60, 80, 120, 160, 300], [40, 80, 120], [24, 36, 48, 64, 72, 150, 250], [40, 80, 120, 160, 250], [20, 30, 40, 50, 60, 80], [16, 32, 48, 60, 120, 44, 56, 160]]));
  const pOk = (p) => Number.isInteger((p * whole) / 100) && (p * whole) / 100 >= 1 && p !== 100;
  const fives = Array.from({ length: 19 }, (_, i) => (i + 1) * 5);
  const cands = (k === 'over' ? [120, 125, 150, 175, 200, 250, 110, 140] : L >= 10 ? [12.5, 37.5, 62.5, 87.5, 6.25, 43.75, 35, 45, 55, 65, 85, 15] : L === 4 ? [10, 20, 30, 40, 60, 70, 80, 90] : fives).filter(pOk);
  const p = r.pick(cands.length ? cands : fives.filter(pOk).concat(whole % 2 ? [] : [50]).concat([20, 40, 60, 80].filter(pOk)).concat([50]));
  const part = Math.round((p * whole) / 100);
  if (k === 'other') {
    const f = r.pick([[`${part} of ${whole} drones are offline. Percent online?`, '%'], [`${part} of ${whole} cells are used. Percent left?`, '%'], [`${part} of ${whole} relays failed. Percent working?`, '%']]);
    return { prompt: f[0], unit: '%', answer: dstr(Math.round((100 - p) * 100), 2), hints: [`First find how many are left: ${whole} - ${part}.`, `That is ${whole - part} out of ${whole}. Turn that fraction into a percent.`], explain: `${whole - part}/${whole} = ${dstr(Math.round((100 - p) * 100), 2)}%` };
  }
  const g = gcd(part, whole);
  const f = F(r, L === 1 ? 0.3 : 0.5, L <= 3 ? `${part} out of ${whole} = ?%` : `What percent is ${part} of ${whole}?`, [[`${part} of ${whole} relays are online. Percent?`, '%'], [`${part} of ${whole} drones are down. Percent?`, '%'], [`Battery at ${part} of ${whole} Ah. Percent?`, '%'], [`${part} kW of a ${whole} kW limit. Percent?`, '%']], '%');
  const hints = whole === 100 ? ['Percent means "out of a hundred".', 'The whole is already a hundred, so read the part straight off.']
    : 100 % whole === 0 ? [`Scale the whole up to a hundred: ${whole} × ${100 / whole} = 100.`, `Multiply the part by ${100 / whole} too.`]
    : [`Write it as a fraction: ${part}/${whole}.`, g > 1 ? `Simplify: both divide by ${g}, giving ${part / g}/${whole / g}.` : 'Divide the part by the whole.', 'Turn the fraction into hundredths (or divide and multiply by a hundred).'];
  return { ...f, answer: dstr(Math.round(p * 100), 2), hints, explain: `${part}/${whole} = ${dstr(Math.round(p * 100), 4)} = ${dstr(Math.round(p * 100), 2)}%`, visual: p <= 100 ? { type: 'percentbar', part, whole } : undefined };
});
