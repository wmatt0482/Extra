// Map tab of the LINK hub (stream UI): the district map from G.world.map (or the contract schematic while the
// kit's map is missing), with pan (drag or WASD), zoom (wheel, + and -), the player arrow, objective markers,
// place and street labels, and which zones have power back.
import { el } from '../../core/util.js';
import { caps, fill } from '../dom.js';
import { mapInfo, playerPose, readMarker, markerCount, objectives, zoneName, DISTRICT } from '../data.js';
import { schematic, palette, diamond, arrow } from '../mapdraw.js';

const MIN_SCALE = 1.2, MAX_SCALE = 14;

/** @returns panel { root, hints, update(dt), onKey(e), onShow(), destroy() } */
export function mapPanel({ G }) {
  const canvas = el('canvas', { 'aria-label': 'District map', role: 'img' });
  const coord = el('div', { class: 'zh-map-coord' });
  const zoomIn = el('button', { type: 'button', 'aria-label': 'Zoom in', onclick: () => zoomBy(1.35) }, '+');
  const zoomOut = el('button', { type: 'button', 'aria-label': 'Zoom out', onclick: () => zoomBy(1 / 1.35) }, '\u2212');
  const recentre = el('button', { type: 'button', 'aria-label': 'Centre on your position', title: 'Centre on your position', onclick: () => centre() }, '\u25ce');
  const view = el('div', { class: 'zh-map-view' }, canvas, coord, el('div', { class: 'zh-map-zoom' }, zoomIn, zoomOut, recentre));
  const side = el('aside', { class: 'zh-map-side zh-scroll' });
  const root = el('div', { class: 'zh-map' }, view, side);
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, mk = { x: 0, y: 0, z: 0, label: '', kind: '', id: 0 };
  const held = new Set();
  let cx = 0, cz = 0, scale = 3, w = 0, h = 0, dpr = 1, drag = null, pal = palette(), t = 0, fitted = false;

  const sx = (x) => (x - cx) * scale + w / 2, sy = (z) => (z - cz) * scale + h / 2;
  function clampView() {
    const [x0, z0, x1, z1] = DISTRICT.bounds;
    scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
    cx = Math.max(x0, Math.min(x1, cx)); cz = Math.max(z0, Math.min(z1, cz));
  }
  function centre() { playerPose(G, pose); cx = pose.x; cz = pose.z; clampView(); }
  function zoomBy(f, px = w / 2, py = h / 2) {
    const wx = (px - w / 2) / scale + cx, wz = (py - h / 2) / scale + cz;
    scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale * f));
    cx = wx - (px - w / 2) / scale; cz = wz - (py - h / 2) / scale; clampView();
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const r = view.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    if (Math.round(r.width) !== w || Math.round(r.height) !== h) { w = Math.round(r.width); h = Math.round(r.height); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    // open on the whole district; C centres on the player
    if (!fitted) { fitted = true; const [x0, z0, x1, z1] = DISTRICT.bounds; scale = Math.min(w / (x1 - x0 + 16), h / (z1 - z0 + 16)); cx = (x0 + x1) / 2; cz = (z0 + z1) / 2; clampView(); }
    return true;
  }

  function label(c, text, x, y, size, colour, align = 'center', track = 0.18) {
    c.font = `500 ${size}px ${pal.display}`; c.textAlign = align; c.textBaseline = 'middle';
    try { c.letterSpacing = (size * track).toFixed(1) + 'px'; } catch { /* older browsers */ }
    c.lineWidth = 3; c.strokeStyle = 'rgba(8,11,14,.85)'; c.strokeText(text.toUpperCase(), x, y);
    c.fillStyle = colour; c.fillText(text.toUpperCase(), x, y);
  }
  const boxes = [];
  const hits = (r) => boxes.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);
  function measure(c, text, size, track = 0.18) {
    c.font = `500 ${size}px ${pal.display}`; try { c.letterSpacing = (size * track).toFixed(1) + 'px'; } catch { /* */ }
    return c.measureText(text.toUpperCase()).width;
  }
  /** One line when it fits the block, else two lines split at the space nearest the middle. */
  function wrap(c, text, size, max) {
    if (measure(c, text, size) <= max || !text.includes(' ')) return [text];
    const words = text.split(' ');
    let best = 1, diff = Infinity;
    for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length); if (d < diff) { diff = d; best = i; } }
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  function draw() {
    if (!resize()) return;
    const c = canvas.getContext('2d');
    const info = mapInfo(G);
    const em = parseFloat(getComputedStyle(root).fontSize) || 16;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = pal.ink; c.fillRect(0, 0, w, h);
    if (info) {
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(info.canvas, sx(info.x0), sy(info.z0), (info.x1 - info.x0) * scale, (info.z1 - info.z0) * scale);
    } else {
      c.save(); c.translate(w / 2, h / 2); c.scale(scale, scale); c.translate(-cx, -cz); schematic(c, 1 / scale, pal); c.restore();
    }
    // survey grid every 50 m
    c.strokeStyle = 'rgba(141,153,166,.07)'; c.lineWidth = 1; c.beginPath();
    for (let x = -150; x <= 150; x += 50) { c.moveTo(Math.round(sx(x)) + 0.5, 0); c.lineTo(Math.round(sx(x)) + 0.5, h); }
    for (let z = -150; z <= 150; z += 50) { c.moveTo(0, Math.round(sy(z)) + 0.5); c.lineTo(w, Math.round(sy(z)) + 0.5); }
    c.stroke();
    // places first (measured, wrapped to their block), then street names wherever they do not collide
    const small = Math.max(9, em * 0.62), big = Math.max(11, em * 0.78);
    const places = info?.labels?.length ? info.labels : DISTRICT.sectors.map((s) => ({ text: s.name, x: (s.rect[0] + s.rect[2]) / 2, z: (s.rect[1] + s.rect[3]) / 2, zone: s.id, span: s.rect[2] - s.rect[0] }));
    boxes.length = 0;
    const plan = [], streetNames = new Set(DISTRICT.streets.map((s) => s.name.toLowerCase()));
    for (const p of places) {
      if (streetNames.has(String(p.text).toLowerCase())) continue;   // streets are named along their length below
      const x = sx(p.x), y = sy(p.z);
      if (x < -200 || x > w + 200 || y < -50 || y > h + 50) continue;
      const size = p.kind === 'minor' ? small : big;
      const lines = wrap(c, p.text, size, p.span ? p.span * scale - 12 : 1e9);
      const width = Math.max(...lines.map((l) => measure(c, l, size))), height = lines.length * size * 1.25;
      const box = [x - width / 2 - 6, y - height / 2 - 4, x + width / 2 + 6, y + height / 2 + size * 1.7];
      if (hits(box)) continue;
      boxes.push(box); plan.push({ p, x, y, size, lines, height });
    }
    for (const s of DISTRICT.streets) {
      const [a, b, d, e] = s.rect;
      const width = measure(c, s.name, small);
      if (s.horizontal) {
        // slide along the street until the name sits clear of the place names
        for (const f of [0.27, 0.5, 0.73, 0.12, 0.88]) {
          const x = sx(a + (d - a) * f), y = sy((b + e) / 2), box = [x - width / 2 - 4, y - small, x + width / 2 + 4, y + small];
          if (hits(box)) continue;
          boxes.push(box); label(c, s.name, x, y, small, pal.dim); break;
        }
      } else {
        for (const f of [0.2, 0.5, 0.8, 0.35, 0.65]) {
          const x = sx((a + d) / 2), y = sy(b + (e - b) * f), box = [x - small, y - width / 2 - 4, x + small, y + width / 2 + 4];
          if (hits(box)) continue;
          boxes.push(box); c.save(); c.translate(x, y); c.rotate(-Math.PI / 2); label(c, s.name, 0, 0, small, pal.dim); c.restore(); break;
        }
      }
    }
    for (const { p, x, y, size, lines, height } of plan) {
      lines.forEach((l, i) => label(c, l, x, y - height / 2 + size * 0.62 + i * size * 1.25, size, pal.text));
      const zone = p.zone || DISTRICT.sectors.find((s) => p.x >= s.rect[0] && p.x <= s.rect[2] && p.z >= s.rect[1] && p.z <= s.rect[3])?.id;
      if (zone && G.world?.powered) {
        const on = !!G.world.powered(zone), py = y + height / 2 + size * 0.75;
        c.font = `500 ${small * 0.92}px ${pal.mono}`; c.textAlign = 'left'; try { c.letterSpacing = '0px'; } catch { /* */ }
        const tag = on ? 'POWER ON' : 'NO POWER', tw = c.measureText(tag).width, x0 = x - (tw + 11) / 2;
        c.beginPath(); c.arc(x0 + 3.5, py, 3.5, 0, Math.PI * 2);
        if (on) { c.fillStyle = pal.green; c.fill(); } else { c.strokeStyle = pal.dim; c.lineWidth = 1.5; c.stroke(); }
        c.fillStyle = on ? pal.green : pal.dim; c.fillText(tag, x0 + 11, py + 0.5);
      }
    }
    // objective markers
    const n = markerCount(G);
    for (let i = 0; i < n; i++) {
      if (!readMarker(G, i, mk)) continue;
      const x = Math.max(14, Math.min(w - 14, sx(mk.x))), y = Math.max(14, Math.min(h - 14, sy(mk.z)));
      const main = mk.kind !== 'optional' && mk.kind !== 'shop' && mk.kind !== 'side';
      const pulse = main ? 1 + 0.25 * Math.sin(t * 3) : 1;
      if (main) diamond(c, x, y, 13 * pulse, 'rgba(255,178,36,.35)', null, 1.5);
      diamond(c, x, y, 7, main ? pal.amber : pal.dim, main ? 'rgba(10,13,17,.9)' : 'rgba(10,13,17,.9)', 2);
      if (main) diamond(c, x, y, 2.6, null, pal.amber);
      if (mk.label) label(c, mk.label, x + 14, y, small, main ? pal.amber : pal.dim, 'left', 0.14);
    }
    // player
    playerPose(G, pose);
    arrow(c, sx(pose.x), sy(pose.z), -pose.yaw, Math.max(8, em * 0.62), pal.amber);
    // north tick and scale bar
    const metres = [10, 20, 50, 100].find((m) => m * scale >= 60) || 100;
    c.fillStyle = 'rgba(8,11,14,.78)'; c.fillRect(w - 84 - metres * scale, 8, 76 + metres * scale, 52);
    c.fillStyle = pal.dim; c.font = `500 ${small}px ${pal.mono}`; c.textAlign = 'center'; try { c.letterSpacing = '0px'; } catch { /* */ }
    c.fillText('N', w - 28, 22); c.strokeStyle = pal.dim; c.lineWidth = 1.5; c.beginPath(); c.moveTo(w - 28, 52); c.lineTo(w - 28, 32); c.lineTo(w - 32, 38); c.moveTo(w - 28, 32); c.lineTo(w - 24, 38); c.stroke();
    c.beginPath(); c.moveTo(w - 64 - metres * scale, 26.5); c.lineTo(w - 64, 26.5); c.moveTo(w - 64 - metres * scale, 22); c.lineTo(w - 64 - metres * scale, 31); c.moveTo(w - 64, 22); c.lineTo(w - 64, 31); c.stroke();
    c.textAlign = 'right'; c.fillText(metres + ' m', w - 64, 44);
  }

  function paintSide() {
    pal = palette();
    playerPose(G, pose);
    const obj = objectives(G);
    const zone = G.world?.zoneAt ? zoneName(G, G.world.zoneAt(pose)) : '';
    const powered = G.world?.powered ? DISTRICT.zones.filter((z) => G.world.powered(z)).length : null;
    fill(side,
      el('div', null, caps('You are here', 'amber'), el('div', { class: 'zh-h3', style: { marginTop: '.7em' } }, zone || 'The Breakwater')),
      el('div', null, caps('Objective'), obj.length ? el('ul', { class: 'zh-objlist', style: { marginTop: '.8em' } }, obj.map((o) => el('li', { class: (o.done ? 'done ' : '') + (o.optional ? 'opt' : o.task ? 'task' : '') + (o.failed ? ' failed' : '') }, el('span', null, o.text)))) : el('p', { class: 'zh-p', style: { marginTop: '.6em' } }, 'No active objective.')),
      powered != null ? el('div', null, caps('Grid'), el('div', { style: { marginTop: '.7em' } }, el('span', { class: 'zh-num' }, `${powered} / ${DISTRICT.zones.length}`), el('span', { class: 'zh-dim' }, ' zones restored'))) : null,
      el('div', null, caps('Legend'), el('ul', { class: 'zh-legend', style: { marginTop: '.8em' } },
        el('li', null, el('i', { class: 'p' }), 'You'), el('li', null, el('i', { class: 'o' }), 'Objective'), el('li', null, el('i', { class: 's' }), 'Optional'),
        G.world?.powered ? [el('li', null, el('i', { class: 'on' }), 'Power restored'), el('li', null, el('i', { class: 'off' }), 'No power')] : null)));
  }

  view.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, cx, cz }; view.classList.add('drag'); view.setPointerCapture?.(e.pointerId); });
  view.addEventListener('pointermove', (e) => {
    const r = view.getBoundingClientRect();
    if (drag) { cx = drag.cx - (e.clientX - drag.x) / scale; cz = drag.cz - (e.clientY - drag.y) / scale; clampView(); }
    coord.textContent = `X ${Math.round((e.clientX - r.left - w / 2) / scale + cx)}  Z ${Math.round((e.clientY - r.top - h / 2) / scale + cz)}`;
  });
  const drop = () => { drag = null; view.classList.remove('drag'); };
  view.addEventListener('pointerup', drop); view.addEventListener('pointercancel', drop);
  view.addEventListener('wheel', (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const up = (e) => held.delete(e.code);
  addEventListener('keyup', up);

  return {
    root,
    hints: [['Drag', 'Pan'], ['Wheel', 'Zoom'], ['C', 'Centre']],
    focus: () => null,
    onShow() { paintSide(); fitted = false; },
    update(dt) {
      t += dt;
      const pan = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0), pan2 = (held.has('KeyS') ? 1 : 0) - (held.has('KeyW') ? 1 : 0);
      if (pan || pan2) { cx += (pan * 260 * dt) / scale; cz += (pan2 * 260 * dt) / scale; clampView(); }
      draw();
    },
    onKey(e) {
      if (/^Key[WASD]$/.test(e.code)) { held.add(e.code); return true; }
      if (e.code === 'KeyC') { centre(); return true; }
      if (e.code === 'Equal' || e.code === 'NumpadAdd') { zoomBy(1.25); return true; }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') { zoomBy(1 / 1.25); return true; }
      return false;
    },
    destroy() { removeEventListener('keyup', up); },
  };
}
