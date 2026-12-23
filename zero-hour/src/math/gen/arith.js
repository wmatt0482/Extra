// ZERO HOUR math engine: whole-number generators. Addition and subtraction, the times tables, division,
// multi-digit multiplication, long division, place value and rounding. See gen/util.js for the generator contract.
import { K, F, at, grp } from './util.js';

/** @type {Array<object>} skill definitions from this file */
export const skills = [];
const def = (id, name, strand, grade, meta, gen) => skills.push({ id, name, strand, grade, ...meta, gen });

const carries = (a, b) => { let c = 0, n = 0; while (a > 0 || b > 0) { const s = (a % 10) + (b % 10) + c; c = s >= 10 ? 1 : 0; n += c; a = Math.floor(a / 10); b = Math.floor(b / 10); } return n; };
const borrows = (a, b) => { let c = 0, n = 0; while (a > 0 || b > 0) { const d = (a % 10) - (b % 10) - c; c = d < 0 ? 1 : 0; n += c; a = Math.floor(a / 10); b = Math.floor(b / 10); } return n; };
/** Rejection sampling with a bound, so a rare miss still returns a valid (if less typical) pair. */
const tryFor = (make, ok, n = 80) => { let v; for (let i = 0; i < n; i++) { v = make(); if (ok(v)) break; } return v; };
const sum = (xs) => xs.reduce((p, c) => p + c, 0);
const tensOf = (x) => Math.floor(x / 10) * 10;

// ------------------------------------------------------------------------------------------------
// Addition and subtraction

def('add.facts', 'Addition facts', 'addsub', 2, { tip: 'Start at the bigger number and count on, or make a ten first.', pace: [4, 10] }, (r, L, o) => {
  const k = K(r, o, L <= 4 ? ['sum'] : L <= 6 ? [['sum', 2], ['missing', 2], ['three', 2]] : L <= 8 ? [['tens', 2], ['missing', 2], ['three', 2], ['make', 2]] : [['make', 2], ['three', 2], ['near', 3], ['missing', 1]]);
  if (k === 'three') {
    const hi = at(L, [6, 6, 6, 6, 7, 9, 12, 15, 20, 25]);
    const a = r.int(2, hi), b = r.int(2, hi), c = r.int(2, hi), s = a + b + c;
    return { prompt: `${a} + ${b} + ${c} = ?`, answer: s,
      hints: ['Add two of the numbers first, then add the third.', 'Look for a pair that makes ten or a double.', `${a} + ${b} = ${a + b}. Now add ${c}.`],
      explain: `${a} + ${b} = ${a + b}, and ${a + b} + ${c} = ${s}` };
  }
  if (k === 'tens') {
    const b = r.int(1, L >= 8 ? 6 : 5) * 10, a = L >= 8 ? r.int(12, 39) : r.int(1, 4) * 10, s = a + b;
    return { prompt: `${a} + ${b} = ?`, answer: s,
      hints: ['Only the tens change. The ones stay the same.', `${b} is ${b / 10} tens. Add ${b / 10} to the tens digit of ${a}.`],
      explain: `${a} + ${b} = ${s}`, visual: { type: 'numberline', min: tensOf(a), max: tensOf(s) + 10, start: a, hops: [b] } };
  }
  if (k === 'make') {
    const T = L >= 8 ? 100 : 50, a = L >= 9 ? r.int(11, 89) : r.int(1, T / 5 - 1) * 5, m = T - a, ten = Math.ceil(a / 10) * 10;
    const h2 = ten === a ? `How many tens from ${a} to ${T}?` : ten === T ? 'It is less than ten away. Count up one at a time.' : `Jump to ${ten} first, then jump on to ${T}. Add your two jumps.`;
    return { prompt: `${a} + ? = ${T}`, answer: m, hints: [`Count up from ${a} to ${T} in easy jumps.`, h2], explain: `${a} + ${m} = ${T}`,
      visual: { type: 'numberline', min: 0, max: T, start: a, target: T } };
  }
  if (k === 'near') {
    const a = r.int(L >= 10 ? 25 : 12, L >= 10 ? 49 : 30), b = a + r.pick([-2, -1, 1, 2]), s = a + b, lo = Math.min(a, b);
    return { prompt: `${a} + ${b} = ?`, answer: s,
      hints: ['These two are nearly a double.', `Double ${lo} is ${2 * lo}. Then add the extra ${Math.abs(a - b)}.`],
      explain: `Double ${lo} is ${2 * lo}, plus ${Math.abs(a - b)} makes ${s}` };
  }
  if (k === 'missing') {
    const s = r.int(at(L, [9, 9, 9, 9, 9, 12, 15, 20, 30, 40]), at(L, [15, 15, 15, 15, 15, 20, 30, 40, 60, 90])), a = r.int(3, s - 3), m = s - a;
    return { prompt: `${a} + ? = ${s}`, answer: m, hints: [`Count up from ${a} until you reach ${s}.`, `Or take ${a} away from ${s}.`], explain: `${a} + ${m} = ${s}`,
      visual: { type: 'numberline', min: Math.max(0, a - 2), max: s + 2, start: a, target: s } };
  }
  let a, b;
  if (L <= 1) { a = r.int(1, 5); b = r.int(1, 4); }
  else if (L === 2) { a = r.int(2, 8); b = r.int(1, 10 - a); }
  else if (L === 3) { a = r.int(3, 9); b = r.int(3, 9); }
  else if (L === 4) { a = r.int(5, 12); b = r.int(4, 9); }
  else if (L === 5) { a = r.int(6, 15); b = r.int(5, 9); }
  else { a = r.int(8, 19); b = r.int(6, 12); }
  if (r.bool()) [a, b] = [b, a];
  const s = a + b, hi = Math.max(a, b), lo = Math.min(a, b), toTen = 10 - hi;
  const h2 = hi < 10 && s > 10 ? `Make ten: ${hi} + ${toTen} = 10. Then add the ${lo - toTen} that is left.` : a === b ? 'It is a double: two equal groups.' : `Hop ${lo} steps forward from ${hi} on a number line.`;
  return { prompt: `${a} + ${b} = ?`, answer: s, hints: [`Start at the bigger number, ${hi}, and count on ${lo}.`, h2], explain: `${a} + ${b} = ${s}`,
    visual: { type: 'numberline', min: 0, max: Math.max(10, Math.ceil((s + 1) / 5) * 5), start: hi, hops: [lo] } };
});

