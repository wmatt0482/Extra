// Track select: one card per stage (20 in v3.5) with a procedural mini-landscape, finish distance, best distance and
// lock state, in a grid that scrolls; opening the screen scrolls the newest unlocked stage into view.
import { TRACKS } from '../data/tracks.js';
import { isUnlocked } from '../meta/economy.js';
import { skyAvailable, skyTracks, trackById } from '../meta/skyData.js';
import { currentEra, skyUnlocked } from '../meta/sky.js';
import { mooTracks } from '../meta/mooData.js';
import { mooIntroDue } from '../meta/moo.js';
import { SKY_ROAD_STEPS, skyRoadSteps } from '../meta/skyRoad.js';
import { miniRoadSvg } from './skyRoadSvg.js';
import { luminance } from '../game/util.js';
import { $, h, money } from './dom.js';
import { icon } from './icons.js';

// v4.3.1: the Moo cards show the Rocket Cow mid-jump (a tiny version of src/game/mooArt.js's cow) in place of the car
const MINI_COW = `<g transform="translate(78 62) rotate(-14)" stroke="#0d1230" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-25 -3 L-17 -5.5 L-17 -0.5Z" fill="#ff8a1f" stroke="none"/><path d="M-21 -3 L-16.5 -4.5 L-16.5 -1.5Z" fill="#ffe14a" stroke="none"/>
      <rect x="-17" y="-7" width="10" height="5" rx="2.2" fill="#fff"/><path d="M-13.5 -7v5M-10.5 -7v5" stroke="#e8483c" stroke-width="1.6"/>
      <path d="M-7 3v6M-3 3v6M5 3v6M9 3v6" stroke-width="2"/>
      <ellipse cx="1" cy="0" rx="11" ry="6.5" fill="#fff"/>
      <path d="M-6 -4 q3 -2 5 1 q-1 3 -5 2z M3 1 q3 -1 4 2 q-2 2 -4 0z M-4 3 q2 0 2 2 l-3 0z" fill="#1b1b2a" stroke="none"/>
      <circle cx="13" cy="-4" r="5" fill="#fff"/><ellipse cx="16.5" cy="-2.2" rx="2.8" ry="2" fill="#ffb3c7"/><path d="M10 -8 l-3 -2 l1 3z" fill="#1b1b2a"/><circle cx="13.5" cy="-5.5" r=".9" fill="#0d1230" stroke="none"/>
      <circle cx="0" cy="-10" r="3.6" fill="#3b82f6"/><path d="M1.5 -11.5 h3" stroke="#bfe6ff" stroke-width="1.4"/>
      <path d="M-13 9.5 H14 q3 0 4 -3" fill="none" stroke="#2f7fd6" stroke-width="2"/>
    </g>`;

