// PLACEHOLDER (v4.3 core agent): the art agent's real src/game/mooRender.js replaces this file at merge. Same exports as skyRender.js's
// createSkyBackdrop / drawSkyBackground (docs/V4.3-MOO.md section 3): a plain green gradient, no parallax.
//   createMooBackdrop(track, seed)                          -> bd (render.js / engine.js read bd.night, bd.theme, bd.style ...)
//   drawMooBackground(ctx, view, cam, bd, t, prog)          screen space; view = { W, H }, prog = 0..1 along the track
export function createMooBackdrop(track /* , seed */) {
  const theme = track.theme;
  const space = track.mooTheme === 'space';
  return { style: 'moo', mooTheme: track.mooTheme || 'pasture', night: space, planet: track.planet || 'none', P: 2400, far: [], mid: [], farW: [], midW: [], clouds: [], stars: [], theme, starK: 0 };
}
export function drawMooBackground(ctx, view, cam, bd /* , t, prog */) {
  const { W, H } = view;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, bd.theme.sky[0]);
  g.addColorStop(1, '#9be06a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
