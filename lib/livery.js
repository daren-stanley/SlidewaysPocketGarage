// v1.1 (game v10.3) liveries: a driver's saved stripes and decals on a car built by buildCar, drawn by the game's own paint shader
// (lib/livery_art.js, copied from the game by tools/sync_livery.py). A livery is { s: stripes, d: decals } in the paint mesh's own
// coordinates, as the game's lvFit / lvLoad / dcLoad use them; it comes from players.garage.lv[car] (your garage) or a replay's look.lv.
import * as THREE from 'three';
import { LV_MAX, LV_HEAD, LV_BODY, DC_BODY, dcInfo, dcMeas, dcDrawIn, dcFrame, dcFontsReady } from './livery_art.js';

let fontsP = null;
export function gameFonts() {   // the game's fonts for the decal art (the pages do not load them otherwise)
  if (fontsP) return fontsP;
  if (!document.querySelector('link[data-lv-fonts]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.lvFonts = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Bebas+Neue&family=Kanit:ital,wght@1,900&family=Noto+Sans+JP:wght@900&family=Lobster&family=Alfa+Slab+One&family=Metal+Mania&family=Titan+One&display=swap';
    document.head.appendChild(l);
  }
  return (fontsP = dcFontsReady());
}
const okStripe = (t) => t && Array.isArray(t.m) && t.m.length === 16 && Array.isArray(t.e) && t.e.length === 3 && Array.isArray(t.w) && t.w.length === 3 && Array.isArray(t.a) && t.a.length === 3 && Number.isInteger(t.c);
const okDecal = (t) => t && typeof t.d === 'string' && dcInfo()[t.d] && Array.isArray(t.p) && Array.isArray(t.u) && Array.isArray(t.v) && t.s > 0;

// car = buildCar's result ({ body, paint }); returns it. Does nothing when the livery is empty.
export function liveryFit(car, lv) {
  if (!car || !car.paint || !lv) return car;
  const S = (Array.isArray(lv.s) ? lv.s : []).filter(okStripe).slice(0, LV_MAX), D = (Array.isArray(lv.d) ? lv.d : []).filter(okDecal).slice(0, 10);
  if (!S.length && !D.length) return car;
  const U = { uSN: { value: S.length }, uSM: { value: [] }, uSW: { value: [] }, uSE: { value: [] }, uSC: { value: [] }, uSA: { value: [] }, uDN: { value: 0 }, uDT: { value: null } };
  ['uDP', 'uDU', 'uDV', 'uDR'].forEach((k) => { U[k] = { value: [] }; for (let i = 0; i < 10; i++) U[k].value.push(new THREE.Vector4()); });
  for (let i = 0; i < LV_MAX; i++) { U.uSM.value.push(new THREE.Matrix4()); U.uSW.value.push(new THREE.Vector4()); U.uSE.value.push(new THREE.Vector3()); U.uSC.value.push(new THREE.Color()); U.uSA.value.push(new THREE.Vector4()); }
  S.forEach((t, i) => {
    U.uSM.value[i].fromArray(t.m); U.uSE.value[i].fromArray(t.e); U.uSW.value[i].set(t.w[0], t.w[1], t.w[2], (t.mi ? 1 : 0) + (t.wr ? 2 : 0));
    U.uSC.value[i].setHex(t.c); U.uSA.value[i].set(t.a[0], t.a[1], t.a[2], 1);
  });
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace;   // three r170: the art is sRGB
  const decals = () => {   // the atlas (ten 256x128 cells) and each decal's frame, as the game's dcLoad (paint mesh scale 1: depth window 0.45 m)
    if (!D.length) return;
    const x = cv.getContext('2d'); x.clearRect(0, 0, 1024, 512);
    D.forEach((t, i) => {
      const c = Number.isInteger(t.c) ? t.c : dcInfo()[t.d].c, n = Number.isInteger(t.n) ? t.n : 23;
      const a = dcMeas(t.d).a, cx = (i % 4) * 256 + 128, cy = Math.floor(i / 4) * 128 + 64, w = a >= 240 / 112 ? 240 : 112 * a, h = w / a;
      dcDrawIn(x, t.d, cx, cy, h, c, n);
      if (dcInfo()[t.d].br) { x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(cx - 128, cy - 64, 256, 128); x.restore(); }   // v1.4 full-colour art printed darker, as the game does
      const F = dcFrame(t, false);
      U.uDP.value[i].set(F.P.x, F.P.y, F.P.z, 0.45); U.uDU.value[i].set(F.U.x / F.hw, F.U.y / F.hw, F.U.z / F.hw, t.mi ? 1 : 0); U.uDV.value[i].set(F.V.x / F.hh, F.V.y / F.hh, F.V.z / F.hh, 0);
      U.uDR.value[i].set((cx - w / 2) / 1024, 1 - (cy + h / 2) / 512, w / 1024, h / 512);
    });
    tex.needsUpdate = true; U.uDT.value = tex; U.uDN.value = D.length;
  };
  decals(); gameFonts().then(decals);   // drawn now with whatever fonts are in, again once the game's fonts have loaded
  const fit = (m, body, key) => {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vSp; varying vec3 vSn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSp = position; vSn = objectNormal;');
    sh.fragmentShader = LV_HEAD + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + body);
  };
  m.customProgramCacheKey = () => key; m.needsUpdate = true;
  };
  fit(car.paint, LV_BODY + DC_BODY, 'pg_lv');
  if (car.trim) fit(car.trim, DC_BODY, 'pg_dc');   // v1.2 (game v10.31): decals also stick to the black trim, stripes do not
  car.livery = U;
  return car;
}
