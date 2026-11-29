// Slideways engine and tyre sound, copied from the game (src/game/04_sound.js in daren-stanley/Slideways) so the diorama sounds like the game.
// Only change: the exhaust bang on a gear change is switched by opts.bangsOn (the game reads P.bangs). Re-copy when the game's sound changes.
// Slideways sound: synthesised engine (4 notes, fixed speed-window gearbox) and tyre screech. Web Audio only, no files.
// Same code runs in the game (AudioContext) and in the offline previews (OfflineAudioContext).
// update(state, t) is called at frame rate with state = { v: forward speed m/s, thr 0..1, slip degrees, skid: bool (skid marks
// being laid), brakeSkid: bool (straight-line braking skid), on: bool } and t = the context time to apply it at.

// Note 1 (Deep) and note 4 (the old High-mid, now the screamer) were picked by ear; notes 2 and 3 sit a third and two thirds of the
// way between them in every setting, except the firing rate, which uses real engines (straight six, five cylinder) instead of 3.33 and 2.67.
const SFX_ENDS = [
  // k: firing pulses per crank revolution (4 = V8, 3 = six, 2.5 = five, 2 = four); h*: harmonic levels; am: lumpiness; lp: filter (Hz) = lp0 + lpK * rpm
  { name: 'Deep',   k: 4, redline: 6800, sub: 0.55, h1: 0.50, h2: 0.16, h3: 0.00, sq: 0.00, am: 0.38, amDiv: 4, lp0: 240, lpK: 0.10, q: 1.0, drive: 2.2, noise: 0.025 },
  { name: 'Scream', k: 2, redline: 7600, sub: 0.12, h1: 0.55, h2: 0.38, h3: 0.18, sq: 0.10, am: 0.12, amDiv: 2, lp0: 800, lpK: 0.42, q: 2.2, drive: 4.0, noise: 0.045 }
];
const sfxBlend = (f, name, k) => { const A = SFX_ENDS[0], B = SFX_ENDS[1], o = { name: name }; for (const key in A) if (typeof A[key] === 'number') o[key] = A[key] + (B[key] - A[key]) * f; o.k = k; o.redline = Math.round(o.redline / 50) * 50; return o; };
const SFX_NOTES = [SFX_ENDS[0], sfxBlend(1 / 3, 'Low-mid', 3), sfxBlend(2 / 3, 'High-mid', 2.5), SFX_ENDS[1]];
const SFX_IDLE = 1100, SFX_HYST = 6 / 3.6;   // idle rpm; downshift 6 km/h below the upshift point (v2.62, was 3)

// speed the car can actually reach on the flat: accel * (1 - v / top) = drag * v + rolling
function sfxVmax(P, K) { return (P.accel - K.rolling) / (P.accel / P.topSpeed + K.drag); }
// end of each gear's window (m/s): top gear ends 2% above the reachable top speed; spacing (i/n)^0.8 like a real close-ratio box
function sfxGearTops(vmax, n) { const out = []; for (let i = 1; i <= n; i++) out.push(vmax * 1.02 * Math.pow(i / n, 0.8)); return out; }

function makeGearbox(tops, redline) {
  const G = { gear: 1, tops: tops, redline: redline, shifted: 0 };
  G.update = (v) => {
    const s = Math.abs(v), n = tops.length, g0 = G.gear;
    while (G.gear < n && s > tops[G.gear - 1]) G.gear++;
    while (G.gear > 1 && s < tops[G.gear - 2] - SFX_HYST) G.gear--;
    G.shifted = G.gear - g0;
    return G.gear;
  };
  G.rpm = (v) => v < -0.5 ? Math.max(SFX_IDLE, redline * Math.min(1, -v / 14)) : Math.max(SFX_IDLE, Math.min(redline, redline * Math.abs(v) / tops[G.gear - 1]));
  return G;
}

