// Terminal: CABLE SURVEY. A scaled plan of a room or yard. Work out how much cable runs around it, how much
// floor it covers, and one more reading: what is left on the reel, the cost, or (from level 7) the length of
// a diagonal run by Pythagoras. The plan shows the cable falling short or hanging slack when a length is off.
// Spec params: { place?: 'the junction vault' }. Skills: perimeter, area, Pythagoras.
import { h, s, svg, field } from '../parts.js';
import { fmt, checkNum, resultDigit } from '../mathlite.js';

const PLACES = ['the junction vault', 'the relay room', 'the pump gallery', 'the cable yard', 'the meter room'];
const TRIPLES = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [9, 12, 15], [8, 15, 17], [12, 16, 20], [7, 24, 25], [20, 21, 29], [9, 40, 41]];
let clipN = 0;

function rectModel(r, L, place) {
  const W = L <= 1 ? r.int(3, 6) : L === 2 ? r.int(4, 9) : r.int(6, 14), H = L <= 1 ? r.int(2, 4) : L === 2 ? r.int(3, 6) : r.int(4, 9);
  const w = Math.max(W, H + 1), hh = Math.min(W, H);
  const P = 2 * (w + hh), A = w * hh;
  const asks = [
    { key: 'perim', label: 'Measure the run', unit: 'm', answer: P, skill: 'geo.perimeter', path: 'outline',
      prompt: `The cable has to run all the way around the wall of ${place}. How many metres is that?`,
      hints: ['Perimeter is the distance all the way round. Add every wall.', `There are two walls of ${w} m and two walls of ${hh} m.`, `${w} + ${hh} + ${w} + ${hh} = ?`],
      explain: [`${w} + ${hh} + ${w} + ${hh} = ${P} m`, `Or 2 × (${w} + ${hh}) = 2 × ${w + hh} = ${P} m`],
      wrong: (v) => (v === A ? `${fmt(v)} is the floor area. The cable only follows the walls.` : v === w + hh ? `${fmt(v)} m covers only two walls. Go all the way round.` : null) },
    { key: 'area', label: 'Measure the floor', unit: 'm²', answer: A, skill: 'geo.area.rect', path: 'fill',
      prompt: `Anti-static tiles cover the whole floor, one tile per square metre. How many square metres?`,
      hints: [L <= 2 ? 'Count the squares on the plan: each one is 1 square metre.' : 'Area of a rectangle = length × width.', `There are ${hh} rows with ${w} squares in each row.`, `${w} × ${hh} = ?`],
      explain: [`${hh} rows of ${w} squares`, `${w} × ${hh} = ${A} m²`],
      wrong: (v) => (v === P ? `${fmt(v)} is the distance around the walls. Area counts the squares inside.` : v === w + hh ? 'Multiply the two sides for area. Adding them gives a length.' : null) },
  ];
  if (L >= 2) {
    const reel = Math.ceil((P + r.int(4, 18)) / 5) * 5;
    asks.push({ key: 'reel', label: 'Check the reel', unit: 'm', answer: reel - P, skill: 'sub.2digit', path: null,
      prompt: `The cable reel holds ${reel} m. After the ${P} m run, how many metres stay on the reel?`,
      hints: ['Take the length you use away from the length on the reel.', `${reel} − ${P} = ?`], explain: [`${reel} − ${P} = ${reel - P} m`],
      wrong: (v) => (v === reel + P ? 'You used cable, so the reel gets shorter. Subtract.' : null) });
  }
  return { shape: 'rect', pts: [[0, 0], [w, 0], [w, hh], [0, hh]], dims: [[0, `${w} m`], [3, `${hh} m`]], W: w, H: hh, asks, grid: true, area: A };
}