def('sub.facts', 'Subtraction facts', 'addsub', 2, { tip: 'Count back, or count up from the smaller number to the bigger one.', pace: [4, 10] }, (r, L, o) => {
  const k = K(r, o, L <= 4 ? ['diff'] : L <= 6 ? [['diff', 2], ['missing', 2], ['start', 2]] : L <= 8 ? [['tens', 2], ['from', 2], ['missing', 2], ['start', 1]] : [['from', 2], ['chain', 3], ['start', 2]]);
  if (k === 'tens') {
    const bt = r.int(1, 5), b = bt * 10, a = r.int(bt + 1, 9) * 10 + (L >= 8 ? r.int(1, 9) : 0), d = a - b;
    return { prompt: `${a} - ${b} = ?`, answer: d, hints: ['Only the tens change. The ones stay the same.', `${b} is ${bt} tens. Take ${bt} from the tens digit of ${a}.`], explain: `${a} - ${b} = ${d}`,
      visual: { type: 'numberline', min: tensOf(d), max: tensOf(a) + 10, start: a, hops: [-b] } };
  }
  if (k === 'from') {
    const T = L >= 10 ? 200 : 100, b = L >= 9 ? r.int(11, T - 11) : r.int(2, 18) * 5, d = T - b, ten = Math.ceil(b / 10) * 10;
    return { prompt: `${T} - ${b} = ?`, answer: d,
      hints: [`Count up from ${b} to ${T} instead of counting back.`, ten === b ? `How many tens from ${b} up to ${T}?` : `From ${b}, jump to ${ten}, then on to ${T}. Add your jumps.`],
      explain: `${b} + ${d} = ${T}, so ${T} - ${b} = ${d}`, visual: { type: 'numberline', min: 0, max: T, start: b, target: T } };
  }
  if (k === 'chain') {
    const a = L >= 10 ? r.int(40, 90) : r.int(18, 40), b = L >= 10 ? r.int(6, 15) : r.int(3, 9), c = L >= 10 ? r.int(6, 15) : r.int(3, 8), d = a - b - c;
    return { prompt: `${a} - ${b} - ${c} = ?`, answer: d, hints: ['Work from left to right, one subtraction at a time.', `Or add the two take-aways first: ${b} + ${c} = ${b + c}.`], explain: `${a} - ${b} = ${a - b}, then - ${c} = ${d}` };
  }
  if (k === 'missing') {
    const a = r.int(at(L, [9, 9, 9, 9, 9, 12, 15, 20]), at(L, [15, 15, 15, 15, 15, 20, 30, 40])), m = r.int(2, a - 3), c = a - m;
    return { prompt: `${a} - ? = ${c}`, answer: m, hints: [`What do you take from ${a} to leave ${c}?`, `Count up from ${c} to ${a}.`], explain: `${a} - ${m} = ${c}`,
      visual: { type: 'numberline', min: Math.max(0, c - 2), max: a + 2, start: c, target: a } };
  }
  if (k === 'start') {
    const b = r.int(3, at(L, [9, 9, 9, 9, 9, 9, 12, 15, 25, 40])), c = r.int(3, at(L, [9, 9, 9, 9, 8, 11, 15, 25, 40, 55])), a = b + c;
    return { prompt: `? - ${b} = ${c}`, answer: a, hints: ['Undo the subtraction: put back what was taken away.', `Add ${c} and ${b}.`], explain: `${c} + ${b} = ${a}, so ${a} - ${b} = ${c}` };
  }
  let a, b;
  if (L <= 1) { a = r.int(3, 6); b = r.int(1, a - 1); }
  else if (L === 2) { a = r.int(5, 10); b = r.int(1, a - 1); }
  else if (L === 3) { a = r.int(11, 18); b = r.int(Math.max(2, a - 9), 9); }
  else if (L === 4) { a = r.int(12, 20); b = r.int(3, 12); }
  else if (L === 5) { a = r.int(13, 20); b = r.int(4, 13); }
  else { a = r.int(15, 28); b = r.int(6, 14); }
  const d = a - b, ten = tensOf(a);
  const h2 = a > 10 && a > ten && b > a - ten && ten >= 10 ? `Go back ${a - ten} to reach ${ten}, then take away the ${b - (a - ten)} still left.` : `Or count up from ${b} to ${a}. How many steps?`;
  return { prompt: `${a} - ${b} = ?`, answer: d, hints: [`Start at ${a} and count back ${b}.`, h2], explain: `${a} - ${b} = ${d}`,
    visual: { type: 'numberline', min: Math.max(0, d - 3), max: a + 1, start: a, hops: [-b] } };
});

def('add.2digit', 'Two-digit addition', 'addsub', 2, { tip: 'Add the tens and the ones separately, then put them together.', pace: [6, 18], pre: ['add.facts'] }, (r, L, o) => {
  const k = K(r, o, L <= 5 ? ['sum'] : L <= 7 ? [['sum', 3], ['missing', 2], ['three', 2, 2]] : [['sum', 2], ['missing', 2], ['three', 3, 2], ['comp', 2]]);
  if (k === 'three') {
    const n = L >= 10 ? 4 : 3, hi = at(L, [30, 30, 30, 30, 30, 30, 40, 50, 70, 60]);
    const xs = Array.from({ length: n }, () => r.int(11, hi)), s = sum(xs);
    const f = F(r, 0.35, `${xs.join(' + ')} = ?`, [[`Loads ${xs.join(', ')} kW. Total kW?`, 'kW'], [`Crates: ${xs.join(' + ')}. Total?`, 'crates']]);
    return { ...f, answer: s, explain: `${xs.join(' + ')} = ${s}`,
      hints: ['Add the tens of every number, then the ones, then combine.', `Tens: ${xs.map(tensOf).join(' + ')} = ${sum(xs.map(tensOf))}.`, `Ones: ${xs.map((x) => x % 10).join(' + ')} = ${sum(xs.map((x) => x % 10))}.`] };
  }
  if (k === 'comp') {
    const b = r.pick([19, 29, 39, 49, 59, 99, 98, 48, 38]), a = r.int(15, 88), s = a + b, up = Math.ceil(b / 10) * 10;
    return { prompt: `${a} + ${b} = ?`, answer: s, hints: [`${b} is close to ${up}.`, `Add ${up} instead: ${a} + ${up} = ${a + up}. Then take off the extra ${up - b}.`], explain: `${a} + ${up} = ${a + up}, minus ${up - b} is ${s}` };
  }
  if (k === 'missing') {
    const s = r.int(at(L, [40, 40, 40, 40, 40, 40, 60, 80, 100, 150]), at(L, [70, 70, 70, 70, 70, 70, 99, 120, 160, 200])), a = r.int(12, s - 11), m = s - a;
    return { prompt: `${a} + ? = ${s}`, answer: m, hints: [`Count up from ${a} to ${s}: to the next ten, then the rest.`, `Or work out ${s} - ${a}.`], explain: `${s} - ${a} = ${m}, so ${a} + ${m} = ${s}` };
  }
  let a, b;
  if (L === 1) [a, b] = tryFor(() => [r.int(11, 88), r.int(1, 8)], ([x, y]) => carries(x, y) === 0);
  else if (L === 2) [a, b] = tryFor(() => [r.int(13, 89), r.int(3, 9)], ([x, y]) => carries(x, y) === 1 && x + y < 100);
  else if (L === 3) [a, b] = tryFor(() => [r.int(11, 78), r.int(11, 78)], ([x, y]) => carries(x, y) === 0);
  else if (L === 4) [a, b] = tryFor(() => [r.int(13, 69), r.int(13, 69)], ([x, y]) => carries(x, y) === 1 && x + y < 100);
  else if (L === 5) [a, b] = tryFor(() => [r.int(35, 99), r.int(35, 99)], ([x, y]) => x + y > 100);
  else [a, b] = tryFor(() => [r.int(45, 99), r.int(45, 99)], ([x, y]) => carries(x, y) >= 2);
  const s = a + b, bt = tensOf(b), bo = b % 10;
  const f = F(r, L >= 3 ? 0.4 : 0.15, `${a} + ${b} = ?`, [[`Loads: ${a} kW + ${b} kW. Total kW?`, 'kW'], [`Cable: ${a} m + ${b} m. Total m?`, 'm'], [`${a} crates, then ${b} more. Total?`, 'crates'], [`Battery: ${a} Ah + ${b} Ah. Total Ah?`, 'Ah']]);
  const hints = ['Add the ones first, then the tens. Carry when the ones pass nine.'];
  hints.push(bt && bo ? `Split ${b}: ${a} + ${bt} = ${a + bt}. Now add ${bo}.` : `Count on from ${a}: jump to the next ten, then add what is left.`);
  hints.push(`Ones: ${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}.`);
  return { ...f, answer: s, hints, explain: `${a} + ${b} = ${s}` };
});