function makeSfx(ctx, dest, opts) {
  const S = { ctx: ctx, note: SFX_NOTES[(opts.note || 3) - 1], vol: opts.vol === undefined ? 0.8 : opts.vol };
  const nyq = ctx.sampleRate / 2;
  // shared white noise
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
  let seed = 12345; for (let i = 0; i < nd.length; i++) { seed = (seed * 16807) % 2147483647; nd[i] = seed / 1073741823.5 - 1; }
  const noiseSrc = () => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; return s; };
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -3; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.12; comp.connect(dest);   // keeps bangs loud without clipping
  const master = ctx.createGain(); master.gain.value = S.vol; master.connect(comp);
  let rs = 777; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  // exhaust bang on every gear change: one bassy bang (a deep falling thump plus a dark burst of exhaust noise);
  // a downshift gets the same bang at double length. The thump also has an octave above it, so small phone speakers still give the bass.
  // a recorded bang (opts.bangs = { up, down } AudioBuffers) replaces the synthesised one when given; it sits mostly in the
  // 150-2000 Hz range, which phone speakers play (the synthesised thump was mostly below 150 Hz and inaudible on a phone)
  const onset = (b) => { const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 0.02) return Math.max(0, i / b.sampleRate - 0.002); return 0; };
  const B = opts.bangs ? { up: opts.bangs.up, ou: onset(opts.bangs.up) } : null;
  S.bangGain = opts.bangGain === undefined ? 0.64 : opts.bangGain;   // 0.4 x the first sample level (1.6)
  S.downK = opts.downK === undefined ? 0.7 : opts.downK;   // downshift bangs at 0.7 of the upshift level
  const bang = (t, down) => {
    if (B) {   // upshift: the bang once; downshift: the same bang twice in quick succession (0.12 s apart)
      for (const dt of down ? [0, 0.12] : [0]) { const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = B.up; g.gain.value = S.bangGain * (down ? S.downK : 1); src.connect(g); g.connect(master); src.start(t + dt, B.ou); }
      return;
    }
    const L = down ? 2 : 1, src = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 0.9;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(2.2, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16 * L);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, rnd() * 1.5); src.stop(t + 0.18 * L);
    for (const [mul, lvl] of [[1, 3.2], [2, 1.1]]) {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(115 * mul, t); o.frequency.exponentialRampToValueAtTime(38 * mul, t + 0.16 * L);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(lvl, t + 0.004); og.gain.exponentialRampToValueAtTime(0.001, t + 0.24 * L);
      o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.26 * L);
    }
  };

  // ---- engine ----
  const N = S.note;
  const mix = ctx.createGain(); mix.gain.value = 1;
  const amp = ctx.createGain(); amp.gain.value = 1 - N.am;               // lumpy combustion: amplitude wobble at a fraction of the firing rate
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.type = 'sine'; lfoG.gain.value = N.am; lfo.connect(lfoG); lfoG.connect(amp.gain);
  const shaper = ctx.createWaveShaper(); { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(x * N.drive) / Math.tanh(N.drive); } shaper.curve = c; }
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = N.q;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 28;   // keep phone speakers out of sub-bass
  const dip = ctx.createGain(); dip.gain.value = 1;        // gear-change dip
  const eng = ctx.createGain(); eng.gain.value = 0;        // throttle volume
  mix.connect(amp); amp.connect(shaper); shaper.connect(lp); lp.connect(hp); hp.connect(dip); dip.connect(eng); eng.connect(master);
  const oscs = [];
  const osc = (type, mult, lvl) => { if (!lvl) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = lvl * 0.5; o.connect(g); g.connect(mix); oscs.push({ o: o, m: mult }); };
  osc('square', 0.5, N.sub); osc('sawtooth', 1, N.h1); osc('sawtooth', 2, N.h2); osc('sawtooth', 3, N.h3); osc('square', 1, N.sq);
  const intake = noiseSrc(), ibp = ctx.createBiquadFilter(), ig = ctx.createGain(); ibp.type = 'bandpass'; ibp.Q.value = 0.8; ig.gain.value = 0;
  intake.connect(ibp); ibp.connect(ig); ig.connect(shaper);

  // ---- tyres: two squealing bands of noise with a slow wobble ----
  const tyre = noiseSrc(), b1 = ctx.createBiquadFilter(), b2 = ctx.createBiquadFilter(), g2 = ctx.createGain(), tg = ctx.createGain();
  b1.type = b2.type = 'bandpass'; b1.Q.value = 5; b2.Q.value = 9; g2.gain.value = 0.7; tg.gain.value = 0;
  tyre.connect(b1); tyre.connect(b2); b2.connect(g2); b1.connect(tg); g2.connect(tg); tg.connect(master);
  const wob = ctx.createOscillator(), wg = ctx.createGain(); wob.frequency.value = 6.5; wg.gain.value = 70; wob.connect(wg); wg.connect(b1.frequency); wg.connect(b2.frequency);

  S.gb = opts.gb || makeGearbox(opts.tops, opts.redline || N.redline);   // the game passes its own gearbox (it also drives the exhaust flames)
  S.rpm = SFX_IDLE; S.tyreLvl = 0;
  const t0 = opts.t0 || 0;
  [lfo, intake, tyre, wob].forEach((n) => n.start(t0)); oscs.forEach((o) => o.o.start(t0));
  S.stop = () => { [lfo, intake, tyre, wob].concat(oscs.map((o) => o.o)).forEach((n) => { try { n.stop(); } catch (e) {} }); try { comp.disconnect(); } catch (e) {} };

  S.update = (st, t) => {
    const gb = S.gb, gear = opts.gb ? gb.gear : gb.update(st.v);
    let rpm = gb.rpm(st.v);
    if (st.thr > 0 && st.v > 1) rpm = Math.min(gb.redline * 1.04, rpm * (1 + 0.15 * st.thr * Math.min(1, st.slip / 30)));   // revs flare in a drift
    if (!st.on) rpm = SFX_IDLE;
    const idleLift = Math.max(0, 1 - (rpm - SFX_IDLE) / 1500);   // phone speakers can't play the idle fundamental: open the filter a little at low revs
    S.rpm = rpm; S.gear = gear;
    const f = rpm / 60 * N.k;                                    // firing frequency
    for (const o of oscs) o.o.frequency.setTargetAtTime(f * o.m, t, 0.012);
    lfo.frequency.setTargetAtTime(f / N.amDiv, t, 0.012);
    lp.frequency.setTargetAtTime(Math.min(nyq * 0.9, N.lp0 * (1 + 0.6 * idleLift) + N.lpK * rpm), t, 0.02);
    ibp.frequency.setTargetAtTime(Math.min(nyq * 0.9, f * 4), t, 0.02);
    ig.gain.setTargetAtTime(N.noise * (0.3 + st.thr), t, 0.05);
    eng.gain.setTargetAtTime(st.on ? 0.55 * (0.45 + 0.55 * st.thr) * (1 + 0.5 * idleLift) : 0, t, 0.06);   // 0.55: headroom for the bangs   // quieter off the throttle
    if (gb.shifted) { const L = gb.shifted < 0 ? 2 : 1; dip.gain.setTargetAtTime(0.1, t, 0.006); dip.gain.setTargetAtTime(1, t + 0.09 * L, 0.035 * L); if (st.on && opts.bangsOn !== false) bang(t, gb.shifted < 0); }
    // tyres: only while skid marks are laid; louder with slip angle (braking skids: with speed); pitch rises with speed
    let lvl = 0;
    if (st.skid) lvl = st.brakeSkid && st.slip < 8 ? Math.min(1, Math.abs(st.v) / 30) : Math.max(0, Math.min(1, (st.slip - 5) / 30));
    lvl = lvl * lvl * (3 - 2 * lvl);
    const pitch = 1 + 0.15 * Math.max(0, Math.min(1, (Math.abs(st.v) - 8.3) / 47.3));
    b1.frequency.setTargetAtTime(1100 * pitch, t, 0.05); b2.frequency.setTargetAtTime(1750 * pitch, t, 0.05);
    tg.gain.setTargetAtTime(lvl * 0.9, t, lvl > S.tyreLvl ? 0.027 : 0.05);   // ~0.08 s in, ~0.15 s out
    S.tyreLvl = lvl;
  };
  S.setVolume = (v, t) => master.gain.setTargetAtTime(v, t, 0.1);
  return S;
}

// gearshift bang: "Hit someting" by freesound_community (Pixabay), trimmed
const BANG_B64 = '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';
const SFX_K = { drag: 0.12, rolling: 1.0 };   // same as the physics constants (drag, rolling resistance)

// each gear's window from a car's handling settings, as the game's gbSync()
function gearTops(S) { const n = Math.round(S.gears), vm = sfxVmax(S, SFX_K), tops = []; for (let i = 1; i <= n; i++) tops.push(vm * S.gearSpan * Math.pow(i / n, 0.8)); return tops; }
export { makeSfx, makeGearbox, gearTops, BANG_B64, SFX_IDLE };
