// Credits (stream UI): the game, the technology it stands on, and third-party attribution read from
// assets/attribution.json (plus the audio stream's fragment) when those files exist. Rolls slowly like film
// credits; any scroll input takes over.
import { el } from '../../core/util.js';
import { frame, hints, caps, fill } from '../dom.js';
import { reducedMotion } from '../a11y.js';

let cache = null;       // attribution rows, fetched once

/** 'Author \u00b7 Source', without repeating a source the author line already names. */
function byline(r) {
  const a = r.author || '', src = r.source || '';
  return src && !a.toLowerCase().includes(src.toLowerCase()) ? [a, src].filter(Boolean).join(' \u00b7 ') : a || src;
}

async function loadAttribution(G) {
  if (cache) return cache;
  const rows = [];
  for (const file of ['attribution.json', 'attribution.d/audio.json']) {
    try {
      const res = await fetch(G.assets.url(file), { cache: 'no-cache' });
      if (!res.ok) continue;
      const json = await res.json();
      for (const r of Array.isArray(json) ? json : json.items || json.assets || []) if (r && (r.title || r.file)) rows.push(r);
    } catch { /* optional */ }
  }
  // one line per work: many files often share a title, author and licence
  const seen = new Map();
  for (const r of rows) {
    const k = `${r.title || r.file}|${r.author || ''}|${r.license || ''}`;
    if (!seen.has(k)) seen.set(k, { title: r.title || r.file, author: r.author || '', source: r.source || '', license: r.license || '', url: r.url || '' });
  }
  cache = [...seen.values()].sort((a, b) => a.license.localeCompare(b.license) || a.title.localeCompare(b.title));
  return cache;
}

export default {
  id: 'credits',
  build({ G, ui }) {
    const third = el('section');
    const roll = el('div', { class: 'zh-credits' },
      el('section', null, el('div', { class: 'zh-logo', 'aria-label': 'Zero Hour' }, 'ZERO ', el('span', null, 'HOUR')), caps('Port Calder \u00a0\u00b7\u00a0 The Breakwater')),
      el('section', null, caps('The game', 'amber'),
        el('p', { class: 'zh-p' }, 'ZERO HOUR is an original game. Port Calder, the Breakwater, the HELIX Grid, Castellan Automation and everyone on the radio are fictional. Any resemblance to real places, companies or people is a coincidence.'),
        el('p', { class: 'zh-p' }, 'Designed, written, built and tested by a team of AI agents working as one studio, under human direction.')),
      el('section', null, caps('Disciplines', 'amber'),
        el('dl', null, ...[['Creative direction', 'Story, world and tone'], ['Game design', 'Missions, combat, progression'], ['Graphics', 'Rendering, lighting, materials'], ['Environment', 'The Breakwater district'], ['Machines', 'Castellan security units'],
          ['Gameplay', 'Movement, weapons, abilities, AI'], ['Learning design', 'The adaptive math engine and LINK puzzles'], ['Audio', 'Score, ambience and effects'], ['Interface', 'Menus, HUD and this page'], ['Quality', 'Playtesting and performance']]
          .flatMap(([a, b]) => [el('dt', null, a), el('dd', null, b)]))),
      el('section', null, caps('Built with', 'amber'),
        el('dl', null, el('dt', null, 'three.js'), el('dd', null, 'MIT licence \u00a0\u00b7\u00a0 three.js authors'), el('dt', null, 'three-mesh-bvh'), el('dd', null, 'MIT licence \u00a0\u00b7\u00a0 Garrett Johnson'))),
      third,
      el('section', null, caps('For the player', 'amber'), el('p', { class: 'zh-p' }, 'Thank you for bringing the lights back.')));
    const box = el('div', { class: 'zh-scroll', tabindex: '0', 'aria-label': 'Credits', style: { display: 'grid' } }, roll);
    let auto = !reducedMotion(), hold = 1.6, pos = 0;
    const takeOver = () => { hold = 5; pos = box.scrollTop; };
    box.addEventListener('wheel', takeOver, { passive: true }); box.addEventListener('pointerdown', takeOver); box.addEventListener('keydown', takeOver);

    loadAttribution(G).then((rows) => {
      if (!rows.length) { fill(third, caps('Assets', 'amber'), el('p', { class: 'zh-p' }, 'Third-party asset credits are listed in assets/attribution.json with the build.')); return; }
      fill(third, caps('Third-party assets', 'amber'),
        el('p', { class: 'zh-p' }, 'Used under their licences, with thanks to the people who share their work.'),
        el('ul', { class: 'zh-attr' }, rows.map((r) => el('li', null, el('b', null, r.title), el('span', null, byline(r)), el('em', null, r.license)))));
    });

    const f = frame({ title: 'Credits', side: caps('v' + (G.version || '0')), body: box, foot: hints([['Esc', 'Back', () => ui.close()], [['PgUp', 'PgDn'], 'Scroll']]) });
    return {
      root: el('div', null, el('div', { class: 'zh-scrim' }), f.root),
      focus: () => box,
      update(dt) {
        if (!auto) return;
        if (hold > 0) { hold -= dt; pos = box.scrollTop; return; }
        const em = parseFloat(getComputedStyle(box).fontSize) || 16;
        pos += em * 1.5 * dt; box.scrollTop = pos;
        if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) auto = false;
      },
    };
  },
};
