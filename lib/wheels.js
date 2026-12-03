// Copied from the Slideways repo (tools/wheels/wheels.js) by tools/sync_cars.py: do not edit here.
/* ---------- wheels (v2.0): one standard wheel system for every car ----------
   A rim style is a spec traced from reference photos: spoke half-width vs radius (straight-on face view), face depth vs
   radius and lip / flange / barrel radii (three-quarter and side views). Sizes are fractions of the rim's outer radius Ro.
   The tyre keeps the car's outer diameter (CARS[id].wheelRadius); the rim diameter comes from the Wheel size setting
   (13" to 20"), so a bigger rim means a lower-profile tyre, as on a real car, and physics and ride height don't change.
   Two detail levels from the same spec: lod 0 = garage / shop (about 3,800 triangles, with a fine black outline),
   lod 1 = race (about 410 triangles). Each wheel is ONE mesh with per-vertex colours (one draw); the calliper is a
   separate small mesh fixed to the steering pivot so it doesn't spin. Axle along z, face towards +z.
   Source of truth: tools/wheels/wheels.js, inlined by tools/patches/patch_v20.py. */
const WHEEL_STYLES = {
  // Drift 6 (v2.0): six-spoke drift wheel traced from Daren's reference sheet; Slideways' own centre
  // (4 chrome nuts between the spokes, chamfered hex cap with a blank badge). Default for every car.
  drift6: {
    name: 'Drift 6', spokes: 6, phase: 0,
    radii: [0.29, 0.330, 0.340, 0.350, 0.362, 0.377, 0.402, 0.44, 0.49, 0.552, 0.615, 0.678, 0.715, 0.732, 0.752, 0.772, 0.790], radiiRace: [0.33, 0.37, 0.52, 0.78],
    hw: [[0.330, 30.0], [0.340, 27.4], [0.350, 24.9], [0.362, 21.4], [0.377, 18.5], [0.402, 16.0], [0.440, 14.0], [0.490, 11.7], [0.552, 9.6], [0.615, 8.0], [0.678, 6.8], [0.715, 6.4], [0.732, 8.0], [0.752, 10.5], [0.772, 14.5], [0.790, 19.0]],
    face: [[0.28, -0.020], [0.40, -0.034], [0.50, -0.062], [0.60, -0.097], [0.70, -0.132], [0.745, -0.146], [0.772, -0.152], [0.792, -0.153]],
    spokeT: 0.095, chamfer: 0.013,
    hubR: 0.300, hubZ: -0.006, flangeR: 0.742, flangeZ: -0.155, lipIn: 0.800, groove: 0.875, rollIn: 0.950,
    nuts: 4, nutPhase: Math.PI / 4, pcd: 0.200, capR: 0.118,
    brake: { discOut: 0.66, discIn: 0.37, z: -0.33, calAng: Math.PI * 0.80, calSpan: 0.34 }
  }
};
// Sport Ex N (v2.1, Daren's sketch): deep dish. Straight spokes in ONE flat plane set deep in the rim (dishW = depth from
// the lip as a fraction of the tyre width), a long polished dish from the flared lip back to that plane, hub boss proud of it.
// Spoke widths are arc half-widths (×Ro) at the hub and at the dish; nuts sit between the spokes.
[5, 6, 7].forEach((n) => {
  WHEEL_STYLES['sportex' + n] = {
    name: 'Sport Ex ' + n, spokes: n, phase: Math.PI / 2, deep: true, dishW: 0.55, dishIn: 0.035, shop: true,
    arcHub: n === 7 ? 0.060 : 0.072, arcRim: n === 7 ? 0.046 : 0.056,
    spokeT: 0.085, chamfer: 0.012, hubR: 0.255, hubUp: 0.055, lipIn: 0.805, groove: 0.880, rollIn: 0.952,
    nuts: n === 5 ? 5 : 4, nutPhase: Math.PI / 2 + Math.PI / n, pcd: 0.175, capR: 0.105,
    brake: { discOut: 0.66, discIn: 0.37, calAng: Math.PI * 0.80, calSpan: 0.34 }
  };
});
// Hunter (v2.7, Daren's sketch, 21 Oct): 8-spoke concave wheel on the Sport Ex rim and hub. Section A-A: each spoke's
// face curves from the bottom of the lip slope down to the hub; offset = rim face (lip) to hub face in mm, the same on
// every car and rim size. Face depth along the spoke is faceK x offset (traced from the sketch), the back of every
// spoke is one flat plane at backK x offset, and the spoke flanks are drafted: narrow face, wider base that merges
// into a solid ring round the hub (front view, white flanks). Widths are arc half-widths (xRo).
// Hunter 8 / 10 / 12 (v2.71): same profile; spokes slimmer as the count rises (face and base widths x sqrt(8 / n)) so they
// stay apart at the hub; nuts sit between spokes (5 on the 10-spoke). The 8-spoke keeps the id 'hunter' so saves carry over.
[8, 10, 12].forEach((n) => {
  const k = Math.sqrt(8 / n);
  WHEEL_STYLES[n === 8 ? 'hunter' : 'hunter' + n] = {
    name: 'Hunter ' + n, spokes: n, phase: Math.PI / 2, concave: true, shop: true,
    offset: 50, faceK: [[0.255, 1.10], [0.48, 0.888], [0.68, 0.74], [0.79, 0.52]], backK: 1.44,
    arcFace: 0.068 * k, arcBackHub: 0.11, arcBackRim: 0.074 * k, flangeR: 0.775,
    spokeT: 0.085, chamfer: n === 8 ? 0.010 : 0.008, hubR: 0.255, lipIn: 0.805, groove: 0.880, rollIn: 0.952,
    nuts: n === 10 ? 5 : 4, nutPhase: Math.PI / 2 + Math.PI / n, pcd: 0.175, capR: 0.105,
    brake: { discOut: 0.66, discIn: 0.37, calAng: Math.PI * 0.80, calSpan: 0.34 }
  };
});
const DEFAULT_WHEEL = 'drift6', WHEEL_MIN_IN = 13, WHEEL_MAX_IN = 20;
// rim outer radius as a fraction of the tyre radius for a given rim diameter in inches (lip adds about 12 mm)
const rimRatio = (inches, R) => Math.min(0.9, Math.max(0.5, (inches * 0.0254 / 2 + 0.012) / R));
function wheelData(styleId, R, W, inches, lod, rimHex) {
  const S = WHEEL_STYLES[styleId] || WHEEL_STYLES[DEFAULT_WHEEL], TAU = Math.PI * 2;
  const ratio = rimRatio(inches, R), Ro = ratio * R, h = W / 2;
  let SP = S;
  if (S.deep) {   // deep dish: flat spoke plane at -dishW·W from the lip face, in units of Ro
    const fz = -S.dishW * W / Ro, rIn = S.lipIn - S.dishIn, rows = [];
    for (let k = 0; k <= 8; k++) { const r = S.hubR - 0.01 + (rIn + 0.008 - S.hubR + 0.01) * k / 8, arc = S.arcHub + (S.arcRim - S.arcHub) * k / 8; rows.push([r, Math.asin(Math.min(0.9, arc / r)) * 180 / Math.PI]); }
    SP = Object.assign({}, S, { hw: rows, face: [[0, fz], [1, fz]], flangeR: rIn, flangeZ: fz, hubZ: fz + S.hubUp,
      radii: rows.map((q) => q[0]), radiiRace: [rows[0][0], rows[8][0]],
      brake: Object.assign({}, S.brake, { z: fz - 0.26 }) });
  }
  if (S.concave) {   // concave (Hunter): curved spoke face from the lip slope to the hub, flat back plane, offset in mm
    const mm = (v) => v / 1000 / Ro, rimW = (0.80 + 0.92) * h / Ro;   // rim face to rim back, xRo
    const off = Math.min(mm(S.offset), rimW * 0.8 / S.backK / 1.0);     // keep the spoke backs inside the rim
    const r0 = S.hubR - 0.01, r1 = S.flangeR + 0.008, N = 8, rows = [], back = [], face = [];
    for (let k = 0; k <= N; k++) {
      const r = r0 + (r1 - r0) * k / N, u = k / N, cap = Math.PI / S.spokes;
      rows.push([r, Math.min(cap, Math.asin(Math.min(0.9, S.arcFace / r))) * 180 / Math.PI]);
      back.push([r, Math.min(cap, Math.asin(Math.min(0.99, (S.arcBackHub + (S.arcBackRim - S.arcBackHub) * u) / r))) * 180 / Math.PI]);
    }
    S.faceK.forEach((q) => face.push([q[0], -off * q[1]]));
    const fz = -off * S.faceK[S.faceK.length - 1][1], bz = -off * S.backK;
    SP = Object.assign({}, S, { deep: true, dishIn: S.lipIn - S.flangeR, hw: rows, hwB: back, face: face, backZ: bz, flangeZ: fz, hubZ: -off,
      radii: rows.map((q) => q[0]), radiiRace: [rows[0][0], rows[8][0]],   // race: straight face (keeps it under 450 triangles)
      brake: Object.assign({}, S.brake, { z: bz - 0.15 }) });
  }
  function Mesh() { this.p = []; this.i = []; }
  Mesh.prototype.v = function (x, y, z) { this.p.push(x, y, z); return this.p.length / 3 - 1; };
  Mesh.prototype.tri = function (a, b, c, hint) {
    const P = this.p, A = 3 * a, B = 3 * b, C = 3 * c;
    const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * hint[0] + ny * hint[1] + nz * hint[2] >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  };
  Mesh.prototype.quad = function (a, b, c, d, hn) { this.tri(a, b, c, hn); this.tri(a, c, d, hn); };
  const pol = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z];
  const lerpTab = (tab, x) => { if (x <= tab[0][0]) return tab[0][1]; for (let k = 1; k < tab.length; k++) if (x <= tab[k][0]) { const a = tab[k - 1], b = tab[k]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return tab[tab.length - 1][1]; };
  const nrm = (r0, z0, r1, z1, s) => { const dr = r1 - r0, dz = z1 - z0, l = Math.hypot(dr, dz) || 1; return [-dz / l * s, dr / l * s]; };
  function lathe(m, prof, seg, side) {
    side = side || 1;
    const rings = prof.map((q) => { const ids = []; for (let s = 0; s < seg; s++) ids.push(m.v.apply(m, pol(q[0], s / seg * TAU, q[1]))); return ids; });
    for (let k = 0; k < prof.length - 1; k++) for (let s = 0; s < seg; s++) {
      const t = (s + 0.5) / seg * TAU, n = nrm(prof[k][0], prof[k][1], prof[k + 1][0], prof[k + 1][1], side);
      m.quad(rings[k][s], rings[k][(s + 1) % seg], rings[k + 1][(s + 1) % seg], rings[k + 1][s], [Math.cos(t) * n[0], Math.sin(t) * n[0], n[1]]);
    }
  }
  function fan(m, r, zEdge, zC, seg, dir, a0) {
    a0 = a0 || 0; const c = m.v(0, 0, zC), ring = [];
    for (let s = 0; s < seg; s++) ring.push(m.v.apply(m, pol(r, a0 + s / seg * TAU, zEdge)));
    for (let s = 0; s < seg; s++) m.tri(c, ring[s], ring[(s + 1) % seg], [0, 0, dir]);
  }
  const P = { tire: new Mesh(), rim: new Mesh(), edge: new Mesh(), shade: new Mesh(), hub: new Mesh(), nut: new Mesh(), disc: new Mesh(), caliper: new Mesh() };
  // ---- tyre: radii as a fraction f of the sidewall, from the bead (just under the lip) to the tread
  const Rb = (ratio - 0.013) * R, tr = (f) => Rb + (R - Rb) * f, T = P.tire;
  if (lod) {
    lathe(T, [[tr(0), 0.80 * h], [tr(0.597), h], [tr(0.94), 0.78 * h]], 20);
    lathe(T, [[tr(0.94), 0.78 * h], [R, 0.42 * h], [R, -0.42 * h], [tr(0.194), -h]], 20);
  } else {   // bead, rim protector, sidewall, shoulder (smooth); tread (own group = crisp edge); inner side
    lathe(T, [[tr(0), 0.80 * h], [tr(0.133), 0.93 * h], [tr(0.315), 0.98 * h], [tr(0.516), h], [tr(0.778), 0.955 * h], [tr(0.927), 0.84 * h]], 48);
    lathe(T, [[tr(0.927), 0.84 * h], [tr(0.988), 0.66 * h], [R, 0.40 * h], [R, -0.40 * h], [tr(0.988), -0.66 * h]], 48);
    lathe(T, [[tr(0.988), -0.66 * h], [tr(0.798), -0.93 * h], [tr(0.194), -h]], 48);
  }
  // ---- rim (all z relative to the rim face, shifted to the tyre bead at the end)
  const segL = lod ? 20 : 48, zr = (z) => z * Ro, rr = (r) => r * Ro, Z0 = 0.80 * h, back = -0.92 * h - Z0;
  if (lod) {
    lathe(P.rim, [[rr(1.0), zr(-0.03)], [rr(SP.lipIn), 0]], segL, -1);
    if (SP.deep) { lathe(P.rim, [[rr(SP.lipIn), 0], [rr(SP.lipIn - SP.dishIn * 0.35), zr(SP.flangeZ * 0.55)]], segL, -1); lathe(P.shade, [[rr(SP.lipIn - SP.dishIn * 0.35), zr(SP.flangeZ * 0.55)], [rr(SP.flangeR), zr(SP.flangeZ)]], segL, -1); }
    else lathe(P.shade, [[rr(SP.lipIn), 0], [rr(SP.flangeR + 0.01), zr(SP.flangeZ)]], segL, -1);
  } else {
    lathe(P.shade, [[rr(1.0), zr(-0.045)], [rr(0.993), zr(-0.016)]], segL, -1);                         // rolled edge, back
    lathe(P.edge, [[rr(0.993), zr(-0.016)], [rr(0.978), zr(-0.003)]], segL, -1);                         // rolled edge highlight
    lathe(P.rim, [[rr(0.978), zr(-0.003)], [rr(SP.rollIn), 0]], segL, -1);
    lathe(P.rim, [[rr(SP.rollIn), 0], [rr(SP.groove + 0.006), zr(0.002)]], segL, -1);                      // lip
    lathe(P.shade, [[rr(SP.groove + 0.006), zr(0.002)], [rr(SP.groove), zr(-0.008)], [rr(SP.groove - 0.006), zr(0.002)]], segL, -1);   // groove
    lathe(P.rim, [[rr(SP.groove - 0.006), zr(0.002)], [rr(SP.lipIn + 0.008), zr(0.004)]], segL, -1);
    lathe(P.edge, [[rr(SP.lipIn + 0.008), zr(0.004)], [rr(SP.lipIn), zr(-0.006)]], segL, -1);             // lip inner edge highlight
    if (SP.deep) {   // long polished dish, darker near the spoke plane
      const zf = SP.flangeZ, rIn = SP.flangeR;
      lathe(P.rim, [[rr(SP.lipIn), zr(-0.006)], [rr(SP.lipIn - SP.dishIn * 0.35), zr(zf * 0.55)]], segL, -1);
      lathe(P.shade, [[rr(SP.lipIn - SP.dishIn * 0.35), zr(zf * 0.55)], [rr(rIn), zr(zf)]], segL, -1);
    } else lathe(P.shade, [[rr(SP.lipIn), zr(-0.006)], [rr(SP.lipIn - 0.006), zr(SP.flangeZ)]], segL, -1);          // dish wall
    if (!SP.deep) lathe(P.rim, [[rr(SP.lipIn - 0.006), zr(SP.flangeZ)], [rr(SP.flangeR), zr(SP.flangeZ)]], segL, -1);      // flange ring
    lathe(P.shade, [[rr(SP.flangeR), zr(SP.flangeZ)], [rr(SP.flangeR), back]], segL, 1);                    // barrel
  }
  // ---- spokes: traced half-width table and concave face profile; bevels (edge) on the garage version
  const radii = lod ? SP.radiiRace : SP.radii;
  const t = SP.spokeT, ch = lod ? 0 : SP.chamfer, MERGED = 29 * Math.PI / 180;
  for (let k = 0; k < SP.spokes; k++) {
    const a = SP.phase + k / SP.spokes * TAU, sL = [Math.sin(a), -Math.cos(a), 0], sR = [-Math.sin(a), Math.cos(a), 0];
    const rows = radii.map((r) => {
      const hw = Math.min(lerpTab(SP.hw, r), 30) * Math.PI / 180, z = lerpTab(SP.face, r), ci = hw > MERGED ? 0 : Math.min(ch / r, hw * 0.45), Rr = rr(r), zb = zr(z - (ci ? ch : 0));
      const hb = SP.hwB ? lerpTab(SP.hwB, r) * Math.PI / 180 : hw, zk = zr(SP.backZ !== undefined ? SP.backZ : z - t);   // drafted flanks / flat back (Hunter)
      return { oL: pol(Rr, a - hw, zb), iL: pol(Rr, a - hw + ci, zr(z)), iR: pol(Rr, a + hw - ci, zr(z)), oR: pol(Rr, a + hw, zb), bL: pol(Rr, a - hb, zk), bR: pol(Rr, a + hb, zk), hw: hw };
    });
    const q = (m, p0, p1, p2, p3, hn) => m.quad(m.v.apply(m, p0), m.v.apply(m, p1), m.v.apply(m, p2), m.v.apply(m, p3), hn);
    for (let s = 0; s < rows.length - 1; s++) {
      const A = rows[s], B = rows[s + 1];
      q(P.rim, A.iL, A.iR, B.iR, B.iL, [0, 0, 1]);
      if (ch && (A.hw < MERGED || B.hw < MERGED)) { q(P.edge, A.oL, A.iL, B.iL, B.oL, [sL[0] * 0.5, sL[1] * 0.5, 0.8]); q(P.edge, A.iR, A.oR, B.oR, B.iR, [sR[0] * 0.5, sR[1] * 0.5, 0.8]); }
      if (A.hw < MERGED + 0.01 || B.hw < MERGED + 0.01) { q(P.shade, A.oL, B.oL, B.bL, A.bL, sL); q(P.shade, A.oR, B.oR, B.bR, A.bR, sR); }
    }
  }
  // ---- hub boss, nuts, centre cap
  const hz = zr(SP.hubZ), segH = lod ? 12 : 36;
  if (lod) { if (SP.deep) lathe(P.shade, [[rr(SP.hubR), zr(SP.flangeZ - 0.01)], [rr(SP.hubR), hz]], segH, 1); fan(P.rim, rr(SP.hubR), hz, hz, segH, 1); }
  else {
    lathe(P.edge, [[rr(SP.hubR), zr(lerpTab(SP.face, SP.hubR) - 0.01)], [rr(SP.hubR), hz - zr(0.008)], [rr(SP.hubR - 0.008), hz]], segH, 1);
    lathe(P.rim, [[rr(SP.hubR - 0.008), hz], [rr(SP.capR + 0.035), hz]], segH, -1);
    for (let k = 0; k < SP.nuts; k++) {   // chrome hex nut with a conical seat and a dark socket
      const a = SP.nutPhase + k / SP.nuts * TAU, cx = rr(SP.pcd) * Math.cos(a), cy = rr(SP.pcd) * Math.sin(a), rn = rr(0.040), hn = zr(0.045), N = P.nut;
      const ring = (r, z, o) => { const ids = []; for (let s = 0; s < 6; s++) { const b = s / 6 * TAU + (o || 0); ids.push(N.v(cx + r * Math.cos(b), cy + r * Math.sin(b), z)); } return ids; };
      const r0 = ring(rn * 1.15, hz), r1 = ring(rn, hz + hn * 0.25), r2 = ring(rn, hz + hn), r3 = ring(rn * 0.82, hz + hn * 1.12), holeR = rn * 0.45, hole = ring(holeR, hz + hn * 1.12, Math.PI / 6);
      [[r0, r1], [r1, r2], [r2, r3]].forEach((L) => { for (let s = 0; s < 6; s++) { const b = (s + 0.5) / 6 * TAU; N.quad(L[0][s], L[0][(s + 1) % 6], L[1][(s + 1) % 6], L[1][s], [Math.cos(b), Math.sin(b), 0.3]); } });
      for (let s = 0; s < 6; s++) N.quad(r3[s], r3[(s + 1) % 6], hole[(s + 1) % 6], hole[s], [0, 0, 1]);
      const hc = P.hub.v(cx, cy, hz + hn * 0.9), hr = []; for (let s = 0; s < 6; s++) { const b = s / 6 * TAU + Math.PI / 6; hr.push(P.hub.v(cx + holeR * Math.cos(b), cy + holeR * Math.sin(b), hz + hn * 1.121)); }
      for (let s = 0; s < 6; s++) P.hub.tri(hc, hr[s], hr[(s + 1) % 6], [0, 0, 1]);
    }
    // centre cap: hexagonal, chamfered, blank round badge
    const cR = rr(SP.capR), cz1 = hz + zr(0.035), cz2 = hz + zr(0.048), hexA = Math.PI / 6;
    const hring = (r, z, m) => { const ids = []; for (let s = 0; s < 6; s++) { const b = s / 6 * TAU + hexA; ids.push(m.v(r * Math.cos(b), r * Math.sin(b), z)); } return ids; };
    const w0 = hring(cR, hz, P.shade), w1 = hring(cR, cz1, P.shade);
    for (let s = 0; s < 6; s++) { const b = (s + 0.5) / 6 * TAU + hexA; P.shade.quad(w0[s], w0[(s + 1) % 6], w1[(s + 1) % 6], w1[s], [Math.cos(b), Math.sin(b), 0]); }
    const e0 = hring(cR, cz1, P.edge), e1 = hring(cR * 0.86, cz2, P.edge);
    for (let s = 0; s < 6; s++) { const b = (s + 0.5) / 6 * TAU + hexA; P.edge.quad(e0[s], e0[(s + 1) % 6], e1[(s + 1) % 6], e1[s], [Math.cos(b) * 0.6, Math.sin(b) * 0.6, 0.8]); }
    const NB = 18, ho = [], bo = [], bT = [], bB = [];
    for (let s = 0; s < NB; s++) {
      const u = s / NB, side = Math.floor(u * 6) % 6, f = u * 6 - Math.floor(u * 6), c0 = side / 6 * TAU + hexA, c1 = (side + 1) / 6 * TAU + hexA, r = cR * 0.86, ang = u * TAU + hexA;
      ho.push(P.rim.v(r * ((1 - f) * Math.cos(c0) + f * Math.cos(c1)), r * ((1 - f) * Math.sin(c0) + f * Math.sin(c1)), cz2));
      bo.push(P.rim.v.apply(P.rim, pol(cR * 0.5, ang, cz2)));
      bT.push(P.shade.v.apply(P.shade, pol(cR * 0.5, ang, cz2))); bB.push(P.shade.v.apply(P.shade, pol(cR * 0.5, ang, cz2 - zr(0.006))));
    }
    for (let s = 0; s < NB; s++) {
      const ang = (s + 0.5) / NB * TAU + hexA;
      P.rim.quad(ho[s], ho[(s + 1) % NB], bo[(s + 1) % NB], bo[s], [0, 0, 1]);
      P.shade.quad(bT[s], bT[(s + 1) % NB], bB[(s + 1) % NB], bB[s], [-Math.cos(ang), -Math.sin(ang), 0]);
    }
    fan(P.hub, cR * 0.5, cz2 - zr(0.006), cz2 - zr(0.006), 18, 1, hexA);
    // brake disc and hat behind the spokes, calliper (returned separately: it doesn't spin)
    const B = SP.brake, dz = zr(B.z);
    lathe(P.disc, [[rr(B.discOut), dz], [rr((B.discOut + B.discIn) / 2), dz + zr(0.004)], [rr(B.discIn), dz]], 32, -1);
    lathe(P.hub, [[rr(B.discIn), dz], [rr(B.discIn - 0.02), dz + zr(0.08)], [0, dz + zr(0.08)]], 16, -1);
    const segC = 6, c0r = rr(0.53), c1r = rr(0.72), zf = dz + zr(0.13), zb = dz - zr(0.06), C = P.caliper, ang = [];
    for (let s = 0; s <= segC; s++) ang.push(B.calAng - B.calSpan / 2 + s / segC * B.calSpan);
    const cq = (p0, p1, p2, p3, hn) => C.quad(C.v.apply(C, p0), C.v.apply(C, p1), C.v.apply(C, p2), C.v.apply(C, p3), hn);
    for (let s = 0; s < segC; s++) {
      const a0 = ang[s], a1 = ang[s + 1], am = (a0 + a1) / 2;
      cq(pol(c0r, a0, zf), pol(c1r, a0, zf), pol(c1r, a1, zf), pol(c0r, a1, zf), [0, 0, 1]);
      cq(pol(c1r, a0, zf), pol(c1r, a0, zb), pol(c1r, a1, zb), pol(c1r, a1, zf), [Math.cos(am), Math.sin(am), 0]);
      cq(pol(c0r, a0, zf), pol(c0r, a0, zb), pol(c0r, a1, zb), pol(c0r, a1, zf), [-Math.cos(am), -Math.sin(am), 0]);
    }
    [ang[0], ang[segC]].forEach((a, e) => { const sg = e ? 1 : -1; cq(pol(c0r, a, zf), pol(c1r, a, zf), pol(c1r, a, zb), pol(c0r, a, zb), [-Math.sin(a) * sg, Math.cos(a) * sg, 0]); });
  }
  fan(P.hub, rr(SP.flangeR + 0.01), back + zr(0.02), back + zr(0.02), lod ? 12 : 24, 1);   // dark back plate
  // ---- colours per part, merge into one wheel geometry (+ calliper, + outline hull for the garage)
  const hx = (c) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255], rc = hx(rimHex);
  const COL = { tire: hx(0x16181d), rim: rc, edge: rc.map((v) => v + (1 - v) * 0.30), shade: rc.map((v) => v * 0.42), hub: hx(0x111317), nut: hx(0xaeb4bc), disc: hx(0x25272b), caliper: hx(0x7a1c16) };
  const merge = (keys) => {
    let nv = 0, ni = 0; keys.forEach((k) => { nv += P[k].p.length; ni += P[k].i.length; });
    const pos = new Float32Array(nv), col = new Float32Array(nv), idx = nv / 3 > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let ov = 0, oi = 0;
    keys.forEach((k) => {
      const m = P[k], c = COL[k], base = ov / 3;
      for (let j = 0; j < m.p.length; j += 3) { pos[ov + j] = m.p[j]; pos[ov + j + 1] = m.p[j + 1]; pos[ov + j + 2] = m.p[j + 2] + (k === 'tire' ? 0 : Z0); col[ov + j] = c[0]; col[ov + j + 1] = c[1]; col[ov + j + 2] = c[2]; }
      for (let j = 0; j < m.i.length; j++) idx[oi + j] = m.i[j] + base;
      ov += m.p.length; oi += m.i.length;
    });
    return { pos: pos, col: col, idx: idx, tris: ni / 3 };
  };
  const out = { wheel: merge(['tire', 'rim', 'edge', 'shade', 'hub', 'nut', 'disc']), caliper: lod ? null : merge(['caliper']), outline: null, ratio: ratio };
  if (!lod) {   // outline hull: tyre, rim and highlights pushed 3.5 mm along normals averaged over welded positions
    const o = merge(['tire', 'rim', 'edge']), n = new Float32Array(o.pos.length), key = new Map();
    for (let j = 0; j < o.idx.length; j += 3) {
      const a = o.idx[j] * 3, b = o.idx[j + 1] * 3, c = o.idx[j + 2] * 3, p = o.pos;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      [a, b, c].forEach((v) => { const kk = Math.round(p[v] * 2e4) + ',' + Math.round(p[v + 1] * 2e4) + ',' + Math.round(p[v + 2] * 2e4); let e = key.get(kk); if (!e) key.set(kk, (e = [0, 0, 0, []])); e[0] += fx; e[1] += fy; e[2] += fz; if (e[3].indexOf(v) < 0) e[3].push(v); });
    }
    key.forEach((e) => { const l = Math.hypot(e[0], e[1], e[2]) || 1; e[3].forEach((v) => { n[v] = e[0] / l; n[v + 1] = e[1] / l; n[v + 2] = e[2] / l; }); });
    for (let j = 0; j < o.pos.length; j++) o.pos[j] += n[j] * 0.0035;
    out.outline = o;
  }
  return out;
}

export { wheelData, WHEEL_STYLES, DEFAULT_WHEEL };