export function trackArt(t) {
  const th = t.theme;
  const id = 'g' + t.id;
  const night = luminance(th.sky[0]) < 0.22;
  const planet = t.planet || (night ? 'earth' : 'none');
  // 160×130 artboard: ramp on the left, finish flag on the right; "xMidYMax slice" keeps the ground
  const hills = Array.from({ length: 9 }, (_, i) => `${i * 20} ${66 - Math.abs(Math.sin(i * 1.9 + t.finish)) * 16}`).join(' L');
  const stars = night ? Array.from({ length: 16 }, (_, i) => `<circle cx="${(i * 41) % 160}" cy="${8 + ((i * 23) % 50)}" r="${i % 3 ? 0.9 : 1.5}" fill="#fff" opacity=".85"/>`).join('') : '';
  const moo = t.era === 'moo';
  const sun = moo && th.moo === 'cheese' ? `<circle cx="124" cy="28" r="12" fill="#ffd84a" stroke="#c99a1a" stroke-width="1.2"/><circle cx="119" cy="24" r="2.4" fill="#e8b92e"/><circle cx="128" cy="31" r="2" fill="#e8b92e"/><circle cx="126" cy="22" r="1.4" fill="#e8b92e"/>`
    : planet === 'earth' ? `<circle cx="124" cy="28" r="12" fill="#3b82f6"/><path d="M118 22a12 12 0 0 0 14 16" fill="#2fa36b"/>`
    : planet === 'moon' ? `<circle cx="124" cy="28" r="10" fill="#f4ecc8"/><circle cx="120" cy="25" r="2.2" fill="#d9d0a8"/><circle cx="127" cy="31" r="1.6" fill="#d9d0a8"/>`
    : night ? `<ellipse cx="124" cy="28" rx="22" ry="10" fill="${th.accent}" opacity=".18" transform="rotate(-20 124 28)"/>`
    : `<circle cx="124" cy="30" r="13" fill="#fff" opacity=".55"/>`;
  return `<svg viewBox="0 0 160 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${th.sky[0]}"/><stop offset="1" stop-color="${th.sky[1]}"/></linearGradient></defs>
    <rect width="160" height="130" fill="url(#${id})"/>${stars}${sun}
    <path d="M0 80 L${hills} L170 80 L170 130 L0 130Z" fill="${th.far}"/>
    <path d="M0 96 C30 90 60 100 90 94 S140 88 160 92 L160 130 L0 130Z" fill="${th.mid}"/>
    <path d="M-4 34 C 18 34 40 80 60 104 L 66 100 L 66 130 L -4 130 Z" fill="${th.groundDark}"/>
    <path d="M-4 34 C 18 34 40 80 60 104 L 66 100" fill="none" stroke="${th.accent}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M84 130 L84 116 C110 110 135 116 160 110 L160 130Z" fill="${th.ground}"/>
    <g transform="translate(136 90)"><rect x="0" y="0" width="2.5" height="24" fill="#fff"/><path d="M2.5 0h13v9h-13z" fill="#111"/><path d="M2.5 0h4.3v4.5H2.5zM11.2 0h4.3v4.5h-4.3zM6.8 4.5h4.4V9H6.8z" fill="#fff"/></g>
    ${moo ? MINI_COW : `<g transform="translate(76 66) rotate(-14)"><rect x="-9" y="-4" width="18" height="6" rx="2" fill="${th.accent}" stroke="#0d1230" stroke-width="1.4"/><circle cx="-5.5" cy="2.5" r="2.6" fill="#0d1230"/><circle cx="5.5" cy="2.5" r="2.6" fill="#0d1230"/></g>`}
  </svg>`;
}

// a one-line hint of what makes a stage different (shown under the name)
export function trackTag(t) {
  const g = t.gravity || 1;
  if (g <= 0.35) return 'Ultra low G';
  if (g < 0.9) return 'Low G';
  if (t.grip && t.grip < 0.8) return 'Slippery';
  if (t.grip && t.grip < 1) return 'Soft ground';
  return '';
}

