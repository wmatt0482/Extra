// ZERO HOUR math engine: grade 8 skills. Linear relationships, simultaneous equations, scientific notation,
// prisms and cylinders.
import { K, at, gcd, dstr, grp, fracS } from './util.js';

/** @type {Array<object>} skill definitions from this file */
export const skills = [];
const def = (id, name, strand, grade, meta, gen) => skills.push({ id, name, strand, grade, ...meta, gen });
const tryFor = (make, ok, n = 80) => { let v; for (let i = 0; i < n; i++) { v = make(); if (ok(v)) break; } return v; };
/** "3x + 2", "x - 5", "-2x + 1": a line's right-hand side. */
const line = (m, b) => `${m === 1 ? '' : m === -1 ? '-' : m}x${b > 0 ? ` + ${b}` : b < 0 ? ` - ${-b}` : ''}`;
/** "2x + 3y", "x - y": the left-hand side of an equation in x and y. */
const lhs = (a, b) => `${a === 1 ? '' : a}x ${b < 0 ? '-' : '+'} ${Math.abs(b) === 1 ? '' : Math.abs(b)}y`;
const pt = (x, y) => `(${x}, ${y})`;

// ------------------------------------------------------------------------------------------------
// Linear relationships

def('alg.linear', 'Linear relationships', 'algebra', 8, { tip: 'In y = mx + b, m is the slope (the change in y for each step in x) and b is where the line starts.', pace: [7, 36], pre: ['alg.twostep', 'alg.evaluate'] }, (r, L, o) => {
  const k = K(r, o, at(L, [['yfromx'], ['yfromx'], [['slopeof', 1], ['intercept', 1]], [['xfromy', 2, 2], ['yfromx', 1]], ['slope2'], [['table', 2, 2], ['slope2', 1]], ['slopefrac'],
    [['xint', 1, 2], ['rate', 1]], [['cross', 2, 2], ['slopefrac', 1]], [['crossy', 2, 2], ['cross', 1, 2], ['slopefrac', 1]]]));
  const neg = L >= 4;
  const m = neg && k !== 'xfromy' && r.bool(0.4) ? -r.int(2, 6) : r.int(2, L >= 2 ? 9 : 5), b = L === 1 ? r.int(1, 9) : tryFor(() => r.int(-12, 12), (v) => v !== 0);
  if (k === 'yfromx') {
    const x = L >= 4 ? tryFor(() => r.int(-6, 9), (v) => v !== 0 && v !== 1) : r.int(2, L === 1 ? 6 : 12), y = m * x + b;
    return { prompt: `y = ${line(m, b)}. When x = ${x}, y = ?`, answer: y, hints: [`Swap x for ${x}, then multiply before you add or subtract.`, `${m} × ${x < 0 ? `(${x})` : x} = ${m * x}. Now ${b > 0 ? `add ${b}` : `subtract ${-b}`}.`], explain: `${m} × ${x < 0 ? `(${x})` : x} ${b > 0 ? '+' : '-'} ${Math.abs(b)} = ${y}` };
  }
  if (k === 'slopeof') return { prompt: `Slope of the line y = ${line(m, b)}?`, answer: m, hints: ['In y = mx + b the slope is m.', 'Look at the number multiplying x.'], explain: `The number in front of x is ${m}` };
  if (k === 'intercept') return { prompt: `y = ${line(m, b)} crosses the y-axis at y = ?`, answer: b, hints: ['On the y-axis x is zero.', `Put x = 0 into ${line(m, b)}.`], explain: `When x = 0, y = ${b}` };
  if (k === 'xfromy') {
    const x = r.int(2, 12), y = m * x + b;
    return { prompt: `y = ${line(m, b)}. When y = ${y}, x = ?`, answer: x, hints: [`Solve ${line(m, b)} = ${y}.`, `${b > 0 ? `Subtract ${b} from` : `Add ${-b} to`} both sides: ${m}x = ${y - b}.`, `Now divide both sides by ${m < 0 ? `(${m})` : m}.`], explain: `${m}x = ${y - b}, so x = ${x}` };
  }
  if (k === 'slope2' || k === 'slopefrac') {
    const frac = k === 'slopefrac';
    const run = frac ? r.int(2, 8) : r.int(1, 5), rise = frac ? tryFor(() => r.int(1, 9) * (L >= 9 && r.bool() ? -1 : 1), (v) => Math.abs(v) % run !== 0 && Math.abs(v) !== run) : (L >= 6 && r.bool() ? -1 : 1) * r.int(2, 7) * run;
    const x1 = r.int(frac ? 0 : 1, 4), y1 = r.int(rise < 0 ? 10 : 1, rise < 0 ? 15 : 8), x2 = x1 + run, y2 = y1 + rise, ans = frac ? fracS(rise, run) : rise / run;
    return { prompt: `Line through ${pt(x1, y1)} and ${pt(x2, y2)}. Slope = ?`, answer: ans, type: frac ? 'fraction' : undefined, simplest: frac || undefined,
      hints: ['Slope = change in y ÷ change in x.', `y changes by ${y2} - ${y1} and x changes by ${x2} - ${x1}.`, frac ? `That is ${rise} over ${run}. Write it as a fraction in simplest form.` : `That is ${rise} ÷ ${run}.`],
      explain: `(${y2} - ${y1}) ÷ (${x2} - ${x1}) = ${rise}/${run}${String(ans) === `${rise}/${run}` ? '' : ` = ${ans}`}`, visual: { type: 'graph', points: [[x1, y1], [x2, y2]] } };
  }
  if (k === 'table') {
    const mm = r.int(2, 6), bb = r.int(1, 9), x = r.pick([8, 10, 12, 20]), ys = [1, 2, 3].map((v) => mm * v + bb);
    return { prompt: `x: 1, 2, 3. y: ${ys.join(', ')}. y when x = ${x}?`, answer: mm * x + bb, hints: [`y goes up by ${mm} each time x goes up by one: that is the slope.`, `Step back from x = 1 to x = 0 to find where the line starts: ${ys[0]} - ${mm}.`, `The rule is y = ${line(mm, bb)}.`], explain: `y = ${line(mm, bb)}, and ${mm} × ${x} + ${bb} = ${mm * x + bb}` };
  }
  if (k === 'xint') {
    const mm = r.int(2, 9), x = r.int(2, 12);
    return { prompt: `y = ${line(mm, -mm * x)} crosses the x-axis at x = ?`, answer: x, hints: ['On the x-axis y is zero.', `Solve ${line(mm, -mm * x)} = 0.`, `${mm}x = ${mm * x}.`], explain: `${mm}x = ${mm * x}, so x = ${x}` };
  }
  if (k === 'rate') {
    const rate = r.int(2, 9), start = r.int(5, 40), t = r.int(4, 12), [what, unit, verb] = r.pick([['A drone', 'm', 'climbs'], ['A lift', 'm', 'rises'], ['A cell', '%', 'charges']]);
    return { prompt: `${what} ${verb} ${rate} ${unit} per second from ${start} ${unit}. After ${t} s?`, unit, answer: start + rate * t, hints: ['It starts at one value and changes by the same amount each second: a line.', `In ${t} seconds it gains ${rate} × ${t}.`, 'Add that gain to the starting value.'], explain: `${start} + ${rate} × ${t} = ${start + rate * t}` };
  }
  // two lines crossing: m1 x + b1 = m2 x + b2
  const m1 = r.int(2, 6), m2 = tryFor(() => r.int(1, 5), (v) => v < m1), x = r.int(2, 9), b2 = r.int(2, 14), b1 = b2 - (m1 - m2) * x, y = m1 * x + b1;
  return { prompt: `y = ${line(m1, b1)} and y = ${line(m2, b2)} cross at ${k === 'crossy' ? 'y' : 'x'} = ?`, answer: k === 'crossy' ? y : x,
    hints: ['Where the lines cross, both give the same y. Set the two right-hand sides equal.', `${line(m1, b1)} = ${line(m2, b2)}. Collect the x terms on one side.`, k === 'crossy' ? 'Find x first, then put it into either equation.' : `${m1 - m2 === 1 ? 'x' : `${m1 - m2}x`} = ${b2 - b1}.`],
    explain: `${m1 - m2 === 1 ? '' : m1 - m2}x = ${b2 - b1}, so x = ${x}${k === 'crossy' ? `, and y = ${y}` : ''}` };
});

