// Focus movement for the menus (stream UI). The core input layer swallows Tab, so Tab, the arrow keys and
// Home/End/PageUp/PageDown are handled here: Tab cycles in DOM order, arrows move spatially to the nearest
// control in that direction, left/right step segmented choices and tabs. Hovering a list entry focuses it,
// so mouse and keyboard always agree on what is selected.
const SEL = 'button, input, select, textarea, [tabindex]';
const visible = (n) => n.offsetParent !== null && !n.closest('[hidden]');
const isText = (n) => n && ((n.tagName === 'INPUT' && n.type !== 'range') || n.tagName === 'TEXTAREA');

/**
 * @param {HTMLElement} root the menu layer
 * @param {{ layer: () => HTMLElement | null, onHover?: () => void }} opts `layer` returns the element that owns focus now (dialog or top screen)
 * @returns {{ enter(node: HTMLElement, preferred?: HTMLElement | null): void, key(e: KeyboardEvent): boolean, list(node: HTMLElement): HTMLElement[] }}
 */
export function createFocus(root, { layer, onHover }) {
  let mouseMoved = false, lastHover = 0;
  const list = (node, roving = false) => Array.from(node.querySelectorAll(SEL)).filter((n) => !n.disabled && !n.hasAttribute('data-nofocus') && (roving || n.tabIndex !== -1) && visible(n));
  const go = (n) => { if (!n) return; n.focus({ preventScroll: true }); n.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); };

  function cycle(node, dir) {
    const items = list(node);
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    go(items[(i + dir + items.length) % items.length] || items[0]);
  }
  function move(node, dx, dy) {
    const items = list(node);
    const a = document.activeElement;
    if (!a || !node.contains(a)) { go(items[0]); return; }
    const r = a.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bestScore = Infinity;
    for (const n of items) {
      if (n === a) continue;
      const q = n.getBoundingClientRect();
      const qx = q.left + q.width / 2, qy = q.top + q.height / 2;
      const along = (qx - cx) * dx + (qy - cy) * dy;
      if (along < 3) continue;
      // gap between facing edges along the travel axis; sideways distance is zero when the two overlap on the other axis
      const gap = dy ? (dy > 0 ? q.top - r.bottom : r.top - q.bottom) : (dx > 0 ? q.left - r.right : r.left - q.right);
      const side = dy ? Math.max(0, Math.max(q.left - r.right, r.left - q.right)) : Math.max(0, Math.max(q.top - r.bottom, r.top - q.bottom));
      const centre = dy ? Math.abs(qx - cx) : Math.abs(qy - cy);
      const score = Math.max(0, gap) + side * 4 + centre * 0.05 + along * 0.01;
      if (score < bestScore) { bestScore = score; best = n; }
    }
    go(best);
  }
  function scroll(node, e) {
    const a = document.activeElement;
    const box = (a && node.contains(a) && a.closest('.zh-scroll')) || node.querySelector('.zh-scroll');
    if (!box) return false;
    const page = box.clientHeight * 0.85;
    box.scrollBy({ top: e.code === 'PageDown' ? page : e.code === 'PageUp' ? -page : e.code === 'End' ? box.scrollHeight : -box.scrollHeight });
    return true;
  }

  root.addEventListener('mousemove', () => { mouseMoved = true; });
  root.addEventListener('mouseover', (e) => {
    if (!mouseMoved) return;
    const f = e.target.closest?.('.zh-follow');
    if (f && !f.disabled && f !== document.activeElement) f.focus({ preventScroll: true });
  });
  root.addEventListener('focusin', () => { const now = performance.now(); if (now - lastHover > 60) { lastHover = now; onHover?.(); } });

  return {
    list,
    /** Give focus to `preferred`, else the element marked data-autofocus, else the first control of `node`. */
    enter(node, preferred) {
      const target = (preferred && preferred.isConnected && visible(preferred) ? preferred : null) || node.querySelector('[data-autofocus]') || list(node)[0];
      if (target) target.focus({ preventScroll: true }); else document.activeElement?.blur?.();
    },
    /** Handle a keydown. Returns true when it was consumed. */
    key(e) {
      const node = layer();
      if (!node || e.altKey || e.ctrlKey || e.metaKey) return false;
      const a = document.activeElement;
      mouseMoved = false;
      switch (e.code) {
        case 'Tab': cycle(node, e.shiftKey ? -1 : 1); return true;
        case 'ArrowUp': case 'ArrowDown': move(node, 0, e.code === 'ArrowUp' ? -1 : 1); return true;
        case 'ArrowLeft': case 'ArrowRight': {
          if (isText(a) || a?.type === 'range') return false;
          const dir = e.code === 'ArrowLeft' ? -1 : 1;
          const group = a?.closest?.('[role="radiogroup"], [role="tablist"]');
          if (group?.step) { group.step(dir); return true; }
          move(node, dir, 0); return true;
        }
        case 'Home': case 'End': case 'PageUp': case 'PageDown': return isText(a) ? false : scroll(node, e);
        default: return false;
      }
    },
  };
}
