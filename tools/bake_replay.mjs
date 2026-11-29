// Bake a Slideways replay diorama: the track's ground, road and scenery spots plus each run's car poses.
// The runs are re-driven with the game's own server kernel (the same code that verifies them), so the
// cars move exactly as they did in the game.
//   node tools/bake_replay.mjs /path/to/Slideways runs.json replays/touge.json
// runs.json: { key: 'touge', title, runs: [{ name, car, value (lap ms), ctrl (base64 recording), params (car_tunes), paint? }] }
// Each run keeps per frame: pose, speed, steer and input/skid flags (fl), plus its tyre-mark strips and its engine sound settings (snd).
// (the Slideways kernel must be built first: python3 -I tools/server/build_kernel.py in the game repo)
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const [SRC, IN, OUT] = process.argv.slice(2);
const job = JSON.parse(fs.readFileSync(IN, 'utf8'));
const HZ = 30, EVERY = 120 / HZ;                          // physics runs at 120 Hz; keep every 4th step

/* 1. the runs, through the server kernel */
const { kernel } = await import(path.resolve(SRC, 'supabase/functions/_shared/check.js'));
const T = kernel();
const NEW = ['yawResponse', 'yawSpeedTotal', 'yawNoFlip', 'tailYaw', 'tailThrottle', 'tailGrip', 'throttleGrip', 'throttleGripFade'];
const runs = [];
for (const R of job.runs) {
  for (const k in T.UI) if (/Night$/.test(k)) T.UI[k] = false;
  T.selectCar(R.car);
  const use = Object.assign({}, T.P, R.params); for (const k of NEW) if (R.params[k] === undefined) use[k] = T.DEFAULTS[k];
  Object.assign(T.P, use); T.loadTrack(job.key); Object.assign(T.P, use);
  const u = Buffer.from(R.ctrl, 'base64'), v = new DataView(u.buffer, u.byteOffset, u.byteLength), inp = T.inp;
  const f = { x: [], z: [], th: [], sl: [], v: [], vf: [], st: [], fl: [], s: [] };
  // fl bits: 1 throttle, 2 brake, 4 handbrake, 8 skid marks being laid (the game's emitFX rule), 16 straight-line braking skid
  const skidNow = () => { const c = T.car, braking = (inp.brake > 0.5 || inp.handbrake) && c.vf > 10, slipping = (c.sliding || braking) && c.speed > 6;
    return { skid: slipping && !c.onGrass, brakeSkid: braking && !c.sliding }; };
  const keep = () => { const c = T.car, k = skidNow(); f.x.push(c.x); f.z.push(c.z); f.th.push(c.th); f.sl.push(c.slipSigned || 0); f.v.push(c.speed); f.vf.push(c.vf); f.st.push(inp.steer); f.s.push(c.s);
    f.fl.push((inp.throttle ? 1 : 0) | (inp.brake ? 2 : 0) | (inp.handbrake ? 4 : 0) | (k.skid ? 8 : 0) | (k.brakeSkid ? 16 : 0)); };
  // tyre marks exactly as the game lays them: rear wheels (all four on AWD cars), a new point every 0.3 m while skidding
  const CS = T.CARS[R.car], nW = CS.awd ? 4 : 2, last = new Array(nW).fill(null), marks = [];
  const markStep = (step) => {
    const c = T.car, fx = Math.cos(c.th), fz = Math.sin(c.th), rx = -fz, rz = fx, on = skidNow().skid;
    for (let i = 0; i < nW; i++) {
      const tk = CS.width / 2 - 0.13, side = i % 2 === 0 ? -tk : tk, ra = i < 2 ? -CS.wheelbase / 2 : CS.wheelbase / 2;
      const wx = c.x + fx * ra + rx * side, wz = c.z + fz * ra + rz * side;
      if (!on) { last[i] = null; continue; }
      const L = last[i];
      if (!L) { last[i] = { x: wx, z: wz, strip: null, t: step }; continue; }
      if (Math.hypot(wx - L.x, wz - L.z) > 0.3) {
        if (!L.strip) { L.strip = { w: i, p: [L.x, L.z, L.t / 120] }; marks.push(L.strip); }
        L.strip.p.push(wx, wz, step / 120); L.x = wx; L.z = wz;
      }
    }
  };
  let n = 0; keep();
  for (let i = 0; i < u.length / 5; i++) {
    const c = v.getUint16(i * 5, true), q = v.getInt16(i * 5 + 2, true), b = v.getUint8(i * 5 + 4);
    inp.steer = q / 32767; inp.throttle = b & 1; inp.brake = (b >> 1) & 1; inp.handbrake = !!(b & 4); inp.reverse = !!(b & 8); inp.rookie = !!(b & 16);
    for (let k = 0; k < c; k++) { T.physStep(); n++; markStep(n); if (n % EVERY === 0) keep(); }
  }
  const laps = T.getRun().laps.map((L) => ({ end: L[0] / 120, t: Math.round(L[1] * 1000), drift: L[2] }));
  const ok = laps.some((L) => L.t === R.value);
  console.log(R.name.padEnd(10), R.car.padEnd(6), 'steps', n, 'laps', laps.map((L) => L.t).join(','), ok ? 'matches the board' : 'DOES NOT MATCH ' + R.value);
  if (!ok) process.exitCode = 1;
  const snd = { note: Math.round(use.engNote), gears: Math.round(use.gears), gearSpan: use.gearSpan, revLimit: use.revLimit, accel: use.accel, topSpeed: use.topSpeed, bangs: use.bangs === 0 ? 0 : 1 };
  runs.push({ name: R.name, car: R.car, paint: R.paint, value: R.value, laps, f, marks, snd });
}

