// Dev-only overlay for mission scripters (play.html?dev=1&devhud=1), loaded by the campaign system.
// It shows what the real HUD will read from the campaign stream: the objective with tasks, optional objectives,
// counter and timer, world markers, the interact prompt, radio subtitles, toasts, credits and medkits, plus a
// one-line runtime readout. With the real HUD loaded only that readout is drawn. Keys: F9 skips the current step,
// F10 restores the last checkpoint.
import * as THREE from 'three';

const CSS = `
.cdev [hidden]{display:none!important}
.cdev-min > :not(.cdev-stat){display:none!important}
.cdev-min .cdev-stat{left:50%;bottom:4px;transform:translateX(-50%);font-size:11px;padding:3px 10px;opacity:.85}
.cdev{position:absolute;inset:0;pointer-events:none;font:500 14px/1.35 var(--zh-body,system-ui);color:#e6ebf0;text-shadow:0 1px 2px #000}
.cdev-obj{position:absolute;left:24px;top:22px;max-width:420px;background:rgba(10,13,17,.62);border-left:3px solid #ffb224;padding:10px 14px}
.cdev-obj h4{margin:0 0 4px;font:600 11px/1 var(--zh-display,system-ui);letter-spacing:.2em;color:#ffb224;text-transform:uppercase}
.cdev-obj .done{color:#5be38a}.cdev-obj .opt{color:#8d99a6;font-size:13px}.cdev-obj .fail{color:#ff4d3d;text-decoration:line-through}
.cdev-radio{position:absolute;left:50%;bottom:118px;transform:translateX(-50%);max-width:680px;background:rgba(10,13,17,.72);padding:8px 16px;text-align:center}
.cdev-radio b{letter-spacing:.14em;margin-right:8px}
.cdev-int{position:absolute;left:50%;top:58%;transform:translateX(-50%);background:rgba(10,13,17,.72);padding:6px 12px;border:1px solid #2a323c}
.cdev-int i{display:block;height:3px;background:#ffb224;margin-top:4px;transform-origin:left}
.cdev-toasts{position:absolute;right:24px;top:22px;display:grid;gap:6px;justify-items:end}
.cdev-toasts div{background:rgba(10,13,17,.72);padding:6px 12px;border-right:3px solid #5fd4ff}
.cdev-toasts .good{border-color:#5be38a}.cdev-toasts .warn{border-color:#ff4d3d}
.cdev-stat{position:absolute;left:24px;bottom:22px;background:rgba(10,13,17,.62);padding:6px 12px;font:500 12px/1.4 var(--zh-mono,monospace)}
.cdev-mk{position:absolute;transform:translate(-50%,-100%);font:600 11px/1.2 var(--zh-body,system-ui);text-align:center;white-space:nowrap}
.cdev-mk::before{content:'';display:block;width:12px;height:12px;margin:0 auto 3px;transform:rotate(45deg);border:2px solid currentColor;background:rgba(0,0,0,.35)}
.cdev-reboot{position:absolute;inset:0;display:grid;place-items:center;background:rgba(6,10,16,.82);font:600 26px/1 var(--zh-display,system-ui);letter-spacing:.3em;color:#5fd4ff}
.cdev-cross{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fff;opacity:.7}
`;
const KIND_COLOR = { objective: '#ffb224', optional: '#5fd4ff', enemy: '#ff4d3d', mission: '#5be38a', info: '#e6ebf0' };

