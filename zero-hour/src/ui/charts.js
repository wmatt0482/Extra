// SVG charts for the parents' learning report (stream UI). Small, static-data charts built by hand:
// a horizontal meter and a stacked column chart with a hover readout and a table twin. Colours were checked
// with the dataviz palette validator against the panel surface (#12171d): series 1 #3fa2f7, series 2 #d28e05.
const NS = 'http://www.w3.org/2000/svg';
export const SERIES = ['#3fa2f7', '#d28e05'];
export const STATUS = { good: '#0aac23', warning: '#fbb315' };

function svg(tag, attrs, ...kids) {
  const n = document.createElementNS(NS, tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const k of kids) if (k != null) n.append(k);
  return n;
}

/**
 * Horizontal meter: a thin bar from a square baseline to a rounded data end, on a track of the same hue.
 * @param {number|null} value 0..1 (null draws the empty track)
 */
export function meter(value, { color = SERIES[0], height = 8, label } = {}) {
  const v = value == null ? 0 : Math.max(0, Math.min(1, value));
  const root = svg('svg', { class: 'zh-meter-svg', width: '100%', height, role: 'img', 'aria-label': label || (value == null ? 'No data' : Math.round(v * 100) + '%') });
  root.append(svg('rect', { width: '100%', height, fill: color, opacity: 0.16 }));
  if (v > 0) {
    root.append(svg('rect', { width: (v * 100).toFixed(2) + '%', height, rx: height / 2, fill: color }));
    root.append(svg('rect', { width: Math.min(height / 2, 4), height, fill: color }));            // square off the baseline end
  }
  return root;
}

const nice = (max) => { const steps = [4, 6, 8, 10, 12, 16, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 1000]; return steps.find((s) => s >= max) || Math.ceil(max / 500) * 500; };

/**
 * Stacked columns, one per day: series 1 at the baseline, series 2 above it with a 2px surface gap.
 * @param {{ label: string, long: string, a: number, b: number }[]} rows
 * @param {{ names: [string, string], width?: number, height?: number, surface?: string }} opts
 * @returns {{ root: HTMLElement, table: HTMLTableElement }} the chart (with legend and hover readout) and its table twin
 */
export function columns(rows, { names, width = 560, height = 190, surface = '#12171d' }) {
  const padL = 30, padR = 6, padT = 14, axis = 24;
  const plotW = width - padL - padR, plotH = height - padT - axis;
  const max = nice(Math.max(4, ...rows.map((r) => r.a + r.b)));
  const band = plotW / rows.length, bw = Math.min(24, Math.max(6, band * 0.56));
  const y = (v) => padT + plotH - (v / max) * plotH;
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', role: 'img', 'aria-label': `${names[0]} and ${names[1]} per day` });
  for (const t of [0, max / 2, max]) {
    root.append(svg('line', { x1: padL, x2: width - padR, y1: y(t) + 0.5, y2: y(t) + 0.5, stroke: t === 0 ? '#474f5a' : '#2a323c', 'stroke-width': 1 }));
    const tx = svg('text', { x: padL - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' }); tx.textContent = String(t); root.append(tx);
  }
  const peak = rows.reduce((m, r, i) => (r.a + r.b > rows[m].a + rows[m].b ? i : m), 0);
  const tip = document.createElement('div'); tip.className = 'zh-chart-tip'; tip.hidden = true;
  const wrap = document.createElement('div'); wrap.className = 'zh-chart';
  const show = (r, i) => {
    tip.replaceChildren();
    const head = document.createElement('b'); head.textContent = r.long; tip.append(head);
    for (const [n, v, c] of [[names[0], r.a, SERIES[0]], [names[1], r.b, SERIES[1]]]) {
      const line = document.createElement('span'); const k = document.createElement('i'); k.style.background = c;
      const val = document.createElement('strong'); val.textContent = String(v);
      line.append(k, val, document.createTextNode(' ' + n)); tip.append(line);
    }
    tip.hidden = false;
    tip.style.left = Math.max(8, Math.min(92, ((padL + band * (i + 0.5)) / width) * 100)) + '%';
  };
  rows.forEach((r, i) => {
    const x = padL + band * i + (band - bw) / 2;
    const total = r.a + r.b;
    const g = svg('g', { class: 'col' });
    const ha = (r.a / max) * plotH, hb = (r.b / max) * plotH;
    const top = (yy, hh) => `M${x},${yy + hh}V${yy + Math.min(4, hh)}Q${x},${yy} ${x + Math.min(4, bw / 2)},${yy}H${x + bw - Math.min(4, bw / 2)}Q${x + bw},${yy} ${x + bw},${yy + Math.min(4, hh)}V${yy + hh}Z`;
    if (r.a > 0) g.append(r.b > 0 ? svg('rect', { x, y: y(r.a), width: bw, height: ha, fill: SERIES[0] }) : svg('path', { d: top(y(r.a), ha), fill: SERIES[0] }));
    if (r.b > 0) { const gap = r.a > 0 ? 2 : 0; if (hb - gap > 0.5) g.append(svg('path', { d: top(y(total), hb - gap), fill: SERIES[1] })); }
    if (i === peak && total > 0) { const tx = svg('text', { x: x + bw / 2, y: y(total) - 5, 'text-anchor': 'middle', class: 'val' }); tx.textContent = String(total); g.append(tx); }
    const lab = svg('text', { x: x + bw / 2, y: height - 7, 'text-anchor': 'middle', class: 'tick' + (i === rows.length - 1 ? ' now' : '') }); lab.textContent = r.label; g.append(lab);
    const hit = svg('rect', { x: padL + band * i, y: padT, width: band, height: plotH + axis, fill: 'transparent' });
    const title = svg('title'); title.textContent = `${r.long}: ${r.a} ${names[0]}, ${r.b} ${names[1]}`; hit.append(title);
    hit.addEventListener('pointerenter', () => { show(r, i); g.classList.add('hover'); });
    hit.addEventListener('pointerleave', () => { tip.hidden = true; g.classList.remove('hover'); });
    g.append(hit); root.append(g);
  });
  const legend = document.createElement('div'); legend.className = 'zh-chart-legend';
  names.forEach((n, i) => { const s = document.createElement('span'); const k = document.createElement('i'); k.style.background = SERIES[i]; s.append(k, document.createTextNode(n)); legend.append(s); });
  wrap.append(legend, root, tip);
  wrap.style.setProperty('--surface', surface);

  const table = document.createElement('table'); table.className = 'zh-table';
  const hr = table.createTHead().insertRow();
  for (const h of ['Day', names[0], names[1], 'Total']) { const th = document.createElement('th'); th.textContent = h; th.scope = 'col'; hr.append(th); }
  const tb = table.createTBody();
  for (const r of rows) { const tr = tb.insertRow(); for (const v of [r.long, r.a, r.b, r.a + r.b]) tr.insertCell().textContent = String(v); }
  return { root: wrap, table };
}