function ellModel(r, L, place) {
  const half = L >= 6, q = (lo, hi) => (half ? r.int(lo * 2, hi * 2) / 2 : r.int(lo, hi));
  const W = r.int(8, 14), H = r.int(6, 9);
  let a = q(3, W - 3), b = q(2, H - 2);
  if (half && Number.isInteger(a) && Number.isInteger(b)) a += 0.5;
  const P = 2 * (W + H), cut = (W - a) * b, A = W * H - cut;
  const known = L === 4;
  const dims = [[0, `${fmt(a)} m`], [1, `${fmt(b)} m`], [2, known ? `${fmt(W - a)} m` : '?'], [3, known ? `${fmt(H - b)} m` : '?'], [4, `${W} m`], [5, `${H} m`]];
  const asks = [
    { key: 'perim', label: 'Measure the run', unit: 'm', answer: P, skill: 'geo.perimeter', path: 'outline',
      prompt: `The cable has to run all the way around the wall of ${place}. ${known ? '' : 'Two walls are not marked: work them out first. '}How many metres is the full run?`,
      hints: known ? ['Add all six walls, one at a time.', `${fmt(a)} + ${fmt(b)} + ${fmt(W - a)} + ${fmt(H - b)} + ${W} + ${H} = ?`]
        : [`The two short top walls together are as long as the bottom wall: ${fmt(a)} + ? = ${W}.`, `The two right-hand walls together match the left wall: ${fmt(b)} + ? = ${H}.`, `Missing walls: ${fmt(W - a)} m and ${fmt(H - b)} m. Now add all six.`],
      explain: [`Missing walls: ${W} − ${fmt(a)} = ${fmt(W - a)} m and ${H} − ${fmt(b)} = ${fmt(H - b)} m`, `${fmt(a)} + ${fmt(b)} + ${fmt(W - a)} + ${fmt(H - b)} + ${W} + ${H} = ${P} m`],
      wrong: (v) => (Math.abs(v - (a + b + W + H)) < 1e-9 ? 'You added only the four marked walls. There are six walls.' : Math.abs(v - A) < 1e-9 ? 'That is the floor area. The cable only follows the walls.' : null) },
    { key: 'area', label: 'Measure the floor', unit: 'm²', answer: A, skill: 'geo.area.rect', path: 'fill',
      prompt: 'Tiles cover the whole floor. How many square metres? Splitting the L into two rectangles helps.',
      hints: ['Cut the L into two rectangles, find each area, then add them.', `One way: a ${fmt(a)} by ${H} block on the left, and a ${fmt(W - a)} by ${fmt(H - b)} block on the right.`, `${fmt(a)} × ${H} = ${fmt(a * H)} and ${fmt(W - a)} × ${fmt(H - b)} = ${fmt((W - a) * (H - b))}.`],
      explain: [`Left block: ${fmt(a)} × ${H} = ${fmt(a * H)} m²`, `Right block: ${fmt(W - a)} × ${fmt(H - b)} = ${fmt((W - a) * (H - b))} m²`, `${fmt(a * H)} + ${fmt((W - a) * (H - b))} = ${fmt(A)} m²`],
      wrong: (v) => (v === W * H ? `${W} × ${H} is the whole rectangle. Take away the missing corner.` : v === P ? 'That is the distance around the walls. Area counts the squares inside.' : null) },
  ];
  const cost = r.pick(L >= 6 ? [2.5, 3.5, 4.5] : [3, 4, 6]);
  asks.push({ key: 'cost', label: 'Price the cable', unit: 'cr', answer: P * cost, skill: half ? 'dec.multiply' : 'mul.multidigit', path: null,
    prompt: `Armoured cable costs ${fmt(cost)} credits a metre. What does the ${P} m run cost?`,
    hints: ['Cost = metres × credits per metre.', `${P} × ${fmt(cost)} = ?`, half ? `${P} × ${Math.floor(cost)} = ${P * Math.floor(cost)}, plus half of ${P}.` : `Split ${P} into tens and ones.`],
    explain: half ? [`${P} × ${Math.floor(cost)} = ${P * Math.floor(cost)}`, `${P} × 0.5 = ${fmt(P / 2)}`, `${P * Math.floor(cost)} + ${fmt(P / 2)} = ${fmt(P * cost)} credits`] : [`${P} × ${cost} = ${P * cost} credits`], wrong: () => null });
  return { shape: 'ell', pts: [[0, 0], [a, 0], [a, b], [W, b], [W, H], [0, H]], dims, W, H, asks, grid: !half, area: A };
}