// ------------------------------------------------------------------------------------------------
// Simultaneous equations

def('alg.systems', 'Simultaneous equations', 'algebra', 8, { tip: 'Use one equation to get rid of a letter in the other: substitute, or add or subtract the equations.', pace: [9, 45], quickMax: 4, pre: ['alg.twostep'] }, (r, L, o) => {
  const k = K(r, o, at(L, [['given'], ['given2'], [['sumdiff', 1, 2]], [['sumdiff', 1, 2]], [['subst', 1, 2]], [['elim', 1, 2]], [['elim2', 1, 2]], [['word', 2, 2], ['elim', 1, 2]], [['scale', 1, 2]], [['addelim', 1, 2], ['negsum', 1, 2]]]));
  const x = r.int(2, L >= 5 ? 12 : 9), y = tryFor(() => r.int(1, L >= 5 ? 12 : 9), (v) => v !== x);
  if (k === 'given') return { prompt: `y = ${y} and x + y = ${x + y}. x = ?`, answer: x, hints: [`Put ${y} in place of y in the second equation.`, `x + ${y} = ${x + y}. Undo the + ${y}.`], explain: `${x + y} - ${y} = ${x}` };
  if (k === 'given2') { const a = r.int(2, 5); return { prompt: `x = ${x} and ${a}x + y = ${a * x + y}. y = ?`, answer: y, hints: [`Put ${x} in place of x: ${a} × ${x} + y = ${a * x + y}.`, `${a} × ${x} = ${a * x}. What must y be?`], explain: `${a * x + y} - ${a * x} = ${y}` }; }
  if (k === 'sumdiff' || k === 'negsum') {
    const X = k === 'negsum' ? r.int(1, 6) : Math.max(x, y), Y = k === 'negsum' ? -r.int(2, 9) : Math.min(x, y), wantX = k === 'negsum' ? r.bool(0.3) : L === 3;
    return { prompt: `x + y = ${X + Y} and x - y = ${X - Y}. ${wantX ? 'x' : 'y'} = ?`, answer: wantX ? X : Y,
      hints: wantX ? ['Add the two equations: the y terms cancel.', `2x = ${X + Y} + ${X - Y}.`] : ['Subtract the second equation from the first: the x terms cancel.', `2y = ${X + Y} - ${X - Y}.`],
      explain: wantX ? `2x = ${2 * X}, so x = ${X}` : `2y = ${2 * Y}, so y = ${Y}` };
  }
  if (k === 'subst') { const c = r.int(1, 6); return { prompt: `y = x + ${c} and x + y = ${2 * x + c}. x = ?`, answer: x, hints: [`Swap y for x + ${c} in the second equation.`, `x + x + ${c} = ${2 * x + c}, so 2x = ${2 * x}.`], explain: `2x + ${c} = ${2 * x + c}, so 2x = ${2 * x} and x = ${x}` }; }
  if (k === 'elim' || k === 'word') {
    const a = r.int(2, 4), s1 = a * x + y, s2 = x + y;
    if (k === 'word') {
      const [p, q] = r.pick([['cell', 'fuse'], ['coil', 'lens'], ['relay', 'cable'], ['chip', 'lamp']]), text = `${a} ${p}s + 1 ${q} cost ${s1}. 1 ${p} + 1 ${q} cost ${s2}. A ${p}?`;
      if (text.length <= 60) return { prompt: text, unit: 'credits', answer: x, hints: [`The two orders differ by ${a - 1} ${p}${a > 2 ? 's' : ''} and nothing else.`, `The price difference is ${s1} - ${s2}.`, a > 2 ? `That difference pays for ${a - 1} ${p}s. Share it out.` : null].filter(Boolean), explain: `${s1} - ${s2} = ${s1 - s2} for ${a - 1} ${p}${a > 2 ? 's' : ''}, so one costs ${x}` };
    }
    return { prompt: `${lhs(a, 1)} = ${s1} and x + y = ${s2}. x = ?`, answer: x, hints: ['Subtract the second equation from the first: the y terms cancel.', `${a - 1 === 1 ? 'x' : `${a - 1}x`} = ${s1} - ${s2}.`], explain: a === 2 ? `${s1} - ${s2} = ${x}` : `${a - 1}x = ${s1 - s2}, so x = ${x}` };
  }
  if (k === 'elim2') { const a = r.int(2, 5), c = r.int(2, 3); return { prompt: `${lhs(a + 1, c)} = ${(a + 1) * x + c * y} and ${lhs(1, c)} = ${x + c * y}. y = ?`, answer: y, hints: [`Subtract the equations: the ${c}y terms cancel and leave ${a}x = ${a * x}.`, `Find x, then put it into x + ${c}y = ${x + c * y}.`], explain: `${a}x = ${a * x}, so x = ${x}. Then ${c}y = ${c * y}, so y = ${y}` }; }
  if (k === 'scale') { const a = r.int(2, 3), b = tryFor(() => r.int(3, 5), (v) => v !== a); return { prompt: `${lhs(a, b)} = ${a * x + b * y} and x + y = ${x + y}. x = ?`, answer: x, hints: [`Multiply the second equation by ${b} so both have ${b}y.`, `${b}x + ${b}y = ${b * (x + y)}. Subtract the first equation from it.`, `${b - a === 1 ? 'x' : `${b - a}x`} = ${b * (x + y)} - ${a * x + b * y}.`], explain: `${b - a === 1 ? '' : b - a}x = ${(b - a) * x}, so x = ${x}` }; }
  const a = r.int(2, 4), c = r.int(2, 3);                 // addelim: the y terms have opposite signs
  return { prompt: `${lhs(a, -c)} = ${a * x - c * y} and ${lhs(1, c)} = ${x + c * y}. x = ?`, answer: x, hints: [`Add the equations: -${c}y and +${c}y cancel.`, `${a + 1}x = ${a * x - c * y} + ${x + c * y}.`], explain: `${a + 1}x = ${(a + 1) * x}, so x = ${x}` };
});