def('sub.2digit', 'Two-digit subtraction', 'addsub', 2, { tip: 'Take away the tens, then the ones. Regroup a ten when you need more ones.', pace: [6, 18], pre: ['sub.facts'] }, (r, L, o) => {
  const k = K(r, o, L <= 5 ? ['diff'] : L <= 7 ? [['diff', 3], ['missing', 2], ['comp', 2]] : [['diff', 3], ['missing', 2], ['chain', 3, 2], ['comp', 1]]);
  if (k === 'chain') {
    const a = r.int(L >= 10 ? 120 : 70, L >= 10 ? 199 : 99), b = r.int(12, L >= 10 ? 48 : 30), c = r.int(11, L >= 10 ? 45 : 25), d = a - b - c;
    const f = F(r, 0.4, `${a} - ${b} - ${c} = ?`, [[`Battery ${a} Ah. Used ${b}, then ${c}. Left?`, 'Ah'], [`${a} m of cable. Cut ${b} m and ${c} m. Left?`, 'm']]);
    return { ...f, answer: d, hints: ['Take one amount away, then the other.', `Or add the two amounts first: ${b} + ${c} = ${b + c}.`], explain: `${a} - ${b} = ${a - b}, then - ${c} = ${d}` };
  }
  if (k === 'comp') {
    const b = r.pick([19, 29, 39, 49, 18, 28, 38]), a = r.int(b + 14, L >= 8 ? 140 : 99), d = a - b, up = Math.ceil(b / 10) * 10;
    return { prompt: `${a} - ${b} = ?`, answer: d, hints: [`${b} is close to ${up}.`, `Take away ${up} instead: ${a} - ${up} = ${a - up}. Then give back the extra ${up - b}.`], explain: `${a} - ${up} = ${a - up}, plus ${up - b} is ${d}` };
  }
  if (k === 'missing') {
    const a = r.int(at(L, [50, 50, 50, 50, 50, 50, 70, 90, 110, 150]), at(L, [80, 80, 80, 80, 80, 80, 99, 130, 160, 199])), m = r.int(13, a - 12), c = a - m;
    return r.bool() ? { prompt: `${a} - ? = ${c}`, answer: m, hints: [`What do you take from ${a} to leave ${c}?`, `Work out ${a} - ${c}.`], explain: `${a} - ${m} = ${c}` }
      : { prompt: `? - ${m} = ${c}`, answer: a, hints: ['Undo the subtraction: put back what was taken away.', `Add ${c} and ${m}.`], explain: `${c} + ${m} = ${a}` };
  }
  let a, b;
  if (L === 1) [a, b] = tryFor(() => [r.int(15, 99), r.int(2, 8)], ([x, y]) => borrows(x, y) === 0);
  else if (L === 2) [a, b] = tryFor(() => [r.int(21, 98), r.int(3, 9)], ([x, y]) => borrows(x, y) === 1);
  else if (L === 3) [a, b] = tryFor(() => [r.int(35, 99), r.int(11, 78)], ([x, y]) => x - y > 9 && borrows(x, y) === 0);
  else if (L === 4) [a, b] = tryFor(() => [r.int(31, 80), r.int(13, 59)], ([x, y]) => x - y > 5 && borrows(x, y) === 1);
  else if (L <= 7) [a, b] = tryFor(() => [r.int(52, 99), r.int(25, 88)], ([x, y]) => x - y > 5 && borrows(x, y) === 1);
  else [a, b] = tryFor(() => [r.int(L >= 9 ? 120 : 101, L >= 9 ? 199 : 150), r.int(34, 99)], ([x, y]) => borrows(x, y) >= (L >= 9 ? 2 : 1));
  const d = a - b, bt = tensOf(b), bo = b % 10;
  const f = F(r, L >= 3 ? 0.4 : 0.15, `${a} - ${b} = ?`, [[`Battery ${a} Ah, used ${b} Ah. Left?`, 'Ah'], [`${a} m of cable, ${b} m used. Left?`, 'm'], [`${a} crates, ${b} shipped. Left?`, 'crates'], [`Load drops from ${a} kW by ${b} kW. Now?`, 'kW']]);
  const hints = ['Take away the tens, then the ones. Regroup a ten if the top ones digit is smaller.'];
  hints.push(bt && bo ? `Split ${b}: ${a} - ${bt} = ${a - bt}. Now take away ${bo}.` : `Count back from ${a}: drop to the ten below, then take the rest.`);
  hints.push(`Or count up from ${b} to ${a} in easy jumps.`);
  return { ...f, answer: d, hints, explain: `${a} - ${b} = ${d}` };
});

/** Number of digits for the larger numbers of the three-digit skills, by level. */
const bigRange = (L) => at(L, [[100, 400], [120, 700], [110, 880], [120, 890], [250, 990], [400, 990], [1100, 6000], [1500, 9000], [2000, 9900], [11000, 80000]]);

