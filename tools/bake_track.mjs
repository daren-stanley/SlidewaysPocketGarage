// Bake the diorama base for Slideways tracks: ground, road (with its real width each side), run-off, scenery spots and the
// centreline with its distance along the lap (s), so a car's height can be read from its s. Cars come separately (live from
// the `diorama` function, or tools/bake_runs.mjs for a local file).
//   node tools/bake_track.mjs /path/to/Slideways [track ...]      (default: every released track; writes tracks/<track>.json + tracks/index.json)
// (the game's test harness must be built first: python3 -I tests/mkrun.py in the game repo)
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const [SRC, ...want] = process.argv.slice(2);
const TITLE = { oval: 'Stadium', touge: 'Mountain Pass', forest: 'Green Forest', akiba: 'Akihabara', cr_up: 'Český Ráj uphill', cr_down: 'Český Ráj downhill',
  hr_up: 'Haruna uphill', hr_down: 'Haruna downhill', ridge: 'The Ridge', pigeon: 'Pigeon Corner', oni: 'Gravel Trap', midlake: 'Midlake', pandora: 'Lap-Land',
  cg2_up: 'Cheese Valley uphill', cg2_down: 'Cheese Valley downhill', sakura06: 'Sakura Loop', farmer: 'Big Farmer', yokohama3: 'Yokohama Bay' };
// board key prefix (cr2_ for Český Ráj) and whether it has a night version
const KEY = { cr_up: 'cr2_up', cr_down: 'cr2_down' };
const NIGHT = new Set(['oval', 'pandora', 'midlake', 'oni', 'pigeon', 'ridge', 'touge', 'forest', 'cr_up', 'cr_down', 'hr_up', 'hr_down', 'cg2_up', 'cg2_down', 'sakura06', 'farmer', 'yokohama3']);
const THEME = { pandora: 'snow', akiba: 'city', oni: 'quarry', sakura06: 'sakura', oval: 'oval', midlake: 'lake' };
const tracks = want.length ? want : Object.keys(TITLE);

const H = path.resolve(SRC, 'tests');
function U() { const f = function () {}; return new Proxy(f, { get(t, p) { if (p === Symbol.toPrimitive) return () => 1; if (p === 'then') return undefined; if (p === Symbol.iterator) return function* () {}; if (p in t) return t[p]; return (t[p] = U()); }, apply() { return U(); }, construct() { return U(); }, set() { return true; } }); }
globalThis.window = globalThis; globalThis.document = U(); globalThis.THREE = U();
globalThis.localStorage = { getItem: () => null, setItem: () => {} }; globalThis.matchMedia = () => ({ matches: true });
globalThis.addEventListener = () => {}; globalThis.innerWidth = 844; globalThis.innerHeight = 390; globalThis.requestAnimationFrame = () => 0;
vm.runInThisContext(fs.readFileSync(path.join(H, 'run_phys.js'), 'utf8')); vm.runInThisContext(fs.readFileSync(path.join(H, 'run_game.js'), 'utf8'));
const G = globalThis.__test, Ph = globalThis.Phys;
// Stadium (track id oval) is a capsule in the physics, with no spline: the same facts, made from its own centreline (s = 0 on the line)
function capsule() {
  const C = Ph.TRACK, len = Ph.PTOT, N = Math.round(len / 2), S = [], cum = [];
  for (let i = 0; i < N; i++) { const p = Ph.centerPoint(len * i / N); S.push([p.x, p.z]); cum.push(len * i / N); }
  return { S, cum, N, len, W: C.W, limAt: () => C.LIM, margin: [69, 76] };   // the board reaches past the stands (back wall 109 m from the axis, roof posts, the far mast)
}
const r2 = (a) => Math.round(a * 100) / 100;
const index = [];
fs.mkdirSync('tracks', { recursive: true });
for (const tr of tracks) {
  G.loadTrack(tr);
  const sd = Ph.splineData() || capsule(), gy = (x, z) => Ph.groundY(x, z), u = (s) => s / sd.len;
  const half = (s, side) => sd.halfSide ? sd.halfSide(u(s), side) : sd.halfAt ? sd.halfAt(u(s)) : sd.W / 2;
  // which side of the centreline is +off: test one point to the left of the direction of travel
  const p0 = sd.S[0], p1 = sd.S[2], tl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), lx = -(p1[1] - p0[1]) / tl, lz = (p1[0] - p0[0]) / tl;
  const offL = Ph.project(p0[0] + lx * 2, p0[1] + lz * 2).off >= 0 ? 1 : -1;
  // centreline every ~2 m: x, z, y, run-off, s, half-width to the left, to the right
  const line = [], step = Math.max(1, Math.round(2 / (sd.len / sd.N)));
  for (let i = 0; i < sd.N; i += step) { const p = sd.S[i], s = sd.cum[i]; line.push([r2(p[0]), r2(p[1]), r2(gy(p[0], p[1])), r2(sd.limAt ? sd.limAt(u(s)) : 3), r2(s), r2(half(s, offL)), r2(half(s, -offL))]); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of sd.S) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const [M, MZ] = sd.margin || [26, 26]; x0 = Math.floor(x0 - M); x1 = Math.ceil(x1 + M); z0 = Math.floor(z0 - MZ); z1 = Math.ceil(z1 + MZ);
  const CELL = Math.max(2.5, Math.ceil(Math.sqrt((x1 - x0) * (z1 - z0) / 30000) * 2) / 2);   // at most ~30k ground points
  const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, hy = [], hd = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * CELL, z = z0 + j * CELL, p = Ph.project(x, z);
    hy.push(r2(gy(x, z))); hd.push(Math.min(99, Math.round((Math.abs(p.off != null ? p.off : p.d) - half(p.s, (p.off >= 0 ? 1 : -1) * offL * offL)) * 10) / 10));   // distance outside the road edge
  }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const trees = [], area = (x1 - x0) * (z1 - z0), want2 = Math.min(700, Math.round(area / 120));
  for (let k = 0; k < want2 * 7 && trees.length < want2; k++) {
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), p = Ph.project(x, z), lim = sd.limAt ? sd.limAt(u(p.s)) : 3, out = Math.abs(p.off != null ? p.off : p.d) - half(p.s, 1);
    if (out < lim + 3.5) continue;
    if (out < lim + 12 && rnd() < 0.55) continue;
    trees.push([r2(x), r2(z), r2(gy(x, z)), Math.round((0.7 + rnd() * 0.7) * 100) / 100, rnd() < 0.08 ? 1 : 0]);
  }
  const sp = Ph.startPose(), key = KEY[tr] || tr;
  const out = { track: tr, key, title: TITLE[tr], theme: THEME[tr] || 'hills', night: NIGHT.has(tr), stage: !!G.isStage && !!G.isStage(), len: Math.round(sd.len * 10) / 10, W: sd.W,
    start: { x: r2(sp.x), z: r2(sp.z), th: r2(sp.th), y: r2(gy(sp.x, sp.z)) }, line, grid: { x0, z0, cell: CELL, nx, nz, y: hy, d: hd }, trees };
  fs.writeFileSync(path.join('tracks', tr + '.json'), JSON.stringify(out));
  index.push({ track: tr, key, title: TITLE[tr], night: NIGHT.has(tr) });
  console.log(tr.padEnd(9), 'len', Math.round(sd.len), 'cell', CELL, 'grid', nx + 'x' + nz, 'trees', trees.length, Math.round(fs.statSync(path.join('tracks', tr + '.json')).size / 1024) + ' KB');
}
if (!want.length) fs.writeFileSync('tracks/index.json', JSON.stringify(index, null, 1));
