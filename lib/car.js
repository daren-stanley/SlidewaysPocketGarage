// Slideways car meshes for three.js, decoded the same way as the game (shared by the garage and the replay diorama)
import * as THREE from 'three';
import { wheelData } from './wheels.js';
import { liveryFit } from './livery.js';
import { lvStarter } from './livery_art.js';

const raw = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k); return u.buffer; };
export const GRAD2 = new THREE.DataTexture(new Uint8Array([150, 255]), 2, 1, THREE.RedFormat);
GRAD2.minFilter = GRAD2.magFilter = THREE.NearestFilter; GRAD2.needsUpdate = true;
export const toonMat = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: GRAD2 });

function mdlGeo(e) {          // same decoding as the game's mdlGeo
  const p = new Int16Array(raw(e.p)), pos = new Float32Array(p.length);
  for (let k = 0; k < p.length; k++) pos[k] = p[k] / 1000;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(e.w === 2 ? new Uint16Array(raw(e.i)) : new Uint32Array(raw(e.i)), 1));
  const i8 = (s) => { const q = new Int8Array(raw(s)), f = new Float32Array(q.length); for (let k = 0; k < q.length; k++) f[k] = q[k] / 127; return f; };
  if (e.nm) g.setAttribute('normal', new THREE.BufferAttribute(i8(e.nm), 3)); else g.computeVertexNormals();
  if (e.o) g.userData.ol = i8(e.o);
  return g;
}
function outlineOf(g, d) {
  const o = g.clone(), p = o.attributes.position, n = g.userData.ol ? new THREE.BufferAttribute(g.userData.ol, 3) : o.attributes.normal;
  for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) + n.getX(k) * d, p.getY(k) + n.getY(k) * d, p.getZ(k) + n.getZ(k) * d);
  return o;
}
function wheelGeo(o, colours) {
  if (!o) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw(o.pos)), 3));
  if (colours) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(raw(o.col)), 3));
  g.setIndex(new THREE.BufferAttribute(o.i32 ? new Uint32Array(raw(o.idx)) : new Uint16Array(raw(o.idx)), 1));
  g.computeVertexNormals(); return g;
}
function spriteTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d'), 128); return new THREE.CanvasTexture(c); }
const FLARE = spriteTex((g, w) => { const c = w / 2, gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, 'rgba(255,252,235,1)'); gr.addColorStop(0.1, 'rgba(255,244,210,.9)'); gr.addColorStop(0.3, 'rgba(255,214,150,.3)'); gr.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const GLOW = spriteTex((g, w) => { const c = w / 2, gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, 'rgba(255,120,110,1)'); gr.addColorStop(0.2, 'rgba(255,60,50,.75)'); gr.addColorStop(0.55, 'rgba(220,20,20,.18)'); gr.addColorStop(1, 'rgba(200,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w); });

export async function loadCar(id) { return (await fetch('cars/' + id + '.json')).json(); }
// v0.95 look: the signed-in player's set-up for this car (any field may be missing: the car's stock look)
//   { kit: true (the body kit's model), wheel: { style, inches, col } (the game's wheel builder), spc: [front, rear] mm, cmb: [front, rear] degrees,
//     coil: [front mm, rear mm, stiffness 0 (car's own) or 1..10] (game v9.2 coilovers: the body hangs from a lift group at that height and rake) }
const wheelMemo = new Map();
function wheelOf(CAR, w) {
  const S = CAR.spec, key = [CAR.id, w.style, w.inches, w.col].join('|');
  if (!wheelMemo.has(key)) {
    const d = wheelData(w.style, S.wheelRadius, S.wheelWidth, w.inches, 0, w.col), geo = (o, cols) => { if (!o) return null; const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); if (cols) g.setAttribute('color', new THREE.BufferAttribute(o.col, 3)); g.setIndex(new THREE.BufferAttribute(o.idx, 1)); g.computeVertexNormals(); return g; };
    wheelMemo.set(key, { wheel: geo(d.wheel, true), caliper: geo(d.caliper, false), outline: geo(d.outline, false) });
  }
  return wheelMemo.get(key);
}
export function buildCar(CAR, paint, look = {}) {
  const S = CAR.spec, M = look.kit && CAR.kit ? CAR.kit.model : CAR.model, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const tail = new THREE.MeshBasicMaterial({ color: 0x6b1a1a }), head = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
  const mats = { paint: toonMat(paint == null ? S.paint : paint), dark: toonMat(0x14161b), chrome: toonMat(0xc9ced6), glass: toonMat(0x121a2b),
    lampW: head, lampR: tail, amber: new THREE.MeshBasicMaterial({ color: 0xf4a53a }), plate: new THREE.MeshBasicMaterial({ color: 0xf2f0e6 }) };
  const olMat = new THREE.MeshBasicMaterial({ color: 0x0b0d14, side: THREE.BackSide }), olPush = olMat.clone();
  olPush.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  mvPosition.xyz += normalize(mvPosition.xyz) * 0.04 * length(modelMatrix[0].xyz);\n  gl_Position = projectionMatrix * mvPosition;'); };
  olPush.customProgramCacheKey = () => 'olPush';
  const geos = {}, pickable = [];
  for (const r in M.parts) {
    const geo = geos[r] = mdlGeo(M.parts[r]), mesh = new THREE.Mesh(geo, mats[r]); body.add(mesh); pickable.push(mesh);
    if (r === 'paint' || r === 'dark' || r === 'glass') body.add(new THREE.Mesh(outlineOf(geo, 0.02), geo.userData.ol ? olPush : olMat));
  }
  // wheels: the game's garage wheel (style, size and colour from the car's spec)
  const WG = look.wheel ? wheelOf(CAR, look.wheel) : null;
  const wg = WG ? WG.wheel : wheelGeo(CAR.wheel.wheel, true), cg = WG ? WG.caliper : wheelGeo(CAR.wheel.caliper, false), og = WG ? WG.outline : wheelGeo(CAR.wheel.outline, false);
  const spc = look.spc || [0, 0], cmb = look.cmb || [0, 0];
  const wm = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: GRAD2, vertexColors: true }), cm = toonMat(0x7a1c16);
  const spins = [], fronts = [];
  for (const [axle, side] of [['front', 1], ['front', -1], ['rear', 1], ['rear', -1]]) {
    const c = M.wheels[axle].c, pivot = new THREE.Group(), spin = new THREE.Group(), mir = new THREE.Group();
    const fr = axle === 'front', out = (fr ? spc[0] : spc[1]) / 1000;
    pivot.position.set(c[0], c[1], c[2] * side + side * out);   // v0.95 spacers push the wheel out, camber rolls it (as the game's addWheels)
    pivot.rotation.x = side * (fr ? cmb[0] : cmb[1]) * Math.PI / 180;
    if (side < 0) mir.scale.z = -1;
    const wmesh = new THREE.Mesh(wg, wm); mir.add(wmesh); pickable.push(wmesh);
    if (og) mir.add(new THREE.Mesh(og, olMat));
    spin.add(mir); pivot.add(spin);
    if (cg) { const cal = new THREE.Group(); if (side < 0) cal.scale.z = -1; cal.add(new THREE.Mesh(cg, cm)); pivot.add(cal); }
    root.add(pivot); spins.push(spin); if (axle === 'front') fronts.push(pivot);
  }
  // lamps (same spot-finding as the game's lampSpots)
  const front = S.wheelbase / 2 + 0.88, hz = S.width * 0.31;
  const pick = (geo, fr) => {
    if (!geo) return null; const p = geo.attributes.position.array, out = [];
    for (const sg of [1, -1]) {
      let ext = fr ? -1e9 : 1e9;
      for (let k = 0; k < p.length; k += 3) if (p[k + 2] * sg > 0) ext = fr ? Math.max(ext, p[k]) : Math.min(ext, p[k]);
      let n = 0, y = 0, z = 0;
      for (let k = 0; k < p.length; k += 3) if (p[k + 2] * sg > 0 && Math.abs(p[k] - ext) < 0.35) { n++; y += p[k + 1]; z += p[k + 2]; }
      if (!n) return null; out.push(new THREE.Vector3(ext, y / n, z / n));
    }
    return out;
  };
  const heads = pick(geos.lampW, true) || [new THREE.Vector3(front - 0.05, 0.62, hz), new THREE.Vector3(front - 0.05, 0.62, -hz)];
  const tails = pick(geos.lampR, false) || [];
  if (!geos.lampW) heads.forEach((v) => {      // closed pop-ups: small lamps set into the nose
    let ext = -1e9;
    for (const k in geos) { const q = geos[k].attributes.position.array; for (let i = 0; i < q.length; i += 3) if (Math.abs(q[i + 1] - v.y) < 0.05 && Math.abs(q[i + 2] - v.z) < 0.12) ext = Math.max(ext, q[i]); }
    if (ext > 0) v.x = ext - 0.015;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.3), head); m.position.copy(v); body.add(m);
  });
  const flares = heads.map((v) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLARE, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.position.set(v.x + 0.08, v.y, v.z); s.scale.set(0.9, 0.9, 1); s.renderOrder = 20; body.add(s); return s; });
  const glows = tails.map((v) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.position.set(v.x - 0.12, v.y, v.z); s.scale.set(0.8, 0.8, 1); s.renderOrder = 19; body.add(s); return s; });
  // soft contact shadow
  const sc = document.createElement('canvas'); sc.width = sc.height = 64;
  const sx = sc.getContext('2d'), gr = sx.createRadialGradient(32, 32, 4, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = gr; sx.fillRect(0, 0, 64, 64);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01; root.add(shadow);
  // v9.2 coilovers: ride height and rake as the game's coilFit (the body hangs from 'lift', so body.rotation stays free for roll and bounce);
  // soft scales the body roll as the game's updateCar: 1 at stiffness 5, 0 at 10, 2 at 0
  const co = Array.isArray(look.coil) ? look.coil : [0, 0, 0], H = CAR.handling || {}, h = H.stiffness != null ? +H.stiffness : 5;
  const soft = Math.max(0, 10 - (co[2] || h)) / 5;
  let lift = null;
  if (co[0] || co[1]) {
    const xf = M.wheels.front.c[0], xr = M.wheels.rear.c[0], yf = co[0] / 1000, yr = co[1] / 1000, a = xf !== xr ? Math.atan2(yf - yr, xf - xr) : 0;
    lift = new THREE.Group(); root.remove(body); lift.add(body); root.add(lift); lift.rotation.z = a; lift.position.y = yr - xr * Math.tan(a);
  }
  return liveryFit({ root, body, lift, soft, spins, fronts, pickable, shadow, paint: mats.paint, trim: mats.dark, tail, flares, glows, spec: S }, look.lv || (CAR.id === 'truena' && !look.plain ? { s: lvStarter(), d: [] } : undefined));   // v1.1 (game v10.3) the saved livery; v1.4 the starter car's factory stripes until its driver saves something else
}