def('add.3digit', 'Three-digit addition', 'addsub', 3, { tip: 'Line up the places. Add ones, tens, then hundreds, carrying as you go.', pace: [9, 32], quickMax: 6, pre: ['add.2digit'] }, (r, L, o) => {
  const k = K(r, o, L <= 7 ? ['sum'] : [['sum', 3], ['three', 2, 2], ['missing', 2]]);
  const [lo, hi] = bigRange(L);
  if (k === 'three') {
    const xs = [r.int(120, L >= 10 ? 2500 : 600), r.int(110, L >= 10 ? 1800 : 480), r.int(105, 390)], s = sum(xs);
    const f = F(r, 0.4, `${xs.join(' + ')} = ?`, [[`Loads ${xs.join(', ')} kW. Total kW?`, 'kW'], [`Cable runs ${xs.join(', ')} m. Total m?`, 'm']]);
    return { ...f, answer: s, hints: ['Add two of the numbers, then add the third to that total.', `${xs[0]} + ${xs[1]} = ${xs[0] + xs[1]}. Now add ${xs[2]}.`], explain: `${xs[0]} + ${xs[1]} = ${xs[0] + xs[1]}, then + ${xs[2]} = ${s}` };
  }
  if (k === 'missing') {
    const s = r.int(lo, hi), a = r.int(Math.floor(s * 0.2), Math.floor(s * 0.7)), m = s - a;
    return { prompt: `${a} + ? = ${s}`, answer: m, hints: [`The missing part is the gap between ${a} and ${s}.`, `Work out ${s} - ${a}.`], explain: `${s} - ${a} = ${m}` };
  }
  let a, b;
  if (L === 1) [a, b] = tryFor(() => [r.int(lo, hi), r.int(11, 58)], ([x, y]) => carries(x, y) === 0);
  else if (L === 2) [a, b] = tryFor(() => [r.int(lo, hi), r.int(15, 89)], ([x, y]) => carries(x, y) === 1);
  else if (L === 3) [a, b] = tryFor(() => [r.int(lo, hi), r.int(110, 780)], ([x, y]) => carries(x, y) === 0 && x + y < 1000);
  else if (L === 4) [a, b] = tryFor(() => [r.int(lo, hi), r.int(115, 690)], ([x, y]) => carries(x, y) === 1 && x + y < 1000);
  else if (L === 5) [a, b] = tryFor(() => [r.int(lo, hi), r.int(160, 690)], ([x, y]) => carries(x, y) === 2);
  else if (L === 6) [a, b] = tryFor(() => [r.int(lo, hi), r.int(350, 990)], ([x, y]) => x + y > 1000 && carries(x, y) >= 2);
  else if (L === 7) [a, b] = tryFor(() => [r.int(lo, hi), r.int(250, 990)], ([x, y]) => carries(x, y) >= 2);
  else [a, b] = tryFor(() => [r.int(lo, hi), r.int(Math.floor(lo / 2), Math.floor(hi * 0.8))], ([x, y]) => carries(x, y) >= 2);
  const s = a + b;
  const f = F(r, 0.4, `${a} + ${b} = ?`, [[`Loads: ${a} kW + ${b} kW. Total kW?`, 'kW'], [`Cable: ${a} m + ${b} m. Total m?`, 'm'], [`Stock: ${a} cells + ${b} cells. Total?`, 'cells'], [`${a} credits plus ${b} credits. Total?`, 'credits']]);
  const part = b >= 100 ? Math.floor(b / 100) * 100 : tensOf(b);
  return { ...f, answer: s, explain: `${a} + ${b} = ${s}`,
    hints: ['Line up the places. Add the ones, then the tens, then the hundreds.', `Add in parts: ${a} + ${part} = ${a + part}. Then add the remaining ${b - part}.`, `Ones column: ${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}.`] };
});

def('sub.3digit', 'Three-digit subtraction', 'addsub', 3, { tip: 'Line up the places. Subtract ones, tens, then hundreds, regrouping when needed.', pace: [9, 34], quickMax: 6, pre: ['sub.2digit'] }, (r, L, o) => {
  const k = K(r, o, L <= 7 ? ['diff'] : [['diff', 3], ['zeros', 2], ['missing', 2]]);
  const [lo, hi] = bigRange(L);
  if (k === 'zeros') {
    const a = r.pick(L >= 10 ? [10000, 20000, 5000] : [1000, 2000, 500, 3000]), b = r.int(Math.floor(a * 0.12), Math.floor(a * 0.85)), d = a - b;
    const f = F(r, 0.4, `${a} - ${b} = ?`, [[`Tank holds ${a} L. ${b} L pumped out. Left?`, 'L'], [`${a} credits, spend ${b}. Left?`, 'credits']]);
    return { ...f, answer: d, hints: [`Count up from ${b} to ${a} in jumps.`, `Or take one off both: ${a - 1} - ${b - 1} has no regrouping.`], explain: `${a - 1} - ${b - 1} = ${d}` };
  }
  if (k === 'missing') {
    const a = r.int(lo, hi), m = r.int(Math.floor(a * 0.2), Math.floor(a * 0.7)), c = a - m;
    return { prompt: `${a} - ? = ${c}`, answer: m, hints: [`What do you take from ${a} to leave ${c}?`, `Work out ${a} - ${c}.`], explain: `${a} - ${c} = ${m}` };
  }
  let a, b;
  if (L === 1) [a, b] = tryFor(() => [r.int(lo + 60, hi + 200), r.int(11, 58)], ([x, y]) => borrows(x, y) === 0);
  else if (L === 2) [a, b] = tryFor(() => [r.int(lo, hi), r.int(15, 89)], ([x, y]) => borrows(x, y) === 1);
  else if (L === 3) [a, b] = tryFor(() => [r.int(lo + 200, 990), r.int(110, 780)], ([x, y]) => x - y > 50 && borrows(x, y) === 0);
  else if (L === 4) [a, b] = tryFor(() => [r.int(lo + 200, 990), r.int(115, 690)], ([x, y]) => x - y > 50 && borrows(x, y) === 1);
  else if (L <= 6) [a, b] = tryFor(() => [r.int(lo + 150, hi), r.int(160, 790)], ([x, y]) => x - y > 50 && borrows(x, y) === 2);
  else [a, b] = tryFor(() => [r.int(lo, hi), r.int(Math.floor(lo * 0.25), Math.floor(hi * 0.8))], ([x, y]) => x - y > lo * 0.1 && borrows(x, y) >= 2);
  const d = a - b;
  const f = F(r, 0.4, `${a} - ${b} = ?`, [[`Battery ${a} Ah, used ${b} Ah. Left?`, 'Ah'], [`${a} m of cable, ${b} m used. Left?`, 'm'], [`${a} credits, spend ${b}. Left?`, 'credits'], [`Load falls from ${a} kW by ${b} kW. Now?`, 'kW']]);
  const part = b >= 100 ? Math.floor(b / 100) * 100 : tensOf(b);
  return { ...f, answer: d, explain: `${a} - ${b} = ${d}`,
    hints: ['Line up the places. Subtract the ones, then tens, then hundreds. Regroup when the top digit is smaller.', `Subtract in parts: ${a} - ${part} = ${a - part}. Then take away the remaining ${b - part}.`, `Or count up from ${b} to ${a} in easy jumps.`] };
});

// ------------------------------------------------------------------------------------------------
// Times tables

/** A derived-fact strategy for m groups of n that never states the product. */
function strategy(n, m) {
  switch (m) {
    case 1: return 'One group of a number is the number itself.';
    case 2: return `Double ${n}.`;
    case 3: return `Double ${n}, then add one more ${n}.`;
    case 4: return `Double ${n}, then double again.`;
    case 5: return `Ten ${n}s make ${n * 10}. Five ${n}s is half of that.`;
    case 6: return `Five ${n}s make ${n * 5}. Add one more ${n}.`;
    case 7: return `Five ${n}s make ${n * 5} and two ${n}s make ${n * 2}. Add them.`;
    case 8: return `Double ${n}, double again, and double once more.`;
    case 9: return `Ten ${n}s make ${n * 10}. Take one ${n} away.`;
    case 10: return 'Ten times a number: each digit moves one place to the left.';
    case 11: return `Ten ${n}s make ${n * 10}. Add one more ${n}.`;
    default: return `Ten ${n}s make ${n * 10} and ${m - 10} ${n}s make ${n * (m - 10)}. Add them.`;
  }
}

