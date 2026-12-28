// Bake each track's real Slideways scenery for the replay diorama. The game builds its scenery in code at load time
// (three.js r128), so this runs the game itself in headless Chrome, loads each track by day and by night, and exports
// what it built: every mesh flattened into board coordinates, cut cleanly at the board's edges, merged by material,
// textures shrunk to WebP. Day and night share whatever is identical. Writes scenery/<track>.bin.
//   node tools/bake_scenery.mjs /path/to/Slideways [track ...]     (needs playwright; tracks/<track>.json must exist)
// Re-run when a track's scenery changes in the game.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const [SRC, ...want] = process.argv.slice(2);
const NIGHT_KEY = { oval: 'ovNight', touge: 'tougeNight', forest: 'gfNight', ridge: 'rdgNight', pigeon: 'pgNight', oni: 'oniNight', midlake: 'mlNight', pandora: 'pdNight',
  cg2_up: 'cgNight', cg2_down: 'cgNight', sakura06: 'skNight', farmer: 'fmNight', yokohama3: 'ykNight', cr_up: 'crNight', cr_down: 'crNight', hr_up: 'hrNight', hr_down: 'hrNight' };
const tracks = want.length ? want : JSON.parse(fs.readFileSync('tracks/index.json', 'utf8')).map((t) => t.track);
const TEX_MAX = 2048;   // full size: some tracks paint the whole ground and road into one big texture

let html = fs.readFileSync(path.join(SRC, 'game', 'drift-prototype.html'), 'utf8');
{ const i = html.indexOf('function updateCity'), e = html.indexOf('</script>', i), j = html.slice(0, e).lastIndexOf('})();');
  html = html.slice(0, j) + 'globalThis.__sw = { loadTrack, trackGroup, UI, scene, hemi, sun, adsUpdate, get ADX() { return ADX; }, get STX() { return STX; }, get YKS() { return YKS; }, stadiumOn() { ST_ON = true; } };\n' + html.slice(j); }
// v1.5 the game splits big meshes into map squares (gfxCut, v12.31) and prints the night's pools of light into the ground (groundLight, v12.6): here the
// whole meshes and the light sheets themselves are wanted, or everything would go out twice and the lamp light would be lost
for (const f of ['groundLight', 'gfxCut']) { const h = 'function ' + f + '() {'; if (html.split(h).length !== 2) throw new Error(f + ' not found in the game: check the bake'); html = html.replace(h, h + ' return;'); }

