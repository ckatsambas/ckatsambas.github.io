/* Particle hologram figures and scenes for the personal section (gym, running, library portal, band stage).
   A simple jointed body (forward kinematics) is covered in points and drawn on a 2D canvas. */
(function () {
  "use strict";
  var D = Math.PI / 180;

  // 3x3 rotation helpers (row-major).
  function rx(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }
  function ry(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
  function rz(a) { var c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
  function mm(a, b) {
    var o = new Array(9);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++)
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    return o;
  }
  function mv(m, x, y, z) { return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z]; }
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  /* Skeleton: the figure faces +z, its left is +x, y is up. Lengths in metres.
     shape: [type, len, rx0, rz0, rx1, rz1, bump] for tubes, or ellipsoids [type, cy, rx, ry, rz]. */
  var BONES = [
    { n: "pelvis", p: -1, off: [0, 0, 0], shape: ["ell", 0.04, 0.17, 0.11, 0.11] },
    { n: "spine", p: 0, off: [0, 0.06, 0], shape: ["tube", 0.5, 0.15, 0.1, 0.2, 0.125, 0.06], up: 1 },
    { n: "neck", p: 1, off: [0, 0.5, 0], shape: ["tube", 0.1, 0.055, 0.055, 0.05, 0.05, 0], up: 1 },
    { n: "head", p: 2, off: [0, 0.1, 0], shape: ["ell", 0.12, 0.095, 0.125, 0.11] },
    { n: "uarmL", p: 1, off: [0.2, 0.44, 0], shape: ["tube", 0.3, 0.055, 0.058, 0.042, 0.045, 0.18], side: 1 },
    { n: "farmL", p: 4, off: [0, -0.3, 0], shape: ["tube", 0.27, 0.045, 0.048, 0.03, 0.032, 0.12] },
    { n: "handL", p: 5, off: [0, -0.27, 0], shape: ["ell", -0.05, 0.03, 0.055, 0.042] },
    { n: "uarmR", p: 1, off: [-0.2, 0.44, 0], shape: ["tube", 0.3, 0.055, 0.058, 0.042, 0.045, 0.18], side: -1 },
    { n: "farmR", p: 7, off: [0, -0.3, 0], shape: ["tube", 0.27, 0.045, 0.048, 0.03, 0.032, 0.12] },
    { n: "handR", p: 8, off: [0, -0.27, 0], shape: ["ell", -0.05, 0.03, 0.055, 0.042] },
    { n: "thighL", p: 0, off: [0.095, 0, 0], shape: ["tube", 0.45, 0.085, 0.09, 0.055, 0.058, 0.08] },
    { n: "shinL", p: 10, off: [0, -0.45, 0], shape: ["tube", 0.44, 0.058, 0.062, 0.035, 0.038, 0.14] },
    { n: "footL", p: 11, off: [0, -0.44, 0], shape: ["tube", 0.2, 0.04, 0.03, 0.045, 0.02, 0], fwd: 1 },
    { n: "thighR", p: 0, off: [-0.095, 0, 0], shape: ["tube", 0.45, 0.085, 0.09, 0.055, 0.058, 0.08] },
    { n: "shinR", p: 13, off: [0, -0.45, 0], shape: ["tube", 0.44, 0.058, 0.062, 0.035, 0.038, 0.14] },
    { n: "footR", p: 14, off: [0, -0.44, 0], shape: ["tube", 0.2, 0.04, 0.03, 0.045, 0.02, 0], fwd: 1 },
    { n: "deltL", p: 4, off: [0, -0.02, 0], shape: ["ell", -0.02, 0.07, 0.07, 0.075] },
    { n: "deltR", p: 7, off: [0, -0.02, 0], shape: ["ell", -0.02, 0.07, 0.07, 0.075] }
  ];
  var IDX = {}; BONES.forEach(function (b, i) { IDX[b.n] = i; });

  function sampleBody(n, r, extra) {
    var area = BONES.map(function (b) {
      var s = b.shape;
      if (s[0] === "ell") return 4 * Math.PI * (s[2] * s[3] + s[2] * s[4] + s[3] * s[4]) / 3;
      return Math.PI * (s[2] + s[3] + s[4] + s[5]) / 2 * s[1];
    });
    var tot = area.reduce(function (a, b) { return a + b; }, 0);
    var P = [], B = [], K = [];
    BONES.forEach(function (b, bi) {
      var s = b.shape, m = Math.round(n * area[bi] / tot);
      for (var i = 0; i < m; i++) {
        var x, y, z, kind = 0;
        if (s[0] === "ell") {
          var u = r() * 2 - 1, th = r() * 6.2832, q = Math.sqrt(1 - u * u);
          x = q * Math.cos(th) * s[2]; y = s[1] + u * s[3]; z = q * Math.sin(th) * s[4];
        } else {
          var t = r(), ring = r() < 0.38;
          if (ring) { t = Math.round(t * 7) / 7; kind = 1; }
          var cap = Math.min(1, Math.min(t, 1 - t) * 7 + 0.45);
          var bump = 1 + s[6] * Math.sin(Math.PI * Math.min(1, t * 1.25));
          var a = r() * 6.2832, rxx = lerp(s[2], s[4], t) * bump * cap, rzz = lerp(s[3], s[5], t) * bump * cap;
          var along = t * s[1];
          if (b.fwd) { x = Math.cos(a) * rxx; y = Math.sin(a) * rzz - 0.02; z = along - 0.04; }
          else { x = Math.cos(a) * rxx; z = Math.sin(a) * rzz; y = b.up ? along : -along; }
        }
        P.push(x, y, z); B.push(bi); K.push(kind);
      }
    });
    (extra || []).forEach(function (e) { for (var i = 0; i < e.pts.length; i += 3) { P.push(e.pts[i], e.pts[i + 1], e.pts[i + 2]); B.push(IDX[e.bone]); K.push(2); } });
    return { p: new Float32Array(P), b: new Uint8Array(B), k: new Uint8Array(K), n: B.length };
  }

  function dumbbell(r) {
    var pts = [];
    for (var i = 0; i < 260; i++) {
      var u = r();
      if (u < 0.3) { var t = r() * 0.28 - 0.14, a = r() * 6.28; pts.push(t, -0.06 + Math.cos(a) * 0.016, Math.sin(a) * 0.016); }
      else {
        var side = r() < 0.5 ? -1 : 1, rad = Math.sqrt(r()) * 0.075, a2 = r() * 6.28, w = 0.09 + r() * 0.05;
        if (r() < 0.6) rad = 0.075;
        pts.push(side * w, -0.06 + Math.cos(a2) * rad, Math.sin(a2) * rad);
      }
    }
    return pts;
  }

  /* Pose: angles in degrees, with names that read like anatomy. Converted to bone rotations here. */
  function solve(pose) {
    var R = new Array(BONES.length), O = new Array(BONES.length);
    var root = mm(ry((pose.turn || 0) * D), rx((pose.pitch || 0) * D));
    function local(i) {
      var b = BONES[i].n, d = pose;
      switch (b) {
        case "spine": return mm(ry((d.twist || 0) * D), rx((d.lean || 0) * D));
        case "neck": return rx((d.neck || 0) * D);
        case "uarmL": return mm(rz((d.abdL || 6) * D), rx(-(d.shL || 0) * D));
        case "uarmR": return mm(rz(-(d.abdR || 6) * D), rx(-(d.shR || 0) * D));
        case "farmL": return rx(-(d.elL || 0) * D);
        case "farmR": return rx(-(d.elR || 0) * D);
        case "handL": return rx(-(d.wrL || 0) * D);
        case "handR": return rx(-(d.wrR || 0) * D);
        case "thighL": return mm(rz((d.hipAbL || 2) * D), rx(-(d.hipL || 0) * D));
        case "thighR": return mm(rz(-(d.hipAbR || 2) * D), rx(-(d.hipR || 0) * D));
        case "shinL": return rx((d.kneeL || 0) * D);
        case "shinR": return rx((d.kneeR || 0) * D);
        case "footL": return rx((d.ankL || 0) * D);
        case "footR": return rx((d.ankR || 0) * D);
        default: return [1, 0, 0, 0, 1, 0, 0, 0, 1];
      }
    }
    for (var i = 0; i < BONES.length; i++) {
      var b = BONES[i], L = local(i);
      if (b.p < 0) { R[i] = mm(root, L); O[i] = [0, 0, 0]; }
      else {
        var o = mv(R[b.p], b.off[0], b.off[1], b.off[2]), po = O[b.p];
        R[i] = mm(R[b.p], L); O[i] = [po[0] + o[0], po[1] + o[1], po[2] + o[2]];
      }
    }
    return { R: R, O: O };
  }

  function lerpPose(a, b, t) {
    var o = {}, k;
    for (k in a) o[k] = a[k];
    for (k in b) o[k] = lerp(a[k] || 0, b[k], t);
    return o;
  }

  /* ---------- a generic hologram stage ---------- */
  function Stage(el, opts) {
    var cv = document.createElement("canvas"), ctx = cv.getContext("2d");
    cv.className = "holo-canvas"; cv.setAttribute("role", "img"); cv.setAttribute("aria-label", opts.label);
    el.appendChild(cv);
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var W = 0, H = 0, dpr = 1, raf = 0, alive = true, t0 = performance.now();
    var view = { yaw: opts.yaw, pitch: opts.pitch || 0.08, drag: 0 }, dragging = false, lx = 0;
    // Fewer points on small screens keeps phones smooth.
    var body = sampleBody(opts.points || (Math.min(screen.width, screen.height) < 700 ? 2400 : 3400), rnd(11), opts.extra);
    var buf = new Float32Array(body.n * 3);
    function size() {
      var w = el.clientWidth, h = el.clientHeight;
      W = w; H = h > 120 ? h : Math.round(w * (opts.ratio || 0.8));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    }
    size();
    cv.addEventListener("pointerdown", function (e) { dragging = true; lx = e.clientX; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", function (e) { if (dragging) { view.drag += (e.clientX - lx) * 0.01; lx = e.clientX; } });
    cv.addEventListener("pointerup", function () { dragging = false; });
    cv.addEventListener("pointercancel", function () { dragging = false; });

    function project(cam, x, y, z) {
      var c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
      var X = c * x + s * z, Z = -s * x + c * z;
      var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), Y = y - cam.cy;
      var Y2 = cp * Y - sp * Z, Z2 = sp * Y + cp * Z;
      var d = cam.dist - Z2; if (d < 0.2) return null;
      var f = cam.f * H / d;
      return [W / 2 + X * f + cam.ox * W, H * 0.5 - Y2 * f, d];
    }

    function frame(now) {
      if (!alive) return;
      var t = (now - t0) / 1000;
      var st = opts.update(t, reduced);
      var sol = solve(st.pose);
      var p = body.p, bi = body.b, minY = 1e9;
      for (var i = 0; i < body.n; i++) {
        var k = bi[i], R = sol.R[k], O = sol.O[k], x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
        var X = O[0] + R[0] * x + R[1] * y + R[2] * z, Y = O[1] + R[3] * x + R[4] * y + R[5] * z, Z = O[2] + R[6] * x + R[7] * y + R[8] * z;
        buf[i * 3] = X; buf[i * 3 + 1] = Y; buf[i * 3 + 2] = Z;
        if (Y < minY) minY = Y;
      }
      var lift = -minY + (st.lift || 0), shiftZ = st.z || 0;
      var cam = { yaw: view.yaw + view.drag + (st.yaw || 0), pitch: view.pitch, cy: opts.cy, dist: opts.dist, f: opts.f || 1.25, ox: opts.ox || 0 };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      if (opts.floor) opts.floor(ctx, function (x, y, z) { return project(cam, x, y, z); }, t, st);
      var scan = 2.1 - ((t * 0.5) % 1) * 2.6, glitchY = st.glitch ? (Math.sin(t * 13) * 0.5 + 1) : -9;
      var body3 = opts.color, acc = opts.accent;
      var fade = st.alpha == null ? 1 : st.alpha;
      for (var j = 0; j < body.n; j++) {
        var X2 = buf[j * 3], Y3 = buf[j * 3 + 1] + lift, Z3 = buf[j * 3 + 2] + shiftZ;
        if (Math.abs(Y3 - glitchY) < 0.04) X2 += 0.05;
        var q = project(cam, X2, Y3, Z3); if (!q) continue;
        var band = Math.exp(-Math.pow((Y3 - scan) * 7, 2));
        var depth = Math.max(0.35, Math.min(1, 1.6 - q[2] / opts.dist));
        var a = (body.k[j] === 1 ? 0.6 : 0.4) * depth * (1 + band * 1.6) * fade;
        var col = body.k[j] === 2 ? acc : body3;
        ctx.fillStyle = "rgba(" + col + "," + Math.min(1, a).toFixed(2) + ")";
        var sz = body.k[j] === 1 ? 1.5 : 1.25;
        ctx.fillRect(q[0] - sz / 2, q[1] - sz / 2, sz, sz);
      }
      ctx.globalCompositeOperation = "source-over";
      if (opts.after) opts.after(ctx, W, H, t, st);
      if (!reduced) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    var onResize = function () { size(); if (reduced) requestAnimationFrame(frame); };
    var ro = window.ResizeObserver ? new ResizeObserver(onResize) : null;
    if (ro) ro.observe(el); else window.addEventListener("resize", onResize);
    return function () { alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); else window.removeEventListener("resize", onResize); };
  }

  /* ---------- Gym: alternating dumbbell curls ---------- */
  function curlArm(ph) {
    // 0-0.35 lift, 0.35-0.45 squeeze, 0.45-0.9 lower, rest.
    if (ph < 0.35) return ease(ph / 0.35);
    if (ph < 0.45) return 1;
    if (ph < 0.9) return 1 - ease((ph - 0.45) / 0.45);
    return 0;
  }
  function gym(el) {
    var r = rnd(5), dbL = dumbbell(r), dbR = dumbbell(r), rep = el.parentNode.querySelector(".holo-rep");
    var period = 2.4;
    return Stage(el, {
      label: "Hologram of a man doing alternating dumbbell curls",
      yaw: -0.95, cy: 0.95, dist: 3.4, f: 1.35, ratio: 0.82, color: "143,220,255", accent: "255,150,105",
      extra: [{ bone: "handL", pts: dbL }, { bone: "handR", pts: dbR }],
      update: function (t, reduced) {
        var a = reduced ? 0.4 : t / period, l = curlArm(a % 1), rr = curlArm((a + 0.5) % 1);
        if (rep && !reduced) rep.textContent = "Rep " + (Math.floor(a * 2) % 12 + 1) + " / 12";
        return {
          pose: {
            lean: 1.5 + Math.sin(t * 1.3) * 0.8, neck: -2, hipL: 2, hipR: 2, kneeL: 4, kneeR: 4, ankL: -4, ankR: -4,
            hipAbL: 5, hipAbR: 5, abdL: 7, abdR: 7,
            shL: 4 + l * 14, shR: 4 + rr * 14, elL: 8 + l * 132, elR: 8 + rr * 132, wrL: -8 * l, wrR: -8 * rr
          },
          glitch: (t % 5.3) < 0.12,
          yaw: Math.sin(t * 0.25) * 0.25
        };
      },
      floor: function (ctx, P, t) {
        // Projector disc under the figure.
        for (var ring = 0; ring < 3; ring++) {
          var rad = 0.32 + ring * 0.16;
          for (var i = 0; i < 70; i++) {
            var a = i / 70 * 6.2832 + t * (ring % 2 ? 0.3 : -0.2), q = P(Math.cos(a) * rad, 0, Math.sin(a) * rad);
            if (!q) continue;
            ctx.fillStyle = "rgba(143,220,255," + (0.28 - ring * 0.06) + ")";
            ctx.fillRect(q[0] - 0.8, q[1] - 0.8, 1.6, 1.6);
          }
        }
      }
    });
  }

  /* ---------- Running: sprint start, sprint, slow down, forward roll, sit ---------- */
  var MARKS = { pitch: 68, lean: 0, neck: -18, shL: 66, shR: 66, abdL: 8, abdR: 8, elL: 0, elR: 0, wrL: -70, wrR: -70,
                hipL: 138, kneeL: 122, ankL: -25, hipR: 72, kneeR: 108, ankR: 10 };
  var SET = { pitch: 98, lean: 0, neck: -22, shL: 98, shR: 98, abdL: 8, abdR: 8, elL: 0, elR: 0, wrL: -80, wrR: -80,
              hipL: 148, kneeL: 92, ankL: -10, hipR: 84, kneeR: 58, ankR: -15 };
  var TUCK = { lean: 28, neck: 35, twist: 0, hipL: 128, hipR: 128, kneeL: 140, kneeR: 140, ankL: 20, ankR: 20,
               shL: 75, shR: 75, elL: 95, elR: 95, abdL: 12, abdR: 12, wrL: 0, wrR: 0 };
  var SEAT = { pitch: 345, lean: 6, neck: -6, twist: 0, hipL: 76, hipR: 72, kneeL: 14, kneeR: 34, ankL: 18, ankR: 10,
               shL: -52, shR: -52, elL: 4, elR: 4, abdL: 16, abdR: 16, wrL: -60, wrR: -60 };
  function sprint(ph, lean, amp) {
    // Angles are thought of against the vertical, then made relative to the leaning pelvis.
    function leg(t) {
      var s = Math.sin(6.2832 * t);
      var hip = 22 + 58 * amp * s;                                           // high knee drive
      var knee = 16 + 128 * amp * Math.pow(Math.max(0, Math.cos(6.2832 * (t - 0.06))), 1.15); // heel to glute
      var ank = 22 * Math.max(0, Math.cos(6.2832 * t)) - 32 * Math.max(0, Math.sin(6.2832 * (t - 0.6)));
      return [hip + lean, knee, ank];
    }
    var L = leg(ph), R = leg(ph + 0.5);
    function arm(t) { return -62 * amp * Math.sin(6.2832 * t) + 12 + lean; }
    return {
      pitch: lean, lean: 0, neck: -lean * 0.7, twist: 9 * amp * Math.sin(6.2832 * ph), turn: 0,
      hipL: L[0], kneeL: L[1], ankL: L[2], hipR: R[0], kneeR: R[1], ankR: R[2],
      shL: arm(ph + 0.5), shR: arm(ph),
      elL: 90 - 22 * amp * Math.sin(6.2832 * (ph + 0.5)), elR: 90 - 22 * amp * Math.sin(6.2832 * ph),
      abdL: 9, abdR: 9, wrL: 0, wrR: 0
    };
  }
  // Timeline in seconds.
  var T = { set: 1.0, go: 2.0, top: 3.3, slow: 5.0, roll: 6.1, rolled: 7.0, seat: 7.5, fade: 9.8, loop: 10.4 };
  function run(el) {
    var cue = el.parentNode.querySelector(".holo-cue");
    var phase = 0, lastT = 0, dist = 0;
    function state(t) {
      var lt = t % T.loop, dt = Math.max(0, Math.min(0.05, lt - lastT)); lastT = lt;
      if (lt < 0.05) { phase = 0; dist = 0; }
      var pose, speed = 0, label = "", lift = 0, alpha = 1;
      if (lt < T.set) { pose = MARKS; label = "On your marks"; }
      else if (lt < T.go) { pose = lerpPose(MARKS, SET, ease((lt - T.set) / 0.45)); label = "Set"; }
      else if (lt < T.roll) {
        var g = lt - T.go, cad, lean, amp;
        if (lt < T.slow) {
          cad = lerp(2.9, 2.35, ease(g / 1.4));            // drive phase: rapid, low steps
          lean = lerp(50, 12, ease(g / 1.5));
          amp = lerp(0.78, 1, ease(g / 1.1));
          speed = lerp(3, 10.5, ease(g / 1.6));
        } else {
          var d = ease((lt - T.slow) / (T.roll - T.slow));   // ease off: upright, shorter strides
          cad = lerp(2.35, 1.5, d); lean = lerp(12, 2, d); amp = lerp(1, 0.55, d); speed = lerp(10.5, 3.2, d);
        }
        phase += dt * cad;
        var p = sprint(phase, lean, amp);
        // Flight phase: both feet leave the ground between steps.
        lift = 0.07 * amp * Math.max(0, Math.sin(6.2832 * 2 * phase + 0.8));
        pose = lt - T.go < 0.3 ? lerpPose(SET, p, ease((lt - T.go) / 0.3)) : p;
        label = g < 0.7 ? "Go!" : "";
        if (lt > T.roll - 0.3) {                             // gather into a crouch
          var c = ease((lt - (T.roll - 0.3)) / 0.3);
          pose = lerpPose(pose, lerpPose(TUCK, { pitch: 55 }, 1), c);
        }
      } else if (lt < T.rolled) {
        var r = ease((lt - T.roll) / (T.rolled - T.roll));
        pose = lerpPose(TUCK, { pitch: lerp(55, 345, r) }, 1);
        speed = lerp(3, 0.4, r);
      } else if (lt < T.seat) {
        pose = lerpPose(lerpPose(TUCK, { pitch: 345 }, 1), SEAT, ease((lt - T.rolled) / (T.seat - T.rolled)));
        speed = lerp(0.4, 0, ease((lt - T.rolled) / 0.3));
      } else {
        var b = Math.sin((lt - T.seat) * 2.4);
        pose = lerpPose(SEAT, { lean: 6 + b * 1.5, neck: -6 - b }, 1);
        if (lt > T.fade) alpha = 1 - ease((lt - T.fade) / (T.loop - T.fade));
      }
      if (lt < 0.3) alpha = ease(lt / 0.3);
      dist += speed * dt;
      return { pose: pose, dist: dist, label: label, lift: lift, alpha: alpha, glitch: lt > T.fade };
    }
    return Stage(el, {
      label: "Hologram of a sprinter: start from the blocks, sprint, slow down, forward roll and sit",
      yaw: -1.42, pitch: 0.1, cy: 0.7, dist: 4.2, f: 1.2, ratio: 0.66, color: "143,220,255", accent: "124,240,176",
      update: function (t, reduced) {
        var s = reduced ? { pose: sprint(0.15, 12, 1), dist: 0, label: "", lift: 0, alpha: 1 } : state(t);
        if (cue) { cue.textContent = s.label; cue.classList.toggle("is-on", !!s.label); }
        return s;
      },
      floor: function (ctx, P, t, s) {
        var dz = s.dist || 0, a0 = s.alpha == null ? 1 : s.alpha;
        function dot(x, z, a, w) {
          var q = P(x, 0, z); if (!q) return;
          ctx.fillStyle = "rgba(124,240,176," + (a * a0 * Math.max(0, 1 - Math.abs(z) / 6)).toFixed(2) + ")";
          ctx.fillRect(q[0] - w / 2, q[1] - w / 2, w, w);
        }
        var lanes = [-1.83, -0.61, 0.61, 1.83];
        for (var li = 0; li < lanes.length; li++) {
          for (var z = -6; z < 6; z += 0.1) dot(lanes[li], z, 0.22, 1.2);           // lane line (static)
          var o = dz % 1;
          for (var m = -6; m < 7; m++) dot(lanes[li], m - o, 0.8, 2.6);            // metre ticks scroll past
        }
        for (var k = 1; k < 30; k++) {                                              // 10 m marks
          var zz = k * 10 - dz + 0.55; if (zz < -6 || zz > 6) continue;
          for (var x2 = -0.61; x2 <= 0.61; x2 += 0.05) dot(x2, zz, 0.45, 1.4);
        }
        var sz = 0.55 - dz;                                                         // start line
        if (sz > -6) for (var x = -1.83; x <= 1.83; x += 0.04) {
          var q2 = P(x, 0, sz); if (!q2) continue;
          ctx.fillStyle = "rgba(255,255,255," + (0.55 * a0) + ")"; ctx.fillRect(q2[0] - 0.8, q2[1] - 0.8, 1.6, 1.6);
        }
      }
    });
  }

  /* ---------- Reading & film: an ancient energy portal, with the owl peering into it ---------- */
  // Owl as 3D points (same anatomy as the library's owl); parts: 0 body, 1 head, 2 left wing, 3 right wing.
  function owlPoints(r) {
    var P = [];
    function ell(n, cx, cy, cz, rx, ry, rz, part, kind) {
      for (var i = 0; i < n; i++) {
        var u = r() * 2 - 1, th = r() * 6.2832, s = Math.sqrt(1 - u * u);
        P.push([cx + s * Math.cos(th) * rx, cy + u * ry, cz + s * Math.sin(th) * rz, part, kind || 0]);
      }
    }
    ell(900, 0, 0.55, 0, 0.3, 0.4, 0.27, 0);
    for (var row = 0; row < 6; row++) for (var k = -3; k <= 3; k++) {
      var y = 0.75 - row * 0.08, x = k * 0.05 + (row % 2) * 0.025;
      P.push([x, y - Math.abs(k) * 0.008, Math.sqrt(Math.max(0, 1 - (x / 0.3) * (x / 0.3) - ((y - 0.55) / 0.4) * ((y - 0.55) / 0.4))) * 0.27 + 0.01, 0, 1]);
    }
    for (k = 0; k < 40; k++) P.push([(k % 2 ? 1 : -1) * (0.06 + r() * 0.05), 0.13, 0.08 + r() * 0.06, 0, 2]);
    for (k = 0; k < 70; k++) P.push([(r() - 0.5) * 0.18, 0.18 - r() * 0.12, -0.24 - r() * 0.06, 0, 0]);
    ell(620, 0, 1.06, 0, 0.27, 0.23, 0.25, 1);
    [-1, 1].forEach(function (s) {
      for (var i = 0; i < 80; i++) { var t = r(); P.push([s * (0.15 + t * 0.07), 1.2 + t * 0.17, (r() - 0.5) * 0.06, 1, 0]); }
      for (i = 0; i < 90; i++) { var a = i / 90 * 6.2832; P.push([s * 0.105 + Math.cos(a) * 0.105, 1.07 + Math.sin(a) * 0.1, 0.205, 1, 1]); }
      for (i = 0; i < 46; i++) { a = i / 46 * 6.2832; P.push([s * 0.105 + Math.cos(a) * 0.05, 1.07 + Math.sin(a) * 0.05, 0.24, 1, 2]); }
      for (i = 0; i < 12; i++) P.push([s * 0.105 + (r() - 0.5) * 0.03, 1.07 + (r() - 0.5) * 0.03, 0.25, 1, 3]);
    });
    for (k = 0; k < 40; k++) { var t2 = r(); P.push([(r() - 0.5) * 0.05 * (1 - t2), 1.0 - t2 * 0.07, 0.24 + t2 * 0.05, 1, 2]); }
    [[2, 1], [3, -1]].forEach(function (w) {
      for (var i = 0; i < 300; i++) {
        var v = r(), u = r();
        P.push([w[1] * (0.27 + 0.03 + Math.sin(v * 2.6) * 0.07 * u), 0.78 - v * 0.62, -0.02 + (u - 0.5) * 0.4 * (1 - v * 0.5), w[0], 0]);
      }
    });
    return P;
  }

  function portal(el, opts) {
    var cv = document.createElement("canvas"), ctx = cv.getContext("2d");
    cv.className = "portal-canvas"; cv.setAttribute("aria-hidden", "true");
    el.insertBefore(cv, el.firstChild);
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var r = rnd(21), W = 0, H = 0, dpr = 1, raf = 0, alive = true, t0 = performance.now(), last = t0;
    var hover = 0, hoverT = 0, flash = 0;
    var owl = owlPoints(rnd(9));
    // Portal ring stones, carved runes, and the swirl inside: all in portal units (radius 1).
    var stones = [], runes = [], swirl = [], sparks = [], base = [];
    for (var i = 0; i < 2600; i++) {
      var a = r() * 6.2832, rr = 1 + (r() - 0.5) * 0.2 + (r() < 0.15 ? (r() - 0.5) * 0.14 : 0);
      stones.push([a, rr, 0.35 + r() * 0.65]);
    }
    // Elder Futhark-style runes, as stroke lists in a unit box.
    var GLYPHS = [
      [[0, -1, 0, 1], [0, -0.6, 0.6, -1], [0, -0.1, 0.6, -0.5]],
      [[0, -1, 0, 1], [0, -1, 0.5, -0.6], [0.5, -0.6, 0, -0.2], [0, -0.2, 0.55, 1]],
      [[0, -1, 0, 1], [0, -0.5, 0.5, 0], [0.5, 0, 0, 0.5]],
      [[0, -1, 0, 1], [0, -0.3, -0.55, -1], [0, -0.3, 0.55, -1]],
      [[0, -1, 0.5, -0.4], [0.5, -0.4, 0, 0.2], [0, 0.2, -0.5, -0.4], [-0.5, -0.4, 0, -1], [0, 0.2, 0.5, 1], [0, 0.2, -0.5, 1]],
      [[-0.5, -1, -0.5, 1], [0.5, -1, 0.5, 1], [-0.5, -1, 0.5, 1], [-0.5, 1, 0.5, -1]],
      [[0, -1, 0, 1], [0, -1, -0.5, -0.4], [0, -1, 0.5, -0.4]],
      [[0, -1, 0, 1], [0, -1, 0.5, -0.5], [0.5, -0.5, 0, 0], [0, 0, 0.5, 0.5], [0.5, 0.5, 0, 1]],
      [[-0.5, -1, -0.5, 1], [0.5, -1, 0.5, 1], [-0.5, -1, 0.5, -0.2], [0.5, -1, -0.5, -0.2]],
      [[-0.4, -1, 0.3, -0.3], [0.3, -0.3, -0.3, 0.3], [-0.3, 0.3, 0.4, 1]]
    ];
    for (i = 0; i < 14; i++) runes.push({ a: i / 14 * 6.2832 + 0.11, shape: GLYPHS[(i * 7) % GLYPHS.length] });
    for (i = 0; i < 1700; i++) swirl.push([r() * 6.2832, Math.pow(r(), 0.7) * 0.86, 0.4 + r() * 1.2, r()]);
    for (i = 0; i < 700; i++) base.push([(r() - 0.5) * 1.9, r(), r()]);

    function size() {
      var b = el.getBoundingClientRect();
      W = Math.max(10, b.width); H = Math.max(10, b.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + "px"; cv.style.height = H + "px";
    }
    size();
    var ro = window.ResizeObserver ? new ResizeObserver(size) : null;
    if (ro) ro.observe(el);
    el.addEventListener("pointerenter", function () { hoverT = 1; });
    el.addEventListener("pointerleave", function () { hoverT = 0; });
    el.addEventListener("focus", function () { hoverT = 1; });
    el.addEventListener("blur", function () { hoverT = 0; });

    function dot(x, y, s, c, a) {
      if (a <= 0.01) return;
      ctx.fillStyle = "rgba(" + c + "," + Math.min(1, a).toFixed(3) + ")";
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    function frame(now) {
      if (!alive) return;
      var dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
      hover += (hoverT - hover) * Math.min(1, dt * 4);
      flash = Math.max(0, flash - dt * 1.6);
      var energy = 1 + hover * 0.9 + flash * 3;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      // Layout: the portal stands right of centre, the owl watches it from the lower left.
      var R = Math.min(W * 0.3, H * 0.33), cx = W * 0.6, cy = H * 0.44, groundY = cy + R * 1.22;

      // Floor glow and the light the portal throws on it.
      var g = ctx.createRadialGradient(cx, groundY, 0, cx, groundY, R * 2.2);
      g.addColorStop(0, "rgba(90,170,255," + (0.16 * energy).toFixed(3) + ")"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.save(); ctx.translate(cx, groundY); ctx.scale(1, 0.22); ctx.translate(-cx, -groundY);
      ctx.fillRect(cx - R * 2.2, groundY - R * 2.2, R * 4.4, R * 4.4); ctx.restore();
      var core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.95);
      core.addColorStop(0, "rgba(180,235,255," + (0.22 * energy).toFixed(3) + ")");
      core.addColorStop(0.55, "rgba(70,120,255," + (0.12 * energy).toFixed(3) + ")");
      core.addColorStop(1, "rgba(30,20,80,0)");
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, R * 0.95, 0, 6.2832); ctx.fill();

      // The swirl: particles orbit faster near the centre, drawn in a slow spiral.
      var spin = t * (0.35 + hover * 0.5);
      for (i = 0; i < swirl.length; i++) {
        var s = swirl[i], rad = s[1], ang = s[0] + spin * (1.6 - rad) * s[2] + rad * 3.2;
        var x = cx + Math.cos(ang) * rad * R, y = cy + Math.sin(ang) * rad * R;
        var hue = rad < 0.3 ? "220,245,255" : rad < 0.6 ? "130,200,255" : (s[3] < 0.5 ? "150,120,255" : "110,170,255");
        dot(x, y, rad < 0.25 ? 2 : 1.4, hue, (0.25 + 0.5 * (1 - rad)) * (0.7 + 0.3 * Math.sin(t * 3 + s[3] * 20)) * energy * 0.8);
      }
      // The stone ring with a lit inner edge.
      for (i = 0; i < stones.length; i++) {
        var st = stones[i], sx = cx + Math.cos(st[0]) * st[1] * R, sy = cy + Math.sin(st[0]) * st[1] * R;
        var inner = st[1] < 1 ? (1 - st[1]) * 10 : 0;
        dot(sx, sy, 1.3, inner > 0.4 ? "140,205,255" : "196,170,120", (0.18 + 0.32 * st[2]) * (inner > 0.4 ? energy * 0.9 : 1));
      }
      // Runes carved into the ring light up one after another.
      ctx.lineWidth = 1.4; ctx.lineCap = "round";
      for (i = 0; i < runes.length; i++) {
        var rn = runes[i], ra = rn.a, glow = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(t * 1.4 - i * 0.45)), 6);
        glow = Math.min(1, glow * (0.8 + hover * 0.6));
        var rx = cx + Math.cos(ra) * R * 1.0, ry = cy + Math.sin(ra) * R * 1.0, k = R * 0.045;
        ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra + Math.PI / 2);
        ctx.strokeStyle = "rgba(255,205,120," + glow.toFixed(3) + ")";
        ctx.beginPath();
        rn.shape.forEach(function (sg) { ctx.moveTo(sg[0] * k, sg[1] * k * 1.25); ctx.lineTo(sg[2] * k, sg[3] * k * 1.25); });
        ctx.stroke(); ctx.restore();
      }
      // Stone plinth under the ring.
      for (i = 0; i < base.length; i++) {
        var b = base[i], bx = cx + b[0] * R * (0.72 + b[1] * 0.25), by = cy + R * 1.06 + b[1] * R * 0.16;
        dot(bx, by, 1.3, "196,170,120", 0.15 + b[2] * 0.25);
      }
      // Sparks escape the portal and drift out towards you.
      var emit = (reduced ? 0 : 38) * energy * dt;
      while (emit > 0) {
        if (r() < emit) {
          var ea = r() * 6.2832, er = 0.75 + r() * 0.25;
          sparks.push({ x: Math.cos(ea) * er, y: Math.sin(ea) * er, vx: Math.cos(ea) * (0.12 + r() * 0.25), vy: Math.sin(ea) * (0.08 + r() * 0.2) - 0.05, z: 0, vz: 0.3 + r() * 0.6, life: 0, max: 2.5 + r() * 2.5, c: r() < 0.25 ? "255,210,140" : "150,215,255" });
        }
        emit -= 1;
      }
      for (i = sparks.length - 1; i >= 0; i--) {
        var p = sparks[i];
        p.life += dt; p.x += p.vx * dt * energy; p.y += (p.vy - 0.04) * dt * energy; p.z += p.vz * dt;
        if (p.life > p.max) { sparks.splice(i, 1); continue; }
        var fade = Math.min(1, p.life * 2) * (1 - p.life / p.max), sc = 1 + p.z * 0.6;
        dot(cx + p.x * R * sc, cy + p.y * R * sc, 1.2 + p.z * 1.4, p.c, 0.85 * fade);
      }

      // The owl: three-quarter view from behind, head tilting as it studies the portal.
      var oh = R * 0.95, ox = cx - R * 1.45, oy = groundY, tilt = Math.sin(t * 0.9) * 0.28 + Math.sin(t * 2.3) * 0.05;
      var lean = hover * 0.12, hop = reduced ? 0 : Math.max(0, Math.sin(t * 0.55)) > 0.985 ? Math.sin((t * 0.55 % 6.2832) * 40) * 0.03 : 0;
      // Body turned three-quarters away from you towards the portal; the head turns a little further to study it.
      var yaw = 2.1 + Math.sin(t * 0.4) * 0.06, headYaw = -0.4 + Math.sin(t * 0.7) * 0.12;
      var cy0 = Math.cos(yaw), sy0 = Math.sin(yaw), chy = Math.cos(headYaw), shy = Math.sin(headYaw), ct = Math.cos(tilt), stt = Math.sin(tilt);
      var flapA = hover * 0.25 * (0.5 + 0.5 * Math.sin(t * 9));
      var blink = (t % 4.3) < 0.12;
      for (i = 0; i < owl.length; i++) {
        var q = owl[i], X = q[0], Y = q[1], Z = q[2], part = q[3], kind = q[4];
        if (part === 1) {
          if (kind >= 2 && blink) continue;
          var hx = X, hy = Y - 0.95, hz = Z;
          var x1 = hx * chy + hz * shy, z1 = -hx * shy + hz * chy;           // turn towards the portal
          var x2 = x1 * ct - hy * stt, y2 = x1 * stt + hy * ct;              // curious tilt
          X = x2; Y = y2 + 0.95; Z = z1;
        } else if (part === 2 || part === 3) {
          var sgn = part === 2 ? 1 : -1, px = X - sgn * 0.27, py = Y - 0.78, ca = Math.cos(flapA * sgn), sa = Math.sin(flapA * sgn);
          X = sgn * 0.27 + px * ca - py * sa; Y = 0.78 + px * sa + py * ca;
        }
        Y += hop; Z += lean * Y;
        var wx = X * cy0 + Z * sy0, wz = -X * sy0 + Z * cy0;
        if (part === 1 && kind >= 1 && wz < -0.12) continue;   // face details on the far side stay hidden
        var pxs = ox + wx * oh, pys = oy - Y * oh - wz * oh * 0.08;
        // Light from the portal warms the side of the owl that faces it.
        var lit = Math.max(0, wx + 0.15) * 2.2;
        var col = kind === 2 ? "255,205,120" : kind === 3 ? "255,255,255" : lit > 0.5 ? "170,225,255" : "120,195,245";
        var alpha = (kind === 1 ? 0.75 : kind >= 2 ? 0.9 : 0.42) * (0.75 + Math.min(0.5, lit * 0.3)) * (wz > 0 ? 1 : 0.75);
        dot(pxs, pys, kind >= 2 ? 1.6 : 1.25, col, alpha);
      }
      // Its little lift of light.
      for (i = 0; i < 70; i++) { var la = i / 70 * 6.2832 + t * 0.4; dot(ox + Math.cos(la) * oh * 0.42, oy + 2 + Math.sin(la) * oh * 0.08, 1.4, "110,180,255", 0.35); }

      ctx.globalCompositeOperation = "source-over";
      if (!reduced) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    var onClick = function () { flash = 1; hoverT = 1; setTimeout(function () { if (alive && opts.onEnter) opts.onEnter(); }, 260); };
    el.addEventListener("click", onClick);
    return function () { alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); el.removeEventListener("click", onClick); };
  }

  /* ---------- Music: an original five-piece band on a particle stage ---------- */
  // Arms are placed with a small inverse-kinematics solver, so hands land on frets, strings, keys and drums.
  var UA = 0.3, FA = 0.35;
  function armHand(sh, abd, el) {
    var cs = Math.cos(sh), ss = Math.sin(sh), ca = Math.cos(abd), sa = Math.sin(abd), ce = Math.cos(el), se = Math.sin(el);
    var d = [sa * cs, -ca * cs, ss], n = [-ss * sa, ss * ca, cs];
    return [UA * d[0] + FA * (d[0] * ce + n[0] * se), UA * d[1] + FA * (d[1] * ce + n[1] * se), UA * d[2] + FA * (d[2] * ce + n[2] * se)];
  }
  // v: target relative to the shoulder, in the torso frame, for a LEFT arm (mirror x for the right).
  function armIK(v, guess) {
    var D2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], Dd = Math.sqrt(D2);
    if (Dd > UA + FA - 0.005) { var k = (UA + FA - 0.005) / Dd; v = [v[0] * k, v[1] * k, v[2] * k]; D2 = (UA + FA - 0.005) * (UA + FA - 0.005); }
    var el = Math.acos(Math.max(-1, Math.min(1, (D2 - UA * UA - FA * FA) / (2 * UA * FA))));
    var sh = guess[0], ab = guess[1];
    for (var it = 0; it < 10; it++) {
      var h = armHand(sh, ab, el), e = [h[0] - v[0], h[1] - v[1], h[2] - v[2]];
      var hs = armHand(sh + 1e-3, ab, el), ha = armHand(sh, ab + 1e-3, el);
      var js = [(hs[0] - h[0]) / 1e-3, (hs[1] - h[1]) / 1e-3, (hs[2] - h[2]) / 1e-3], ja = [(ha[0] - h[0]) / 1e-3, (ha[1] - h[1]) / 1e-3, (ha[2] - h[2]) / 1e-3];
      var a11 = js[0] * js[0] + js[1] * js[1] + js[2] * js[2] + 1e-4, a12 = js[0] * ja[0] + js[1] * ja[1] + js[2] * ja[2], a22 = ja[0] * ja[0] + ja[1] * ja[1] + ja[2] * ja[2] + 1e-4;
      var b1 = js[0] * e[0] + js[1] * e[1] + js[2] * e[2], b2 = ja[0] * e[0] + ja[1] * e[1] + ja[2] * e[2], det = a11 * a22 - a12 * a12;
      sh -= (a22 * b1 - a12 * b2) / det; ab -= (a11 * b2 - a12 * b1) / det;
      ab = Math.max(-0.6, Math.min(1.6, ab)); sh = Math.max(-1.2, Math.min(2.6, sh));
    }
    guess[0] = sh; guess[1] = ab;
    return [sh / D, ab / D, el / D];
  }
  function mT(m) { return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]; }

  // Instrument shapes as points in the torso frame (u along the neck, w across it).
  function guitarPts(r, bass) {
    var pts = [], ang = bass ? 0.5 : 0.42, c = [-0.03, 0.06, 0.2];
    var du = [Math.cos(ang), Math.sin(ang), 0.04], dw = [-Math.sin(ang), Math.cos(ang), 0];
    function at(u, w, z) { pts.push(c[0] + du[0] * u + dw[0] * w, c[1] + du[1] * u + dw[1] * w, c[2] + du[2] * u + (z || 0)); }
    var bodyL = bass ? 0.27 : 0.24, neckEnd = bass ? 1.0 : 0.78;
    for (var i = 0; i < 260; i++) { // double-cut body outline
      var a = i / 260 * 6.2832, u = Math.cos(a) * bodyL, w = Math.sin(a) * (0.17 - 0.035 * Math.cos(2 * a) + 0.02 * Math.cos(a));
      at(u - 0.04, w, 0);
    }
    for (i = 0; i < 160; i++) { var uu = (r() - 0.5) * bodyL * 1.6, ww = (r() - 0.5) * 0.26; if ((uu / bodyL) * (uu / bodyL) * 0.7 + (ww / 0.17) * (ww / 0.17) < 0.9) at(uu - 0.04, ww, 0.005); }
    for (i = 0; i < 150; i++) { var t = r(); at(0.16 + t * (neckEnd - 0.16), (r() - 0.5) * 0.045, 0.012); }
    for (i = 0; i < 40; i++) at(neckEnd + r() * 0.13, (r() - 0.5) * 0.07 + 0.01, 0.01);
    for (var s = 0; s < (bass ? 4 : 6); s++) for (i = 0; i < 45; i++) at(-0.12 + i / 45 * (neckEnd + 0.1), -0.017 + s * 0.007, 0.02);
    return pts;
  }
  function boxPts(r, n, cx, cy, cz, sx, sy, sz) { var p = []; for (var i = 0; i < n; i++) { var f = Math.floor(r() * 3), a = r() - 0.5, b = r() - 0.5, s = r() < 0.5 ? -0.5 : 0.5, v = f === 0 ? [s, a, b] : f === 1 ? [a, s, b] : [a, b, s]; p.push([cx + v[0] * sx, cy + v[1] * sy, cz + v[2] * sz]); } return p; }
  function ringPts(r, n, cx, cy, cz, rx, rz, tilt, fill) {
    var p = [];
    for (var i = 0; i < n; i++) { var a = r() * 6.2832, k = fill ? Math.sqrt(r()) : 1, x = Math.cos(a) * rx * k, z = Math.sin(a) * rz * k; p.push([cx + x, cy + z * Math.sin(tilt || 0), cz + z * Math.cos(tilt || 0)]); }
    return p;
  }
  function drumPts(r, n, cx, cy, cz, rad, depth, facing) { // a cylinder; facing "front" = its axis points at the audience
    var p = [];
    for (var i = 0; i < n; i++) {
      var a = r() * 6.2832, k = r(), x = Math.cos(a) * rad, y = Math.sin(a) * rad, z = (k - 0.5) * depth;
      if (r() < 0.45) { var rr = Math.sqrt(r()) * rad; x = Math.cos(a) * rr; y = Math.sin(a) * rr; z = depth / 2; }
      p.push(facing === "front" ? [cx + x, cy + y, cz + z] : [cx + x, cy + z, cz + y]);
    }
    return p;
  }

  var MOODS = [
    { bpm: 116, energy: 1.0, solo: true, a: [176, 120, 255], b: [255, 196, 110] },   // While My Guitar Gently Weeps
    { bpm: 76, energy: 0.45, a: [90, 150, 255], b: [150, 210, 255] },                // Iris
    { bpm: 72, energy: 0.3, a: [210, 150, 190], b: [160, 170, 210] },                // K.
    { bpm: 70, energy: 0.4, a: [255, 150, 90], b: [255, 210, 150] },                 // My Kind of Woman
    { bpm: 132, energy: 0.85, a: [80, 220, 255], b: [140, 255, 210] },               // Jigsaw Falling Into Place
    { bpm: 72, energy: 0.3, a: [255, 200, 120], b: [255, 230, 190] },                // Coming Back to You
    { bpm: 150, energy: 1.0, a: [255, 70, 70], b: [255, 170, 80] },                  // Inner Light
    { bpm: 92, energy: 0.55, a: [70, 210, 190], b: [170, 240, 230] },                // Linger
    { bpm: 65, energy: 0.45, a: [255, 140, 170], b: [255, 210, 180] },               // Time After Time
    { bpm: 108, energy: 0.7, a: [120, 230, 140], b: [110, 180, 255] }                // Shake Me Down
  ];

  function bandStage(el) {
    var cv = document.createElement("canvas"), ctx = cv.getContext("2d");
    cv.className = "stage-canvas"; cv.setAttribute("aria-hidden", "true");
    el.appendChild(cv);
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var small = Math.min(screen.width, screen.height) < 700, NB = small ? 950 : 1700;
    var W = 0, H = 0, dpr = 1, raf = 0, alive = true, t0 = performance.now(), last = t0, beat = 0;
    var mood = MOODS[0], prev = MOODS[0], blend = 1;
    var r = rnd(33);

    // The band: where each musician stands, which way they face, and what they play.
    var band = [
      { role: "lead", x: 0, z: 1.0, yaw: 0, inst: "guitar" },
      { role: "rhythm", x: -2.25, z: 0.15, yaw: 0.35, inst: "guitar" },
      { role: "bass", x: 2.25, z: 0.15, yaw: -0.35, inst: "bass" },
      { role: "keys", x: -1.35, z: -1.25, yaw: 0.4, inst: "keys" },
      { role: "drums", x: 1.15, z: -1.6, yaw: -0.25, inst: "drums", riser: 0.35 }
    ];
    band.forEach(function (m, i) {
      var extra = [];
      if (m.inst === "guitar" || m.inst === "bass") extra.push({ bone: "spine", pts: guitarPts(r, m.inst === "bass") });
      m.body = sampleBody(NB, rnd(50 + i), extra);
      m.gL = [0.6, 0.3]; m.gR = [0.6, 0.3]; m.lastLift = m.inst === "drums" ? 0.62 : 0.93;
      m.props = [];
      if (m.inst === "keys") { m.props = boxPts(r, 520, 0, 0.92, 0.48, 1.05, 0.06, 0.32).concat(boxPts(r, 140, -0.45, 0.45, 0.48, 0.05, 0.9, 0.05), boxPts(r, 140, 0.45, 0.45, 0.48, 0.05, 0.9, 0.05)); for (var k = 0; k < 36; k++) for (var j = 0; j < 4; j++) m.props.push([-0.5 + k / 35, 0.955, 0.36 + j * 0.02]); }
      if (m.inst === "drums") {
        m.props = drumPts(r, 420, 0, 0.32, 0.75, 0.28, 0.42, "front")             // kick
          .concat(drumPts(r, 160, -0.28, 0.66, 0.45, 0.16, 0.12, "top"))            // snare
          .concat(drumPts(r, 140, -0.1, 0.86, 0.68, 0.12, 0.16, "top"), drumPts(r, 140, 0.22, 0.86, 0.68, 0.13, 0.17, "top")) // rack toms
          .concat(drumPts(r, 160, 0.48, 0.55, 0.4, 0.2, 0.36, "top"))               // floor tom
          .concat(ringPts(r, 160, -0.55, 0.98, 0.5, 0.17, 0.17, 0, true))           // hi-hat
          .concat(ringPts(r, 220, -0.45, 1.35, 0.85, 0.24, 0.24, 0.25, true), ringPts(r, 220, 0.62, 1.4, 0.75, 0.26, 0.26, 0.2, true)) // crash, ride
          .concat(drumPts(r, 120, 0, 0.3, -0.05, 0.2, 0.55, "top"));               // stool
        m.cymbal = [0, 0];
      }
      if (m.role === "lead") { m.props = []; for (var q = 0; q < 140; q++) m.props.push([0.42 + (r() - 0.5) * 0.02, q / 140 * 1.45, 0.62]); for (q = 0; q < 40; q++) m.props.push([0.42 + (r() - 0.5) * 0.05, 1.47 + r() * 0.08, 0.6 + (r() - 0.5) * 0.04]); }
      m.buf = new Float32Array((m.body.n + m.props.length) * 3);
    });
    // Stage floor, truss and haze.
    var floor = [], haze = [];
    for (var gx = -4.2; gx <= 4.2; gx += 0.28) for (var gz = -2.6; gz <= 2.0; gz += 0.28) floor.push([gx + (r() - 0.5) * 0.04, gz + (r() - 0.5) * 0.04]);
    for (var hz = 0; hz < 14; hz++) haze.push([r() * 8 - 4, 0.6 + r() * 2.6, -2 + r() * 3, 0.8 + r() * 1.4, r() * 6]);
    var lights = [-3.2, -1.9, -0.65, 0.65, 1.9, 3.2];

    function size() {
      var b = el.getBoundingClientRect();
      W = Math.max(10, b.width); H = Math.max(10, b.height); dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px";
    }
    size();
    var ro = window.ResizeObserver ? new ResizeObserver(size) : null; if (ro) ro.observe(el);

    function col(m, k) { var a = m.a, b = m.b; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }
    function mixC(c1, c2, k) { return [lerp(c1[0], c2[0], k), lerp(c1[1], c2[1], k), lerp(c1[2], c2[2], k)]; }
    function rgb(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + Math.max(0, Math.min(1, a)).toFixed(3) + ")"; }

    // Poses. ph = beat phase (beats), E = energy 0..1, S = solo amount 0..1.
    function poseFor(m, ph, E, S, t) {
      var nod = Math.sin(ph * 6.2832) * (4 + 10 * E), bob = Math.max(0, Math.sin(ph * 6.2832)) * 10 * E;
      var p = { lean: 3 + nod * 0.25, neck: nod, hipL: 4 + bob * 0.5, hipR: 4 + bob * 0.5, kneeL: 6 + bob, kneeR: 6 + bob, ankL: -4 - bob * 0.4, ankR: -4 - bob * 0.4, hipAbL: 7, hipAbR: 7, twist: Math.sin(ph * 3.1416) * 4 * E, turn: 0 };
      if (m.role === "lead" && S > 0) {
        // Solo choreography, a two-bar cycle: lean back into the bend, then drop low and drive.
        var bar = ph / 8, k = bar - Math.floor(bar), back = Math.max(0, Math.sin(k * 6.2832)), low = Math.max(0, -Math.sin(k * 6.2832));
        p.pitch = (-16 * back + 14 * low) * S; p.neck = (-26 * back + 8 * low) * S + nod * (1 - S * 0.5);
        p.kneeL = 6 + (12 * back + 42 * low) * S + bob; p.kneeR = 6 + (20 * back + 50 * low) * S + bob;
        p.hipL = 4 + (6 * back + 30 * low) * S; p.hipR = 4 + (2 * back + 34 * low) * S;
        p.ankL = -4 - (6 * back + 18 * low) * S; p.ankR = -4 - (10 * back + 20 * low) * S;
        p.hipAbL = 7 + 9 * S; p.hipAbR = 7 + 9 * S; p.twist = Math.sin(t * 0.7) * 14 * S;
        p.turn = Math.sin(t * 0.45) * 10 * S;
      }
      if (m.role === "rhythm" || m.role === "bass") p.turn = S * (m.role === "rhythm" ? 18 : -18) * (0.6 + 0.4 * Math.sin(t * 0.3));
      if (m.role === "keys") { p.lean = 10 + nod * 0.3; p.neck = 8 + nod; }
      if (m.role === "drums") {
        p.hipL = 92; p.hipR = 92; p.kneeL = 95; p.kneeR = 95; p.ankL = 5 + Math.max(0, Math.sin(ph * 6.2832 * 0.5)) * 18; p.ankR = 5;
        p.hipAbL = 18; p.hipAbR = 18; p.lean = 8 + nod * 0.3; p.neck = nod * 1.3;
      }
      return p;
    }
    // Hand targets in the torso frame (instruments) or the figure frame (keys, drums).
    function hands(m, ph, E, S, t) {
      var strum = Math.sin(ph * 6.2832 * 2) * (0.04 + 0.05 * E);
      if (m.inst === "guitar" || m.inst === "bass") {
        var ang = m.inst === "bass" ? 0.5 : 0.42, c = [-0.03, 0.06, 0.2], du = [Math.cos(ang), Math.sin(ang)];
        var slide = m.role === "lead" ? 0.38 + 0.16 * (0.5 + 0.5 * Math.sin(t * (0.8 + 2.2 * S))) : 0.42 + 0.05 * Math.sin(ph * 1.5708);
        if (m.inst === "bass") slide += 0.12;
        var L = [c[0] + du[0] * slide, c[1] + du[1] * slide - 0.02, c[2] - 0.02];
        var Rh = [c[0] - 0.02, c[1] + 0.02 + (m.role === "lead" && S > 0 ? strum * 0.6 : strum), c[2] + 0.07];
        return { frame: "torso", L: L, R: Rh };
      }
      if (m.inst === "keys") {
        var chord = Math.floor(ph / 2) % 4, press = Math.max(0, Math.sin(ph * 6.2832)) * 0.02;
        return { frame: "figure", L: [0.12 + chord * 0.03, 0.99 - press, 0.42], R: [-0.25 + chord * 0.04, 0.99 - press * 0.7, 0.42] };
      }
      if (m.inst === "drums") {
        // Right hand rides the hi-hat in eighths, left hand hits the snare on 2 and 4, crash on the bar.
        var e8 = (ph * 2) % 1, hitR = Math.pow(1 - e8, 6), barPos = ph % 4, crash = barPos < 0.5;
        var sn = ph % 2, hitL = sn > 1 ? Math.pow(1 - (sn - 1), 6) : 0;
        m.cymbal[0] = crash ? 1 - barPos * 2 : m.cymbal[0] * 0.9; m.cymbal[1] = hitR;
        var Rt = crash ? [-0.4, 1.38 + 0.15 * (1 - hitR), 0.75] : [-0.5, 1.02 + 0.22 * (1 - hitR), 0.48];
        var Lt = [-0.24, 0.72 + 0.26 * (1 - hitL), 0.42];
        return { frame: "figure", L: Lt, R: Rt, sticks: true };
      }
    }

    function solveFigure(m, ph, E, S, t) {
      var pose = poseFor(m, ph, E, S, t);
      pose.abdL = 10; pose.abdR = 10; pose.shL = 30; pose.shR = 30; pose.elL = 60; pose.elR = 60;
      var sol = solve(pose), hd = hands(m, ph, E, S, t);
      if (hd) {
        var Rs = sol.R[1], Os = sol.O[1], RsT = mT(Rs);
        var arms = [["L", 4, m.gL, 1], ["R", 7, m.gR, -1]];
        for (var a = 0; a < 2; a++) {
          var side = arms[a], tgt = hd[side[0]], tw;
          if (hd.frame === "torso") { var q = mv(Rs, tgt[0], tgt[1], tgt[2]); tw = [Os[0] + q[0], Os[1] + q[1], Os[2] + q[2]]; }
          else tw = [tgt[0], tgt[1] - m.lastLift, tgt[2]];   // ground-based targets into the pelvis-centred frame
          var so = sol.O[side[1]], rel = [tw[0] - so[0], tw[1] - so[1], tw[2] - so[2]];
          var v = mv(RsT, rel[0], rel[1], rel[2]); v[0] *= side[3];
          var ang = armIK(v, side[2]);
          pose["sh" + side[0]] = ang[0]; pose["abd" + side[0]] = ang[1]; pose["el" + side[0]] = ang[2];
        }
        sol = solve(pose);
      }
      return sol;
    }

    function frame(now) {
      if (!alive) return;
      var dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
      blend = Math.min(1, blend + dt * 0.8);
      var bpm = lerp(prev.bpm, mood.bpm, ease(blend)), E = lerp(prev.energy, mood.energy, ease(blend)), S = lerp(prev.solo ? 1 : 0, mood.solo ? 1 : 0, ease(blend));
      if (!reduced) beat += dt * bpm / 60;
      var cA = mixC(prev.a, mood.a, ease(blend)), cB = mixC(prev.b, mood.b, ease(blend));
      var pulse = Math.pow(1 - (beat % 1), 3);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      var camYaw = Math.sin(t * 0.12) * 0.12, cyw = Math.cos(camYaw), syw = Math.sin(camYaw);
      // Camera in the audience, slightly above the stage, looking at the band.
      var camZ = 7.4, camY = 1.75, lookY = 1.2, pitch = Math.atan2(camY - lookY, camZ), cp = Math.cos(pitch), spp = Math.sin(pitch);
      var f = Math.min(W / 6.2, H / 3.0) * camZ, ox = W / 2, oy = H * 0.56;
      function P(x, y, z) {
        var X = x * cyw + z * syw, Z = -x * syw + z * cyw, Yc = y - camY, Zc = Z - camZ;
        var y2 = Yc * cp - Zc * spp, d = -(Yc * spp + Zc * cp); if (d < 0.5) return null;
        var sc = f / d; return [ox + X * sc, oy - y2 * sc, d, sc];
      }
      // Beams from the truss, sweeping on the beat.
      for (var li = 0; li < lights.length; li++) {
        var lx = lights[li], top = P(lx, 4.1, -2.2); if (!top) continue;
        var sw = Math.sin(t * (0.4 + 0.5 * E) + li * 1.3) * (1.2 + E), fx = lx * 0.6 + sw, fz = 0.6 + Math.cos(t * 0.3 + li) * 0.8;
        var f1 = P(fx - 0.45, 0, fz), f2 = P(fx + 0.45, 0, fz); if (!f1 || !f2) continue;
        var c = li % 2 ? cA : cB, ia = (0.04 + 0.055 * E + pulse * 0.06 * E) * (S > 0.5 && li > 1 && li < 4 ? 0.5 : 1);
        var g = ctx.createLinearGradient(top[0], top[1], (f1[0] + f2[0]) / 2, f1[1]);
        g.addColorStop(0, rgb(c, ia * 2.2)); g.addColorStop(1, rgb(c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(top[0] - 2, top[1]); ctx.lineTo(f1[0], f1[1]); ctx.lineTo(f2[0], f2[1]); ctx.lineTo(top[0] + 2, top[1]); ctx.fill();
        ctx.fillStyle = rgb(c, 0.9); ctx.fillRect(top[0] - 3, top[1] - 2, 6, 4);
      }
      // Follow spot on the lead during the solo.
      if (S > 0.01) {
        var sp = P(0, 0, 1.0), st = P(0.2, 4.6, 3.5);
        if (sp && st) {
          var gs = ctx.createLinearGradient(st[0], st[1], sp[0], sp[1]);
          gs.addColorStop(0, "rgba(255,245,225,0)"); gs.addColorStop(1, "rgba(255,240,215," + (0.16 * S) + ")");
          ctx.fillStyle = gs; ctx.beginPath(); ctx.moveTo(st[0] - 4, st[1]); ctx.lineTo(sp[0] - sp[3] * 0.55, sp[1]); ctx.lineTo(sp[0] + sp[3] * 0.55, sp[1]); ctx.lineTo(st[0] + 4, st[1]); ctx.fill();
          ctx.fillStyle = "rgba(255,240,215," + (0.12 * S) + ")"; ctx.beginPath(); ctx.ellipse(sp[0], sp[1], sp[3] * 0.55, sp[3] * 0.12, 0, 0, 6.2832); ctx.fill();
        }
      }
      // Haze.
      for (var hi = 0; hi < haze.length; hi++) {
        var h = haze[hi], hp = P(h[0] + Math.sin(t * 0.05 + h[4]) * 0.6, h[1], h[2]); if (!hp) continue;
        var rad = h[3] * hp[3] * 0.9, gh = ctx.createRadialGradient(hp[0], hp[1], 0, hp[0], hp[1], rad);
        gh.addColorStop(0, rgb(mixC(cA, cB, hi % 2), 0.035 + 0.02 * E)); gh.addColorStop(1, rgb(cA, 0));
        ctx.fillStyle = gh; ctx.fillRect(hp[0] - rad, hp[1] - rad, rad * 2, rad * 2);
      }
      // Floor dots, brighter towards the front edge; the drum riser.
      for (var fi = 0; fi < floor.length; fi++) {
        var fp = floor[fi], q0 = P(fp[0], 0, fp[1]); if (!q0) continue;
        var edge = fp[1] > 1.85 ? 0.5 : 0.1 + 0.08 * (fp[1] + 2.6) / 4.6;
        ctx.fillStyle = rgb(cA, edge * (0.7 + 0.3 * pulse * E)); ctx.fillRect(q0[0] - 0.7, q0[1] - 0.7, 1.4, 1.4);
      }
      // Musicians.
      for (var bi = band.length - 1; bi >= 0; bi--) {
        var m = band[bi], ph = beat + bi * 0.03;
        var sol = solveFigure(m, ph, E, S, t), pts = m.body.p, bone = m.body.b, kind = m.body.k, n = m.body.n;
        var lift = m.inst === "drums" ? -sol.O[0][1] + 0.62 : 0, minY = 1e9;
        if (m.inst !== "drums") { var fl = sol.O[12], fr = sol.O[15]; minY = Math.min(fl[1], fr[1]) - 0.045; lift = -minY; }
        m.lastLift = lift;
        var base = m.riser || 0, cyy = Math.cos(m.yaw + (m.inst === "drums" ? 0 : 0)), syy = Math.sin(m.yaw);
        var lit = m.role === "lead" ? 0.75 + 0.45 * S : 0.6 - 0.15 * S;
        var bodyC = mixC([150, 215, 255], cB, 0.35), instC = [255, 200, 120];
        for (var i = 0; i < n; i++) {
          var kb = bone[i], R = sol.R[kb], O = sol.O[kb], x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
          var X = O[0] + R[0] * x + R[1] * y + R[2] * z, Y = O[1] + R[3] * x + R[4] * y + R[5] * z + lift + base, Z = O[2] + R[6] * x + R[7] * y + R[8] * z;
          var wx = m.x + X * cyy + Z * syy, wz = m.z - X * syy + Z * cyy, pp = P(wx, Y, wz); if (!pp) continue;
          var isI = kind[i] === 2, a = (kind[i] === 1 ? 0.75 : isI ? 0.42 : 0.55) * lit, sz = kind[i] === 1 ? 1.6 : 1.4;
          ctx.fillStyle = rgb(isI ? instC : bodyC, a); ctx.fillRect(pp[0] - sz / 2, pp[1] - sz / 2, sz, sz);
        }
        // Props in the figure frame (keys, drum kit, mic stand), plus drum sticks.
        for (var j = 0; j < m.props.length; j++) {
          var pr = m.props[j], wx2 = m.x + pr[0] * cyy + pr[2] * syy, wz2 = m.z - pr[0] * syy + pr[2] * cyy, pq = P(wx2, pr[1] + base, wz2); if (!pq) continue;
          var flash = 0;
          if (m.inst === "drums" && pr[1] > 1.2) flash = pr[0] < 0 ? m.cymbal[0] : 0.3 * m.cymbal[1];
          ctx.fillStyle = rgb(flash > 0.05 ? [255, 235, 190] : [200, 175, 130], 0.28 + 0.6 * flash); ctx.fillRect(pq[0] - 0.65, pq[1] - 0.65, 1.3, 1.3);
        }
        if (m.inst === "drums") [6, 9].forEach(function (hb) {
          var Rh = sol.R[hb], Oh = sol.O[hb];
          for (var s2 = 0; s2 < 26; s2++) {
            var l = s2 / 26 * 0.4, hx = Oh[0] + Rh[1] * -0.06 + Rh[2] * l, hy = Oh[1] + Rh[4] * -0.06 + Rh[5] * l + lift + base, hzz = Oh[2] + Rh[7] * -0.06 + Rh[8] * l;
            var sx = m.x + hx * cyy + hzz * syy, szz = m.z - hx * syy + hzz * cyy, sq = P(sx, hy, szz);
            if (sq) { ctx.fillStyle = "rgba(255,220,170,0.7)"; ctx.fillRect(sq[0] - 0.7, sq[1] - 0.7, 1.4, 1.4); }
          }
        });
      }
      ctx.globalCompositeOperation = "source-over";
      if (!reduced) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return {
      setSong: function (i) { var m = MOODS[i % MOODS.length]; if (m === mood) return; prev = mood; mood = m; blend = reduced ? 1 : 0; if (reduced) requestAnimationFrame(frame); },
      stop: function () { alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); }
    };
  }

  window.MindHolo = { gym: gym, run: run, portal: portal, band: bandStage };
})();