/** Generator for one times table. Levels: 1-5 facts, 6 missing factor, 7 division, 8 tens, 9 teens, 10 two-digit. */
function tableGen(t) {
  return (r, L, o) => {
    const k = K(r, o, L <= 5 ? ['fact'] : L === 6 ? [['missing', 3], ['fact', 1]] : L === 7 ? [['divide', 3], ['missing', 1]] : L === 8 ? [['tens', 3], ['divide', 1]] : L === 9 ? [['teens', 3], ['missing', 1], ['divide', 1]] : [['big', 3], ['teens', 1]]);
    if (k === 'missing') {
      const m = r.int(L >= 9 ? 6 : 3, 12), p = t * m;
      return { prompt: r.bool() ? `${t} × ? = ${p}` : `? × ${t} = ${p}`, answer: m,
        hints: [`Count up in ${t}s until you reach ${p}. How many jumps?`, `${t} × ${m === 5 ? 10 : 5} = ${t * (m === 5 ? 10 : 5)}. Is ${p} more or less than that?`], explain: `${t} × ${m} = ${p}` };
    }
    if (k === 'divide') {
      const m = r.int(L >= 9 ? 6 : 3, 12), p = t * m;
      const f = F(r, 0.3, `${p} ${'÷'} ${t} = ?`, [[`${p} cells in packs of ${t}. How many packs?`, 'packs'], [`${p} kW shared by ${t} relays. kW each?`, 'kW']]);
      return { ...f, answer: m, hints: [`Think multiplication: ${t} × ? = ${p}.`, `${t} × ${m === 5 ? 10 : 5} = ${t * (m === 5 ? 10 : 5)}. Is ${p} more or less than that?`], explain: `${t} × ${m} = ${p}, so ${p} ÷ ${t} = ${m}` };
    }
    if (k === 'tens') {
      const m = r.int(2, 9), p = t * m * 10;
      return { prompt: r.bool() ? `${t} × ${m * 10} = ?` : `${m * 10} × ${t} = ?`, answer: p,
        hints: [`Work out ${t} × ${m} first, then make it ten times bigger.`, `${m * 10} is ${m} tens, so the answer is ${t} × ${m} tens.`], explain: `${t} × ${m} = ${t * m}, so ${t} × ${m * 10} = ${p}` };
    }
    if (k === 'teens' || k === 'big') {
      const m = k === 'teens' ? r.int(13, 19) : tryFor(() => r.int(21, 49), (v) => v % 10 !== 0), p = t * m, mt = tensOf(m), mo = m % 10;
      const f = F(r, 0.3, `${t} × ${m} = ?`, [[`${m} crates of ${t} cells. Total cells?`, 'cells'], [`${m} relays at ${t} kW each. Total kW?`, 'kW']]);
      return { ...f, answer: p, hints: [`Split ${m} into ${mt} and ${mo}.`, `${t} × ${mt} = ${t * mt}. Then add ${t} × ${mo}.`], explain: `${t} × ${mt} = ${t * mt}, ${t} × ${mo} = ${t * mo}, total ${p}` };
    }
    const [lo, hi] = at(L, [[1, 5], [2, 6], [2, 10], [4, 10], [6, 12]]), m = r.int(lo, hi), p = t * m;
    const bare = r.bool() ? `${m} × ${t} = ?` : `${t} × ${m} = ?`;
    const f = F(r, L >= 3 ? 0.3 : 0, bare, [[`${m} crates of ${t} cells. Total cells?`, 'cells'], [`${m} relays at ${t} kW each. Total kW?`, 'kW'], [`${m} drones with ${t} rotors each. Rotors?`, 'rotors'], [`Door code: ${t} × ${m}`]]);
    const hints = [m === 1 ? 'Multiplying by one leaves a number unchanged.' : `Count up in ${t}s, ${m} times.`, strategy(t, m)];
    if (m >= 3) hints.push(`${t} × ${m - 1} = ${t * (m - 1)}. Add one more ${t}.`);
    return { ...f, answer: p, hints, explain: `${t} × ${m} = ${p}`, visual: m <= 12 && t <= 12 ? { type: 'array', rows: m, cols: t } : undefined };
  };
}

const TABLE_GRADE = { 2: 2, 5: 2, 10: 2, 3: 3, 4: 3, 6: 3, 7: 3, 8: 3, 9: 3, 11: 4, 12: 4 };
for (let t = 2; t <= 12; t++) {
  def(`mul.t${t}`, `${t} times table`, 'tables', TABLE_GRADE[t], { tip: 'Count up in equal jumps, or use a fact you know and adjust it.', pace: [4, 14], table: t }, tableGen(t));
}

def('mul.mixed', 'Mixed times tables', 'tables', 4, { tip: 'Use a fact you know and adjust it: doubles, fives and tens help.', pace: [4, 14] }, (r, L, o) => {
  if (L >= 9 && (o.kind === 'three' || (!o.kind && !o.quick && r.bool(o.deep ? 0.7 : 0.4)))) {
    o._kind = 'three'; o._steps = 2;
    const a = r.int(2, L >= 10 ? 6 : 5), b = r.int(2, L >= 10 ? 9 : 5), c = r.int(2, L >= 10 ? 9 : 6), p = a * b * c;
    return { prompt: `${a} × ${b} × ${c} = ?`, answer: p, hints: ['Multiply two of the numbers, then multiply by the third.', `${a} × ${b} = ${a * b}. Now multiply by ${c}.`], explain: `${a} × ${b} = ${a * b}, and ${a * b} × ${c} = ${p}` };
  }
  const pool = at(L, [[2, 5, 10], [2, 3, 4, 5, 10], [2, 3, 4, 5, 6], [3, 4, 6, 7, 8, 9], [6, 7, 8, 9, 11, 12], [3, 4, 6, 7, 8, 9, 12], [3, 4, 6, 7, 8, 9, 12], [3, 4, 6, 7, 8, 9, 12], [6, 7, 8, 9, 12], [6, 7, 8, 9, 11, 12]]);
  return tableGen(r.pick(pool))(r, L, o);
});

// ------------------------------------------------------------------------------------------------
// Division

/** A friendly multiplier near q (but never q itself) to anchor an estimate. */
function bench(q) { const c = [2, 5, 10, 20, 50, 100].filter((x) => x !== q); let best = c[0]; for (const x of c) if (x <= q) best = x; return best; }

