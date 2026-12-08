// Pocket Garage v0.99: falling snow over a snowy board (Lap-Land), like a snow globe. Taken from Little Creatures' snowfall
// (lib/snow.js there): soft six-armed flakes that drift down with a gentle sway.
// Built in the board's game metres (added to `world`), so it moves, turns and scales with the diorama.
//  - On the board (Table or Floor size): the flakes fill the column of air over the board, from the ground up to a ceiling well
//    above the scenery, and stay inside it as if behind glass. They fall at a snow-globe pace in real terms, whatever the size.
//  - In a life-size view (corner spots, Follow, Roof): the snow falls round the camera instead (a box that travels with you),
//    at a real snowfall pace, so it's snowing wherever you stand.
// A flake that reaches the ground (the track's ground grid) starts again at the top.
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);

function flakeTexture() {   // a soft six-armed flake (as Little Creatures)
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(32, 32); g.lineTo(32 + Math.cos(a) * 24, 32 + Math.sin(a) * 24); g.stroke(); }
  return new THREE.CanvasTexture(c);
}

// box: { x0, x1, z0, z1, top } the board's air in game metres; groundY(x, z): the ground's height there; night: tint the flakes
export function createSnowfall({ box, groundY, night = false, count = 2400 }) {
  const N = count;
  const pos = new Float32Array(N * 3), fall = new Float32Array(N), sway = new Float32Array(N);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: flakeTexture(), size: 0.006, sizeAttenuation: true, transparent: true, depthWrite: false, color: night ? 0xcfd8ea : 0xffffff, opacity: 0.95 });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 3;
  const S = { on: true, life: false, k: 1 / 180, c: new THREE.Vector3() };
  const L = { half: 18, up: 12, down: 4 };   // the life-size box round the camera, in metres
  const vol = () => S.life ? { x0: S.c.x - L.half, x1: S.c.x + L.half, z0: S.c.z - L.half, z1: S.c.z + L.half, top: S.c.y + L.up }
    : box;
  const floorOf = (x, z) => Math.max(groundY(x, z), S.life ? S.c.y - L.down : -1e9);
  function seed(i, atTop) {
    const v = vol(), j = i * 3; pos[j] = rnd(v.x0, v.x1); pos[j + 2] = rnd(v.z0, v.z1);
    const g = floorOf(pos[j], pos[j + 2]); pos[j + 1] = atTop ? v.top + rnd(0, (v.top - g) * 0.05) : rnd(g, v.top);
    fall[i] = rnd(0.7, 1.3); sway[i] = Math.random() * 10;
  }
  const seedAll = () => { for (let i = 0; i < N; i++) seed(i, false); geo.attributes.position.needsUpdate = true; };
  seedAll();

  // k: the board's scale (real metres per game metre); life: a life-size view, cam: the camera in the board's game metres
  function setView(k, life, cam) {
    const was = S.life; S.k = k; S.life = !!life; if (cam) S.c.copy(cam);
    base = S.life ? 0.09 : k > 1 / 120 ? 0.014 : 0.009; mat.size = base * boost;
    if (was !== S.life) seedAll();
  }
  // flake size in real metres (points ignore the board's scale): chunky globe flakes on the board, real ones life size.
  // boost: bigger on a phone or PC screen, where the board is further away than on a Quest
  let base = 0.009, boost = 1;
  function update(dt, t, cam, bst = 1) {
    if (!S.on || !pts.visible) return;
    if (bst !== boost) { boost = bst; mat.size = base * boost; }
    if (S.life && cam) { const jump = S.c.distanceTo(cam) > 8; S.c.copy(cam); if (jump) seedAll(); }   // a new spot: fill the air round you afresh
    const v = vol(), W = v.x1 - v.x0, Dz = v.z1 - v.z0;
    // speeds in game metres per second: a snow-globe pace on the board (about 7 cm a second, real), real snow life size (about 1 m/s)
    const vy = S.life ? 1.1 : 0.07 / S.k, sw = S.life ? 0.35 : 0.025 / S.k;
    for (let i = 0; i < N; i++) {
      const k = i * 3, a = t * 0.8 + sway[i];
      pos[k] += Math.sin(a) * sw * dt; pos[k + 2] += Math.cos(a * 0.75 + sway[i] * 1.3) * sw * dt; pos[k + 1] -= vy * fall[i] * dt;
      if (S.life) {   // the box travels with you: what drops off one side comes in on the other
        if (pos[k] < v.x0 || pos[k] > v.x1) pos[k] = v.x0 + (((pos[k] - v.x0) % W) + W) % W;   // (even after a jump to another spot)
        if (pos[k + 2] < v.z0 || pos[k + 2] > v.z1) pos[k + 2] = v.z0 + (((pos[k + 2] - v.z0) % Dz) + Dz) % Dz;
      } else {   // the glass keeps it over the board
        if (pos[k] < v.x0) pos[k] = v.x0; else if (pos[k] > v.x1) pos[k] = v.x1;
        if (pos[k + 2] < v.z0) pos[k + 2] = v.z0; else if (pos[k + 2] > v.z1) pos[k + 2] = v.z1;
      }
      if (pos[k + 1] < floorOf(pos[k], pos[k + 2])) seed(i, true);   // landed: start again at the top
      else if (S.life && pos[k + 1] > v.top + L.up) seed(i, false);   // you've jumped to a lower spot: bring it back round you
    }
    geo.attributes.position.needsUpdate = true;
  }
  function setOn(on) { S.on = on; pts.visible = on; }
  return { points: pts, setView, update, setOn, state: S, count: N, positions: pos };
}