// runs in the page: export the loaded track's scenery inside the board rectangle
function exportScene({ rect, texMax }) {
  const S = globalThis.__sw, T = THREE; S.scene.updateMatrixWorld(true);
  // v1.2 Stadium: what moves there keeps a tag ('an') the loader animates: LED ribbon, pitch boards, screens, the hopping crowd; the beams go out as a list
  const X = S.STX, anim = (m) => !X ? '' : m.map && m.map === X.led ? 'led' : m.map && m.map === X.bl ? 'bl' : m.map && m.map === X.scr ? 'scr' : m.customProgramCacheKey && /stHop/.test(String(m.customProgramCacheKey)) ? 'hop' : '';
  const beamSet = new Set(X ? X.beams.map((b) => b.m) : []), glows = [];
  const groups = new Map(), texs = new Map(), texOut = [];
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function texId(t) {
    if (!t || !t.image) return -1; if (texs.has(t.uuid)) return texs.get(t.uuid);
    const im = t.image, w0 = im.width || im.videoWidth, h0 = im.height || im.videoHeight; if (!w0 || !h0) return -1;
    const k = Math.min(1, texMax / Math.max(w0, h0)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    const g = c.getContext('2d'); if (im.data) { const id = new ImageData(new Uint8ClampedArray(im.data.buffer || im.data), w0, h0); const c0 = document.createElement('canvas'); c0.width = w0; c0.height = h0; c0.getContext('2d').putImageData(id, 0, 0); g.drawImage(c0, 0, 0, c.width, c.height); }
    else g.drawImage(im, 0, 0, c.width, c.height);
    const id = texOut.length; texOut.push({ url: c.toDataURL('image/webp', 0.9), w: c.width, h: c.height, ws: t.wrapS === T.RepeatWrapping ? 1 : t.wrapS === T.MirroredRepeatWrapping ? 2 : 0, wt: t.wrapT === T.RepeatWrapping ? 1 : t.wrapT === T.MirroredRepeatWrapping ? 2 : 0, near: t.magFilter === T.NearestFilter ? 1 : 0, flip: t.flipY ? 1 : 0 });
    texs.set(t.uuid, id); return id;
  }
  function sigOf(m, pool) {   // pool: a sheet of lamp light just over the ground (the loader lifts it off the road, so it can't flicker)
    const kind = m.isMeshToonMaterial ? 't' : m.isMeshBasicMaterial ? 'b' : 'l', map = texId(m.map);
    const grad = m.gradientMap && m.gradientMap.image && m.gradientMap.image.data ? Array.from(m.gradientMap.image.data) : null;
    const em = m.emissive && (m.emissive.r || m.emissive.g || m.emissive.b) ? m.emissive.getHex() : 0;
    const s = { k: kind, map, tr: m.transparent ? 1 : 0, op: Math.round((m.opacity == null ? 1 : m.opacity) * 100) / 100, side: m.side, at: m.alphaTest || 0, dw: m.depthWrite ? 1 : 0, dt: m.depthTest ? 1 : 0,
      bl: m.blending, em, ei: em ? Math.round((m.emissiveIntensity || 1) * 100) / 100 : 0, grad, fl: m.flatShading ? 1 : 0, va: m.vertexColors && false ? 1 : 0 }; const an = anim(m); if (an) s.an = an; if (pool) s.pl = 1;
    return [JSON.stringify(s), s];
  }
  const P = [[1, 0, -rect.x0], [-1, 0, rect.x1], [0, 1, -rect.z0], [0, -1, rect.z1]];   // keep a*x + b*z + c >= 0
  const lerp = (A, B, t) => A.map((a, i) => a + (B[i] - a) * t);
  function clip(poly) {   // vertices are [x,y,z, nx,ny,nz, r,g,b, u,v]
    for (const [a, b, c] of P) {
      if (!poly.length) return poly; const out = [];
      for (let i = 0; i < poly.length; i++) { const A = poly[i], B = poly[(i + 1) % poly.length], da = a * A[0] + b * A[2] + c, db = a * B[0] + b * B[2] + c;
        if (da >= 0) out.push(A); if ((da >= 0) !== (db >= 0)) out.push(lerp(A, B, da / (da - db))); }
      poly = out;
    }
    return poly;
  }
  const mW = new T.Matrix4(), mI = new T.Matrix4(), nM = new T.Matrix3(), v = new T.Vector3(), n = new T.Vector3(), cI = new T.Color(), uvM = new T.Matrix3();
  // the Stadium's lamp glows are quads turned to the game's fixed camera: here the camera moves, so they go out as sprites
  function isGlow(o) {
    const g = o.geometry, p = g.attributes.position, c = g.attributes.color, m = o.material; if (g.index || !c || !m.map || m.blending !== T.AdditiveBlending || p.count % 6) return false;
    const a = new T.Vector3().fromBufferAttribute(p, 0), b = new T.Vector3().fromBufferAttribute(p, 1), d = new T.Vector3().fromBufferAttribute(p, 2); if (a.distanceTo(b) < 5 || Math.abs(d.y - a.y) < 1) return false;
    for (let i = 0; i < p.count; i += 6) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); d.fromBufferAttribute(p, i + 2); const w = a.distanceTo(b); a.add(d).multiplyScalar(0.5);
      glows.push({ p: a.toArray().map((q) => Math.round(q * 100) / 100), w: Math.round(w * 100) / 100, h: Math.round(w * 100) / 100, map: texId(m.map), c: new T.Color(c.getX(i), c.getY(i), c.getZ(i)).getHex(), op: m.opacity, add: 1, dt: 1 }); }
    return true;
  }
  // v1.3 Yokohama Bay: the warehouse roof fades over the car in the game; here it stays off, so its two hairpins show (the walls and the ad stay)
  const Y = S.YKS, yAd = new Set(Y ? Y.ads.map((q) => q[2]) : []), open = new Set(Y ? Y.roofs.filter((m) => m.material.map && !yAd.has(m)) : []);
  let skipped = { points: 0, sprites: 0, lines: 0 };
  S.trackGroup.traverse((o) => {
    if (o.isPoints) skipped.points++; if (o.isSprite) skipped.sprites++; if (o.isLine) skipped.lines++;
    if (!o.isMesh || o.isSprite || !shown(o) || beamSet.has(o)) return;
    if (X && isGlow(o)) return;
    if (open.has(o)) return;
    const geo = o.geometry, pa = geo.attributes.position; if (!pa) return;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const na = geo.attributes.normal, ca = geo.attributes.color, ua = geo.attributes.uv, ix = geo.index ? geo.index.array : null, cnt = ix ? ix.length : pa.count;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const ranges = Array.isArray(o.material) && geo.groups.length ? geo.groups.map((g) => [g.start, g.start + g.count, g.materialIndex]) : [[0, cnt, 0]];
    const inst = o.isInstancedMesh ? o.count : 1;
    for (let q = 0; q < inst; q++) {
      mW.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(q, mI); mW.multiply(mI); }
      nM.getNormalMatrix(mW); const ic = o.isInstancedMesh && o.instanceColor ? (o.getColorAt(q, cI), cI) : null;
      for (const [r0, r1, mi] of ranges) {
        const m = mats[mi]; if (!m || m.visible === false || (m.transparent && m.opacity < 0.02)) continue;
        if (m.isShaderMaterial || m.isRawShaderMaterial || m.isPointsMaterial) continue;
        const [key, s] = sigOf(m, !!o.userData.pool); let G = groups.get(key); if (!G) groups.set(key, G = { s, uv: s.map >= 0 || s.an === 'hop', v: [] });
        const mc = m.color || new T.Color(1, 1, 1), useVC = !!m.vertexColors && ca, cs = ca && ca.normalized ? 1 / (ca.array instanceof Uint8Array || ca.array instanceof Uint8ClampedArray ? 255 : 65535) : 1;   // v1.3 r128 getX() returns the raw byte of a normalised attribute
        if (m.map) { m.map.updateMatrix(); uvM.copy(m.map.matrix); }
        const vert = (k) => { const i = ix ? ix[k] : k; v.fromBufferAttribute(pa, i).applyMatrix4(mW); n.fromBufferAttribute(na, i).applyMatrix3(nM).normalize();
          let r = mc.r, g = mc.g, b = mc.b; if (useVC) { r *= ca.getX(i) * cs; g *= ca.getY(i) * cs; b *= ca.getZ(i) * cs; } if (ic) { r *= ic.r; g *= ic.g; b *= ic.b; }
          let u = 0, w = 0; if (G.uv && ua) { const uu = ua.getX(i), vv = ua.getY(i), e = uvM.elements; u = e[0] * uu + e[3] * vv + e[6]; w = e[1] * uu + e[4] * vv + e[7]; }
          if (s.an === 'hop') { const e = mI.elements, f = e[12] * 7.31; u = (e[12] * 0.35 + e[14] * 1.9) % (Math.PI * 2); w = f - Math.floor(f) >= 0.35 ? 1 : 0; }   // each one's beat, and whether it hops
          return [v.x, v.y, v.z, n.x, n.y, n.z, r, g, b, u, w]; };
        for (let k = r0; k + 2 < r1 + 0 && k + 2 < cnt; k += 3) {
          const tri = [vert(k), vert(k + 1), vert(k + 2)];
          const inside = tri.every((p) => p[0] >= rect.x0 && p[0] <= rect.x1 && p[2] >= rect.z0 && p[2] <= rect.z1);
          const poly = inside ? tri : clip(tri);
          for (let j = 1; j + 1 < poly.length; j++) G.v.push(poly[0], poly[j], poly[j + 1]);
        }
      }
    }
  });
  // v1.5 Mountain Pass paints its lamp light into the ground with a shader (poolUv + poolMap, touge_build.js): it goes out as sheets of light on the same triangles
  S.trackGroup.traverse((o) => { const pu = o.isMesh && o.geometry.attributes.poolUv; if (!pu || !shown(o)) return;
    const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' }; o.material.onBeforeCompile(sh); const map = sh.uniforms.poolMap && sh.uniforms.poolMap.value; if (!map) return;
    const [key, s] = sigOf(new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: o.material.side }), true);
    let G = groups.get(key); if (!G) groups.set(key, G = { s, uv: true, v: [] });
    const im = map.image, px = im.getContext('2d').getImageData(0, 0, im.width, im.height).data, lit = (u, w) => { const x = Math.min(im.width - 1, Math.max(0, Math.floor(u * im.width))), y = Math.floor((((1 - w) % 1 + 1) % 1) * im.height) % im.height, i = (y * im.width + x) * 4; return px[i] + px[i + 1] + px[i + 2] > 4; };
    const pa = o.geometry.attributes.position, na = o.geometry.attributes.normal, ix = o.geometry.index; nM.getNormalMatrix(o.matrixWorld); const cnt = ix ? ix.count : pa.count;
    for (let k = 0; k + 2 < cnt; k += 3) {
      const tri = [0, 1, 2].map((j) => { const i = ix ? ix.getX(k + j) : k + j; v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(na, i).applyMatrix3(nM).normalize(); return [v.x, v.y, v.z, n.x, n.y, n.z, 1, 1, 1, pu.getX(i), pu.getY(i)]; });
      const mid = [9, 10].map((j) => (tri[0][j] + tri[1][j] + tri[2][j]) / 3); if (!tri.some((q) => lit(q[9], q[10])) && !lit(mid[0], mid[1])) continue;   // only where there is light
      const poly = clip(tri); for (let j = 1; j + 1 < poly.length; j++) G.v.push(poly[0], poly[j], poly[j + 1]);
    }
  });
  // encode: positions as normalised Int16 inside the bounds, normals Int8, colours Uint8, uvs Float32; shared vertices indexed
  let y0 = 1e9, y1 = -1e9; for (const G of groups.values()) for (const p of G.v) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  y0 = Math.floor(y0 - 1); y1 = Math.ceil(y1 + 1);
  const B = { x0: rect.x0, x1: rect.x1, y0, y1, z0: rect.z0, z1: rect.z1 };
  const qp = (a, lo, hi) => Math.max(-32767, Math.min(32767, Math.round(((a - lo) / (hi - lo)) * 65534 - 32767)));
  const b64 = (ta) => { const u = new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  const out = []; let tris = 0;
  for (const G of groups.values()) {
    if (!G.v.length) continue;
    let map = new Map(), pos = [], nor = [], col = [], uv = [], idx = [];
    const flush = () => {   // chunks of at most 65,535 vertices, so the index stays 16-bit
      const keep = []; for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (a !== b && b !== c && a !== c) keep.push(a, b, c); }   // drop triangles the quantising collapsed
      if (keep.length) { tris += keep.length / 3;
        out.push({ s: G.s, n: map.size, pos: b64(new Int16Array(pos)), nor: b64(new Int8Array(nor)), col: b64(new Uint8Array(col)), uv: G.uv ? b64(new Float32Array(uv)) : null, idx: b64(new Uint16Array(keep)) }); }
      map = new Map(); pos = []; nor = []; col = []; uv = []; idx = [];
    };
    for (let t = 0; t < G.v.length; t += 3) {
      if (map.size > 65535 - 3) flush();
      for (let j = 0; j < 3; j++) {
        const p = G.v[t + j];
        const a = [qp(p[0], B.x0, B.x1), qp(p[1], B.y0, B.y1), qp(p[2], B.z0, B.z1), Math.round(p[3] * 127), Math.round(p[4] * 127), Math.round(p[5] * 127),
          Math.round(Math.min(1, p[6]) * 255), Math.round(Math.min(1, p[7]) * 255), Math.round(Math.min(1, p[8]) * 255)];
        const key = a.join(',') + (G.uv ? ',' + p[9].toFixed(4) + ',' + p[10].toFixed(4) : '');
        let id = map.get(key); if (id === undefined) { id = map.size; map.set(key, id); pos.push(a[0], a[1], a[2]); nor.push(a[3], a[4], a[5]); col.push(a[6], a[7], a[8]); if (G.uv) uv.push(p[9], p[10]); }
        idx.push(id);
      }
    }
    flush();
  }
  // sprites (lamp glows and the like): position, size, texture, colour
  const spr = [], sp = new T.Vector3(), ss = new T.Vector3();
  S.trackGroup.traverse((o) => { if (!o.isSprite || !shown(o)) return; o.getWorldPosition(sp); o.getWorldScale(ss);
    if (sp.x < rect.x0 || sp.x > rect.x1 || sp.z < rect.z0 || sp.z > rect.z1) return; const m = o.material;
    spr.push({ p: [sp.x, sp.y, sp.z].map((a) => Math.round(a * 100) / 100), w: Math.round(ss.x * 100) / 100, h: Math.round(ss.y * 100) / 100, map: texId(m.map), c: m.color.getHex(), op: Math.round(m.opacity * 100) / 100, add: m.blending === T.AdditiveBlending ? 1 : 0, dt: m.depthTest ? 1 : 0 }); });
  spr.push(...glows);
  const beams = X ? X.beams.map((b) => ({ p: b.m.position.toArray().map((q) => Math.round(q * 100) / 100), l: b.m.geometry.parameters.height, r: b.m.geometry.parameters.radiusBottom, o: b.m.material.opacity, k: b.kind, i: b.i })) : [];
  const light = { bg: S.scene.background ? S.scene.background.getHex() : 0, hc: S.hemi.color.getHex(), hg: S.hemi.groundColor.getHex(), hi: S.hemi.intensity, sc: S.sun.color.getHex(), si: S.sun.intensity,
    sd: S.sun.position.clone().normalize().toArray().map((a) => Math.round(a * 1000) / 1000) };
  return { B, groups: out, tex: texOut, light, tris, skipped, spr, beams };
}

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage({ viewport: { width: 844, height: 390 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await page.route('**/*', (r) => { const u = r.request().url();
  if (u === 'http://sw.local/') return r.fulfill({ contentType: 'text/html', body: html });
  if (/three\.min\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(SRC, 'game', 'vendor', 'three.min.js'), 'utf8') });
  if (u.startsWith('http://sw.local/')) { const f = path.join(SRC, 'game', u.slice(16)); if (fs.existsSync(f)) return r.fulfill({ body: fs.readFileSync(f) }); }
  r.abort(); });
await page.goto('http://sw.local/'); await page.waitForFunction(() => globalThis.__sw, null, { timeout: 60000 });
fs.mkdirSync('scenery', { recursive: true });
for (const tr of tracks) {
  const Bd = JSON.parse(fs.readFileSync(path.join('tracks', tr + '.json'), 'utf8')), G = Bd.grid;
  const rect = { x0: G.x0, x1: G.x0 + (G.nx - 1) * G.cell, z0: G.z0, z1: G.z0 + (G.nz - 1) * G.cell };
  const modes = tr === 'akiba' ? [['n', true]] : NIGHT_KEY[tr] ? [['d', false], ['n', true]] : [['d', false]];
  const res = {};
  for (const [m, night] of modes) {
    res[m] = await page.evaluate(async ([fn, tr, key, night, rect, texMax]) => { const S = globalThis.__sw; if (key) S.UI[key] = night; S.stadiumOn(); S.loadTrack(tr);
      // ad holdings: draw one creative each from the game's built-in set (the game rotates them; the diorama keeps the first)
      S.ADX.t = 0; S.adsUpdate(1); await Promise.all([...S.ADX.tex.values()]); await new Promise((ok) => setTimeout(ok, 50));
      return (0, eval)('(' + fn + ')')({ rect, texMax }); },
      [exportScene.toString(), tr, NIGHT_KEY[tr], night, rect, TEX_MAX]);
  }
  // one file per track: groups and textures shared by day and night are stored once (mask 1 day, 2 night)
  const blobs = [], at = { n: 0 }; const put = (buf) => { const off = at.n; blobs.push(buf); at.n += buf.length; const pad = (4 - (buf.length % 4)) % 4; if (pad) { blobs.push(Buffer.alloc(pad)); at.n += pad; } return [off, buf.length]; };
  const texKey = new Map(), texH = [], grpKey = new Map(), grpH = [];
  for (const [m] of modes) {
    const R = res[m], bit = m === 'd' ? 1 : 2, remap = [];
    R.remap = remap;
    R.tex.forEach((t, i) => { const bytes = Buffer.from(t.url.split(',')[1], 'base64'), h = crypto.createHash('sha1').update(bytes).digest('hex') + JSON.stringify([t.ws, t.wt, t.near, t.flip]);
      let id = texKey.get(h); if (id === undefined) { id = texH.length; texKey.set(h, id); texH.push({ b: put(bytes), w: t.w, h: t.h, ws: t.ws, wt: t.wt, near: t.near, flip: t.flip }); } remap[i] = id; });
    for (const g of R.groups) {
      const s = Object.assign({}, g.s, { map: g.s.map >= 0 ? remap[g.s.map] : -1 });
      const parts = [g.pos, g.nor, g.col, g.uv || '', g.idx].map((x) => Buffer.from(x, 'base64'));
      const h = crypto.createHash('sha1').update(JSON.stringify(s) + JSON.stringify(R.B)).update(Buffer.concat(parts)).digest('hex');
      let G2 = grpKey.get(h);
      if (G2) { G2.m |= bit; continue; }
      G2 = { m: bit, s, n: g.n, pos: put(parts[0]), nor: put(parts[1]), col: put(parts[2]), uv: g.uv ? put(parts[3]) : null, idx: put(parts[4]) };
      grpKey.set(h, G2); grpH.push(G2);
    }
  }
  // groups are hashed with their mode's bounds, so a group shared by day and night (mask 3) has the same bounds in both
  const spr = {}; for (const [m] of modes) { const remap = res[m].remap; spr[m] = res[m].spr.map((o) => Object.assign(o, { map: o.map >= 0 ? remap[o.map] : -1 })); }
  const head = { v: 1, track: tr, bounds: Object.fromEntries(modes.map(([m]) => [m, res[m].B])), light: Object.fromEntries(modes.map(([m]) => [m, res[m].light])), tex: texH, groups: grpH, spr };
  if (modes.some(([m]) => res[m].beams.length)) head.beams = Object.fromEntries(modes.map(([m]) => [m, res[m].beams]));
  let hj = Buffer.from(JSON.stringify(head)); const hp = (4 - (hj.length % 4)) % 4; if (hp) hj = Buffer.concat([hj, Buffer.from(' '.repeat(hp))]);
  const len = Buffer.alloc(4); len.writeUInt32LE(hj.length, 0);
  fs.writeFileSync(path.join('scenery', tr + '.bin'), Buffer.concat([len, hj, ...blobs]));
  console.log(tr.padEnd(9), modes.map(([m]) => m + ' ' + Math.round(res[m].tris / 1000) + 'k tris ' + res[m].groups.length + ' mats ' + res[m].tex.length + ' tex' + (res[m].spr.length ? ' ' + res[m].spr.length + ' sprites' : '') + (res[m].skipped.points ? ' (' + res[m].skipped.points + ' particle sets left out)' : '')).join(' | '),
    '->', Math.round(fs.statSync(path.join('scenery', tr + '.bin')).size / 1024) + ' KB');
}
if (errs.length) console.log('page errors:', errs.slice(0, 5));
await b.close();