def('div.facts', 'Division facts', 'muldiv', 3, { tip: 'Division undoes multiplication: think "what times the divisor makes this?"', pace: [4, 16], pre: ['mul.t5', 'mul.t3'] }, (r, L, o) => {
  const k = K(r, o, L <= 5 ? ['fact'] : L === 6 ? [['missing', 3], ['fact', 1]] : L === 7 ? [['tens', 3], ['missing', 1]] : ['long']);
  if (k === 'missing') {
    const d = r.int(3, 12), q = r.int(3, 12), n = d * q;
    return r.bool() ? { prompt: `? ÷ ${d} = ${q}`, answer: n, hints: ['Undo the division by multiplying.', `Work out ${q} × ${d}.`], explain: `${q} × ${d} = ${n}` }
      : { prompt: `${n} ÷ ? = ${q}`, answer: d, hints: [`What number times ${q} makes ${n}?`, `Count up in ${q}s until you reach ${n}.`], explain: `${n} ÷ ${d} = ${q}` };
  }
  if (k === 'tens') {
    const d = r.int(3, 9), q = r.int(2, 9), n = d * q * 10;
    return { prompt: `${n} ÷ ${d} = ?`, answer: q * 10, hints: [`${n} is ${d * q} tens.`, `Work out ${d * q} ÷ ${d}, then make it ten times bigger.`], explain: `${d * q} ÷ ${d} = ${q}, so ${n} ÷ ${d} = ${q * 10}` };
  }
  if (k === 'long') {
    const d = r.int(3, 9), q = L === 8 ? r.int(11, 19) : L === 9 ? r.int(13, 29) : r.int(21, 49), n = d * q, chunk = d * 10 * Math.floor(q / 10);
    const f = F(r, 0.35, `${n} ÷ ${d} = ?`, [[`${n} cells in packs of ${d}. How many packs?`, 'packs'], [`${n} m of cable in ${d} equal runs. m each?`, 'm']]);
    return { ...f, answer: q, hints: [`Take out a big chunk first: ${d} × ${Math.floor(q / 10) * 10} = ${chunk}.`, `${n} - ${chunk} = ${n - chunk}. How many more ${d}s is that?`], explain: `${d} × ${q} = ${n}, so ${n} ÷ ${d} = ${q}` };
  }
  const [dl, dh, ql, qh] = at(L, [[2, 2, 1, 5], [2, 5, 2, 6], [2, 6, 2, 10], [3, 9, 3, 10], [6, 12, 4, 12]]);
  const d = L === 1 ? r.pick([2, 5, 10]) : r.int(dl, dh), q = r.int(ql, qh), n = d * q;
  const f = F(r, L >= 3 ? 0.3 : 0, `${n} ÷ ${d} = ?`, [[`${n} cells shared by ${d} drones. Each gets?`, 'cells'], [`${n} fuses in boxes of ${d}. How many boxes?`, 'boxes'], [`${n} kW split over ${d} lines. kW each?`, 'kW']]);
  return { ...f, answer: q, hints: [`Think multiplication: ${d} × ? = ${n}.`, `Count up in ${d}s until you reach ${n}. How many jumps?`], explain: `${d} × ${q} = ${n}, so ${n} ÷ ${d} = ${q}`,
    visual: n <= 60 ? { type: 'array', rows: d, total: n } : undefined };
});

def('div.remainders', 'Division with remainders', 'muldiv', 4, { tip: 'Find the biggest multiple that fits, then count what is left over.', pace: [7, 26], quickMax: 8, pre: ['div.facts'] }, (r, L, o) => {
  const k = K(r, o, L <= 2 ? [['rem', 2], ['quot', 1]] : L <= 6 ? [['rem', 2], ['quot', 2], ['word', 2]] : [['rem', 2], ['quot', 1], ['word', 2], ['up', 2, 2]]);
  const [dl, dh, ql, qh] = at(L, [[2, 5, 1, 5], [2, 5, 2, 9], [3, 6, 2, 9], [3, 9, 3, 9], [6, 9, 5, 9], [6, 12, 5, 12], [3, 9, 10, 20], [4, 9, 11, 30], [6, 12, 20, 60], [12, 25, 10, 40]]);
  const d = r.int(dl, dh), q = r.int(ql, qh), rem = r.int(1, d - 1), n = d * q + rem;
  const bm = bench(q);
  const hintsBase = [`Find the biggest multiple of ${d} that is not more than ${n}.`, `${d} × ${bm} = ${d * bm}. Is ${n} more or less? Adjust from there.`];
  const explain = `${d} × ${q} = ${d * q}, and ${n} - ${d * q} = ${rem}`;
  if (k === 'rem') {
    const prompt = L <= 4 ? `${n} ÷ ${d} = ${q} r ?` : `Remainder of ${n} ÷ ${d}?`;
    return { prompt, answer: rem, hints: L <= 4 ? [`${d} × ${q} = ${d * q}. How far is that from ${n}?`, 'The remainder is what is left after the full groups.'] : [...hintsBase, 'Subtract that multiple. What is left is the remainder.'], explain };
  }
  if (k === 'quot') {
    return { prompt: L <= 4 ? `${n} ÷ ${d} = ? r ${rem}` : `How many whole ${d}s fit in ${n}?`, answer: q, hints: hintsBase, explain };
  }
  if (k === 'up') {
    const f = r.pick([[`${n} crates, ${d} per trip. Trips needed?`, 'trips'], [`${n} cells, ${d} per case. Cases for all?`, 'cases'], [`${n} m of cable on ${d} m reels. Reels?`, 'reels']]);
    return { prompt: f[0], unit: f[1], answer: q + 1, hints: [`${d} × ${q} = ${d * q}. That does not cover all ${n} yet.`, 'The leftover still needs one more.'], explain: `${n} ÷ ${d} = ${q} r ${rem}, so one extra is needed: ${q + 1}` };
  }
  const left = r.bool();
  const f = left ? r.pick([[`${n} cells in packs of ${d}. Left over?`, 'cells'], [`${n} fuses in boxes of ${d}. Left over?`, 'fuses']])
    : r.pick([[`${n} cells in packs of ${d}. Full packs?`, 'packs'], [`${n} m of cable in ${d} m lengths. How many?`, 'lengths']]);
  return { prompt: f[0], unit: f[1], answer: left ? rem : q, hints: [...hintsBase, left ? 'Subtract that multiple from the total to see what is left.' : 'Count only the complete groups.'], explain };
});

// ------------------------------------------------------------------------------------------------
// Multi-digit multiplication and long division