function triModel(r, L, place) {
  const [a0, b0, c] = r.pick(L === 7 ? TRIPLES.slice(0, 4) : L === 8 ? TRIPLES.slice(2, 7) : TRIPLES.slice(3));
  const flip = r.bool(), a = flip ? b0 : a0, b = flip ? a0 : b0;          // a along the floor, b up the wall
  const findLeg = L >= 9;
  const P = a + b + c, A = (a * b) / 2;
  const dims = findLeg ? [[2, '?'], [1, `${a} m`], [0, `${c} m`]] : [[2, `${b} m`], [1, `${a} m`], [0, '?']];   // edges: 0 slanted run, 1 floor, 2 wall
  const asks = [
    findLeg
      ? { key: 'side', label: 'Find the wall', unit: 'm', answer: b, skill: 'geo.pythagoras', path: 'edge2',
        prompt: `The straight run across ${place} is ${c} m, and the floor wall is ${a} m. The corner is a right angle. How long is the unmarked wall?`,
        hints: ['In a right-angled triangle, a² + b² = c², where c is the longest side.', `So the missing side squared is ${c}² − ${a}² = ${c * c} − ${a * a}.`, `${c * c - a * a} is which number squared?`],
        explain: [`${c}² − ${a}² = ${c * c} − ${a * a} = ${b * b}`, `√${b * b} = ${b} m`],
        wrong: (v) => (v === c - a ? 'Subtract the squares, not the sides.' : v === b * b ? `${fmt(v)} is the side squared. Take the square root.` : null) }
      : { key: 'side', label: 'Find the diagonal', unit: 'm', answer: c, skill: 'geo.pythagoras', path: 'edge0',
        prompt: `The shortcut conduit runs straight across ${place}, corner to corner. The walls are ${a} m and ${b} m and meet at a right angle. How long is the straight run?`,
        hints: ['In a right-angled triangle, a² + b² = c², where c is the long slanted side.', `${a}² + ${b}² = ${a * a} + ${b * b} = ${a * a + b * b}.`, `${a * a + b * b} is which number squared?`],
        explain: [`${a}² + ${b}² = ${a * a} + ${b * b} = ${c * c}`, `√${c * c} = ${c} m`],
        wrong: (v) => (v === a + b ? `${fmt(v)} m is the long way, along both walls. The straight run is shorter.` : v === c * c ? `${fmt(v)} is the run squared. Take the square root.` : null) },
    { key: 'perim', label: 'Measure the loop', unit: 'm', answer: P, skill: 'geo.perimeter', path: 'outline',
      prompt: 'A sensor loop runs around all three sides. How many metres is the loop?',
      hints: ['Add the three sides.', `${a} + ${b} + ${c} = ?`], explain: [`${a} + ${b} + ${c} = ${P} m`], wrong: () => null },
    { key: 'area', label: 'Measure the floor', unit: 'm²', answer: A, skill: 'geo.area.triangle', path: 'fill',
      prompt: 'How many square metres of floor does the triangle cover?',
      hints: ['A right-angled triangle is half of a rectangle.', `The rectangle would be ${a} × ${b} = ${a * b}.`, `Half of ${a * b} = ?`], explain: [`${a} × ${b} = ${a * b}`, `${a * b} ÷ 2 = ${fmt(A)} m²`],
      wrong: (v) => (v === a * b ? `${a} × ${b} is the whole rectangle. The triangle is half of it.` : null) },
  ];
  return { shape: 'tri', pts: [[0, 0], [a, b], [0, b]], dims, W: a, H: b, asks, grid: false, area: A, right: [0, b] };
}

