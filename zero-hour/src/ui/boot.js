// Loading screen extras (stream UI). The bar and the status line are driven by main.js; once this module is in,
// it adds the percentage, a story clock and rotating field notes, all from 'boot:progress'. Styles: css/boot.css.
import { el } from '../core/util.js';

const NOTES = [
  ['Field note', 'Sprint with Shift. Climb anything up to head height with Space.'],
  ['Field note', 'Q raises the LINK. Solve the problem on its screen to bank a charge core.'],
  ['Field note', 'Charge cores power four abilities: Overcharge, Shield, Focus and Nova.'],
  ['Dispatch', 'Castellan machines go for whoever is loudest. Break line of sight and they lose you.'],
  ['Field note', 'A shielded Aegis shrugs off arc fire. Decrypt its shield with the LINK first.'],
  ['Dispatch', 'WARDEN is polite, literal and wrong. It believes its numbers. Check yours.'],
  ['Field note', 'Missed a sum? Nothing is lost. The LINK shows a hint and lets you try again.'],
  ['Dispatch', 'Tess at Okafor Salvage buys what the machines leave behind. Check her deals before you pay.'],
];

/** Decorate #boot. Does nothing when the element is already gone (hot reload, dev). */
export function initBoot(G) {
  const root = document.getElementById('boot');
  const status = document.getElementById('boot-status');
  if (!root || root.classList.contains('done')) return;
  let i = Math.floor(Math.random() * NOTES.length);
  const note = el('div', { class: 'boot-note' });
  const put = () => { const [h, t] = NOTES[i % NOTES.length]; note.replaceChildren(el('b', null, h), t); };
  put();
  root.append(el('div', { class: 'boot-clock' }, el('i', null, 'REC'), 'PORT CALDER  7:40 PM'), el('div', { class: 'boot-build' }, 'Build ' + (G.version || '')), note);
  const timer = setInterval(() => { note.classList.add('swap'); setTimeout(() => { i++; put(); note.classList.remove('swap'); }, 520); }, 5200);
  const off = G.bus.on('boot:progress', ({ p }) => { if (status) status.dataset.pct = String(Math.round(Math.max(0, Math.min(1, p || 0)) * 100)).padStart(3, '0') + ' %'; });
  G.bus.once('boot:ready', () => { clearInterval(timer); off(); });
  // dev (?uibootfreeze=1): put a frozen copy back once main.js has removed the real one, so tools can screenshot it
  if (G.params?.has?.('uibootfreeze')) G.bus.once('boot:ready', () => setTimeout(() => {
    const copy = root.cloneNode(true);
    copy.classList.remove('done');
    copy.querySelector('#boot-bar').style.transform = 'scaleX(.62)';
    Object.assign(copy.querySelector('#boot-status'), { textContent: 'Building the district' }).dataset.pct = '062 %';
    document.body.append(copy);
  }, 1000));
}