def('mul.multidigit', 'Multi-digit multiplication', 'muldiv', 4, { tip: 'Split the bigger number into place-value parts, multiply each part, then add.', pace: [9, 50], quickMax: 5, pre: ['mul.mixed'] }, (r, L, o) => {
  K(r, o, [['product', 1, L >= 6 ? 2 : 1]]);
  let a, b;
  if (L === 1) { a = r.pick([11, 12, 13, 14, 21, 22, 23, 31, 32]); b = r.int(2, 3); }
  else if (L === 2) { a = r.int(13, 19); b = r.int(3, 6); }
  else if (L === 3) { a = r.int(23, 98); b = r.int(3, 9); }
  else if (L === 4) { a = r.int(104, 249); b = r.int(2, 4); }
  else if (L === 5) { a = r.int(215, 980); b = r.int(4, 9); }
  else if (L === 6) { a = r.int(12, 45); b = r.bool() ? r.int(2, 6) * 10 : r.int(11, 15); }
  else if (L === 7) { a = r.int(21, 49); b = r.int(16, 39); }
  else if (L === 8) { a = r.int(46, 98); b = r.int(34, 89); }
  else if (L === 9) { a = r.int(112, 340); b = r.int(12, 39); }
  else { a = r.int(250, 980); b = r.int(34, 96); }
  if (a % 10 === 0) a += r.int(1, 9);
  const p = a * b;
  const f = F(r, 0.4, `${a} × ${b} = ?`, [[`${b} floors, ${a} m of cable each. Total m?`, 'm'], [`${b} crates of ${a} bolts. Total bolts?`, 'bolts'], [`${b} hours at ${a} kW. Total kWh?`, 'kWh'], [`${b} cells at ${a} credits each. Cost?`, 'credits']]);
  if (b < 10 || b % 10 === 0) {
    const parts = []; let rest = a, place = 10 ** (String(a).length - 1);
    while (place >= 1) { const part = Math.floor(rest / place) * place; if (part) parts.push(part); rest -= part; place /= 10; }
    const bb = b < 10 ? b : b / 10;
    const hints = [`Split ${a} into ${parts.join(' + ')}. Multiply each part by ${bb}.`, `${parts[0]} × ${bb} = ${parts[0] * bb}.`];
    if (b >= 10) hints.push(`Then remember ${b} is ${bb} tens: make your total ten times bigger.`); else if (parts[1]) hints.push(`${parts[1]} × ${bb} = ${parts[1] * bb}. Add the parts.`);
    return { ...f, answer: p, hints, explain: `${parts.map((x) => `${x} × ${b} = ${x * b}`).join(', ')}; total ${p}` };
  }
  const bt = tensOf(b), bo = b % 10;
  return { ...f, answer: p, hints: [`Split ${b} into ${bt} and ${bo}. Multiply ${a} by each part.`, `${a} × ${bt} = ${a * bt}.`, `${a} × ${bo} = ${a * bo}. Add the two results.`], explain: `${a} × ${bt} = ${a * bt}, ${a} × ${bo} = ${a * bo}, total ${p}`,
    visual: { type: 'area', rows: [bt, bo], cols: [tensOf(a), a % 10].filter(Boolean) } };
});

def('div.long', 'Long division', 'muldiv', 5, { tip: 'Divide the left-most digits first, subtract, then bring down the next digit.', pace: [10, 60], quickMax: 4, pre: ['div.facts', 'mul.multidigit'] }, (r, L, o) => {
  K(r, o, [['quotient', 1, L >= 5 ? 2 : 1]]);
  let d, q;
  if (L === 1) { d = r.int(2, 4); q = r.int(11, 24); }
  else if (L === 2) { d = r.int(3, 8); q = r.int(12, 33); }
  else if (L === 3) { d = r.int(2, 4); q = r.int(101, 233); }
  else if (L === 4) { d = r.int(4, 9); q = r.int(32, 98); }
  else if (L === 5) { d = r.int(4, 9); q = r.int(104, 240); }
  else if (L === 6) { d = r.int(3, 9); q = r.int(312, 1090); }
  else if (L === 7) { d = r.int(11, 19); q = r.int(6, 24); }
  else if (L === 8) { d = r.int(12, 40); q = r.int(13, 42); }
  else if (L === 9) { d = r.int(14, 60); q = r.int(52, 160); }
  else { d = r.int(23, 94); q = r.int(104, 480); }
  const n = d * q;
  const f = F(r, 0.4, `${n} ÷ ${d} = ?`, [[`${n} m of cable in ${d} equal runs. m each?`, 'm'], [`${n} cells packed ${d} per crate. Crates?`, 'crates'], [`${n} kWh over ${d} hours. kW?`, 'kW'], [`${n} credits split ${d} ways. Each?`, 'credits']]);
  const mag = 10 ** (String(q).length - 1), chunk = Math.floor(q / mag) * mag;
  const hints = ['Divide the left-most digits first, subtract, then bring down the next digit.', `Start with a round chunk: ${d} × ${chunk} = ${d * chunk}.`];
  if (n - d * chunk > 0) hints.push(`${n} - ${d * chunk} = ${n - d * chunk}. Now divide that by ${d} and add it on.`);
  else hints.push(`Check: your answer times ${d} should give ${n}.`);
  return { ...f, answer: q, hints, explain: `${d} × ${q} = ${n}, so ${n} ÷ ${d} = ${q}` };
});

// ------------------------------------------------------------------------------------------------
// Place value and rounding

const PLACES = ['ones', 'tens', 'hundreds', 'thousands', 'ten-thousands', 'hundred-thousands', 'millions'];
/** A number with n digits, all different and non-zero, so "the 7 in ..." is never ambiguous. */
function distinctDigits(r, n) { return Number(r.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, n).join('')); }