// ------------------------------------------------------------------------------------------------
// Scientific notation

def('pow.scientific', 'Scientific notation', 'powers', 8, { tip: 'Multiplying by a power of ten shifts the digits: left for a positive power, right for a negative one.', pace: [6, 30], pre: ['pow.squares', 'dec.place'] }, (r, L, o) => {
  const k = K(r, o, at(L, [['expand'], ['expanddec'], ['exponent'], ['coeff'], ['small'], ['smallexp'], ['mul'], [['mulexp', 1], ['div', 1]], [['renorm', 1, 2]], [['add', 1, 2], ['times', 1, 2], ['negdiv', 1, 2]]]));
  const a = r.int(2, 9), aT = tryFor(() => r.int(11, 99), (v) => v % 10 !== 0), n = r.int(2, 5), places = (e) => `${Math.abs(e)} place${Math.abs(e) === 1 ? '' : 's'}`;
  if (k === 'expand') return { prompt: `${a} × 10^${n} = ?`, answer: a * 10 ** n, hints: [`10^${n} is a 1 followed by ${n} zeros.`, `Write ${a}, then ${n} zeros.`], explain: `${a} × ${grp(10 ** n)} = ${grp(a * 10 ** n)}` };
  if (k === 'expanddec') return { prompt: `${dstr(aT, 1)} × 10^${n} = ?`, answer: aT * 10 ** (n - 1), hints: [`Multiplying by 10^${n} moves each digit ${places(n)} to the left.`, `After one place it is ${aT}. Keep going with zeros.`], explain: `${dstr(aT, 1)} × ${grp(10 ** n)} = ${grp(aT * 10 ** (n - 1))}` };
  if (k === 'exponent') { const e = r.int(3, 6); return { prompt: `${grp(aT * 10 ** (e - 1))} = ${dstr(aT, 1)} × 10^?`, answer: e, hints: [`Count how many places the digits moved to turn ${dstr(aT, 1)} into ${grp(aT * 10 ** (e - 1))}.`, 'Each place to the left is one more power of ten.'], explain: `The digits move ${places(e)}, so the power is ${e}` }; }
  if (k === 'coeff') { const e = r.int(3, 6); return { prompt: `${grp(aT * 10 ** (e - 1))} = ? × 10^${e}`, answer: dstr(aT, 1), type: 'decimal', hints: ['The first part must be at least 1 and less than 10.', `Move the digits ${places(e)} to the right.`], explain: `${grp(aT * 10 ** (e - 1))} ÷ ${grp(10 ** e)} = ${dstr(aT, 1)}` }; }
  if (k === 'small') { const two = r.bool(0.4), e = two ? r.int(1, 2) : r.int(1, 3); return { prompt: `${two ? dstr(aT, 1) : a} × 10^-${e} = ?`, answer: two ? dstr(aT, e + 1) : dstr(a, e), type: 'decimal', hints: [`A negative power divides: 10^-${e} means divide by 10, ${e === 1 ? 'once' : `${e} times`}.`, `Move each digit ${places(e)} to the right.`], explain: `${two ? dstr(aT, 1) : a} ÷ ${10 ** e} = ${two ? dstr(aT, e + 1) : dstr(a, e)}` }; }
  if (k === 'smallexp') { const e = r.int(2, 4); return { prompt: `${dstr(aT, e + 1)} = ${dstr(aT, 1)} × 10^?`, answer: -e, hints: [`The number is smaller than ${dstr(aT, 1)}, so the power is negative.`, `Count the places the digits moved to the right.`], explain: `The digits move ${places(e)} to the right, so the power is -${e}` }; }
  const [p, q] = tryFor(() => [r.int(2, 4), r.int(2, 4)], (v) => (k === 'renorm') === (v[0] * v[1] >= 10) || k === 'div' || k === 'negdiv' || k === 'add' || k === 'times'), e1 = r.int(2, k === 'mul' ? 3 : 4), e2 = r.int(1, k === 'mul' ? 2 : 3);
  if (k === 'mul') return { prompt: `(${p} × 10^${e1}) × (${q} × 10^${e2}) = ?`, answer: p * q * 10 ** (e1 + e2), hints: ['Multiply the front numbers, and add the powers of ten.', `${p} × ${q} = ${p * q}, and 10^${e1} × 10^${e2} = 10^${e1 + e2}.`], explain: `${p * q} × 10^${e1 + e2} = ${grp(p * q * 10 ** (e1 + e2))}` };
  if (k === 'mulexp' || k === 'renorm') {
    const pp = k === 'renorm' ? r.pick([4, 5, 6, 8]) : p, qq = k === 'renorm' ? r.pick(pp === 5 ? [4, 6, 8] : [5]) : q, f1 = e1 + 2, f2 = e2 + 3, prod = pp * qq, shown = k === 'renorm' ? prod / 10 : prod;
    return { prompt: `(${pp} × 10^${f1}) × (${qq} × 10^${f2}) = ${shown} × 10^?`, answer: f1 + f2 + (k === 'renorm' ? 1 : 0), hints: k === 'renorm' ? [`${pp} × ${qq} = ${prod}, which is ${shown} × 10.`, `Add the powers ${f1} and ${f2}, then one more for that extra ten.`] : ['When you multiply powers of ten, add the exponents.', `${f1} + ${f2}.`],
      explain: k === 'renorm' ? `${prod} × 10^${f1 + f2} = ${shown} × 10^${f1 + f2 + 1}` : `10^${f1} × 10^${f2} = 10^${f1 + f2}` };
  }
  if (k === 'div') { const d = r.int(2, 4), m = r.int(2, 4), hi = e1 + e2 + 1; return { prompt: `(${d * m} × 10^${hi}) ÷ (${d} × 10^${e2}) = ?`, answer: m * 10 ** (hi - e2), hints: ['Divide the front numbers, and subtract the powers of ten.', `${d * m} ÷ ${d} = ${m}, and 10^${hi} ÷ 10^${e2} = 10^${hi - e2}.`], explain: `${m} × 10^${hi - e2} = ${grp(m * 10 ** (hi - e2))}` }; }
  if (k === 'negdiv') { const d = r.int(2, 4), m = r.int(2, 4), lo = r.int(1, 3), hi = lo + r.int(2, 4); return { prompt: `(${d * m} × 10^${lo}) ÷ (${d} × 10^${hi}) = ${m} × 10^?`, answer: lo - hi, hints: ['When you divide powers of ten, subtract the exponents.', `${lo} - ${hi}: the answer is below zero.`], explain: `10^${lo} ÷ 10^${hi} = 10^${lo - hi}` }; }
  if (k === 'add') { const e = r.int(3, 5), b = r.int(2, 9); return { prompt: `${a} × 10^${e} + ${b} × 10^${e - 1} = ?`, answer: a * 10 ** e + b * 10 ** (e - 1), hints: ['Write both numbers out in full, then add.', `${a} × 10^${e} = ${grp(a * 10 ** e)}. Write the other one out the same way.`], explain: `${grp(a * 10 ** e)} + ${grp(b * 10 ** (e - 1))} = ${grp(a * 10 ** e + b * 10 ** (e - 1))}` }; }
  const d = r.int(2, 4), m = r.int(2, 4), lo = r.int(2, 4), gap = r.int(2, 3);   // times
  return { prompt: `How many times bigger is ${d * m} × 10^${lo + gap} than ${d} × 10^${lo}?`, answer: m * 10 ** gap, hints: ['Divide the bigger number by the smaller one.', `${d * m} ÷ ${d} = ${m}, and 10^${lo + gap} ÷ 10^${lo} = 10^${gap}.`], explain: `${m} × 10^${gap} = ${grp(m * 10 ** gap)}` };
});