function trapModel(r, place) {
  const [dx, hgt, c] = r.pick([[6, 8, 10], [5, 12, 13], [9, 12, 15], [8, 6, 10], [8, 15, 17]]);
  const top = r.int(4, 9), W = top + dx, P = top + c + W + hgt, A = ((top + W) / 2) * hgt;
  const asks = [
    { key: 'side', label: 'Find the slant wall', unit: 'm', answer: c, skill: 'geo.pythagoras', path: 'edge1',
      prompt: `One wall of ${place} is slanted. Drop a line straight down from its top corner to make a right-angled triangle. How long is the slanted wall?`,
      hints: [`The triangle's base is the difference between the long and short sides: ${W} − ${top} = ${dx} m.`, `Its height is ${hgt} m. Now use a² + b² = c².`, `${dx}² + ${hgt}² = ${dx * dx + hgt * hgt}. Take the square root.`],
      explain: [`Base of the triangle: ${W} − ${top} = ${dx} m`, `${dx}² + ${hgt}² = ${dx * dx} + ${hgt * hgt} = ${c * c}`, `√${c * c} = ${c} m`], wrong: (v) => (v === hgt ? 'The slanted wall is longer than the straight height.' : null) },
    { key: 'perim', label: 'Measure the run', unit: 'm', answer: P, skill: 'geo.perimeter', path: 'outline',
      prompt: 'The cable runs around all four walls. How many metres?', hints: ['Add the four walls, including the slanted one you just found.', `${top} + ${c} + ${W} + ${hgt} = ?`], explain: [`${top} + ${c} + ${W} + ${hgt} = ${P} m`], wrong: () => null },
    { key: 'area', label: 'Measure the floor', unit: 'm²', answer: A, skill: 'geo.area.triangle', path: 'fill',
      prompt: 'How many square metres of floor? Split the shape into a rectangle and a triangle.',
      hints: [`Rectangle: ${top} × ${hgt}. Triangle: half of ${dx} × ${hgt}.`, `${top} × ${hgt} = ${top * hgt} and ${dx} × ${hgt} ÷ 2 = ${(dx * hgt) / 2}.`],
      explain: [`Rectangle: ${top} × ${hgt} = ${top * hgt} m²`, `Triangle: ${dx} × ${hgt} ÷ 2 = ${(dx * hgt) / 2} m²`, `${top * hgt} + ${(dx * hgt) / 2} = ${fmt(A)} m²`],
      wrong: (v) => (v === W * hgt ? `${W} × ${hgt} is the full rectangle. The slanted corner is missing.` : null) },
  ];
  return { shape: 'trap', pts: [[0, 0], [top, 0], [W, hgt], [0, hgt]], dims: [[0, `${top} m`], [1, '?'], [2, `${W} m`], [3, `${hgt} m`]], W, H: hgt, asks, grid: false, area: A, right: [0, hgt] };
}