def('place.value', 'Place value', 'place', 2, { tip: 'Each place is worth ten times the place to its right.', pace: [5, 16] }, (r, L, o) => {
  const k = K(r, o, L <= 2 ? [['compose', 2], ['digit', 2]] : L <= 4 ? [['compose', 2], ['digit', 2], ['which', 1], ['expanded', 2]] : L <= 7 ? [['digit', 2], ['moreless', 2], ['expanded', 2], ['howmany', 2]] : [['digit', 2], ['moreless', 1], ['howmany', 2], ['times', 3]]);
  const nd = at(L, [2, 2, 3, 3, 4, 4, 5, 6, 6, 7]);
  if (k === 'compose') {
    const n = distinctDigits(r, nd), ds = String(n).split('').map(Number);
    const parts = ds.map((x, i) => `${x} ${PLACES[nd - 1 - i]}`);
    return { prompt: `${parts.join(' + ')} = ?`, answer: n, hints: ['Write each digit in its own place, biggest place first.', `The ${PLACES[nd - 1]} digit comes first.`], explain: `${parts.join(', ')} make ${grp(n)}`,
      visual: { type: 'placevalue', places: PLACES.slice(0, nd).reverse(), digits: ds } };
  }
  if (k === 'digit') {
    const n = distinctDigits(r, nd), s = String(n), i = r.int(0, nd - 2), dg = Number(s[i]), place = nd - 1 - i, val = dg * 10 ** place;
    return { prompt: `Value of the ${dg} in ${grp(n)}?`, answer: val, hints: [`Which place is the ${dg} in? Count from the right: ones, tens, hundreds...`, `It sits in the ${PLACES[place]} place.`], explain: `The ${dg} is in the ${PLACES[place]} place, so it is worth ${grp(val)}`,
      visual: { type: 'placevalue', number: s, highlight: i } };
  }
  if (k === 'which') {
    const n = distinctDigits(r, nd), s = String(n), i = r.int(0, nd - 1), place = nd - 1 - i;
    return { prompt: `Which digit is in the ${PLACES[place]} place of ${grp(n)}?`, answer: s[i], hints: ['Count places from the right: ones, tens, hundreds, thousands.', `The ${PLACES[place]} place is number ${place + 1} from the right.`], explain: `In ${grp(n)} the ${PLACES[place]} digit is ${s[i]}` };
  }
  if (k === 'expanded') {
    const ds = String(distinctDigits(r, nd)).split('').map(Number);
    const drop = nd >= 3 ? r.int(1, nd - 1) : -1;                       // one place left empty, so a zero is needed
    const parts = ds.map((x, i) => (i === drop ? 0 : x * 10 ** (nd - 1 - i))).filter(Boolean), n = sum(parts);
    return { prompt: `${parts.join(' + ')} = ?`, answer: n, hints: ['Line the parts up by place value.', drop >= 0 ? 'One place has nothing in it. That place needs a zero.' : 'Tens first, then ones.'], explain: `${parts.join(' + ')} = ${grp(n)}` };
  }
  if (k === 'moreless') {
    const step = r.pick(L <= 5 ? [10, 100] : L <= 7 ? [100, 1000] : [1000, 10000]), more = r.bool();
    const n = tryFor(() => r.int(10 ** (nd - 1) + step, 10 ** nd - 1), (v) => { const dgt = Math.floor(v / step) % 10; return more ? dgt === 9 || r.bool(0.4) : dgt === 0 || r.bool(0.4); });
    const ans = more ? n + step : n - step;
    return { prompt: `${grp(step)} ${more ? 'more' : 'less'} than ${grp(n)}?`, answer: ans, hints: [`Only the ${PLACES[String(step).length - 1]} digit and the places to its left can change.`, more ? 'If that digit is 9 it rolls over and the next place goes up.' : 'If that digit is 0 you must regroup from the next place.'], explain: `${grp(n)} ${more ? '+' : '-'} ${grp(step)} = ${grp(ans)}` };
  }
  if (k === 'howmany') {
    const unit = r.pick(L <= 6 ? [10, 100] : [10, 100, 1000]), m = r.int(L <= 6 ? 11 : 101, L <= 6 ? 99 : 9999), n = m * unit, name = PLACES[String(unit).length - 1];
    return { prompt: `How many ${name} make ${grp(n)}?`, answer: m, hints: [`Divide by ${grp(unit)}: every digit moves ${String(unit).length - 1} place${unit > 10 ? 's' : ''} to the right.`, `Cover the last ${String(unit).length - 1} zero${unit > 10 ? 's' : ''} of ${grp(n)}.`], explain: `${grp(n)} ÷ ${grp(unit)} = ${grp(m)}` };
  }
  // times: multiply or divide by 10, 100, 1000
  const p = r.pick(L >= 10 ? [100, 1000] : [10, 100]), mul = r.bool(0.6), m = r.int(12, L >= 9 ? 4800 : 480);
  const zeros = String(p).length - 1;
  return mul ? { prompt: `${grp(m)} × ${grp(p)} = ?`, answer: m * p, hints: [`Multiplying by ${grp(p)} moves every digit ${zeros} place${zeros > 1 ? 's' : ''} to the left.`, 'The empty places fill with zeros.'], explain: `${grp(m)} × ${grp(p)} = ${grp(m * p)}` }
    : { prompt: `${grp(m * p)} ÷ ${grp(p)} = ?`, answer: m, hints: [`Dividing by ${grp(p)} moves every digit ${zeros} place${zeros > 1 ? 's' : ''} to the right.`, `Cover the last ${zeros} zero${zeros > 1 ? 's' : ''}.`], explain: `${grp(m * p)} ÷ ${grp(p)} = ${grp(m)}` };
});

def('place.round', 'Rounding', 'place', 3, { tip: 'Look at the digit to the right of the place you are rounding to: five or more rounds up.', pace: [5, 16], pre: ['place.value'] }, (r, L, o) => {
  const k = K(r, o, L <= 8 ? ['round'] : [['round', 2], ['estimate', 3, 2]]);
  if (k === 'estimate') {
    if (L >= 10 && r.bool()) {
      const a = r.int(21, 89), b = r.int(21, 89), ra = Math.round(a / 10) * 10, rb = Math.round(b / 10) * 10;
      if (a % 10 === 5 || b % 10 === 5) return { prompt: `Estimate ${a + 1} × ${b + 1}: round both to tens.`, answer: (Math.round((a + 1) / 10) * 10) * (Math.round((b + 1) / 10) * 10), hints: ['Round each number to the nearest ten first.', 'Then multiply the two round numbers.'], explain: `${Math.round((a + 1) / 10) * 10} × ${Math.round((b + 1) / 10) * 10} = ${(Math.round((a + 1) / 10) * 10) * (Math.round((b + 1) / 10) * 10)}` };
      return { prompt: `Estimate ${a} × ${b}: round both to tens.`, answer: ra * rb, hints: ['Round each number to the nearest ten first.', 'Then multiply the two round numbers.'], explain: `${ra} × ${rb} = ${ra * rb}` };
    }
    const a = tryFor(() => r.int(120, 880), (v) => v % 100 !== 50), b = tryFor(() => r.int(120, 880), (v) => v % 100 !== 50), ra = Math.round(a / 100) * 100, rb = Math.round(b / 100) * 100;
    return { prompt: `Estimate ${a} + ${b}: round both to hundreds.`, answer: ra + rb, hints: ['Round each number to the nearest hundred first.', 'Then add the two round numbers.'], explain: `${ra} + ${rb} = ${ra + rb}` };
  }
  const [nd, to] = at(L, [[2, 10], [2, 10], [3, 10], [3, 100], [4, 100], [4, 1000], [5, 1000], [5, 10000], [6, 1000], [6, 100000]]);
  let n = r.int(10 ** (nd - 1) + 1, 10 ** nd - 1);
  const look = Math.floor((n % to) / (to / 10));
  if (L === 1 && look === 5) n += r.pick([-10, 10, 20].map((x) => x / 10));       // level 1 avoids the halfway digit
  if (L === 2 && r.bool(0.5)) n = Math.floor(n / to) * to + 5;                     // level 2 practises it
  if (L === 7 && r.bool(0.4)) n = Math.floor(n / 1000) * 1000 + r.int(950, 999);   // rounding that rolls over
  if (n % to === 0) n += to / 10 * r.int(1, 4);
  const lookDigit = Math.floor((n % to) / (to / 10)), ans = Math.round(n / to) * to, lo = Math.floor(n / to) * to;
  const name = PLACES[String(to).length - 1].replace(/s$/, '');
  return { prompt: `Round ${grp(n)} to the nearest ${grp(to)}`, answer: ans,
    hints: [`Find the ${name}s digit, then look at the digit to its right.`, `That digit is ${lookDigit}. Five or more rounds up, four or less rounds down.`, `Is ${grp(n)} past the halfway mark, ${grp(lo + to / 2)}, or before it?`],
    explain: `${grp(n)} is between ${grp(lo)} and ${grp(lo + to)}; the next digit is ${lookDigit}, so it rounds to ${grp(ans)}`,
    visual: { type: 'numberline', min: lo, max: lo + to, marks: [n], mid: lo + to / 2 } };
});
