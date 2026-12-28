// Loads a track's real Slideways scenery, baked by tools/bake_scenery.mjs (scenery/<track>.bin), as a three.js group in
// game coordinates. Returns null if the track has no bake, so the diorama can fall back to its own simple board.
import * as THREE from 'three';
import { GRAD2 } from './car.js';

export async function loadScenery(track, night) {
  let buf; try { const r = await fetch('scenery/' + track + '.bin'); if (!r.ok) return null; buf = await r.arrayBuffer(); } catch (e) { return null; }
  const hl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;
  const mode = H.bounds.n && (night || !H.bounds.d) ? 'n' : 'd', bit = mode === 'd' ? 1 : 2, Bd = H.bounds[mode];
  const slice = (b, T) => new T(buf, base + b[0], b[1] / T.BYTES_PER_ELEMENT);
  const W = [THREE.ClampToEdgeWrapping, THREE.RepeatWrapping, THREE.MirroredRepeatWrapping];
  const used = new Set(); for (const g of H.groups) if (g.m & bit && g.s.map >= 0) used.add(g.s.map); for (const o of (H.spr[mode] || [])) if (o.map >= 0) used.add(o.map);
  const tex = await Promise.all(H.tex.map(async (t, i) => {
    if (!used.has(i)) return null;
    const url = URL.createObjectURL(new Blob([new Uint8Array(buf, base + t.b[0], t.b[1])], { type: 'image/webp' })), im = new Image(); im.src = url;
    try { await im.decode(); } catch (e) { return null; } URL.revokeObjectURL(url);
    const tx = new THREE.Texture(im); tx.wrapS = W[t.ws]; tx.wrapT = W[t.wt]; tx.flipY = !!t.flip;
    if (t.near) tx.magFilter = THREE.NearestFilter; tx.anisotropy = 4; tx.needsUpdate = true; return tx;
  }));
  const grads = new Map();
  const grad = (d) => { if (!d) return GRAD2; const k = d.join(); if (!grads.has(k)) { const g = new THREE.DataTexture(new Uint8Array(d), d.length, 1, THREE.RedFormat); g.minFilter = g.magFilter = THREE.NearestFilter; g.needsUpdate = true; grads.set(k, g); } return grads.get(k); };
  const mats = new Map(), AN = {}, HOP = { value: 0 };   // v1.2 AN: materials that move (Stadium)
  function mat(s) {
    const k = JSON.stringify(s); if (mats.has(k)) return mats.get(k);
    const o = { vertexColors: true, transparent: !!s.tr, opacity: s.op, side: s.side, alphaTest: s.at, depthWrite: !!s.dw, depthTest: !!s.dt, blending: s.bl, map: s.map >= 0 ? tex[s.map] : null };
    if (s.pl) { o.polygonOffset = true; o.polygonOffsetFactor = -3; o.polygonOffsetUnits = -3; }   // v1.5 pools of lamp light
    let m;
    if (s.k === 'b') m = new THREE.MeshBasicMaterial(o);
    else { if (s.em) { o.emissive = new THREE.Color(s.em); o.emissiveIntensity = s.ei; } if (s.fl) o.flatShading = true;
      m = s.k === 't' ? new THREE.MeshToonMaterial(Object.assign(o, { gradientMap: grad(s.grad) })) : new THREE.MeshLambertMaterial(o); }
    if (s.an) (AN[s.an] = AN[s.an] || []).push(m);
    if (s.an === 'hop') { m.onBeforeCompile = (sh) => { sh.uniforms.uHop = HOP; sh.vertexShader = 'uniform float uHop;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += 0.26 * abs(sin(uHop * 6.8 + uv.x)) * uv.y;'); }; m.customProgramCacheKey = () => 'stHop'; }   // uv = beat, hops or not
    mats.set(k, m); return m;
  }
  // positions are Int16 inside the bounds (-32767..32767 = low..high): back to game metres here
  const root = new THREE.Group(), q = root;
  const deq = (b) => { const v = slice(b, Int16Array), f = new Float32Array(v.length), lo = [Bd.x0, Bd.y0, Bd.z0], sp = [Bd.x1 - Bd.x0, Bd.y1 - Bd.y0, Bd.z1 - Bd.z0];
    for (let i = 0; i < v.length; i++) { const a = i % 3; f[i] = lo[a] + (v[i] / 32767 + 1) / 2 * sp[a]; } return f; };
  let tris = 0;
  for (const g of H.groups) {
    if (!(g.m & bit)) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(deq(g.pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(slice(g.nor, Int8Array), 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(slice(g.col, Uint8Array), 3, true));
    if (g.uv) geo.setAttribute('uv', new THREE.BufferAttribute(slice(g.uv, Float32Array), 2));
    geo.setIndex(new THREE.BufferAttribute(slice(g.idx, Uint16Array), 1));
    geo.computeBoundingSphere(); tris += g.idx[1] / 6;
    const m = new THREE.Mesh(geo, mat(g.s)); if (g.s.tr) m.renderOrder = 1; q.add(m);
  }
  for (const o of (H.spr[mode] || [])) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: o.map >= 0 ? tex[o.map] : null, color: o.c, opacity: o.op, transparent: true, depthWrite: false, depthTest: !!o.dt, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.set(o.p[0], o.p[1], o.p[2]); s.scale.set(o.w, o.h, 1); root.add(s);
  }
  // v1.2 Stadium concert beams: cones from their lamp, swung and coloured as updateStadium does in the game
  const BM = []; const list = (H.beams && H.beams[mode]) || [];
  if (list.length) { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
    const map = new THREE.CanvasTexture(c);
    for (const b of list) { const geo = new THREE.CylinderGeometry(0.25, b.r, b.l, 10, 1, true).translate(0, -b.l / 2, 0), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: b.o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.position.fromArray(b.p); m.renderOrder = 2; root.add(m); BM.push({ m, k: b.k, i: b.i }); } }
  const COL = [0xff3fa0, 0x3fb0ff, 0xffd24a, 0x8a5cff], DN = new THREE.Vector3(0, -1, 0), v = new THREE.Vector3(), c2 = new THREE.Color();
  const mix = (m, i, t) => { const u = t / 3 + i, a = Math.floor(u), f = Math.max(0, (u - a) * 4 - 3); m.material.color.setHex(COL[a % 4]).lerp(c2.setHex(COL[(a + 1) % 4]), f); };
  // t = seconds of real time; nothing to do on boards without moving parts
  const update = !Object.keys(AN).length && !BM.length ? null : (t) => {
    HOP.value = t % 600;
    for (const m of AN.led || []) m.map.offset.x = (t * 0.012) % 1;
    for (const m of AN.bl || []) m.map.offset.x = Math.floor(t / 8) * 0.2 % 1;
    const k = Math.floor(t / (mode === 'n' ? 1.9 : 6)) % 4; for (const m of AN.scr || []) m.map.offset.set((k % 2) * 0.5, k < 2 ? 0 : -0.5);   // baked on picture 0 (top left)
    for (const b of BM) { const i = b.i;
      if (b.k === 'crowd') { const a = i * Math.PI / 4 + 0.7 + 0.5 * Math.sin(t * 0.9 + i); v.set(Math.cos(a) * 13, -13, Math.sin(a) * (5 + 3 * Math.sin(t * 0.7 + i * 2))); mix(b.m, i, t); }
      else if (b.k === 'band') { v.set(-b.m.position.x + [3.4, -3.4, 6][i] + Math.sin(t * 1.1 + i), -11.4, -b.m.position.z + [3.6, 3.2, -0.6][i]); b.m.material.color.setHex(0xfff2d0); }
      else { v.set(26 * Math.sin(t * 0.45 + i * 1.6), 52, -8 + 8 * Math.cos(t * 0.4 + i)); mix(b.m, i, t); }
      b.m.quaternion.setFromUnitVectors(DN, v.normalize()); }
  };
  if (update) update(0);
  return { update, root, light: H.light[mode], tris: Math.round(tris), bounds: Bd };
}
