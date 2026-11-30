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
  const mats = new Map();
  function mat(s) {
    const k = JSON.stringify(s); if (mats.has(k)) return mats.get(k);
    const o = { vertexColors: true, transparent: !!s.tr, opacity: s.op, side: s.side, alphaTest: s.at, depthWrite: !!s.dw, depthTest: !!s.dt, blending: s.bl, map: s.map >= 0 ? tex[s.map] : null };
    let m;
    if (s.k === 'b') m = new THREE.MeshBasicMaterial(o);
    else { if (s.em) { o.emissive = new THREE.Color(s.em); o.emissiveIntensity = s.ei; } if (s.fl) o.flatShading = true;
      m = s.k === 't' ? new THREE.MeshToonMaterial(Object.assign(o, { gradientMap: grad(s.grad) })) : new THREE.MeshLambertMaterial(o); }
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
  return { root, light: H.light[mode], tris: Math.round(tris), bounds: Bd };
}
