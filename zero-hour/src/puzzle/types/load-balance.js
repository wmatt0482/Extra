// Terminal: FEEDER CONTROL. Drag loads onto feeders: first keep every feeder under its breaker limit, then
// (when a late load comes online) rebalance so every feeder carries the same, then log the headroom.
// The meters are analog while you work; the exact amps only show when you energize, so adding matters.
// Spec params: none required. Skill: addition (multi-digit and decimals at higher levels), percent at 7+.
import { h, s, svg, field, draggable, list } from '../parts.js';
import { fmt, checkNum, splitSum, resultDigit } from '../mathlite.js';

const NAMES = ['Clinic', 'Bakery', 'Street lamps', 'Water pump', 'Laundromat', 'Cold store', 'Radio mast', 'Tram stop', 'Market', 'Workshop', 'Flats 1 to 8', 'Flats 9 to 16', 'School', 'Fire house', 'Library', 'Corner shop'];
const LATE = ['Shelter', 'Field kitchen', 'Aid station'];
//            C    P choices                     parts per feeder      late  grid
const LEVELS = [
  [10, [8, 9, 10], [2, 2], 1, 1],
  [12, [10, 11, 12], [2, 2], 1, 1],
  [20, [16, 17, 18, 19], [2, 3], 1, 1],
  [40, [32, 34, 35, 36, 38], [3, 3], 1, 1],
  [50, [40, 42, 44, 45, 46, 48], [2, 2, 3], 1, 1],
  [60, [48, 51, 54, 55, 57], [2, 3, 3], 2, 1],
  [80, [60, 64, 68, 72, 76], [2, 3, 3], 2, 0.5],
  [120, [90, 96, 102, 108, 114], [2, 3, 3], 2, 0.5],
  [160, [120, 128, 136, 144, 152], [3, 3, 3], 2, 0.5],
  [240, [180, 192, 204, 216, 228], [3, 3, 3], 2, 0.5],
];
const LETTERS = ['A', 'B', 'C'];
const sum = (xs) => xs.reduce((p, c) => p + c, 0);
const amps = (v) => `${fmt(v)} A`;