/* 2. the track, through the game's test harness (full game code with stubbed graphics) */
const H = path.resolve(SRC, 'tests');
function U() { const f = function () {}; return new Proxy(f, { get(t, p) { if (p === Symbol.toPrimitive) return () => 1; if (p === 'then') return undefined; if (p === Symbol.iterator) return function* () {}; if (p in t) return t[p]; return (t[p] = U()); }, apply() { return U(); }, construct() { return U(); }, set() { return true; } }); }
globalThis.window = globalThis; globalThis.document = U(); globalThis.THREE = U();
globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.matchMedia = () => ({ matches: true });
globalThis.addEventListener = () => {}; globalThis.innerWidth = 844; globalThis.innerHeight = 390; globalThis.requestAnimationFrame = () => 0;
vm.runInThisContext(fs.readFileSync(path.join(H, 'run_phys.js'), 'utf8')); vm.runInThisContext(fs.readFileSync(path.join(H, 'run_game.js'), 'utf8'));
const G = globalThis.__test, Ph = globalThis.Phys;
G.loadTrack(job.key);
const sd = Ph.splineData(), gy = (x, z) => Ph.groundY(x, z);
const r2 = (a) => Math.round(a * 100) / 100;
// centreline every ~2 m: x, z, y, run-off width
const line = [];
for (let i = 0; i < sd.N; i += 2) { const p = sd.S[i]; line.push([r2(p[0]), r2(p[1]), r2(gy(p[0], p[1])), r2(sd.limAt ? sd.limAt(sd.cum[i] / sd.len) : 3)]); }
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (const p of sd.S) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
const M = 26, CELL = 2.5; x0 = Math.floor(x0 - M); x1 = Math.ceil(x1 + M); z0 = Math.floor(z0 - M); z1 = Math.ceil(z1 + M);
const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, hy = [], hd = [];
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const x = x0 + i * CELL, z = z0 + j * CELL, p = Ph.project(x, z);
  hy.push(r2(gy(x, z))); hd.push(Math.min(99, Math.round(p.d * 10) / 10));   // height, and distance from the centreline
}
// scenery: pines (and a few rocks) clear of the road and its run-off, deterministic
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const trees = [];
for (let k = 0; k < 2600 && trees.length < 420; k++) {
  const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), p = Ph.project(x, z), lim = sd.limAt ? sd.limAt(p.s / sd.len) : 3;
  if (p.d < sd.W / 2 + lim + 3.5) continue;
  if (p.d < sd.W / 2 + lim + 12 && rnd() < 0.55) continue;
  trees.push([r2(x), r2(z), r2(gy(x, z)), Math.round((0.7 + rnd() * 0.7) * 100) / 100, rnd() < 0.08 ? 1 : 0]);
}
const sp = Ph.startPose();
for (const R of runs) {
  R.f.y = R.f.x.map((x, i) => r2(gy(x, R.f.z[i])));
  // thin each strip to a point every ~0.9 m (plenty at diorama scale; keeps the file small), always keeping the ends
  for (const M of R.marks) { const p = M.p, t = [p[0], p[1], p[2]]; let lx = p[0], lz = p[1];
    for (let k = 3; k < p.length; k += 3) { const end = k === p.length - 3; if (end || Math.hypot(p[k] - lx, p[k + 1] - lz) >= 0.9) { t.push(p[k], p[k + 1], p[k + 2]); lx = p[k]; lz = p[k + 1]; } }
    M.p = t; }
  for (const M of R.marks) { const o = []; for (let k = 0; k < M.p.length; k += 3) o.push(r2(M.p[k]), r2(M.p[k + 1]), r2(gy(M.p[k], M.p[k + 1])), Math.round(M.p[k + 2] * 1000) / 1000); M.p = o; }
  // distance into the timed lap (negative before the line), for the running order
  const i0 = Math.round((R.laps[0].end - R.laps[0].t / 1000) * HZ), L = sd.len; let d = 0; R.f.d = new Array(R.f.s.length).fill(0);
  for (let i = i0 + 1; i < R.f.s.length; i++) { let ds = R.f.s[i] - R.f.s[i - 1]; if (ds > L / 2) ds -= L; else if (ds < -L / 2) ds += L; d += ds; R.f.d[i] = d; }
  d = 0; for (let i = i0 - 1; i >= 0; i--) { let ds = R.f.s[i + 1] - R.f.s[i]; if (ds > L / 2) ds -= L; else if (ds < -L / 2) ds += L; d -= ds; R.f.d[i] = d; }
}
const q = (a, d) => a.map((v) => Math.round(v * d) / d);
const out = {
  key: job.key, title: job.title, hz: HZ, len: Math.round(sd.len), W: sd.W,
  start: { x: r2(sp.x), z: r2(sp.z), th: r2(sp.th), y: r2(gy(sp.x, sp.z)) },
  line, grid: { x0, z0, cell: CELL, nx, nz, y: hy, d: hd }, trees,
  runs: runs.map((R) => ({ name: R.name, car: R.car, paint: R.paint, value: R.value, laps: R.laps, lapStart: Math.round((R.laps[0].end - R.laps[0].t / 1000) * 1000) / 1000,
    x: q(R.f.x, 100), z: q(R.f.z, 100), y: R.f.y, th: q(R.f.th, 1000), sl: q(R.f.sl, 100), v: q(R.f.v, 10), vf: q(R.f.vf, 10), st: q(R.f.st, 100), fl: R.f.fl, d: q(R.f.d, 10),
    snd: R.snd, marks: R.marks }))
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('wrote', OUT, Math.round(fs.statSync(OUT).size / 1024) + ' KB', 'grid', nx + 'x' + nz, 'trees', trees.length);
