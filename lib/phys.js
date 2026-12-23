// Slideways car physics, copied from the game (src/phys.js in daren-stanley/Slideways) so RC drive in the garage handles exactly like the game.
// Only change (v0.8): free-standing wall segments without a track (setWalls), for the real room's walls and furniture in mixed reality.
// Re-copy when the game's physics changes, then re-apply that change (search for XW).
(function (root) {
  'use strict';

  // World units: the car is 4.2 units long. x/z are ground axes, heading th = 0 points along +x,
  // increasing th turns clockwise seen from above (a right turn).
  const TRACK = { L: 140, R: 45, W: 22, LIM: 14 };
  const PTOT = 2 * TRACK.L + 2 * Math.PI * TRACK.R;

  const DEFAULTS = {
    topSpeed: 52,      // u/s
    accel: 34,         // u/s^2 at low speed
    brake: 62,         // u/s^2
    gripLimit: 42,     // max lateral accel while gripping (u/s^2)
    slideGrip: 0.6,    // fraction of grip left in a deep slide (past ~30 deg)
    steerRate: 2.2,    // yaw rate demand at full lock (rad/s)
    stability: 1.0,    // how hard a slide pulls the nose back toward the velocity
    slideDrag: 0.8,     // speed bled off per unit of slip while sliding
    optimumSlip: 20,    // slip angle (deg) with no extra penalty
    overPenalty: 1,     // grip and speed lost for slip beyond the optimum
    scrub: 0.3,        // speed lost per unit of yaw rate * speed while gripping
    steerRamp: 7,      // how fast steering input ramps (per second), used by the page
    grassGrip: 0.55,
    grassTop: 0.55,
    grassDrag: 0.9
  };

  TRACK.length = PTOT;
  Object.assign(DEFAULTS, { topSpeed: 70, accel: 32, brake: 20, gripLimit: 20, slideGrip: 0.9, steerRate: 3.3,
    stability: 0, slideDrag: 0.05, optimumSlip: 30, overPenalty: 0.15, scrub: 0.56, steerRamp: 14,
    grassGrip: 0.65, grassTop: 0.93, grassDrag: 0, handbrakeDecel: 30, handbrakeGrip: 0.2, slopeEffect: 3,
    stiffness: 5, bangs: 1,   // v2.8: body stiffness (looks only: roll and pitch), exhaust bangs on (1) or off (0)
    yawResponse: 8, yawSpeedTotal: 0, yawNoFlip: 0,
    tailYaw: 1, tailThrottle: 1, tailGrip: 1,
    throttleGrip: 1, throttleGripFade: 1,   // v7.61
    wallCut: 0.5, wallKeep: 0.25 });   // v11.32 wall crash: throttle cut (s, at a full crash) and the share of the speed along the wall kept (dev sliders; were WALL_CUT / WALL_KEEP); v7.61 power oversteer: grip x throttleGrip on full throttle, fading back to 1 by throttleGripFade x top speed (1 / any = off)
  // v4.62 tailYaw / tailThrottle / tailGrip: multipliers on the steering's yaw, the throttle thrust and the sideways grip while sliding tail-first (1 = as before); v4.61: how fast the turn rate follows the steering (per second); yaw authority from the total speed (1) instead of the speed along the nose; steering keeps its direction while sliding (1)

  const K = {
    gripRate: 10,     // lateral velocity decay rate when gripping (1/s)
    drag: 0.12,
    rolling: 1.0,
    yawResponse: 8,
    brakeRear: 0.4,   // rear grip lost at full brake
    liftRear: 0.85,   // rear grip multiplier on lift-off at speed
    reverseTop: 14,
    wallBounce: 0.35
  };

  function projectStadium(x, z) {
    const L = TRACK.L, R = TRACK.R, hl = L / 2;
    const cx = Math.max(-hl, Math.min(hl, x));
    const dx = x - cx;
    const d = Math.hypot(dx, z);
    const off = d - R; // + outside the centreline circle, - inside
    let s;
    if (x > hl) {
      const phi = Math.atan2(z, x - hl);
      s = hl + (phi + Math.PI / 2) * R;
    } else if (x < -hl) {
      let phi = Math.atan2(z, x + hl);
      if (phi < 0) phi += 2 * Math.PI;
      s = hl + Math.PI * R + L + (phi - Math.PI / 2) * R;
    } else if (z < 0) {
      s = x >= 0 ? x : PTOT + x;
    } else {
      s = hl + Math.PI * R + (hl - x);
    }
    const sg = off >= 0 ? 1 : -1;
    return { off: off, d: d, s: s, nx: d > 1e-6 ? sg * dx / d : 0, nz: d > 1e-6 ? sg * z / d : 0 };
  }

  function centerPoint(s) {
    const L = TRACK.L, R = TRACK.R, hl = L / 2;
    s = ((s % PTOT) + PTOT) % PTOT;
    if (s < hl) return { x: s, z: -R, h: 0 };
    s -= hl;
    if (s < Math.PI * R) {
      const phi = -Math.PI / 2 + s / R;
      return { x: hl + R * Math.cos(phi), z: R * Math.sin(phi), h: phi + Math.PI / 2 };
    }
    s -= Math.PI * R;
    if (s < L) return { x: hl - s, z: R, h: Math.PI };
    s -= L;
    if (s < Math.PI * R) {
      const phi = Math.PI / 2 + s / R;
      return { x: -hl + R * Math.cos(phi), z: R * Math.sin(phi), h: phi + Math.PI / 2 };
    }
    s -= Math.PI * R;
    return { x: -hl + s, z: -R, h: 0 };
  }

  let spline = null;
  let HINT = null, RHINT = null, PHYS = false;   // v4.9: crossover tracks: lap position to search near (HINT inside stepCar = the car's c.s; RHINT for visuals)
  function setStadium() { spline = null; TRACK.W = 22; TRACK.LIM = 14; TRACK.length = PTOT; }
  function setSpline(pts, W, LIM, elev, limAt, opts) {
    opts = opts || {};
    const n = pts.length, S = [], open = !!opts.open;
    for (let i = 0; i < (open ? n - 1 : n); i++) {
      const p0 = open ? pts[Math.max(0, i - 1)] : pts[(i + n - 1) % n], p1 = pts[i];
      const p2 = open ? pts[i + 1] : pts[(i + 1) % n], p3 = open ? pts[Math.min(n - 1, i + 2)] : pts[(i + 2) % n];
      const seg = Math.max(8, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
      for (let k = 0; k < seg; k++) {
        const u = k / seg, u2 = u * u, u3 = u2 * u;
        const f = (ix) => 0.5 * (2 * p1[ix] + (-p0[ix] + p2[ix]) * u + (2 * p0[ix] - 5 * p1[ix] + 4 * p2[ix] - p3[ix]) * u2 + (-p0[ix] + 3 * p1[ix] - 3 * p2[ix] + p3[ix]) * u3);
        S.push([f(0), f(1)]);
      }
    }
    if (open) S.push([pts[n - 1][0], pts[n - 1][1]]);
    const N = S.length, cum = new Float64Array(N + 1);
    for (let i = 0; i < N; i++) { const a = S[i], b = S[(i + 1) % N]; cum[i + 1] = cum[i] + (open && i === N - 1 ? 0 : Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const len = open ? cum[N - 1] : cum[N];
    // spatial hash of the samples (16 m cells) so projection does not scan the whole road
    const grid = new Map();
    for (let i = 0; i < N; i++) { const k = Math.floor(S[i][0] / 16) * 65536 + Math.floor(S[i][1] / 16); let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(i); }
    spline = { S: S, N: N, cum: cum, len: len, W: W, elev: elev, limAt: limAt || null, flat: !!opts.flat, noGrass: !!opts.noGrass, halfAt: opts.halfAt || null, halfSide: opts.halfSide || null, colliders: opts.colliders || [],
      open: open, grid: grid, ground: opts.ground || null, limSide: opts.limSide || null,
      grip: opts.grip === undefined ? 1 : opts.grip, gripAt: opts.gripAt || null, kerb: opts.kerb || null,   // v7.20: halfSide(u, side) = road half-width per side (a lay-by is road, not grass)   // v5.2: gripAt(lap metres) overrides grip where a track has wet stretches (Midlake ford)   // v4.4: track grip (1 = dry), kerb(u, side) = kerb width
      cross: !!opts.cross };   // v4.9: the lap crosses itself: projections search near a remembered lap position
    RHINT = null;
    TRACK.W = W; TRACK.LIM = LIM; TRACK.length = len;
  }
  function splineProject(x, z, hs) {
    const S = spline.S, N = spline.N, cum = spline.cum;
    let bi = 0, bd = 1e18;
    const gx = Math.floor(x / 16), gz = Math.floor(z / 16);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = spline.grid.get((gx + a) * 65536 + gz + b); if (!c) continue;
      for (const i of c) { const dx = x - S[i][0], dz = z - S[i][1], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
    }
    if (bd > 256) for (let i = 0; i < N; i++) { const dx = x - S[i][0], dz = z - S[i][1], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
    if (spline.cross && hs != null) {   // v4.9: at a crossover two stretches share the spot: keep to the one near the remembered lap position
      let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < hs) lo = m + 1; else hi = m; }
      let wi = -1, wd = 1e18;
      for (let o = -40; o <= 60; o++) { const i = ((lo + o) % N + N) % N, dx = x - S[i][0], dz = z - S[i][1], d = dx * dx + dz * dz; if (d < wd) { wd = d; wi = i; } }
      if (wi >= 0 && wd < 35 * 35) { bi = wi; bd = wd; }
    }
    let best = null;
    const cand = spline.open ? [bi - 1, bi].filter((i) => i >= 0 && i < N - 1) : [(bi + N - 1) % N, bi];
    for (const i of cand) {
      const a = S[i], b = S[(i + 1) % N], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1;
      let u = ((x - a[0]) * ex + (z - a[1]) * ez) / l2; u = Math.max(0, Math.min(1, u));
      const cx = a[0] + ex * u, cz = a[1] + ez * u, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (!best || d < best.d) best = { d: d, dx: dx, dz: dz, s: cum[i] + Math.sqrt(l2) * u, tx: ex, tz: ez };
    }
    const side = (best.tx * best.dz - best.tz * best.dx) >= 0 ? 1 : -1;
    const tl = Math.hypot(best.tx, best.tz) || 1;
    return { off: side * best.d, d: best.d, s: best.s, nx: best.d > 1e-6 ? best.dx / best.d : 0, nz: best.d > 1e-6 ? best.dz / best.d : 0, tx: best.tx / tl, tz: best.tz / tl };
  }
  function project(x, z) { return spline ? splineProject(x, z, spline.cross ? (PHYS ? HINT : RHINT) : null) : projectStadium(x, z); }
  function groundY(x, z) {
    if (spline && spline.ground) return spline.ground(project(x, z), x, z);
    if (!spline || spline.flat) return 0;
    const p = project(x, z), dd = Math.max(0, p.d - spline.W / 2 - 1);
    return spline.elev(p.s / spline.len) + dd * 0.35 + Math.sin(x * 0.09) * Math.cos(z * 0.07) * Math.min(dd, 12) * 0.25;
  }
  const RUNUP = 42;   // v5.7: metres before the line a circuit run starts (stages: 14)
  function startPose() {
    if (!spline) return { x: -RUNUP, z: -TRACK.R, th: 0 };
    if (spline.startS !== undefined) {
      let j = 0; while (j < spline.N - 2 && spline.cum[j] < spline.startS - 14) j++;
      const a = spline.S[j], b = spline.S[j + 1];
      return { x: a[0], z: a[1], th: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    let i = spline.N - 1;
    while (i > 0 && spline.len - spline.cum[i] < RUNUP) i--;
    const a = spline.S[i], b = spline.S[(i + 1) % spline.N];
    return { x: a[0], z: a[1], th: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }

  function createCar() {
    const sp = startPose();
    const c = {
      x: sp.x, z: sp.z, th: sp.th, vx: 0, vz: 0, om: 0,
      sliding: false,
      slipDeg: 0, slipSigned: 0, vf: 0, vl: 0, speed: 0,
      aLat: 0, aF: 0, load: 0, limit: 0,
      onGrass: false, off: 0, s: 0, hit: 0, grade: 0, cut: 0, ss: -1
    };
    c.s = project(c.x, c.z).s;
    if (spline && spline.startS === undefined) c.ss = c.s;   // v5.7: circuits ride the slot until the line
    return c;
  }

  // collision footprint: three circles of radius carR at -carA, 0, +carA along the car; carI = yaw inertia per unit mass
  let carR = 0.85, carA = 1.3, carI = 1.8, carWB = 1.25, wallMu = 0.95, wallCutT = 0.5, wallKeep = 0.25, XW = [];   // wallMu / wallCutT / wallKeep: P.wallFriction / wallCut / wallKeep for this step
  function setCarSize(len, wid, wb) { carWB = (wb || 2.5) / 2; carR = wid / 2; carA = Math.max(0, len / 2 - carR); carI = (len * len + wid * wid) / 12; }
  // v4.35: how hard a hit is, from the speed into the wall at the point of contact: 0 = glancing (under WALL_SOFT),
  // 1 = a crash (WALL_HARD and over), a straight line in between. A crash: no bounce, no spin from the wall, the speed
  // along the wall falls to wallKeep, and the throttle is cut for wallCut seconds (v11.32: per-car settings, were constants 0.25 / 0.5).
  const WALL_SOFT = 10 / 3.6, WALL_HARD = 40 / 3.6;
  const KERB_PUSH = 10;   // v4.4: a raised kerb pushes the car back towards the road (m/s^2 with the car fully on it)
  const wallImpact = (vn) => Math.max(0, Math.min(1, (-vn - WALL_SOFT) / (WALL_HARD - WALL_SOFT)));
  function wallCrash(c, ux, uz, w) {
    if (w <= 0) return;
    const tx = -uz, tz = ux, vt = c.vx * tx + c.vz * tz, dv = vt * w * (1 - wallKeep);
    c.vx -= dv * tx; c.vz -= dv * tz;
    c.cut = Math.max(c.cut || 0, wallCutT * w);
  }
  // resolve a contact at the circle carA * k along the car: (ux, uz) is the push-out direction
  function contact(c, rx, rz, ux, uz, dead) {   // dead: a quay edge, no bounce
    const vcx = c.vx - c.om * rz, vcz = c.vz + c.om * rx, vn = vcx * ux + vcz * uz;
    if (vn >= 0) return;
    const w = wallImpact(vn), e = dead ? 0 : K.wallBounce * (1 - w), rxu = rx * uz - rz * ux;
    const J = -(1 + e) * vn / (1 + rxu * rxu / carI);
    c.vx += J * ux; c.vz += J * uz; c.om += 0.6 * (1 - w) * J * rxu / carI;
    wallRub(c, ux, uz, J);
    wallCrash(c, ux, uz, w);
    c.hit = Math.max(c.hit, -vn);
  }

  // friction along the wall: removes up to wallMu x the push from the speed along the wall (never reverses it)
  function wallRub(c, ux, uz, J) {
    const tx = -uz, tz = ux, vt = c.vx * tx + c.vz * tz, dv = Math.min(Math.abs(vt), wallMu * Math.abs(J));
    c.vx -= Math.sign(vt) * dv * tx; c.vz -= Math.sign(vt) * dv * tz;
  }
  function slideCurve(deg, P) {
    if (deg <= P.optimumSlip) return 1;
    return Math.max(P.slideGrip, 1 - P.overPenalty * (deg - P.optimumSlip) / 25);
  }



  function stepCar(c, inp, P, dt) {   // v4.9: on a crossover track every projection in the step searches near the car's own lap position
    if (!spline || !spline.cross) return stepCar0(c, inp, P, dt);
    const ph = PHYS, hh = HINT; PHYS = true; HINT = Number.isFinite(c.s) ? c.s : null;
    try { return stepCar0(c, inp, P, dt); } finally { PHYS = ph; HINT = hh; }
  }
  function stepCar0(c, inp, P, dt) {
    wallMu = P.wallFriction === undefined ? 0.95 : P.wallFriction;
    wallCutT = P.wallCut === undefined ? 0.5 : P.wallCut; wallKeep = P.wallKeep === undefined ? 0.25 : P.wallKeep;
    const x0 = c.x, z0 = c.z;
    const co = Math.cos(c.th), si = Math.sin(c.th);
    const fx = co, fz = si, rx = -si, rz = co;
    const vf = c.vx * fx + c.vz * fz;
    const vl = c.vx * rx + c.vz * rz;
    const pr = project(c.x, c.z);
    const onGrass = !(spline && spline.noGrass) && Math.abs(pr.off) > (spline && spline.halfSide ? spline.halfSide(pr.s / spline.len, pr.off >= 0 ? 1 : -1) : spline && spline.halfAt ? spline.halfAt(pr.s / spline.len) : TRACK.W / 2) + (spline && spline.kerb ? spline.kerb(pr.s / spline.len, pr.off >= 0 ? 1 : -1) : 0);
    if (c.cut > 0) c.cut = Math.max(0, c.cut - dt);   // v4.35: the throttle is cut for a moment after a crash
    const thr = c.cut > 0 ? 0 : inp.throttle, brk = inp.brake;

    // v4.61: a car that is sliding tail-first (spun round, not in reverse, over 3 m/s) reports its true angle to the nose, 90 to 180 deg;
    // every other state keeps the old measure (0 to 90 deg, from the nearer end of the car), so ordinary driving and reversing are unchanged
    const tailFirst = vf < 0 && c.sliding && !inp.reverse && vf * vf + vl * vl > 9;
    const slipSigned = tailFirst ? Math.atan2(vl, vf) : Math.atan2(vl, Math.max(Math.abs(vf), 0.5));
    const slipDeg = Math.abs(slipSigned) * 57.29578;
    const tw = tailFirst ? Math.min(1, (slipDeg - 90) / 30) : 0;   // v4.62: how far into the tail-first slide, 0 at 90 deg to 1 at 120 deg (the three tail settings blend in with it)

    const topEff = P.topSpeed * (onGrass ? P.grassTop : 1);

    // longitudinal
    let aF = 0;
    if (thr > 0) aF += P.accel * thr * Math.max(0, 1 - Math.max(vf, 0) / topEff) * (1 - tw * (1 - P.tailThrottle));   // v4.62 tailThrottle: tail-first, the thrust along the nose works against the travel
    const tGrip = spline ? (spline.gripAt ? spline.gripAt(c.s) : spline.grip) : 1;   // v6.61: track grip (rain 0.6)
    const brSlide = brk > 0 && c.sliding && vf * vf + vl * vl > 4;   // v6.61: a sliding car is braked against its travel below, not along the nose
    if (brk > 0 && !brSlide) {
      if (vf > 1) aF -= P.brake * brk;
      else aF -= Math.max(-P.brake * brk, Math.min(P.brake * brk, vf * 12));   // v6.61: the low-speed hold never pushes harder than the brake
    }
    if (inp.reverse && vf <= 1) aF -= P.accel * 0.6 * Math.max(0, 1 + vf / K.reverseTop);
    aF -= K.drag * vf + (Math.abs(vf) > 0.3 ? Math.sign(vf) * K.rolling : 0);
    if (onGrass) aF -= P.grassDrag * vf;
    if (!c.sliding) aF -= P.scrub * Math.abs(c.om) * Math.max(vf, 0);
    if (c.sliding && vf > 0) {
      const over = Math.max(0, slipDeg - P.optimumSlip);
      aF -= P.slideDrag * vf * Math.sin(slipDeg / 57.29578) * (1 + P.overPenalty * over / 10);
    }

    // lateral
    const limit = P.gripLimit * (onGrass ? P.grassGrip : 1) * (1 - K.brakeRear * brk) * (inp.handbrake ? P.handbrakeGrip : 1) *
      ((thr < 0.05 && vf > 8) ? K.liftRear : 1) * tGrip *   // v4.4: track grip (rain 0.6)
      ((thr > 0 && P.throttleGrip < 1 && P.throttleGripFade > 0)   // v7.61 power oversteer: scaled by the throttle amount, linear fade to none at throttleGripFade x top speed
        ? 1 - (1 - P.throttleGrip) * thr * Math.max(0, 1 - Math.max(vf, 0) / (P.throttleGripFade * P.topSpeed)) : 1);
    const demand = K.gripRate * vl;
    const aDem = Math.abs(demand);
    if (!c.sliding) {
      if (aDem > limit) c.sliding = true;
    } else if (slipDeg < 5 && aDem < limit) {
      c.sliding = false;
    }
    if (inp.handbrake && c.speed > 1) c.sliding = true;
    let aLatMag = c.sliding ? limit * slideCurve(slipDeg, P) * (1 - tw * (1 - P.tailGrip)) : aDem;   // v4.62 tailGrip
    aLatMag = Math.min(aLatMag, Math.abs(vl) / dt);
    const aLat = -Math.sign(vl) * aLatMag;

    // yaw
    const rkA = !!inp.rookie;   // v6.61 Rookie assist: Yaw from total speed and Keep steering direction in a slide act as 0
    const sp = !rkA && P.yawSpeedTotal > 0.5 ? Math.hypot(vf, vl) : Math.abs(vf);   // v4.61 yawSpeedTotal: the speed along the nose dies as the car goes sideways
    const speedScale = Math.min(1, sp / 8) * (1 - 0.35 * Math.min(1, sp / P.topSpeed));
    const dirSign = (vf >= -0.5 || (!rkA && P.yawNoFlip > 0.5 && c.sliding && !inp.reverse)) ? 1 : -1;   // v4.61 yawNoFlip: no reversing of the steering in a tail-first slide
    let omT = inp.steer * P.steerRate * speedScale * dirSign * (1 - tw * (1 - P.tailYaw));   // v4.62 tailYaw
    if (c.sliding && vf > 0) omT += P.stability * slipSigned;
    c.om += (omT - c.om) * Math.min(1, (P.yawResponse > 0 ? P.yawResponse : K.yawResponse) * dt);   // v4.61: yawResponse (8 = as before)

    // integrate
    c.vx += (aF * fx + aLat * rx) * dt;
    c.vz += (aF * fz + aLat * rz) * dt;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.th += c.om * dt;
    if (spline && spline.kerb) {   // v4.4: raised kerbs push the car back towards the road while it overlaps them
      const kp = project(c.x, c.z), kw = spline.kerb(kp.s / spline.len, kp.off >= 0 ? 1 : -1);
      if (kw > 0 && (kp.nx || kp.nz)) {
        const a = Math.abs(kp.off) - (spline.halfAt ? spline.halfAt(kp.s / spline.len) : spline.W / 2);
        const ov = Math.max(0, Math.min(a + carR, kw) - Math.max(a - carR, 0)) / Math.min(kw, 2 * carR);
        if (ov > 0) { c.vx -= kp.nx * KERB_PUSH * ov * dt; c.vz -= kp.nz * KERB_PUSH * ov * dt; }
      }
    }
    c.grade = 0;
    if (spline && P.slopeEffect > 0) {
      const e = 0.8, gx = (groundY(c.x + e, c.z) - groundY(c.x - e, c.z)) / (2 * e), gz = (groundY(c.x, c.z + e) - groundY(c.x, c.z - e)) / (2 * e);
      const g = 9.81 * P.slopeEffect;
      if (!((inp.handbrake || inp.brake) && !inp.throttle && Math.hypot(c.vx, c.vz) < 0.4)) { c.vx -= g * gx * dt; c.vz -= g * gz * dt; }
      c.grade = gx * fx + gz * fz;
    }
    if (brSlide) {   // v6.61: brakes on a sliding car act against its travel, like the handbrake, at the Braking value x track grip
      const sp3 = Math.hypot(c.vx, c.vz);
      if (sp3 > 0) { const dd = Math.min(sp3, P.brake * brk * tGrip * dt); c.vx -= c.vx / sp3 * dd; c.vz -= c.vz / sp3 * dd; }
    }
    if (inp.handbrake) {
      const sp2 = Math.hypot(c.vx, c.vz);
      if (sp2 > 0) { const dd = Math.min(sp2, P.handbrakeDecel * dt); c.vx -= c.vx / sp2 * dd; c.vz -= c.vz / sp2 * dd; }
    }

    // walls: three circles along the car plus its four corners must stay inside the corridor.
    // Off-centre points are measured in the road frame at the car's centre, so a point near a neighbouring street
    // is never judged against that street's walls.
    c.hit = 0;
    const limOf = (sx, side) => TRACK.W / 2 + (spline && spline.limSide ? spline.limSide(sx / spline.len, side) : (spline && spline.limAt ? spline.limAt(sx / spline.len) : TRACK.LIM));
    {
      const p0 = project(c.x, c.z), over0 = Math.abs(p0.off) + carR - limOf(p0.s, p0.off >= 0 ? 1 : -1);
      if (over0 > 0 && (p0.nx || p0.nz)) { c.x -= p0.nx * over0; c.z -= p0.nz * over0; contact(c, 0, 0, -p0.nx, -p0.nz); }
    }
    {
      const ct = Math.cos(c.th), st = Math.sin(c.th), hl = carA + carR;
      const pts = [[carA, 0, carR], [-carA, 0, carR], [hl, carR, 0], [hl, -carR, 0], [-hl, carR, 0], [-hl, -carR, 0]];
      for (const q of pts) {
        const rx = ct * q[0] - st * q[1], rz = st * q[0] + ct * q[1];
        let off, sx, ux, uz;
        if (spline) {
          const p0 = project(c.x, c.z), nrx = -p0.tz, nrz = p0.tx;           // right-hand normal of the centre's section
          off = p0.off + rx * nrx + rz * nrz; sx = p0.s + rx * p0.tx + rz * p0.tz;
          if (spline.open) sx = Math.max(0, Math.min(spline.len, sx)); else sx = ((sx % spline.len) + spline.len) % spline.len;
          ux = off >= 0 ? -nrx : nrx; uz = off >= 0 ? -nrz : nrz;
        } else {
          const pq = project(c.x + rx, c.z + rz); off = pq.off; sx = pq.s; ux = -pq.nx; uz = -pq.nz;
        }
        const over = Math.abs(off) + q[2] - limOf(sx, off >= 0 ? 1 : -1);
        if (over > 0 && (ux || uz)) { c.x += ux * over; c.z += uz * over; contact(c, rx, rz, ux, uz); }
      }
    }

    // extra wall segments (e.g. a central median) as [x1, z1, x2, z2]
    const CLS = spline ? spline.colliders : XW;   // pocket garage: walls without a track
    if (CLS.length) {
      // only wall segments near the car matter this step
      const COL = CLS.filter((w) => Math.min(w[0], w[2]) - 8 < c.x && Math.max(w[0], w[2]) + 8 > c.x && Math.min(w[1], w[3]) - 8 < c.z && Math.max(w[1], w[3]) + 8 > c.z);
      // swept test first: nothing (driving or a wall correction) may carry the car across a wall segment
      for (const w of COL) {
        const ex = w[2] - w[0], ez = w[3] - w[1], mxs = c.x - x0, mzs = c.z - z0, den = mxs * ez - mzs * ex;
        if (Math.abs(den) < 1e-9) continue;
        const ta = ((w[0] - x0) * ez - (w[1] - z0) * ex) / den, tb = ((w[0] - x0) * mzs - (w[1] - z0) * mxs) / den;
        if (ta >= 0 && ta <= 1 && tb >= -0.02 && tb <= 1.02) {
          const l = Math.hypot(ex, ez) || 1; let nx = -ez / l, nz = ex / l;
          if ((x0 - w[0]) * nx + (z0 - w[1]) * nz < 0) { nx = -nx; nz = -nz; }
          c.x = x0; c.z = z0;
          const vn = c.vx * nx + c.vz * nz;
          if (vn < 0) { const w = wallImpact(vn), e = K.wallBounce * (1 - w); c.vx -= (1 + e) * vn * nx; c.vz -= (1 + e) * vn * nz; wallRub(c, nx, nz, -(1 + e) * vn); wallCrash(c, nx, nz, w); c.hit = Math.max(c.hit, -vn); }
        }
      }
      for (const a of [carA, 0, -carA]) for (const w of COL) { if (w[4] === 2) continue;
        const px = c.x + Math.cos(c.th) * a, pz = c.z + Math.sin(c.th) * a;
        const ex = w[2] - w[0], ez = w[3] - w[1], l2 = ex * ex + ez * ez || 1;
        let u = ((px - w[0]) * ex + (pz - w[1]) * ez) / l2; u = Math.max(0, Math.min(1, u));
        const qx = w[0] + ex * u, qz = w[1] + ez * u, dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz);
        if (d < carR && d > 1e-6) { const nx = dx / d, nz = dz / d; c.x += nx * (carR - d); c.z += nz * (carR - d); contact(c, px - c.x, pz - c.z, nx, nz); }
      }
      // the car's four corners must not cross a wall segment either
      const ctc = Math.cos(c.th), stc = Math.sin(c.th), hlc = carA + carR;
      // v11.63: a wall flagged 2 is a drop (Yokohama Bay's quay edge): the four tyres stop on it and the body hangs over
      const body = [[hlc, carR], [hlc, -carR], [-hlc, carR], [-hlc, -carR]], tyres = [[carWB, carR], [carWB, -carR], [-carWB, carR], [-carWB, -carR]];
      for (let qi = 0; qi < 4; qi++) for (const w of COL) { const drop = w[4] === 2, q = (drop ? tyres : body)[qi];
        const rx = ctc * q[0] - stc * q[1], rz = stc * q[0] + ctc * q[1], px = c.x + rx, pz = c.z + rz;
        const ex = w[2] - w[0], ez = w[3] - w[1], l2 = ex * ex + ez * ez || 1, l = Math.sqrt(l2);
        const u = ((px - w[0]) * ex + (pz - w[1]) * ez) / l2; if (u <= 0 || u >= 1) continue;
        const sc = (c.x - w[0]) * ez - (c.z - w[1]) * ex, sk = (px - w[0]) * ez - (pz - w[1]) * ex;
        if (sc * sk >= 0) continue;
        const d = Math.abs(sk) / l; if (d > 1.2) continue;
        const sg = sc > 0 ? 1 : -1, ux = sg * ez / l, uz = -sg * ex / l;
        c.x += ux * d; c.z += uz * d; contact(c, rx, rz, ux, uz, drop);
      }
    }
    if ((inp.handbrake || inp.brake) && !inp.throttle && Math.hypot(c.vx, c.vz) < 0.4) { c.vx = 0; c.vz = 0; c.om = 0; }

    // telemetry
    const p3 = project(c.x, c.z);
    c.s = p3.s; c.off = p3.off; c.onGrass = !(spline && spline.noGrass) && Math.abs(p3.off) > (spline && spline.halfSide ? spline.halfSide(p3.s / spline.len, p3.off >= 0 ? 1 : -1) : spline && spline.halfAt ? spline.halfAt(p3.s / spline.len) : TRACK.W / 2) + (spline && spline.kerb ? spline.kerb(p3.s / spline.len, p3.off >= 0 ? 1 : -1) : 0);
    c.vf = vf; c.vl = vl; c.speed = Math.hypot(c.vx, c.vz);
    c.slipDeg = slipDeg; c.slipSigned = slipSigned;
    c.aLat = aLat; c.aF = aF; c.limit = limit; c.load = aDem / Math.max(limit, 1);
  }

  const api = {
    TRACK: TRACK, PTOT: PTOT, DEFAULTS: DEFAULTS, K: K,
    project: project, centerPoint: centerPoint, createCar: createCar, stepCar: stepCar,
    setSpline: setSpline, setStadium: setStadium, setCarSize: setCarSize, groundY: groundY, splineData: function () { return spline; }, startPose: startPose,
    setWalls: function (w) { XW = w || []; },
    hint: function (s) { const o = RHINT; RHINT = s == null || !Number.isFinite(s) ? null : s; return o; }   // v4.9: lap position for visual projections on a crossover track
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Phys = api;
})(typeof window !== 'undefined' ? window : this);