export default {
  type: 'load-balance',
  title: 'Feeder Load Balance',
  system: 'FEEDER CONTROL',
  skills: ['add.3digit', 'add.2digit', 'add.facts', /^add/],

  generate({ rng: r, level }) {
    const [C, Ps, ks, nLate, g] = LEVELS[level - 1];
    const P = r.pick(Ps), F = ks.length;
    const names = r.shuffle(NAMES), lateNames = r.shuffle(LATE);
    let groups;
    for (let t = 0; t < 30; t++) {                               // every load distinct, so a chip is known by its amps
      groups = ks.map((k) => splitSum(r, P, k, Math.max(g, Math.round(P * 0.12)), g));
      if (new Set(groups.flat()).size === groups.flat().length) break;
    }
    const loads = []; let ni = 0;
    groups.forEach((grp, f) => grp.forEach((a) => loads.push({ id: loads.length, name: names[ni++ % names.length], amps: a, home: f, late: false })));
    // the late loads are the smallest on different feeders, so step 1 always has room
    const byFeeder = r.shuffle(groups.map((_, f) => f)).slice(0, nLate);
    byFeeder.forEach((f, i) => { const mine = loads.filter((l) => l.home === f).sort((a, b) => a.amps - b.amps)[0]; mine.late = true; mine.name = lateNames[i]; });
    const order = r.shuffle(loads.map((l) => l.id));
    const early = loads.filter((l) => !l.late), late = loads.filter((l) => l.late);
    const T = P * F, grpText = (f, inc) => loads.filter((l) => l.home === f && (inc || !l.late)).map((l) => fmt(l.amps)).join(' + ');
    const pct = Math.round((P / C) * 100);
    const steps = [{
      label: 'Connect the loads', go: 'ENERGIZE', answer: early.map((l) => `${l.name}:${LETTERS[l.home]}`).join(' '), answerText: early.map((l) => `${l.name} on ${LETTERS[l.home]}`).join(', '), answerType: 'text',
      prompt: `Connect every load to a feeder. No feeder may carry more than its ${C} A limit.`,
      hints: [`Add up the loads on each feeder as you place them. Each total must stay at or under ${C} A.`,
        `Place the biggest loads first, on different feeders. Then fit the small ones around them.`,
        `Keep a running total for each feeder. If one goes over ${C} A, swap its smallest load with a smaller one from another feeder.`],
      explain: groups.map((_, f) => `Feeder ${LETTERS[f]}: ${grpText(f, false)} = ${amps(sum(early.filter((l) => l.home === f).map((l) => l.amps)))} (limit ${C} A)`),
    }, {
      label: 'Balance the feeders', go: 'ENERGIZE', answer: String(P), answerType: 'text',
      prompt: `${list(late.map((l) => `${l.name} (${amps(l.amps)})`))} just came online. Reconnect so that every feeder carries the same load.`,
      hints: [`Balanced means every feeder ends with the same total.`,
        `All the loads together draw ${amps(T)}. Share that equally between the ${F} feeders: ${fmt(T)} ÷ ${F}.`,
        `Each feeder must carry ${amps(P)}. Start with the biggest load and find partners that top it up exactly.`],
      explain: [`Total: ${amps(T)}. Each feeder: ${fmt(T)} ÷ ${F} = ${amps(P)}.`, ...groups.map((_, f) => `Feeder ${LETTERS[f]}: ${grpText(f, true)} = ${amps(P)}`)],
    }];
    if (level >= 7) steps.push({
      label: 'Log the load', answer: String(pct), answerType: 'int', unit: '%',
      prompt: `Each feeder now carries ${amps(P)} on a ${C} A breaker. What percent of its limit is that?`,
      hints: [`Percent of limit = load ÷ limit × 100.`, `${fmt(P)} ÷ ${C} = ${fmt(P / C)}. Now write that as a percent.`],
      explain: [`${fmt(P)} ÷ ${C} = ${fmt(P / C)}`, `${fmt(P / C)} × 100 = ${pct}%`],
    });
    else if (level >= 4) steps.push({
      label: 'Log the headroom', answer: fmt(C - P), answerType: 'int', unit: 'A',
      prompt: `Each feeder now carries ${amps(P)}. How many amps of headroom are left under the ${C} A limit?`,
      hints: [`Headroom is what is left between the load and the limit.`, `${C} − ${fmt(P)} = ?`],
      explain: [`Limit ${C} A, load ${amps(P)}.`, `${C} − ${fmt(P)} = ${amps(C - P)}`],
    });
    else if (level >= 2) steps.push({
      label: 'Log the total', answer: fmt(T), answerType: 'int', unit: 'A',
      prompt: `Each of the ${F} feeders carries ${amps(P)}. What is the total load on the transformer?`,
      hints: [`Add the feeders together.`, `${Array(F).fill(fmt(P)).join(' + ')} = ?`],
      explain: [`${Array(F).fill(fmt(P)).join(' + ')} = ${amps(T)}`],
    });
    return {
      briefing: `Lights are out because the breakers tripped on overload. Hang each load on a feeder without tripping it again. Take your time: nothing is live until you energize.`,
      steps, C, P, F, T, loads, order, unitLast: steps[2]?.unit || 'A',
      online: [...groups.map((_, f) => `FEEDER ${LETTERS[f]}  ${amps(P)} OF ${C} A`), 'TRANSFORMER T1 BALANCED'],
      done: 'Feeders balanced. Power is flowing.',
      result: resultDigit(P),
    };
  },

  mount(host, m, api) {
    const where = new Map(m.loads.map((l) => [l.id, -1]));       // load id -> feeder index, -1 = tray
    let step = 0, selected = null, shown = false;
    const active = (l) => step >= 1 || !l.late;
    const chips = new Map();
    const feederEls = [], bars = [], reads = [], slots = [], breakers = [];
    const tray = h('div', { class: 'zp-lb-traylist', data: { drop: 'tray' } });
    const log = field({ id: 'log', label: 'SERVICE LOG', unit: m.unitLast, kind: 'dec', max: 6, big: true, width: 5 });
    const logCard = h('div', { class: 'zp-lb-log', hidden: true }, log.el);

    const diagram = h('div', { class: 'zp-lb-busrow', style: { '--f': m.F }, 'aria-hidden': 'true' },
      h('div', { class: 'zp-lb-t1' }, svg(64, 40, null, s('circle', { class: 'ln', cx: 18, cy: 14, r: 11 }), s('circle', { class: 'ln', cx: 33, cy: 14, r: 11 }), s('text', { class: 'dim', x: 5, y: 39 }, 'T1'))),
      Array.from({ length: m.F }, () => {
        const br = svg(40, 40, { class: 'zp-svg zp-breaker', data: { state: 'open' } }, s('path', { class: 'ln', d: 'M20 3 V13 M20 29 V40' }), s('rect', { class: 'box', x: 11, y: 13, width: 18, height: 16, rx: 2 }), s('circle', { class: 'node', cx: 20, cy: 4, r: 3.5 }));
        breakers.push(br); return h('div', { class: 'zp-lb-drop' }, br);
      }));

    const feeders = h('div', { class: 'zp-lb-feeders', style: { '--f': m.F } }, Array.from({ length: m.F }, (_, f) => {
      const bar = h('i'); const read = h('b', { class: 'zp-lb-read' }, '');
      const slot = h('div', { class: 'zp-lb-slot' });
      bars.push(bar); reads.push(read); slots.push(slot);
      const el = h('div', { class: 'zp-lb-feeder', data: { drop: String(f), state: 'idle' }, onclick: () => { if (selected != null) move(selected, f); } },
        h('div', { class: 'zp-lb-fhead' }, h('span', { class: 'zp-lb-name' }, `FEEDER ${LETTERS[f]}`), h('span', { class: 'zp-lb-limit' }, `LIMIT ${m.C} A`)),
        h('div', { class: 'zp-lb-meter', title: 'Analog load meter' }, bar, h('em', { 'aria-hidden': 'true' }), read),
        slot);
      feederEls.push(el); return el;
    }));
    const trayBox = h('div', { class: 'zp-lb-tray', onclick: (e) => { if (selected != null && !e.target.closest('.zp-chip')) move(selected, -1); } },
      h('div', { class: 'zp-lb-trayhead' }, h('span', null, 'UNCONNECTED LOADS'), h('span', { class: 'dim' }, `Drag onto a feeder, or select a load and press ${LETTERS.slice(0, m.F).join(', ')} (0 unplugs)`)), tray);
    host.append(h('div', { class: 'zp-lb' }, diagram, feeders, h('div', { class: 'zp-lb-bottom' }, trayBox, logCard)));

    function select(id) {
      selected = id;
      for (const [k, c] of chips) c.classList.toggle('sel', k === id);
    }
    function totals() { const t = new Array(m.F).fill(0); for (const l of m.loads) { const w = where.get(l.id); if (w >= 0 && active(l)) t[w] += l.amps; } return t; }
    function refresh(reveal) {
      for (const id of m.order) {
        const l = m.loads[id], c = chips.get(id), w = where.get(id);
        c.hidden = !active(l);
        const parent = w < 0 ? tray : slots[w];
        if (c.parentNode !== parent) parent.append(c);
      }
      const t = totals();
      shown = !!reveal;
      t.forEach((v, f) => {
        bars[f].style.width = Math.min(100, (v / m.C) * 89.3) + '%';
        const over = v > m.C + 1e-9;
        feederEls[f].dataset.state = !reveal ? 'idle' : over ? 'trip' : 'ok';
        breakers[f].dataset.state = !reveal ? 'open' : over ? 'trip' : 'closed';
        reads[f].textContent = reveal ? amps(v) : '';
      });
    }
    function move(id, to) {
      if (step >= 2) return;
      where.set(id, to); select(null); refresh(false); api.status('idle', ''); api.sfx('drop');
      chips.get(id).focus({ preventScroll: true });
    }
    for (const l of m.loads) {
      const c = h('button', { class: 'zp-chip' + (l.late ? ' late' : ''), type: 'button', data: { load: l.id }, 'aria-label': `${l.name}, ${amps(l.amps)}` },
        h('span', null, l.name), h('b', null, amps(l.amps)));
      c.__zp = { key(e) {
        if (step >= 2) return false;
        const k = e.key.toUpperCase(), f = LETTERS.indexOf(k);
        if (f >= 0 && f < m.F) { move(l.id, f); return true; }
        if (/^[1-3]$/.test(k) && +k <= m.F) { move(l.id, +k - 1); return true; }
        if (k === '0' || k === 'U' || k === 'BACKSPACE' || k === 'DELETE') { move(l.id, -1); return true; }
        if (k === 'ARROWRIGHT' || k === 'ARROWLEFT') { const w = where.get(l.id) + (k === 'ARROWRIGHT' ? 1 : -1); move(l.id, w >= m.F ? -1 : w < -1 ? m.F - 1 : w); return true; }
        return false;
      } };
      draggable(c, { enabled: () => step < 2, onTap: () => select(selected === l.id ? null : l.id),
        onDrop: (t) => { if (t) move(l.id, t.dataset.drop === 'tray' ? -1 : +t.dataset.drop); } });
      chips.set(l.id, c);
    }
    refresh(false);

    return {
      enter(i) {
        step = i;
        if (i === 1) for (const l of m.loads) if (l.late) chips.get(l.id).classList.add('new');
        if (i >= 2) { logCard.hidden = false; for (const c of chips.values()) { c.disabled = true; c.classList.remove('sel'); } refresh(true); }
        else refresh(false);
      },
      primary: () => (step >= 2 ? log : null),
      check(i) {
        if (i >= 2) {
          if (log.empty) return { ok: false, empty: true, msg: 'Type the value into the service log.' };
          const ok = checkNum(log.value, m.steps[2].answer).ok;
          if (ok) log.lock(); else log.bad();
          return { ok, msg: ok ? 'Logged.' : `Not ${log.value} ${m.unitLast}. Work it through once more.` };
        }
        const loose = m.loads.filter((l) => active(l) && where.get(l.id) < 0);
        if (loose.length) return { ok: false, empty: true, msg: `${loose.length === 1 ? 'One load is' : loose.length + ' loads are'} still unconnected. Connect every load, then energize.` };
        const t = totals(); refresh(true);
        const over = t.findIndex((v) => v > m.C + 1e-9);
        if (over >= 0) return { ok: false, msg: `Feeder ${LETTERS[over]} tripped: ${amps(t[over])} on a ${m.C} A breaker. Move something off it.` };
        if (i === 0) return { ok: true, msg: 'Every feeder is inside its limit.' };
        if (t.every((v) => Math.abs(v - t[0]) < 1e-9)) return { ok: true, msg: `Balanced: ${amps(t[0])} on every feeder.` };
        return { ok: false, msg: `Not balanced yet: ${t.map((v, f) => `${LETTERS[f]} carries ${amps(v)}`).join(', ')}.` };
      },
      solve(i) {
        if (i >= 2) return [{ type: log.el, text: m.steps[2].answer }];
        return m.loads.filter((l) => active(l) && where.get(l.id) !== l.home).map((l) => ({ drag: chips.get(l.id), to: feederEls[l.home] }));
      },
    };
  },
};
