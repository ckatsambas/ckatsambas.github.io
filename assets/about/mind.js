/* Mind Galaxy: a particle hologram head that dissolves into seven interest clusters.
   Plain WebGL, no libraries. Falls back to a simple grid without WebGL or with reduced motion. */
(function () {
  "use strict";
  var root = document.getElementById("mind");
  if (!root) return;
  var BASE = new URL(".", document.currentScript.src).href;
  var stage = root.querySelector(".mind-stage");
  var canvas = root.querySelector(".mind-canvas");
  var stars = Array.prototype.slice.call(root.querySelectorAll(".mind-star"));
  var enterBtn = root.querySelector(".mind-enter");
  var backBtn = root.querySelector(".mind-back");
  var hint = root.querySelector(".mind-hint");
  var panel = root.querySelector(".mind-panel");
  var panelBody = root.querySelector(".mind-panel-body");
  var KEYS = stars.map(function (b) { return b.dataset.k; });
  var COLORS = [[0.95, 0.93, 0.88], [1.0, 0.55, 0.38], [0.49, 0.94, 0.69], [0.56, 0.86, 1.0],
                [0.77, 0.61, 1.0], [1.0, 0.82, 0.48], [1.0, 0.48, 0.78]];
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var LIB_V = "eb7d0edcd4", pauseMind = null;
  var panelCleanup = null, swapToken = 0;
  var NAMES = stars.map(function (b) { return b.querySelector("b").textContent; });
  var swPrev = root.querySelector(".msw-prev"), swNext = root.querySelector(".msw-next"), swCount = root.querySelector(".msw-count");

  /* ---------- panels (shared by the 3D and the static version) ---------- */
  function fillPanel(k) {
    var tpl = root.querySelector('template[data-k="' + k + '"]');
    if (panelCleanup) { panelCleanup(); panelCleanup = null; }
    panelBody.innerHTML = "";
    panelBody.appendChild(tpl.content.cloneNode(true));
    panel.dataset.k = k;
    var i = KEYS.indexOf(k), n = KEYS.length;
    swCount.textContent = ("0" + (i + 1)).slice(-2) + " / 0" + n;
    swPrev.querySelector(".msw-name").textContent = NAMES[(i - 1 + n) % n];
    swNext.querySelector(".msw-name").textContent = NAMES[(i + 1) % n];
    swPrev.setAttribute("aria-label", "Previous: " + NAMES[(i - 1 + n) % n]);
    swNext.setAttribute("aria-label", "Next: " + NAMES[(i + 1) % n]);
    var h = panelBody.querySelector("h3");
    if (h) h.focus({ preventScroll: true });
    panelCleanup = (PANELS[k] || function () { return null; })(panelBody) || null;
  }
  function openPanel(k, dir) {
    if (!root.querySelector('template[data-k="' + k + '"]')) return;
    var wasOpen = !panel.hidden && panel.classList.contains("is-open");
    stars.forEach(function (b) { b.classList.toggle("is-on", b.dataset.k === k); b.setAttribute("aria-pressed", b.dataset.k === k); });
    root.classList.add("mind--panel");
    if (gx) gx.select(KEYS.indexOf(k));
    var my = ++swapToken;
    if (wasOpen && panel.dataset.k !== k && !reduced) {
      // Slide the old content out, then the new one in from the side we are moving towards.
      panelBody.dataset.dir = dir < 0 ? "prev" : "next";
      panelBody.classList.add("is-swap-out");
      setTimeout(function () {
        if (my !== swapToken) return;
        fillPanel(k);
        panelBody.classList.remove("is-swap-out");
        panelBody.classList.add("is-swap-in");
        requestAnimationFrame(function () { requestAnimationFrame(function () { panelBody.classList.remove("is-swap-in"); }); });
      }, 190);
      return;
    }
    panel.hidden = false;
    fillPanel(k);
    requestAnimationFrame(function () { panel.classList.add("is-open"); });
  }
  function switchBy(d) {
    var i = KEYS.indexOf(panel.dataset.k);
    if (i < 0 || panel.hidden) i = d > 0 ? -1 : 0;
    openPanel(KEYS[(i + d + KEYS.length) % KEYS.length], d);
  }
  // On phones the panel is a sheet: drag its grabber (or its top when scrolled up) down to close it.
  var grab = root.querySelector(".mind-grab"), drag0 = null;
  panel.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "touch" || panel.scrollTop > 0 || !e.target.closest(".mind-grab, .mp-kicker, .mind-panel h3")) return;
    if (window.matchMedia("(min-width: 1000px), (orientation: landscape) and (max-height: 520px)").matches) return;
    drag0 = { y: e.clientY, t: performance.now() };
  });
  panel.addEventListener("pointermove", function (e) {
    if (!drag0) return;
    var dy = Math.max(0, e.clientY - drag0.y);
    if (dy > 6) { panel.style.transition = "none"; panel.style.transform = "translateY(" + dy + "px)"; }
  });
  function endDrag(e) {
    if (!drag0) return;
    var dy = e.clientY - drag0.y, fast = dy / Math.max(1, performance.now() - drag0.t) > 0.6;
    drag0 = null; panel.style.transition = ""; panel.style.transform = "";
    if (dy > 110 || (fast && dy > 40)) closePanel();
  }
  panel.addEventListener("pointerup", endDrag);
  panel.addEventListener("pointercancel", function () { drag0 = null; panel.style.transition = ""; panel.style.transform = ""; });
  if (grab) grab.addEventListener("click", closePanel);
  swPrev.addEventListener("click", function () { switchBy(-1); });
  swNext.addEventListener("click", function () { switchBy(1); });
  // Swipe left or right on the panel (not on the interactive canvases) to switch.
  var sw0 = null;
  panel.addEventListener("pointerdown", function (e) {
    sw0 = (e.pointerType === "touch" && !e.target.closest("canvas, .carousel")) ? [e.clientX, e.clientY] : null;
  });
  panel.addEventListener("pointerup", function (e) {
    if (!sw0) return;
    var dx = e.clientX - sw0[0], dy = e.clientY - sw0[1]; sw0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 45) switchBy(dx < 0 ? 1 : -1);
  });
  function closePanel() {
    if (panel.hidden) return;
    swapToken++;
    panelBody.classList.remove("is-swap-out", "is-swap-in");
    if (panelCleanup) { panelCleanup(); panelCleanup = null; }
    panel.classList.remove("is-open");
    root.classList.remove("mind--panel");
    var k = panel.dataset.k;
    stars.forEach(function (b) { b.classList.remove("is-on"); b.setAttribute("aria-pressed", "false"); });
    setTimeout(function () { if (!panel.classList.contains("is-open")) { panel.hidden = true; panelBody.innerHTML = ""; } }, 320);
    if (gx) gx.select(-1);
    var b = root.querySelector('.mind-star[data-k="' + k + '"]');
    if (b && !b.classList.contains("is-hidden")) b.focus({ preventScroll: true });
    if (document.activeElement === document.body && !backBtn.hidden) backBtn.focus({ preventScroll: true });
  }
  stars.forEach(function (b) {
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", function () {
      if (panel.dataset.k === b.dataset.k && !panel.hidden) closePanel(); else openPanel(b.dataset.k);
    });
  });
  root.querySelector(".mind-close").addEventListener("click", closePanel);
  document.addEventListener("keydown", function (e) {
    var inside = root.contains(document.activeElement) || root.classList.contains("mind--immersive");
    if (!inside || e.defaultPrevented) return;
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !panel.hidden) {
      e.preventDefault(); switchBy(e.key === "ArrowRight" ? 1 : -1); return;
    }
    if (e.key !== "Escape") return;
    if (!panel.hidden) closePanel(); else if (root.classList.contains("mind--immersive") && exitMind) exitMind();
  });
  var exitMind = null;

  var PANELS = {
    draw: drawPanel,
    gym: function (el) {
      el.querySelectorAll("[data-count]").forEach(function (n) { countUp(n, +n.dataset.count, 900); });
      requestAnimationFrame(function () { el.querySelector(".prs").classList.add("is-in"); });
      return window.MindHolo ? window.MindHolo.gym(el.querySelector(".holo")) : null;
    },
    run: function (el) { return window.MindHolo ? window.MindHolo.run(el.querySelector(".holo")) : null; },
    research: flockPanel,
    read: function (el) {
      // The portal opens the full library (every Goodreads and Letterboxd title) as its own 3D space.
      var door = el.querySelector(".portal"), busy = false, stop = null;
      function enter() {
        if (busy) return; busy = true; door.classList.add("is-loading");
        if (pauseMind) pauseMind(true);
        import(BASE + "../library/library.js?v=" + LIB_V).then(function (mod) {
          return mod.openLibrary({ v: LIB_V, onClose: function () { if (pauseMind) pauseMind(false); door.focus({ preventScroll: true }); } });
        }).catch(function () { if (pauseMind) pauseMind(false); }).then(function () { busy = false; door.classList.remove("is-loading"); });
      }
      if (window.MindHolo && window.MindHolo.portal) stop = window.MindHolo.portal(door, { onEnter: enter });
      else door.addEventListener("click", enter);
      return stop;
    },
    music: function (el) {
      // Stage window on top, a ring of records underneath. The record in front sets the band's song.
      var stage = window.MindHolo && window.MindHolo.band ? window.MindHolo.band(el.querySelector(".stage-holo")) : null;
      var car = el.querySelector(".carousel"), discs = Array.prototype.slice.call(car.querySelectorAll(".disc")), N = discs.length;
      var pos = 0, target = 0, vel = 0, raf = 0, alive = true, sel = -1, frame = null, dragX = null, wheelLock = 0;
      var btn = el.querySelector(".song-load"), tEl = el.querySelector(".song-t"), aEl = el.querySelector(".song-a");
      function wrap(i) { return ((i % N) + N) % N; }
      function select(i) {
        i = wrap(i); if (i === sel) return; sel = i;
        discs.forEach(function (d, k) { d.setAttribute("aria-selected", k === i); d.tabIndex = k === i ? 0 : -1; });
        tEl.textContent = discs[i].querySelector("b").textContent; aEl.textContent = discs[i].querySelector("small").textContent;
        if (stage) stage.setSong(i);
        if (frame) frame.src = "https://open.spotify.com/embed/track/" + discs[i].dataset.sp + "?utm_source=generator&theme=0";
      }
      function layout() {
        var w = car.clientWidth, R = Math.min(w * 0.6, 560);
        for (var k = 0; k < N; k++) {
          var d = k - pos; d = d - Math.round(d / N) * N;            // shortest way round the ring
          var a = d / N * Math.PI * 2, x = Math.sin(a) * R, depth = Math.cos(a);
          var sc = 0.55 + 0.45 * Math.max(0, depth), op = Math.max(0, Math.min(1, (depth + 0.35) * 1.4));
          var el2 = discs[k];
          el2.style.transform = "translate(-50%, -50%) translateX(" + x.toFixed(1) + "px) scale(" + sc.toFixed(3) + ")";
          el2.style.opacity = op.toFixed(3); el2.style.zIndex = String(Math.round(depth * 100) + 100);
          el2.style.visibility = op < 0.02 ? "hidden" : "visible";
          el2.style.setProperty("--spin", ((pos * 40) % 360).toFixed(1) + "deg");
          el2.style.setProperty("--txt", Math.max(0, Math.min(1, (depth - 0.72) * 4)).toFixed(2));   // only the front records show their titles
        }
      }
      function tick() {
        if (!alive) return;
        if (dragX === null) { var f = target - pos; vel = vel * 0.78 + f * 0.09; pos += vel; if (Math.abs(f) < 0.002 && Math.abs(vel) < 0.002) { pos = target; } }
        layout(); select(Math.round(pos));
        raf = requestAnimationFrame(tick);
      }
      function go(i) { target = i; }
      car.addEventListener("wheel", function (e) {
        e.preventDefault();
        var now = performance.now(); if (now < wheelLock) return; wheelLock = now + 160;
        var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; go(Math.round(target) + (d > 0 ? 1 : -1));
      }, { passive: false });
      car.addEventListener("pointerdown", function (e) { dragX = { x: e.clientX, p: pos, moved: 0 }; car.setPointerCapture(e.pointerId); });
      car.addEventListener("pointermove", function (e) {
        if (!dragX) return; var dx = e.clientX - dragX.x; dragX.moved = Math.max(dragX.moved, Math.abs(dx));
        pos = dragX.p - dx / Math.max(80, car.clientWidth * 0.16);
      });
      function endDrag(e) {
        if (!dragX) return; var moved = dragX.moved; dragX = null; vel = 0;
        if (moved < 6) { var hit = document.elementFromPoint(e.clientX, e.clientY), d = hit && hit.closest(".disc"); if (d) { var k = +d.dataset.i, off = k - pos; off = off - Math.round(off / N) * N; go(Math.round(pos + off)); return; } }
        go(Math.round(pos));
      }
      car.addEventListener("pointerup", endDrag);
      car.addEventListener("pointercancel", function () { dragX = null; go(Math.round(pos)); });
      car.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); go(Math.round(target) + (e.key === "ArrowRight" ? 1 : -1)); }
      });
      btn.addEventListener("click", function () {
        frame = document.createElement("iframe");
        frame.src = "https://open.spotify.com/embed/track/" + discs[sel < 0 ? 0 : sel].dataset.sp + "?utm_source=generator&theme=0";
        frame.width = "100%"; frame.height = "152"; frame.loading = "lazy"; frame.title = "Song player on Spotify";
        frame.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
        frame.style.border = "0"; frame.style.borderRadius = "12px";
        btn.replaceWith(frame);
      });
      select(0); layout(); raf = requestAnimationFrame(tick);
      return function () { alive = false; cancelAnimationFrame(raf); if (stage) stage.stop(); };
    }
  };

  function countUp(node, to, ms) {
    if (reduced) { node.textContent = to; return; }
    var t0 = performance.now();
    (function step(t) {
      var p = Math.min(1, (t - t0) / ms);
      node.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- drawing panel: particles trace the piece, then the original fades in ---------- */
  var DRAWINGS = 6, drawIdx = 0, drawCache = {};
  function loadDrawing(i) {
    if (drawCache[i]) return drawCache[i];
    var n = ("0" + (i + 1)).slice(-2);
    var pts = fetch(BASE + "d" + n + ".bin").then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      var h = new Uint16Array(buf, 0, 3);
      return { n: h[0], w: h[1], h: h[2], q: new Uint8Array(buf, 6) };
    });
    var img = new Promise(function (res) {
      var im = new Image(); im.decoding = "async"; im.onload = function () { res(im); }; im.onerror = function () { res(null); };
      im.src = BASE + "d" + n + ".jpg";
    });
    drawCache[i] = Promise.all([pts, img]);
    return drawCache[i];
  }
  function drawPanel(el) {
    var cv = el.querySelector(".sketch-canvas"), ctx = cv.getContext("2d");
    var count = el.querySelector(".sk-count"), raf = 0, alive = true, token = 0;
    cv.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    function show(i) {
      drawIdx = (i + DRAWINGS) % DRAWINGS;
      count.textContent = ("0" + (drawIdx + 1)).slice(-2) + " / 0" + DRAWINGS;
      var my = ++token;
      cancelAnimationFrame(raf);
      loadDrawing(drawIdx).then(function (r) { if (alive && my === token) play(r[0], r[1]); });
      loadDrawing((drawIdx + 1) % DRAWINGS);
    }
    function play(d, img) {
      var box = cv.parentNode.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var aspect = d.h / d.w, bw = Math.max(160, box.width - 16), bh = box.height > 120 ? box.height - 16 : window.innerHeight * 0.5;
      var h = Math.min(bh, bw * aspect), w = h / aspect;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var acc = document.createElement("canvas"); acc.width = cv.width; acc.height = cv.height;
      var actx = acc.getContext("2d"); actx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var sx = w / 255, sy = h / 255, q = d.q, N = d.n;
      var traceMs = reduced ? 0 : 2600, fadeMs = reduced ? 0 : 900, t0 = performance.now(), drawn = 0;
      function frame(t) {
        var e = t - t0;
        var target = traceMs ? Math.min(N, Math.floor(N * Math.pow(Math.min(1, e / traceMs), 0.85))) : N;
        actx.fillStyle = "rgba(170,225,255,0.85)";
        for (; drawn < target; drawn++) {
          var o = drawn * 3, s = 0.6 + (255 - q[o + 2]) / 255 * 1.1;
          actx.fillRect(q[o] * sx - s / 2, q[o + 1] * sy - s / 2, s, s);
        }
        ctx.clearRect(0, 0, w, h);
        var f = traceMs ? Math.max(0, Math.min(1, (e - traceMs) / fadeMs)) : 1;
        ctx.globalAlpha = 1 - f * 0.85; ctx.drawImage(acc, 0, 0, w, h);
        if (drawn < N && drawn > 0) {
          var p = (drawn - 1) * 3;
          ctx.globalAlpha = 1; ctx.fillStyle = "#fff";
          ctx.beginPath(); ctx.arc(q[p] * sx, q[p + 1] * sy, 2.4, 0, 7); ctx.fill();
        }
        if (img && f > 0) { ctx.globalAlpha = f; ctx.drawImage(img, 0, 0, w, h); }
        ctx.globalAlpha = 1;
        if (f < 1 && alive) raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);
    }
    el.querySelector(".sk-prev").addEventListener("click", function () { show(drawIdx - 1); });
    el.querySelector(".sk-next").addEventListener("click", function () { show(drawIdx + 1); });
    el.querySelector(".sk-replay").addEventListener("click", function () { show(drawIdx); });
    show(drawIdx);
    var ro = window.ResizeObserver ? new ResizeObserver(function () {
      if (first) { first = false; return; }
      clearTimeout(ro.t); ro.t = setTimeout(function () { if (alive) show(drawIdx); }, 250);
    }) : null, first = true;
    if (ro) ro.observe(cv.parentNode);
    return function () { alive = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); };
  }

  /* ---------- research panel: a small boids model ---------- */
  function flockPanel(el) {
    var cv = el.querySelector(".flock-canvas"), ctx = cv.getContext("2d");
    var w = cv.parentNode.clientWidth, ph = cv.parentNode.clientHeight, h = ph > 120 ? ph : Math.round(w * 0.55), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + "px"; cv.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var B = [], n = Math.round(Math.max(50, Math.min(140, w * h / 4500))), mx = -999, my = -999, raf = 0;
    for (var i = 0; i < n; i++) B.push({ x: Math.random() * w, y: Math.random() * h, vx: Math.random() * 2 - 1, vy: Math.random() * 2 - 1 });
    function move(e) { var r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; }
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerleave", function () { mx = my = -999; });
    function step() {
      ctx.fillStyle = "rgba(4,10,16,0.35)"; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < n; i++) {
        var b = B[i], ax = 0, ay = 0, cx = 0, cy = 0, sx = 0, sy = 0, c = 0;
        for (var j = 0; j < n; j++) {
          if (i === j) continue;
          var o = B[j], dx = o.x - b.x, dy = o.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < 2500) { c++; cx += o.x; cy += o.y; ax += o.vx; ay += o.vy; if (d2 < 300) { sx -= dx; sy -= dy; } }
        }
        if (c) { b.vx += (ax / c - b.vx) * 0.05 + (cx / c - b.x) * 0.0008; b.vy += (ay / c - b.vy) * 0.05 + (cy / c - b.y) * 0.0008; }
        b.vx += sx * 0.012; b.vy += sy * 0.012;
        var pdx = b.x - mx, pdy = b.y - my, pd = pdx * pdx + pdy * pdy;
        if (pd < 4900) { b.vx += pdx / Math.sqrt(pd + 1) * 0.6; b.vy += pdy / Math.sqrt(pd + 1) * 0.6; }
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1, lim = Math.max(1.1, Math.min(2.6, sp));
        b.vx = b.vx / sp * lim; b.vy = b.vy / sp * lim;
        b.x = (b.x + b.vx + w) % w; b.y = (b.y + b.vy + h) % h;
        ctx.fillStyle = "rgba(143,220,255,0.9)";
        ctx.beginPath(); ctx.arc(b.x, b.y, 1.8, 0, 7); ctx.fill();
      }
      if (!reduced) raf = requestAnimationFrame(step);
    }
    ctx.fillStyle = "#040a10"; ctx.fillRect(0, 0, w, h);
    step();
    return function () { cancelAnimationFrame(raf); };
  }

  /* ---------- WebGL galaxy ---------- */
  var gl = null;
  try { gl = canvas.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: false }); } catch (e) { gl = null; }
  if (!gl || reduced) {
    root.classList.add("mind--static");
    return;
  }
  var gx = null;

  var VS = [
    "attribute vec3 aFace; attribute vec3 aGal; attribute vec3 aCol; attribute vec4 aR; attribute vec2 aW;",
    "uniform mat3 uFaceRot; uniform mat3 uGalRot; uniform vec3 uCam; uniform vec2 uFaceOff;",
    "uniform float uP, uTime, uF, uAspect, uPx, uScan, uGlitch, uGy, uHot, uSel;",
    "varying vec3 vCol; varying float vA;",
    "void main(){",
    "  float e = clamp((uP - aR.x) / 0.65, 0.0, 1.0); e = e*e*(3.0-2.0*e);",
    "  vec3 f = aFace;",
    "  if (abs(f.y - uGy) < 0.05) f.x += 0.06 * uGlitch;",
    "  vec3 fp = uFaceRot * f * 0.82 + vec3(uFaceOff, 0.0);",
    "  vec3 gp = uGalRot * aGal;",
    "  float b = sin(3.14159 * e);",
    "  vec3 m = mix(fp, gp, e);",
    // Particles sweep around the vertical axis as they travel, so the galaxy spins out of the face.
    "  float th = b * (1.1 + aR.y * 0.6); float cs = cos(th), sn = sin(th);",
    "  m = vec3(m.x*cs + m.z*sn, m.y, -m.x*sn + m.z*cs);",
    "  m.xz *= 1.0 + 0.35*b; m.y += 0.12*b*sin(aR.x*40.0);",
    "  vec3 swirl = vec3(sin(aR.x*90.0 + uTime*0.7), cos(aR.x*70.0), sin(aR.x*50.0 + 1.0)) * b * 0.16;",
    "  vec3 w = m + swirl;",
    "  vec3 v = w - uCam; float zc = -v.z;",
    "  gl_Position = zc > 0.05 ? vec4(v.x*uF/uAspect, v.y*uF, 0.0, zc) : vec4(2.0, 2.0, 2.0, 1.0);",
    "  float scan = exp(-pow((aFace.y - uScan) * 9.0, 2.0));",
    "  float faceA = (0.42 + aW.x*0.9) * (1.0 + 1.6*scan) * (1.0 - 0.25*uGlitch);",
    "  float tw = 0.7 + 0.3*sin(uTime*1.7 + aR.x*61.0);",
    "  float galA = (0.35 + aW.y*1.1) * tw;",
    "  float hot = (abs(aR.z - uHot) < 0.5) ? 1.0 : 0.0;",
    "  float sel = (uSel > -0.5 && abs(aR.z - uSel) > 0.5) ? 0.3 : 1.0;",
    "  galA *= (1.0 + 0.9*hot) * sel;",
    "  vec3 fc = mix(vec3(0.45,0.80,1.0), vec3(0.85,0.97,1.0), aW.x);",
    "  vCol = mix(fc, aCol, e);",
    "  vA = mix(faceA, galA, e);",
    "  float size = aR.y * mix(1.0 + aW.x*0.6, 1.0 + aW.y*1.4 + hot*0.6, e);",
    "  gl_PointSize = max(1.0, size * uPx / zc);",
    "}"].join("\n");
  var FS = [
    "precision mediump float; varying vec3 vCol; varying float vA;",
    "void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c,c); if (d > 0.25) discard;",
    "  float a = exp(-d * 16.0) - 0.018; gl_FragColor = vec4(vCol, a * vA); }"].join("\n");

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
  } catch (err) { root.classList.add("mind--static"); return; }
  gl.useProgram(prog);
  var U = {};
  ["uFaceRot", "uGalRot", "uCam", "uFaceOff", "uP", "uTime", "uF", "uAspect", "uPx", "uScan", "uGlitch", "uGy", "uHot", "uSel"]
    .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()); }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; }
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; }
  function mul(a, b) { // column-major 3x3
    var o = [];
    for (var c = 0; c < 3; c++) for (var r = 0; r < 3; r++)
      o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
    return o;
  }
  function apply(m, v) { return [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]]; }

  // Cluster centres on a tilted, uneven ring.
  var CENTERS = [];
  for (var c = 0; c < 7; c++) {
    var a = c / 7 * 6.2832 + 0.3, rr = 1.55 + (c % 2 ? 0.25 : -0.1);
    CENTERS.push([Math.cos(a) * rr, Math.sin(a * 2) * 0.35 + (c - 3) * 0.06, Math.sin(a) * rr]);
  }

  function build(buf) {
    var total = new Uint32Array(buf, 0, 1)[0];
    var mobile = Math.min(window.innerWidth, window.innerHeight) < 700;
    var N = Math.min(total, mobile ? 5200 : 10000);
    var P = new Int16Array(buf, 4, total * 3), Wt = new Uint8Array(buf, 4 + total * 6, total);
    var face = new Float32Array(N * 3), gal = new Float32Array(N * 3), col = new Float32Array(N * 3),
        R = new Float32Array(N * 4), W = new Float32Array(N * 2), r = rnd(42);
    var tilts = CENTERS.map(function (_, i) { return mul(rotX((r() - 0.5) * 1.6), rotY(r() * 6.28)); });
    for (var i = 0; i < N; i++) {
      face[i * 3] = P[i * 3] / 1000; face[i * 3 + 1] = P[i * 3 + 1] / 1000; face[i * 3 + 2] = P[i * 3 + 2] / 1000;
      var u = r(), cl, g, wgal;
      if (u < 0.11) { // dust
        cl = -1;
        var th = r() * 6.2832, rad = 0.6 + Math.pow(r(), 0.6) * 3.4;
        g = [Math.cos(th) * rad, gauss(r) * 0.35, Math.sin(th) * rad];
        col.set([0.55, 0.7, 0.9], i * 3); wgal = r() * 0.25;
      } else if (u < 0.16) { // filaments between neighbouring clusters
        cl = -1;
        var k = Math.floor(r() * 7), A = CENTERS[k], Bc = CENTERS[(k + 1) % 7], t = r(), lift = Math.sin(t * 3.14159) * 0.35;
        g = [A[0] + (Bc[0] - A[0]) * t + gauss(r) * 0.04, A[1] + (Bc[1] - A[1]) * t + lift + gauss(r) * 0.04, A[2] + (Bc[2] - A[2]) * t + gauss(r) * 0.04];
        col.set([0.5, 0.75, 1.0], i * 3); wgal = 0.15 + r() * 0.2;
      } else { // a small spiral nebula per interest
        cl = Math.floor(r() * 7);
        var rad2 = (Math.abs(gauss(r)) * 0.3 + (r() < 0.25 ? 0 : 0.04)) * (mobile ? 1.45 : 1);
        var arm = (r() < 0.5 ? 0 : 3.14159), ang = rad2 * 7 + arm + gauss(r) * 0.35;
        var lp = apply(tilts[cl], [Math.cos(ang) * rad2, gauss(r) * 0.03, Math.sin(ang) * rad2]);
        var C = CENTERS[cl];
        g = [C[0] + lp[0], C[1] + lp[1], C[2] + lp[2]];
        var cc = COLORS[cl], mixw = Math.min(1, rad2 / (mobile ? 1.45 : 1) * 2.6);
        col.set([cc[0] + (1 - cc[0]) * (1 - mixw) * 0.6, cc[1] + (1 - cc[1]) * (1 - mixw) * 0.6, cc[2] + (1 - cc[2]) * (1 - mixw) * 0.6], i * 3);
        wgal = Math.max(0.12, 1 - rad2 / (mobile ? 1.45 : 1) * 2.4);
      }
      gal.set(g, i * 3);
      R.set([r() * 0.35, 0.7 + r() * 0.9, cl, 0], i * 4);
      W.set([Wt[i] / 255, wgal], i * 2);
    }
    function attr(name, data, size) {
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      var l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0);
    }
    attr("aFace", face, 3); attr("aGal", gal, 3); attr("aCol", col, 3); attr("aR", R, 4); attr("aW", W, 2);
    return N;
  }

  var N = 0, W = 1, H = 1, dpr = 1, running = false, visible = false, started = false;
  var S = {
    p: 0, pT: 0, mode: "face",
    fyaw: 0, fpitch: 0, fyawT: 0, fpitchT: 0,
    yaw: 0.4, pitch: 0.32, vyaw: 0, vpitch: 0, yawT: null,
    cam: [0, 0, 3.7], camT: [0, 0, 3.7],
    hot: -1, sel: -1, glitch: 0, gy: 0, nextGlitch: 2
  };
  var t0 = performance.now(), last = t0, dragging = false, moved = 0, lx = 0, ly = 0, idle = 0;

  function resize() {
    var r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    gl.viewport(0, 0, canvas.width, canvas.height);
    layoutTargets();
  }
  function wide() { return W / H > 1.15 && W > 760; }
  // Three columns (galaxy | text | showcase) when the window is wide; otherwise a galaxy strip on top.
  var COLS = window.matchMedia("(min-width: 1000px) and (min-aspect-ratio: 6/5)");
  function threeCol() { return COLS.matches; }
  // Phones held sideways: galaxy on the left 38%, panel on the right.
  var SIDE = window.matchMedia("(orientation: landscape) and (max-height: 520px)");
  function sideFrac() { return threeCol() ? 0.3 : SIDE.matches ? 0.38 : 0; }
  function faceOffset() { return wide() ? [0.95, -0.05] : [0, -0.42]; }
  function layoutTargets() {
    if (S.mode === "face") { S.camT = [0, 0, wide() ? 3.7 : 4.3]; return; }
    // Pull back far enough that the whole ring fits the width (phones are narrow).
    var far = Math.max(wide() ? 5.2 : 7.0, 2.05 / (Math.tan(0.31) * (W / H)));
    if (S.sel < 0) { S.camT = [0, 0.15, far]; return; }
    // Put the chosen cluster in the middle of the free area: the left column, or the strip above the panel.
    var yaw = S.yawT === null ? S.yaw : S.yawT;
    var Cw = apply(mul(rotX(0.25), rotY(yaw)), CENTERS[S.sel]);
    var F = 1 / Math.tan(0.31), aspect = W / H;
    var sf = sideFrac(), nx = sf ? sf - 1 : 0, ny = sf ? 0 : 0.68, dist = threeCol() ? 1.75 : sf ? 1.9 : 2.3;
    S.camT = [Cw[0] - nx * dist * aspect / F, Cw[1] - ny * dist / F, Cw[2] + dist];
  }

  function project(v) {
    var F = 1 / Math.tan(0.31), aspect = W / H;
    var x = v[0] - S.cam[0], y = v[1] - S.cam[1], z = v[2] - S.cam[2], zc = -z;
    if (zc < 0.05) return null;
    return [(x * F / aspect / zc * 0.5 + 0.5) * W, (0.5 - y * F / zc * 0.5) * H, zc];
  }
  function galRot() { return mul(rotX(S.pitch), rotY(S.yaw)); }

  /* ---------- immersive mode: the stage grows from its place on the page to fill the window ---------- */
  var fsBtn = root.querySelector(".mind-fs"), immersive = false, animMs = reduced ? 0 : 650;
  function insetOf(r) {
    return "inset(" + Math.max(0, r.top) + "px " + Math.max(0, window.innerWidth - r.right) + "px " +
      Math.max(0, window.innerHeight - r.bottom) + "px " + Math.max(0, r.left) + "px round 0px)";
  }
  function lockScroll(on) {
    var de = document.documentElement;
    if (on) {
      var sb = window.innerWidth - de.clientWidth;
      de.style.overflow = "hidden"; if (sb > 0) de.style.paddingRight = sb + "px";
    } else { de.style.overflow = ""; de.style.paddingRight = ""; }
  }
  function goImmersive() {
    if (immersive) return;
    immersive = true;
    var r = stage.getBoundingClientRect();
    root.style.height = root.offsetHeight + "px";           // keep the page from jumping underneath
    lockScroll(true);
    stage.style.transition = "none";
    stage.style.clipPath = insetOf(r);
    root.classList.add("mind--immersive");
    resize();
    void stage.offsetWidth;
    stage.style.transition = "clip-path " + animMs + "ms cubic-bezier(.7,0,.2,1)";
    stage.style.clipPath = "inset(0px 0px 0px 0px round 0px)";
    try { if (!history.state || !history.state.mind) history.pushState({ mind: 1 }, ""); } catch (e) {}
    if (fsBtn) fsBtn.hidden = !(document.fullscreenEnabled && window.matchMedia("(pointer: fine)").matches);
  }
  function leaveImmersive() {
    if (!immersive) return;
    immersive = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    if (fsBtn) fsBtn.hidden = true;
    var target = root.getBoundingClientRect();
    stage.style.transition = "clip-path " + animMs + "ms cubic-bezier(.7,0,.2,1)";
    stage.style.clipPath = insetOf(target);
    setTimeout(function () {
      if (immersive) return;
      stage.style.transition = ""; stage.style.clipPath = "";
      root.classList.remove("mind--immersive");
      root.style.height = "";
      lockScroll(false);
      resize();
    }, animMs);
  }
  if (fsBtn) fsBtn.addEventListener("click", function () {
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    else stage.requestFullscreen().catch(function () {});
  });
  document.addEventListener("fullscreenchange", function () {
    if (fsBtn) fsBtn.classList.toggle("is-on", !!document.fullscreenElement);
    setTimeout(resize, 50);
  });
  // The phone's back gesture leaves the galaxy instead of the page.
  window.addEventListener("popstate", function () { if (immersive) leave(true); });
  exitMind = function () { requestLeave(); };
  function requestLeave() {
    var ours = false;
    try { ours = !!(history.state && history.state.mind); } catch (e) {}
    if (ours) history.back(); else leave(true);
  }

  function enter() {
    if (S.mode === "galaxy") return;
    goImmersive();
    S.mode = "galaxy"; S.pT = 1; S.yawT = null;
    // On tall screens look at the ring from higher up, so it spreads vertically instead of a thin band.
    S.pitch = W / H < 0.9 ? 0.95 : 0.32;
    root.classList.add("mind--galaxy");
    backBtn.hidden = false; hint.hidden = false;
    layoutTargets();
    setTimeout(function () { backBtn.focus({ preventScroll: true }); }, 50);
  }
  function leave() {
    closePanel();
    leaveImmersive();
    S.mode = "face"; S.pT = 0;
    root.classList.remove("mind--galaxy");
    backBtn.hidden = true; hint.hidden = true;
    layoutTargets();
    enterBtn.focus({ preventScroll: true });
  }
  gx = {
    select: function (i) {
      if (S.mode !== "galaxy") enter();
      S.sel = i;
      if (i >= 0) {
        var C = CENTERS[i];
        // Turn the ring so the chosen cluster faces the camera.
        var target = Math.atan2(-C[0], C[2]);
        var cur = S.yaw, d = ((target - cur + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        S.yawT = cur + d; S.vyaw = 0;
      } else S.yawT = null;
      layoutTargets();
    }
  };
  enterBtn.addEventListener("click", enter);
  backBtn.addEventListener("click", requestLeave);

  canvas.addEventListener("pointerdown", function (e) {
    dragging = true; moved = 0; lx = e.clientX; ly = e.clientY;
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", function (e) {
    var r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    S.fyawT = ((x / W) - (wide() ? 0.72 : 0.5)) * 0.9; S.fpitchT = ((y / H) - 0.5) * 0.5;
    if (dragging && S.mode === "galaxy") {
      var dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy);
      S.vyaw = dx * 0.005; S.vpitch = dy * 0.004; S.yaw += S.vyaw; S.pitch += S.vpitch;
      S.pitch = Math.max(-0.6, Math.min(1.1, S.pitch)); S.yawT = null; idle = 0;
    }
    lx = e.clientX; ly = e.clientY;
    if (S.mode === "galaxy" && !dragging) S.hot = pick(x, y);
    canvas.style.cursor = S.mode === "face" ? "pointer" : (S.hot >= 0 ? "pointer" : "grab");
  });
  canvas.addEventListener("pointerup", function (e) {
    dragging = false;
    if (moved > 6) return;
    if (S.mode === "face") { enter(); return; }
    var r = stage.getBoundingClientRect(), k = pick(e.clientX - r.left, e.clientY - r.top);
    var cur = KEYS.indexOf(panel.dataset.k);
    if (k >= 0) openPanel(KEYS[k], k > cur ? 1 : -1); else if (!panel.hidden) closePanel();
  });
  canvas.addEventListener("pointerleave", function () { S.hot = -1; S.fyawT = 0; S.fpitchT = 0; });
  function underPanel(x, y) {
    if (panel.hidden) return false;
    var sf = sideFrac();
    return sf ? x > W * sf - 8 : y > H * 0.32 - 8;
  }
  function pick(x, y) {
    var m = galRot(), best = -1, bd = 70 * 70;
    if (underPanel(x, y)) return -1;
    for (var i = 0; i < 7; i++) {
      var p = project(apply(m, CENTERS[i])); if (!p || underPanel(p[0], p[1])) continue;
      var d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  stars.forEach(function (b, i) {
    b.addEventListener("mouseenter", function () { S.hot = i; });
    b.addEventListener("mouseleave", function () { S.hot = -1; });
    b.addEventListener("focus", function () { if (S.mode === "galaxy") S.hot = i; });
    b.addEventListener("blur", function () { S.hot = -1; });
  });

  function lerp(a, b, k) { return a + (b - a) * k; }

  /* Seven leader particles leave from points of the face (eyes, brows, mouth, nose) ahead of the rest,
     fly the same ring-like path as the shader, and become the stars; their labels unfold on arrival. */
  var LEAD_FROM = [[-0.35, 0.27, 0.29], [0.44, 0.49, 0.33], [-0.25, -0.49, 0.41], [0.35, 0.27, 0.29],
                   [-0.44, 0.49, 0.33], [0.25, -0.49, 0.41], [0, -0.18, 0.66]];
  var LEAD_DELAY = [0.02, 0.06, 0.1, 0.04, 0.08, 0.12, 0.0], LEAD_SPIN = [1.5, 1.3, 1.6, 1.4, 1.2, 1.55, 1.35];
  var lastPos = [], lastState = [];
  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function placeLeaders(off) {
    var fr = mul(rotX(S.fpitch), rotY(S.fyaw)), gr = galRot(), uP = S.p * 1.35, items = [];
    var limit = !panel.hidden && sideFrac() ? W * sideFrac() : W;
    for (var i = 0; i < 7; i++) {
      var b = stars[i], e = smooth((uP - LEAD_DELAY[i]) / 0.65);
      var f = apply(fr, LEAD_FROM[i]); f = [f[0] * 0.82 + off[0], f[1] * 0.82 + off[1], f[2] * 0.82];
      var g = apply(gr, CENTERS[i]);
      var m = [lerp(f[0], g[0], e), lerp(f[1], g[1], e), lerp(f[2], g[2], e)];
      var bb = Math.sin(Math.PI * e), th = bb * LEAD_SPIN[i], cs = Math.cos(th), sn = Math.sin(th);
      var x = (m[0] * cs + m[2] * sn) * (1 + 0.35 * bb), z = (-m[0] * sn + m[2] * cs) * (1 + 0.35 * bb);
      var p = project([x, m[1], z]);
      var visible = p && S.p > 0.002, born = visible && e > 0.995 && S.mode === "galaxy";
      var hidden = !visible || (born && underPanel(p[0], p[1]));
      if (born && !b._tw) { var t = b.querySelector(".ms-text"); b._tw = t.offsetWidth; b._th = t.offsetHeight; }
      items.push({ i: i, b: b, p: p, born: born, hidden: hidden, left: !!(p && p[0] + 16 + (b._tw || 120) > limit - 6), dy: 0 });
    }
    // Keep labels from sitting on top of each other: flip sides first, then nudge vertically.
    var live = items.filter(function (it) { return it.born && !it.hidden; }).sort(function (a, c) { return a.p[1] - c.p[1]; });
    function box(it) {
      var w = it.b._tw || 120, h = it.b._th || 34, x0 = it.left ? it.p[0] - 16 - w : it.p[0] + 16;
      return [x0, it.p[1] - h / 2 + it.dy, x0 + w, it.p[1] + h / 2 + it.dy];
    }
    function hit(a, c) { var A = box(a), C = box(c); return A[0] < C[2] && C[0] < A[2] && A[1] < C[3] && C[1] < A[3]; }
    for (var k = 1; k < live.length; k++) {
      for (var q = 0; q < k; q++) {
        if (!hit(live[q], live[k])) continue;
        live[k].left = !live[k].left;
        if (hit(live[q], live[k]) || box(live[k])[0] < 4 || box(live[k])[2] > limit - 4) {
          live[k].left = !live[k].left;
          var A = box(live[q]), C = box(live[k]);
          live[k].dy += A[3] - C[1] + 4;
        }
      }
    }
    for (var n = 0; n < items.length; n++) {
      var it = items[n], b2 = it.b, i2 = it.i, p2 = it.p;
      var state = (it.hidden ? "h" : "v") + (it.born ? "b" : "") + (S.sel >= 0 && S.sel !== i2 ? "d" : "") + (it.left ? "l" : "") + Math.round(it.dy);
      if (state !== lastState[i2]) {
        lastState[i2] = state;
        b2.classList.toggle("is-hidden", it.hidden);
        b2.classList.toggle("is-born", it.born);
        b2.classList.toggle("is-dim", S.sel >= 0 && S.sel !== i2);
        b2.classList.toggle("is-left", it.left);
        b2.style.setProperty("--dy", Math.round(it.dy) + "px");
      }
      if (p2 && !it.hidden) {
        var tr = "translate(" + p2[0].toFixed(1) + "px," + p2[1].toFixed(1) + "px)";
        if (tr !== lastPos[i2]) { lastPos[i2] = tr; b2.style.transform = tr; }
        var a = Math.min(1, S.p * 5).toFixed(2);
        if (b2._a !== a) { b2._a = a; b2.style.setProperty("--a", a); }
      }
    }
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000; last = now; idle += dt;
    var k = 1 - Math.pow(0.0015, dt);
    // Morph speed is constant so the dissolve always takes about 2.2 s.
    S.p += Math.sign(S.pT - S.p) * Math.min(Math.abs(S.pT - S.p), dt / 2.2);
    S.fyaw = lerp(S.fyaw, S.fyawT + Math.sin(t * 0.4) * 0.12, k * 0.5);
    S.fpitch = lerp(S.fpitch, S.fpitchT + Math.sin(t * 0.3) * 0.04, k * 0.5);
    if (S.mode === "galaxy") {
      if (S.yawT !== null) S.yaw = lerp(S.yaw, S.yawT, k * 0.6);
      else if (!dragging) {
        S.yaw += S.vyaw; S.pitch += S.vpitch; S.vyaw *= 0.93; S.vpitch *= 0.9;
        if (S.sel < 0 && idle > 1.5) S.yaw += dt * 0.06;
      }
      S.pitch = lerp(S.pitch, Math.max(-0.6, Math.min(1.1, S.pitch)), 0.2);
      if (S.sel >= 0 && !dragging) S.pitch = lerp(S.pitch, 0.25, k * 0.4);
    }
    for (var j = 0; j < 3; j++) S.cam[j] = lerp(S.cam[j], S.camT[j], k * 0.55);
    // Occasional hologram glitch.
    if (t > S.nextGlitch) { S.glitch = 1; S.gy = Math.random() * 2 - 1.2; S.nextGlitch = t + 2.5 + Math.random() * 4; }
    S.glitch = Math.max(0, S.glitch - dt * 9);

    var F = 1 / Math.tan(0.31), off = faceOffset();
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.uniformMatrix3fv(U.uFaceRot, false, mul(rotX(S.fpitch), rotY(S.fyaw)));
    gl.uniformMatrix3fv(U.uGalRot, false, galRot());
    gl.uniform3fv(U.uCam, S.cam);
    gl.uniform2fv(U.uFaceOff, off);
    gl.uniform1f(U.uP, S.p * 1.35);
    gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uF, F);
    gl.uniform1f(U.uAspect, W / H);
    gl.uniform1f(U.uPx, (H * dpr) / 120);
    gl.uniform1f(U.uScan, 1.25 - ((t * 0.45) % 1) * 2.8);
    gl.uniform1f(U.uGlitch, S.glitch);
    gl.uniform1f(U.uGy, S.gy);
    gl.uniform1f(U.uHot, S.hot);
    gl.uniform1f(U.uSel, S.sel);
    gl.drawArrays(gl.POINTS, 0, N);

    placeLeaders(off);
    requestAnimationFrame(frame);
  }
  var mindPaused = false;
  pauseMind = function (on) { mindPaused = on; setRunning(!on && visible && !document.hidden); };
  function setRunning(on) {
    if (mindPaused) on = false;
    if (on === running || !started) return;
    running = on;
    if (on) { last = performance.now(); requestAnimationFrame(frame); }
  }

  function start() {
    if (started) return;
    started = true;
    root.classList.add("mind--loading");
    fetch(BASE + "head.bin").then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (buf) {
        N = build(buf);
        root.classList.remove("mind--loading");
        root.classList.add("mind--live");
        resize();
        S.cam = S.camT.slice();
        setRunning(visible && !document.hidden);
      })
      .catch(function () { root.classList.remove("mind--loading"); root.classList.add("mind--static"); });
  }
  var io = new IntersectionObserver(function (es) {
    visible = es[0].isIntersecting;
    if (visible) start();
    setRunning(visible && !document.hidden);
  }, { rootMargin: "300px 0px" });
  io.observe(stage);
  document.addEventListener("visibilitychange", function () { setRunning(visible && !document.hidden); });
  window.addEventListener("resize", function () { if (started) { resize(); stars.forEach(function (b) { b._tw = 0; }); } });
  canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); running = false; root.classList.add("mind--static"); });
})();