export function install(G) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.className = 'cdev';
  root.innerHTML = '<div class="cdev-cross"></div><div class="cdev-obj" hidden></div><div class="cdev-radio" hidden></div><div class="cdev-int" hidden></div><div class="cdev-toasts"></div><div class="cdev-stat"></div><div class="cdev-reboot" hidden>REBOOTING</div>';
  G.uiRoot.appendChild(root);
  const $ = (c) => root.querySelector(c);
  const obj = $('.cdev-obj'), radio = $('.cdev-radio'), int = $('.cdev-int'), toasts = $('.cdev-toasts'), stat = $('.cdev-stat'), reboot = $('.cdev-reboot');
  const marks = [], v = new THREE.Vector3();
  let radioLeft = 0;
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function toast(text, kind = 'info') { const d = document.createElement('div'); d.className = kind; d.textContent = text; toasts.prepend(d); setTimeout(() => d.remove(), 4200); while (toasts.children.length > 6) toasts.lastChild.remove(); }

  G.bus.on('radio', (e) => { radio.hidden = false; radio.innerHTML = `<b style="color:${e.color || '#ffb224'}">${esc(e.who)}</b>${esc(e.text)}`; radioLeft = e.duration; });
  G.bus.on('radio:end', () => { radioLeft = Math.min(radioLeft, 0.3); });
  G.bus.on('ui:toast', (e) => toast(e.text, e.kind));
  G.bus.on('pickup', (e) => toast(e.label || e.kind, 'good'));
  G.bus.on('checkpoint', () => toast('Checkpoint', 'info'));
  G.bus.on('achievement', (e) => toast('Achievement: ' + e.title, 'good'));
  G.bus.on('mission:start', (e) => { if (!e.resumed) toast('Mission: ' + e.title, 'info'); });
  G.bus.on('mission:complete', (e) => toast(`Mission complete: ${e.title}${e.reward?.credits ? ' (+' + e.reward.credits + ' credits)' : ''}`, 'good'));
  G.bus.on('objective', (e) => { if (e.optional && e.done) toast('Optional complete: ' + e.text, 'good'); });
  addEventListener('keydown', (e) => { if (e.code === 'F9') { G.missions.skip(); e.preventDefault(); } else if (e.code === 'F10') { G.missions.restartCheckpoint(); e.preventDefault(); } });

  G.loop.add({
    name: 'campaign-devhud', always: true,
    update(dt) {
      root.classList.toggle('cdev-min', !!G.hud);               // with the real HUD loaded, only the state line is drawn
      const o = G.missions.objective;
      obj.hidden = !o;
      if (o) {
        let h = `<h4>${esc(o.roam ? 'Free roam' : `${o.title}  ${o.step + 1}/${o.steps}`)}</h4><div class="${o.done ? 'done' : ''}">${o.done ? '✓ ' : ''}${esc(o.text)}</div>`;
        for (const t of o.tasks) h += `<div class="${t.done ? 'done' : ''}">${t.done ? '✓' : '•'} ${esc(t.text)}</div>`;
        if (o.counter) h += `<div>${esc(o.counter.label)} ${o.counter.n} / ${o.counter.total}${o.counter.next > 0 ? ' · next in ' + Math.ceil(o.counter.next) + ' s' : ''}</div>`;
        if (o.timer) h += `<div>${esc(o.timer.label)} ${Math.ceil(o.timer.remaining)} s</div>`;
        for (const p of o.optional) h += `<div class="opt ${p.done ? 'done' : p.failed ? 'fail' : ''}">${p.done ? '✓' : '◦'} Optional: ${esc(p.text)}</div>`;
        if (o.hint) h += `<div class="opt">Hint: ${esc(o.hint)}</div>`;
        if (obj.dataset.h !== h) { obj.dataset.h = h; obj.innerHTML = h; }
      }
      if (radioLeft > 0) { radioLeft -= dt; if (radioLeft <= 0) radio.hidden = true; }
      const t = G.interact.target;
      int.hidden = !t;
      if (t) { const h = `[${esc(t.key)}] ${esc(t.prompt)}${t.hold ? `<i style="transform:scaleX(${t.progress.toFixed(2)})"></i>` : ''}`; if (int.dataset.h !== h) { int.dataset.h = h; int.innerHTML = h; } }
      reboot.hidden = !G.checkpoints.rebooting;
      // markers
      const ms = G.missions.markers, cam = G.camera, w = innerWidth, hh = innerHeight;
      while (marks.length < ms.length) { const d = document.createElement('div'); d.className = 'cdev-mk'; root.appendChild(d); marks.push(d); }
      for (let i = 0; i < marks.length; i++) {
        const d = marks[i], m = ms[i];
        if (!m || !m.visible || !cam) { d.hidden = true; continue; }
        v.copy(m.pos); v.y += m.kind === 'enemy' ? 0.4 : 1.2; v.project(cam);
        const behind = v.z > 1;
        let x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * hh;
        if (behind) { x = w - x; y = hh - 40; }
        x = Math.max(30, Math.min(w - 30, x)); y = Math.max(40, Math.min(hh - 30, y));
        d.hidden = false; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.color = KIND_COLOR[m.kind] || '#ffb224';
        const txt = `${m.label ? m.label + ' ' : ''}${Math.round(m.distance)} m`; if (d.textContent !== txt) d.textContent = txt;
      }
      const p = G.player, wpn = G.weapons?.current, dbg = G.missions.debug();
      const line = `HP ${p ? Math.round(p.health) : '-'} SH ${p ? Math.round(p.shield) : '-'} | ${wpn ? `${wpn.name} ${wpn.ammo}/${Number.isFinite(wpn.reserve) ? wpn.reserve : '∞'}` : 'no weapon'} | credits ${G.economy.credits} | medkits ${G.inventory.count('medkit')} | cores ${G.charge.cores}/${G.charge.max}\n`
        + (dbg.roam ? `free roam, next: ${dbg.next || 'none'}` : `${dbg.id} step ${dbg.step} "${dbg.stepId}" t=${dbg.stepTime} cond=${dbg.cond} ${dbg.groups.join(' ')} ${dbg.waves.join(' ')} ${dbg.optional.join(' ')}`) + '   [F9 skip step] [F10 checkpoint]';
      if (stat.textContent !== line) { stat.style.whiteSpace = 'pre'; stat.textContent = line; }
    },
  });
}