export function createTracks(app) {
  const grid = $('#track-grid');
  const eraBox = $('#track-era');
  let view = 'earth';             // the tab being looked at: the saved era ('earth' | 'sky' | 'moo'), or a peek at the locked Sky gate (never saved)

  // v4.0: the Earth / Sky tabs (Sky only when the Sky Era has tracks on this device); a locked Sky tab shows the gate + the Sky Road.
  // v4.3: a third tab, Moo, always open (no gate); the tab is remembered like the others
  function renderEra() {
    eraBox.hidden = false;
    eraBox.replaceChildren();
    const locked = !skyUnlocked(app.save);
    for (const [era, text] of [['earth', 'Earth'], ...(skyAvailable() ? [['sky', 'Sky']] : []), ['moo', 'Moo']]) {
      const on = view === era;
      const b = h('button', { class: `era-tab ${era}${on ? ' on' : ''}${era === 'sky' && locked ? ' locked' : ''}`, role: 'tab', 'aria-selected': String(on), 'data-era': era, 'data-sfx': '' },
        era === 'sky' && locked ? h('span', { class: 'era-lock', html: icon('lock') }) : null, text);
      b.addEventListener('click', () => {
        if (era === 'sky' && locked) view = 'sky';
        else { view = era; if (app.setEra) app.setEra(era); }
        render();
      });
      eraBox.append(b);
    }
  }

  function renderGate() {
    const n = skyRoadSteps(app.save);
    grid.append(h('div', { class: 'card sky-gate-card', id: 'sky-gate-card', 'data-steps': String(n) },
      h('div', { class: 'sg-art', html: miniRoadSvg(n) }),
      h('div', { class: 'sg-text' },
        h('div', { class: 'sg-title' }, h('span', { html: icon('lock') }), 'The Sky Gate'),
        h('div', { class: 'sg-road' }, `Sky Road ${n} / ${SKY_ROAD_STEPS}`),
        h('p', {}, 'Two ways in: finish each day\'s mission to walk the road to the gate, or beat every Earth track. Earth is open all the time.')),
      h('button', { class: 'btn btn-sm btn-green', id: 'sky-gate-back', 'data-sfx': '', onclick: () => { view = 'earth'; render(); } }, 'Back to Earth')));
  }

  function render() {
    const s = app.save;
    if (!skyAvailable() && view === 'sky') view = 'earth';
    renderEra();
    grid.innerHTML = '';
    grid.dataset.era = view;
    if (view === 'sky' && !skyUnlocked(s)) { renderGate(); app.refreshCash(); return; }
    const list = view === 'sky' ? skyTracks() : view === 'moo' ? mooTracks() : TRACKS;
    let newest = null;
    list.forEach((t, i) => {
      const unlocked = isUnlocked(s, t.id);
      const best = s.best[t.id] || 0;
      const cleared = best >= t.finish || list.some((x) => x.unlockedBy === t.id && isUnlocked(s, x.id));
      const tag = trackTag(t);
      const card = h('button', { class: 'card track-card' + (unlocked ? '' : ' locked'), 'data-track': t.id, 'aria-label': `${t.name}${unlocked ? '' : ' (locked)'}` },
        h('div', { class: 'track-art', html: trackArt(t) + (unlocked ? '' : `<div class="lock">${icon('lock')}<span>Finish ${trackById(t.unlockedBy).name}</span></div>`) }),
        h('div', { class: 'track-info' },
          h('div', { class: 'track-num' }, `${view === 'sky' ? 'Sky' : view === 'moo' ? 'Moo' : 'Stage'} ${String(i + 1).padStart(2, '0')}${tag ? ` · ${tag}` : ''}`),
          h('div', { class: 'track-name' }, t.name),
          h('div', { class: 'track-stat' }, h('span', {}, 'Finish'), h('b', {}, `${money(t.finish)} m`)),
          h('div', { class: 'track-stat' }, h('span', {}, 'Best'), h('b', {}, best ? `${money(best)} m` : '—')),
          h('div', { class: 'track-bar' }, h('i', { style: { width: Math.min(100, (best / t.finish) * 100) + '%' } }))),
        cleared ? h('span', { class: 'cleared' }, 'Cleared') : null);
      card.addEventListener('click', () => {
        if (!unlocked) { app.audio.error(); app.toast(`Locked: finish ${trackById(t.unlockedBy).name} first`); return; }
        s.selectedTrack = t.id;
        app.persist();
        app.startRun({ trackId: t.id });
      });
      grid.append(card);
      if (unlocked && !cleared) newest = newest || card;
      if (unlocked && t.id === s.selectedTrack) newest = card;
    });
    app.refreshCash();
    if (view === 'moo' && mooIntroDue(s) && app.showMooIntro) app.showMooIntro();      // v4.3: the silly intro card, once per child
    // the stage the player is working on comes into view (the grid scrolls once it is longer than the screen)
    if (newest && typeof newest.scrollIntoView === 'function') {
      try { newest.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) { /* older engines */ }
    }
  }
  return { show() { view = currentEra(app.save); render(); }, hide() {}, render, get view() { return view; } };
}