export default {
  type: 'cable-measure',
  title: 'Cable Run Survey',
  system: 'CABLE SURVEY',
  skills: ['geo.perimeter', 'geo.area.rect', 'geo.pythagoras', /^geo/],

  generate({ rng: r, level: L, spec }) {
    const place = spec.place || r.pick(PLACES);
    const mdl = L <= 3 ? rectModel(r, L, place) : L <= 6 ? ellModel(r, L, place) : L <= 9 ? triModel(r, L, place) : trapModel(r, place);
    return {
      briefing: `LINK has pulled the floor plan for ${place}. Before any cable goes in, the survey needs real numbers. The plan is drawn to scale.`,
      steps: mdl.asks.map((a) => ({ label: a.label, go: 'LOG READING', answer: fmt(a.answer), answerType: Number.isInteger(a.answer) ? 'int' : 'decimal', unit: a.unit, skill: a.skill, prompt: a.prompt, hints: a.hints, explain: a.explain })),
      ...mdl, place,
      online: mdl.asks.map((a) => `${a.label.toUpperCase()}  ${fmt(a.answer)} ${a.unit.toUpperCase()}`).concat(['SURVEY FILED']), done: 'Survey filed. The cable crew has what it needs.',
      result: resultDigit(mdl.area),
    };
  },

  mount(host, m, api) {
    let step = 0;
    const VW = 560, VH = 330, pad = 58;
    const u = Math.min((VW - 2 * pad) / m.W, (VH - 2 * pad) / m.H);
    const ox = (VW - m.W * u) / 2, oy = (VH - m.H * u) / 2;
    const P = m.pts.map(([x, y]) => [ox + x * u, oy + y * u]);
    const d = 'M' + P.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z';
    const cid = 'zp-cm-clip' + ++clipN;
    const gridLines = [];
    if (m.grid) { for (let x = 0; x <= m.W; x++) gridLines.push(`M${(ox + x * u).toFixed(1)} ${oy} V${oy + m.H * u}`); for (let y = 0; y <= m.H; y++) gridLines.push(`M${ox} ${(oy + y * u).toFixed(1)} H${ox + m.W * u}`); }
    const edge = (i) => [P[i], P[(i + 1) % P.length]];
    const labels = m.dims.map(([i, text]) => {
      const [a, b] = edge(i), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
      const nx = dy / n, ny = -dx / n, off = Math.abs(nx) > 0.5 ? 30 : 16;
      return s('text', { class: 'mid ' + (text === '?' ? 'am zp-cm-q' : 'tx'), x: mx + nx * off, y: my + ny * off + 5, data: { edge: i } }, text);
    });
    const floor = s('path', { class: 'zp-cm-floor', d });
    const tiles = s('path', { class: 'zp-cm-tiles', d });
    const cable = s('path', { class: 'zp-cm-cable', d, pathLength: 100 });
    const cableNote = s('text', { class: 'mid zp-cm-note', x: VW / 2, y: VH - 8 }, '');
    const corner = m.right ? (() => { const c = [ox + m.right[0] * u, oy + m.right[1] * u]; return s('path', { class: 'ln thin', d: `M${c[0] + 12} ${c[1]} V${c[1] - 12} H${c[0]}` }); })() : null;
    const plan = svg(VW, VH, { 'aria-label': `Scaled plan of ${m.place}` },
      s('defs', null, s('clipPath', { id: cid }, s('path', { d }))),
      floor, gridLines.length ? s('path', { class: 'zp-cm-grid', d: gridLines.join(' '), 'clip-path': `url(#${cid})` }) : null, tiles,
      s('path', { class: 'zp-cm-wall', d }), corner, cable, labels, cableNote,
      m.grid ? s('g', { class: 'zp-cm-scale' }, s('path', { class: 'ln tx', d: `M${ox} ${VH - 20} h${u} m0 -4 v8 m${-u} -8 v8` }), s('text', { class: 'dim', x: ox + u + 8, y: VH - 15 }, '1 m')) : null);
    const fields = m.asks.map((a) => field({ id: a.key, label: a.label.toUpperCase(), unit: a.unit, kind: 'dec', max: 6, width: 5.4, big: false }));
    host.append(h('div', { class: 'zp-cm' }, h('div', { class: 'zp-cm-plan zp-card' }, h('div', { class: 'zp-cap' }, `Plan: ${m.place} (to scale)`), plan),
      h('div', { class: 'zp-cm-read' }, h('div', { class: 'zp-cap' }, 'Survey log'), fields.map((f) => f.el))));

    /** Lay cable along a path: `frac` of the true length (above 1 means slack). */
    function lay(a, v) {
      const pathD = a.path === 'outline' ? d : a.path && a.path.startsWith('edge') ? (() => { const [p, q] = edge(Number(a.path.slice(4))); return `M${p[0].toFixed(1)} ${p[1].toFixed(1)} L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; })() : null;
      if (!pathD) { cable.dataset.state = ''; cableNote.textContent = ''; return; }
      const frac = Math.max(0, Math.min(1, v / a.answer));
      cable.setAttribute('d', pathD); cable.style.strokeDasharray = `${(frac * 100).toFixed(2)} 100`;
      const diff = v - a.answer;
      cable.dataset.state = Math.abs(diff) < 1e-9 ? 'ok' : diff < 0 ? 'short' : 'slack';
      cableNote.textContent = Math.abs(diff) < 1e-9 ? '' : diff < 0 ? `CABLE STOPS ${fmt(-diff)} m SHORT` : `${fmt(diff)} m OF CABLE LEFT OVER`;
      cableNote.setAttribute('class', 'mid zp-cm-note ' + (diff < 0 ? 'rd' : 'am'));
    }

    return {
      enter(i) {
        step = i; fields.forEach((f, k) => f.enable(k === i));
        cable.dataset.state = ''; cableNote.textContent = '';
        labels.forEach((t) => { const e = Number(t.dataset.edge), a = m.asks[i]; t.classList.toggle('zp-cm-ask', a.path === 'edge' + e); });
      },
      primary: () => fields[step],
      check(i) {
        const a = m.asks[i], f = fields[i];
        if (f.empty) return { ok: false, empty: true, msg: 'Type a reading first.' };
        const v = f.num(), ok = checkNum(f.value, a.answer).ok;
        if (a.path === 'fill') tiles.dataset.on = ok ? '1' : ''; else lay(a, v);
        if (ok) {
          f.lock();
          if (a.path && a.path.startsWith('edge')) labels.forEach((t) => { if (Number(t.dataset.edge) === Number(a.path.slice(4))) { t.textContent = `${fmt(a.answer)} m`; t.setAttribute('class', 'mid gr'); } });
          return { ok, msg: `${fmt(a.answer)} ${a.unit} logged.` };
        }
        f.bad();
        return { ok, msg: a.wrong?.(v) || (a.path === 'fill' ? `Not ${f.value} ${a.unit}. Check the working.` : a.path ? `${f.value} m of cable does not fit the run. Check the plan.` : `Not ${f.value}. Check the working.`) };
      },
      solve(i) { return [{ type: fields[i].el, text: fmt(m.asks[i].answer) }]; },
    };
  },
};
