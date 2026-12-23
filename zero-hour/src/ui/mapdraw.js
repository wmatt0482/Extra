// Map drawing shared by the map screen and the HUD minimap (stream UI). Works in world metres:
// +X east is screen right, +Z south is screen down, so north is up. `schematic` is the fallback (and the
// dev fake) when the world kit has not produced G.world.map yet: streets and sector blocks from the contract.
import { DISTRICT } from './data.js';

const css = (name, fallback) => (typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '') || fallback;
/** Current palette from the CSS tokens (so contrast and colour-vision settings carry into canvases). */
export function palette() {
  return { ink: '#0a0e12', block: '#121920', blockLine: '#2c3642', street: '#1b232c', streetLine: '#2f3a46', water: '#0b141c', waterLine: '#152431',
    text: css('--zh-text', '#e6ebf0'), dim: css('--zh-dim', '#8d99a6'), amber: css('--zh-amber', '#ffb224'), red: css('--zh-red', '#ff4d3d'), green: css('--zh-green', '#5be38a'), cyan: css('--zh-cyan', '#5fd4ff'),
    display: css('--zh-display', 'sans-serif'), mono: css('--zh-mono', 'monospace') };
}

/**
 * Draw the schematic district into a 2D context whose transform already maps world metres to pixels.
 * @param {CanvasRenderingContext2D} c
 * @param {number} px size of one screen pixel in metres (for hairlines)
 */
export function schematic(c, px, pal = palette()) {
  const [x0, z0, x1, z1] = DISTRICT.bounds;
  c.fillStyle = pal.ink; c.fillRect(x0 - 40, z0 - 40, x1 - x0 + 80, z1 - z0 + 80);
  // water south of the quay, with swell lines
  c.fillStyle = pal.water; c.fillRect(x0 - 40, 104, x1 - x0 + 80, z1 - 104 + 40);
  c.strokeStyle = pal.waterLine; c.lineWidth = px;
  for (let z = 110; z < z1 + 30; z += 7) { c.beginPath(); for (let x = x0 - 40; x <= x1 + 40; x += 6) c.lineTo(x, z + Math.sin(x * 0.11 + z) * 0.9); c.stroke(); }
  // piers
  c.fillStyle = pal.street; c.fillRect(30, 104, 10, 36); c.fillRect(70, 104, 16, 30);
  // streets
  c.fillStyle = pal.street;
  for (const s of DISTRICT.streets) c.fillRect(s.rect[0], s.rect[1], s.rect[2] - s.rect[0], s.rect[3] - s.rect[1]);
  c.strokeStyle = pal.streetLine; c.lineWidth = px; c.setLineDash([3, 3]);
  for (const s of DISTRICT.streets) {
    const [a, b, d, e] = s.rect; c.beginPath();
    if (s.horizontal) { c.moveTo(a, (b + e) / 2); c.lineTo(d, (b + e) / 2); } else { c.moveTo((a + d) / 2, b); c.lineTo((a + d) / 2, e); }
    c.stroke();
  }
  c.setLineDash([]);
  // sector blocks
  for (const s of DISTRICT.sectors) {
    const [a, b, d, e] = s.rect;
    c.fillStyle = pal.block; c.fillRect(a, b, d - a, e - b);
    c.strokeStyle = pal.blockLine; c.lineWidth = px * 1.5; c.strokeRect(a + px, b + px, d - a - 2 * px, e - b - 2 * px);
  }
  // Coil Alley, Lantern Alley, the cross alley
  c.fillStyle = pal.street; c.fillRect(52, -31, 4, 62); c.fillRect(-62, -31, 4, 62); c.fillRect(-112, -2, 103, 4);
}

/** Render the schematic into a new canvas (dev fake for G.world.map, and the minimap source without a kit). */
export function schematicCanvas(size = 1024) {
  const [x0, z0, x1, z1] = DISTRICT.bounds;
  const cv = document.createElement('canvas');
  const s = size / Math.max(x1 - x0, z1 - z0);
  cv.width = Math.round((x1 - x0) * s); cv.height = Math.round((z1 - z0) * s);
  const c = cv.getContext('2d');
  c.setTransform(s, 0, 0, s, -x0 * s, -z0 * s);
  schematic(c, 1 / s);
  return cv;
}

/** Diamond marker centred at screen (x, y). */
export function diamond(c, x, y, r, stroke, fill, w = 2) {
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
}
/** Player arrow at screen (x, y); heading in radians clockwise from north (up). */
export function arrow(c, x, y, heading, size, colour) {
  c.save(); c.translate(x, y); c.rotate(heading);
  c.beginPath(); c.moveTo(0, -size); c.lineTo(size * 0.72, size * 0.85); c.lineTo(0, size * 0.42); c.lineTo(-size * 0.72, size * 0.85); c.closePath();
  c.fillStyle = colour; c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 2; c.stroke(); c.fill();
  c.restore();
}
