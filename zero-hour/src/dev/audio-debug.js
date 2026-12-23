// Dev overlay for the audio stream. Loaded by src/audio/audio.js only when the URL has ?audiodev=1.
// Shows live voice counts, music and ambience state; number keys audition things without playing the game.
//   F7 toggle overlay    Alt+1..7 music state    Alt+Q/W/E/R/T/Y/U ambience zone    Alt+Z radio line    Alt+X explosion ahead
const MUSIC = ['title', 'explore', 'tension', 'combat', 'boss', 'victory', 'silence'];
const ZONES = { q: 'street', w: 'interior', e: 'underground', r: 'rooftop', t: 'waterfront', y: 'industrial', u: 'hall' };

/**
 * @param {object} G game context
 * @param {{ engine: object, ambience: object, director: object }} A audio internals
 */
export default function audioDebug(G, A) {
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:8px 10px;font:11px/1.35 ui-monospace,monospace;color:#bfe9ff;background:rgba(6,10,14,.78);border:1px solid #24323d;pointer-events:none;white-space:pre';
  document.body.appendChild(el);
  let shown = true;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'F7') { shown = !shown; el.style.display = shown ? '' : 'none'; return; }
    if (!e.altKey) return;
    const k = e.key.toLowerCase(), n = parseInt(k, 10);
    if (n >= 1 && n <= 7) G.audio.music.setState(MUSIC[n - 1]);
    else if (ZONES[k]) G.audio.ambience.setZone(ZONES[k]);
    else if (k === 'z') G.bus.emit('radio', { who: 'JUNO', id: 'juno', text: 'Relay, this is a test of the radio channel.', duration: 3 });
    else if (k === 'x') { const c = G.camera, L = A.engine.listener; G.bus.emit('noise', { kind: 'explosion', radius: 30, pos: { x: L.x + L.fx * 12, y: L.y, z: L.z + L.fz * 12 } }); void c; }
    else return;
    e.preventDefault();
  });
  setInterval(() => {
    if (!shown) return;
    const d = G.audio.debug(), v = d.voices, m = d.music;
    el.textContent = `AUDIO ${d.state} ${d.sampleRate} Hz  bank ${d.loaded}/${d.total}\n` +
      `voices  spatial ${v.spatialBusy}/${v.spatial}  flat ${v.flatBusy}/${v.flat}  loops ${d.loopsPlaying}/${d.loops}  hrtf ${d.hrtfInUse}/${d.hrtfBudget}\n` +
      `started ${d.started}  ended ${d.ended}  stolen ${d.stolen}  culled ${d.culled}  dropped ${d.dropped}  occluded ${d.occluded}\n` +
      `world ${d.worldOn ? 'on' : 'off'} (${d.mode})  slow ${d.slow}  reverb ${d.space}\n` +
      `music ${m.state}${m.pending ? ' -> ' + m.pending : ''}  bar ${m.bar}  (target ${m.target}, fight ${m.auto}${m.boss ? ', boss' : ''})\n` +
      `ambience ${d.ambience.kind}  emitters ${d.ambience.emitters}  robot loops ${d.enemyLoops}`;
  }, 250);
}