// ------------------------------------------------------------------------------------------------
// Prisms, cylinders, cones and spheres

def('geo.cylinder', 'Prisms and cylinders', 'geometry', 8, { tip: 'Volume of a prism or cylinder is the area of its end face times its length.', pace: [8, 38], quickMax: 7, pre: ['geo.volume', 'geo.area.circle'] }, (r, L, o) => {
  const k = K(r, o, at(L, [['prism'], ['triprism'], ['cyl'], ['cyld'], ['cylh'], ['curved'], ['cone'], [['total', 1, 2], ['cylr', 1]], [['spherearea', 2], ['sphere', 1], ['cone', 1]], [['cyl314', 1], ['partfull', 1, 2], ['total', 1, 2]]]));
  const rad = r.int(2, k === 'cyl314' ? 5 : 9), h = tryFor(() => r.int(2, 12), (v) => v !== rad), vis = { type: 'shape', shape: 'cylinder', r: rad, h };
  if (k === 'prism') { const A = r.int(6, 30), len = r.int(3, 12); return { prompt: `Prism: end face ${A} m², length ${len} m. Volume?`, unit: 'm³', answer: A * len, hints: ['Volume = area of the end face × length.', `Think of ${len} slices, each ${A} m² and one metre thick.`], explain: `${A} × ${len} = ${A * len}` }; }
  if (k === 'triprism') { const b = r.int(2, 6) * 2, th = r.int(3, 9), len = r.int(3, 10); return { prompt: `Triangle prism: b ${b} m, h ${th} m, length ${len} m. Volume?`, unit: 'm³', answer: (b * th * len) / 2, hints: ['Find the area of the triangle end first: half of base × height.', `The triangle is ${(b * th) / 2} m². Multiply by the length.`], explain: `${(b * th) / 2} × ${len} = ${(b * th * len) / 2}`, visual: { type: 'shape', shape: 'prism', b, h: th, l: len } }; }
  if (k === 'cyl' || k === 'cyld') return { prompt: `Cylinder ${k === 'cyl' ? `r = ${rad}` : `d = ${2 * rad}`} m, h = ${h} m. Volume = ?π m³`, unit: 'π m³', answer: rad * rad * h, hints: [k === 'cyl' ? 'Volume = π × r² × h.' : 'Halve the diameter to get the radius, then use π × r² × h.', `${rad}² = ${rad * rad}. Multiply by the height.`], explain: `${rad * rad} × ${h} = ${rad * rad * h}, so the volume is ${rad * rad * h}π`, visual: vis };
  if (k === 'cylh') return { prompt: `Cylinder volume ${rad * rad * h}π m³, r = ${rad} m. Height?`, unit: 'm', answer: h, hints: ['Volume = π × r² × h, so h = volume ÷ (π × r²).', `r² = ${rad * rad}. Divide ${rad * rad * h} by that.`], explain: `${rad * rad * h} ÷ ${rad * rad} = ${h}`, visual: { ...vis, h: '?' } };
  if (k === 'cylr') return { prompt: `Cylinder volume ${rad * rad * h}π m³, h = ${h} m. Radius?`, unit: 'm', answer: rad, hints: ['Volume = π × r² × h. Divide by the height to find r².', `${rad * rad * h} ÷ ${h} = ${rad * rad}. Which number squared gives that?`], explain: `r² = ${rad * rad}, so r = ${rad}`, visual: { ...vis, r: '?' } };
  if (k === 'curved') return { prompt: `Cylinder r = ${rad} m, h = ${h} m. Curved surface = ?π m²`, unit: 'π m²', answer: 2 * rad * h, hints: ['Unroll the side: a rectangle as long as the circumference and as tall as the cylinder.', `The circumference is 2 × π × ${rad}. Multiply by the height.`], explain: `2 × ${rad} × ${h} = ${2 * rad * h}, so the area is ${2 * rad * h}π`, visual: vis };
  if (k === 'total') return { prompt: `Cylinder r = ${rad} m, h = ${h} m. Total surface = ?π m²`, unit: 'π m²', answer: 2 * rad * (rad + h), hints: ['Add the curved side and the two circular ends.', `Side: 2 × ${rad} × ${h} (times π). Each end: ${rad}² (times π).`, `${2 * rad * h} for the side. Now add two ends of ${rad * rad}.`], explain: `${2 * rad * h} + 2 × ${rad * rad} = ${2 * rad * (rad + h)}, so the area is ${2 * rad * (rad + h)}π`, visual: vis };
  if (k === 'cone') { const cr = r.int(2, 9), ch = tryFor(() => r.int(2, 12), (v) => (cr * cr * v) % 3 === 0 && v !== cr); return { prompt: `Cone r = ${cr} m, h = ${ch} m. Volume = ?π m³`, unit: 'π m³', answer: (cr * cr * ch) / 3, hints: ['A cone is one third of the cylinder around it: π × r² × h ÷ 3.', `${cr}² × ${ch} = ${cr * cr * ch}. Divide by three.`], explain: `${cr * cr * ch} ÷ 3 = ${(cr * cr * ch) / 3}, so the volume is ${(cr * cr * ch) / 3}π`, visual: { type: 'shape', shape: 'cone', r: cr, h: ch } }; }
  if (k === 'sphere') { const sr = r.pick([3, 6, 9]); return { prompt: `Sphere r = ${sr} m. Volume = ?π m³`, unit: 'π m³', answer: (4 * sr ** 3) / 3, hints: ['Volume of a sphere = 4/3 × π × r³.', `${sr}³ = ${sr ** 3}. Multiply by four, then divide by three.`], explain: `4 × ${sr ** 3} ÷ 3 = ${(4 * sr ** 3) / 3}, so the volume is ${(4 * sr ** 3) / 3}π`, visual: { type: 'shape', shape: 'sphere', r: sr } }; }
  if (k === 'spherearea') { const sr = r.int(2, 12); return { prompt: `Sphere r = ${sr} m. Surface area = ?π m²`, unit: 'π m²', answer: 4 * sr * sr, hints: ['Surface area of a sphere = 4 × π × r².', `${sr}² = ${sr * sr}. Multiply by four.`], explain: `4 × ${sr * sr} = ${4 * sr * sr}, so the area is ${4 * sr * sr}π`, visual: { type: 'shape', shape: 'sphere', r: sr } }; }
  if (k === 'cyl314') { const hh = r.pick([5, 10, 20, 2, 4]); return { prompt: `Cylinder r = ${rad} m, h = ${hh} m, π = 3.14. Volume?`, unit: 'm³', answer: dstr(314 * rad * rad * hh, 2), type: 'decimal', hints: ['Volume = π × r² × h.', `r² × h = ${rad * rad} × ${hh} = ${rad * rad * hh}. Multiply that by 3.14.`], explain: `3.14 × ${rad * rad * hh} = ${dstr(314 * rad * rad * hh, 2)}`, visual: { ...vis, h: hh } }; }
  const [fn, fd] = r.pick([[1, 2], [1, 4], [3, 4], [1, 3], [2, 3]]), hh = fd * r.int(1, 3), g = gcd(fn, fd);   // partfull
  return { prompt: `Tank: cylinder r = ${rad} m, h = ${hh} m, ${fn / g}/${fd / g} full. Water = ?π m³`, unit: 'π m³', answer: (rad * rad * hh * fn) / fd, hints: [`Full volume first: ${rad}² × ${hh} (times π).`, `The full tank holds ${rad * rad * hh}π. Now take ${fn}/${fd} of it.`], explain: `${fn}/${fd} of ${rad * rad * hh} = ${(rad * rad * hh * fn) / fd}, so ${(rad * rad * hh * fn) / fd}π`, visual: { ...vis, h: hh } };
});
