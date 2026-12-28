// v1.5 movie mode: everything that isn't the picture goes away (page buttons, name tags, boards, wrist panel, pointers), for recording clips.
// Phone / PC: a tap (or M / Esc) brings it all back; drag and pinch still move the camera, and the RC pads still work unseen.
// Headset: point at your left wrist, where the panel was, and press. The pages do their own hiding in onChange and read MV.on.
export function makeMovie(canvas, onChange) {
  const css = document.createElement('style');
  css.textContent = 'body.movie > *:not(canvas):not(#pads):not(#mvTip) { display: none !important; } body.movie #pads { opacity: 0; }' +
    '#mvTip { position: fixed; left: 50%; bottom: 12%; transform: translateX(-50%); padding: 9px 16px; border-radius: 20px; background: rgba(16,19,28,.85); color: #f3f1ea; font: 700 14px system-ui, sans-serif; pointer-events: none; transition: opacity .3s; }';
  document.head.append(css);
  let tip = null, full = false, d0 = null, many = false;
  const downs = new Set();
  const MV = {
    on: false, at: 0,
    fresh: () => MV.on && performance.now() - MV.at < 2500,   // the headset's panel says how to come back, then goes
    set(v, xr) {
      v = !!v; if (v === MV.on) return; MV.on = v; MV.at = performance.now(); document.body.classList.toggle('movie', v);
      if (tip) { tip.remove(); tip = null; }
      if (v && !xr) {
        const t = tip = document.createElement('div'); t.id = 'mvTip'; t.textContent = '🎬 Tap to finish'; document.body.append(t);
        setTimeout(() => { t.style.opacity = 0; }, 1300); setTimeout(() => { t.remove(); if (tip === t) tip = null; }, 1700);
        try { const p = !document.fullscreenElement && document.documentElement.requestFullscreen && document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (p) p.then(() => { full = true; if (!MV.on) leave(); }, () => {}); } catch (e) {}
      }
      if (!v) leave();
      onChange(v);
    },
  };
  const leave = () => { if (full && document.fullscreenElement) document.exitFullscreen().catch(() => {}); full = false; };
  addEventListener('fullscreenchange', () => { if (full && !document.fullscreenElement) { full = false; MV.set(false); } });
  addEventListener('keydown', (e) => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.repeat) return; if (MV.on && e.key === 'Escape') MV.set(false); else if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey) MV.set(!MV.on); });
  // a tap on the picture, not a drag or a pinch. The page's own tap handler sees MV.on still true and leaves the tap alone
  canvas.addEventListener('pointerdown', (e) => { downs.add(e.pointerId); if (downs.size > 1) many = true; else { many = false; d0 = [e.clientX, e.clientY, performance.now()]; } });
  canvas.addEventListener('pointercancel', (e) => { downs.delete(e.pointerId); d0 = null; });
  canvas.addEventListener('pointerup', (e) => { downs.delete(e.pointerId);
    if (MV.on && d0 && !many && d0[2] > MV.at && Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) < 8 && performance.now() - d0[2] < 450) setTimeout(() => MV.set(false)); });
  return MV;
}
