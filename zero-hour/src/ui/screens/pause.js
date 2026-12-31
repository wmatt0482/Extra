// Pause (stream UI): opens on Esc or whenever the browser releases the mouse during play. Resume needs a click
// or Enter, because browsers only hand the mouse back on a real gesture (and never on Esc).
import { el } from '../../core/util.js';
import { navItem, hints, caps } from '../dom.js';
import { fullscreen } from '../fullscreen.js';
import { clock12, activeMission, objectives, zoneName, missionTag } from '../data.js';

export default {
  id: 'pause',
  playMode: 'paused',
  build({ G, ui }, p) {
    const hint = el('div', { class: 'zh-caps zh-pause-hint', 'aria-live': 'polite' }, p.hint ? 'Click Resume or press Enter to capture the mouse' : '');
    const nav = el('nav', { class: 'zh-nav', 'aria-label': 'Pause menu' });
    const card = el('aside', { class: 'zh-pause-card' });

    async function restart() {
      if (!(await ui.confirm('Go back to the last checkpoint? Anything since then is lost.', { title: 'Load checkpoint', yes: 'Load' }))) return;
      if (G.missions?.active && G.missions.restartCheckpoint) G.missions.restartCheckpoint(); else G.checkpoints.load();
      ui.resume();
    }
    async function restartMission() {
      if (!(await ui.confirm('Start this mission again from its beginning?', { title: 'Restart mission', yes: 'Restart' }))) return;
      G.missions.restart(); ui.resume();
    }
    async function quit() {
      if (!(await ui.confirm('Progress is saved at the last checkpoint.', { title: 'Quit to title?', yes: 'Quit' }))) return;
      ui.quitToTitle();
    }
    function paint() {
      const items = [navItem('Resume', () => ui.resume(), { primary: true, id: 'resume' })];
      items.push(navItem('Map', () => ui.open('map'), { id: 'map', sub: G.input.label('map') }));
      if (G.missions) items.push(navItem('Journal', () => ui.open('journal'), { id: 'journal', sub: G.input.label('journal') }));
      if (G.weapons || G.inventory || G.abilities) items.push(navItem('Inventory', () => ui.open('inventory'), { id: 'inventory', sub: G.input.label('inventory') }));
      items.push(navItem('Settings', () => ui.open('settings'), { id: 'settings' }));
      if (fullscreen.available) items.push(navItem(fullscreen.on ? 'Leave fullscreen' : 'Fullscreen', () => fullscreen.toggle(), { id: 'fullscreen' }));
      items.push(el('div', { class: 'zh-nav-gap' }));
      if (G.checkpoints?.load && G.checkpoints.last) items.push(navItem('Load checkpoint', restart, { id: 'checkpoint' }));
      if (G.missions?.restart && G.missions.active) items.push(navItem('Restart mission', restartMission, { id: 'restart' }));
      items.push(navItem('Quit to title', quit, { id: 'quit' }));
      nav.replaceChildren(...items);

      const m = activeMission(G), obj = objectives(G);
      const zone = G.world?.zoneAt && G.player?.pos ? zoneName(G, G.world.zoneAt(G.player.pos)) : '';
      card.replaceChildren(
        caps(m ? `${missionTag(m)}${m.clock ? ' \u00a0/\u00a0 ' + clock12(m.clock) : ''}` : 'Free roam', 'amber'),
        el('h2', { class: 'zh-h2' }, m ? m.title : 'The Breakwater'),
        obj.length ? el('ul', { class: 'zh-objlist' }, obj.map((o) => el('li', { class: (o.done ? 'done ' : '') + (o.optional ? 'opt' : o.task ? 'task' : '') + (o.failed ? ' failed' : '') }, el('span', null, o.text, o.optional ? el('small', null, 'Optional') : null)))) : el('p', { class: 'zh-p' }, 'No active objective.'),
        zone ? el('dl', { class: 'zh-kv', style: { marginTop: '.6em' } }, el('dt', null, 'Location'), el('dd', null, zone), el('dt', null, 'Operative'), el('dd', null, G.save.active()?.name || 'Relay')) : null);
    }
    const unwatch = fullscreen.watch(() => { paint(); nav.querySelector('[data-id="fullscreen"]')?.focus(); });
    paint();
    const root = el('div', { class: 'zh-pause' }, el('div', { class: 'zh-scrim play' }),
      el('div', { class: 'zh-stage' },
        el('div', { class: 'zh-pause-main' }, el('div', null, caps('Zero Hour', 'amber'), el('h1', { class: 'zh-h1', style: { marginTop: '.35em' } }, 'Paused')), nav, hint),
        card,
        el('div', { class: 'zh-title-foot' }, hints([['\u2191\u2193', 'Select'], ['Enter', 'Confirm'], ['Esc', 'Resume']]), el('span'))));
    return { root, onShow: paint, destroy: unwatch, focus: () => nav.querySelector('button'), setHint(t) { hint.textContent = t || ''; } };
  },
};
