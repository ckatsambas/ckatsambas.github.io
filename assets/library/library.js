/* The Library: a cylinder of every book and film from Goodreads and Letterboxd.
   Scroll to descend, drag to turn, click a cover. A small particle owl rides the lift with you.
   Loaded on demand from the Reading & film panel; uses Three.js. */
import * as THREE from "./three.module.min.js";

const BASE = new URL(".", import.meta.url).href;
const TILE_W = 1, TILE_H = 1.5, GAP = 0.18, ROW_H = 1.95, R = 7.2;
const TMDB = "https://image.tmdb.org/t/p/", OL = "https://covers.openlibrary.org/b/id/";
const STATUS = { b: { r: "Read", c: "Reading now", w: "Want to read" }, f: { r: "Watched", w: "On my watchlist" } };

function stars(r) { if (!r) return ""; return "★".repeat(Math.floor(r)) + (r % 1 ? "½" : ""); }
function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
function lerp(a, b, k) { return a + (b - a) * k; }
function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function imgSmall(it) { return it.t === "f" ? (it.p ? TMDB + "w154/" + it.p : null) : (it.c ? OL + it.c + "-M.jpg" : null); }
function imgLarge(it) { return it.t === "f" ? (it.p ? TMDB + "w342/" + it.p : null) : (it.c ? OL + it.c + "-L.jpg" : null); }

export async function openLibrary(opts) {
  opts = opts || {};
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = Math.min(screen.width, screen.height) < 700;

  if (!document.querySelector('link[data-lib-css]')) {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = BASE + "library.css?v=" + (opts.v || "1"); l.dataset.libCss = "1";
    document.head.appendChild(l);
  }
  const data = await fetch(BASE + "library.json?v=" + (opts.v || "1")).then(function (r) { return r.json(); });

  // Mixed floors: a fixed shuffle so the wall looks the same on every visit.
  const items = data.items.slice(); const sh = rnd(7);
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(sh() * (i + 1)); const t = items[i]; items[i] = items[j]; items[j] = t; }
  const N = items.length;
  const perRowMax = Math.floor((2 * Math.PI * R) / (TILE_W + GAP));
  const rows = Math.ceil(N / perRowMax), perRow = Math.ceil(N / rows);
  const bottomY = -(rows - 1) * ROW_H;

  /* ---------- DOM ---------- */
  const root = document.createElement("div");
  root.className = "lib"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "The Library");
  const nb = items.filter(function (i) { return i.t === "b"; }).length, nf = N - nb;
  const chips = [["all", "All"], ["b", "Books"], ["f", "Films"], ["done", "Read & watched"], ["want", "Want to"], ["five", "5★"], ["fav", "Favourites"], ["rev", "Reviewed"]];
  root.innerHTML =
    '<canvas class="lib-canvas"></canvas>' +
    '<div class="lib-top"><button class="lib-back" type="button"><span aria-hidden="true">&larr;</span> Back</button>' +
    '<div class="lib-title"><b>The Library</b><span>' + nb + " books &middot; " + nf + " films</span></div></div>" +
    '<div class="lib-filters" role="toolbar" aria-label="Filter">' + chips.map(function (c, i) {
      return '<button type="button" data-f="' + c[0] + '" aria-pressed="' + (i === 0) + '">' + c[1] + "</button>";
    }).join("") + "</div>" +
    '<div class="lib-now" aria-live="polite"><small></small><h2></h2><p></p></div>' +
    '<div class="lib-depth" aria-hidden="true"><i></i></div>' +
    '<div class="lib-scroll" aria-hidden="true"><i class="lib-mouse"><b></b></i><span class="lib-scroll-t"></span></div>' +
    '<p class="lib-hint">Scroll to descend &middot; drag to turn &middot; click a cover</p>' +
    '<aside class="lib-card" hidden><button class="lib-card-x" type="button" aria-label="Close">&times;</button><div class="lib-card-body"></div></aside>' +
    '<p class="lib-credit">Posters <a href="https://www.themoviedb.org/" target="_blank" rel="noopener">TMDB</a>, not endorsed by TMDB &middot; Covers <a href="https://openlibrary.org/" target="_blank" rel="noopener">Open Library</a></p>';
  document.body.appendChild(root);
  const canvas = root.querySelector("canvas"), now = root.querySelector(".lib-now"), depthBar = root.querySelector(".lib-depth i");
  const card = root.querySelector(".lib-card"), cardBody = root.querySelector(".lib-card-body"), hint = root.querySelector(".lib-hint");
  // A clear "scroll" cue while you are still at the top of the well; it comes back if you return there.
  const scrollCue = root.querySelector(".lib-scroll");
  scrollCue.querySelector(".lib-scroll-t").textContent = window.matchMedia("(pointer: coarse)").matches ? "Swipe up to descend" : "Scroll to descend";
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
  requestAnimationFrame(function () { root.classList.add("is-in"); });

  /* ---------- renderer & scene ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const BG = new THREE.Color("#04070c");
  scene.background = BG;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200);

  /* ---------- atlases: every cover lives in a few big textures, so the wall is one draw call ---------- */
  const AS = mobile ? 1024 : 2048, CW = mobile ? 64 : 112, CH = mobile ? 96 : 168;
  const cols = Math.floor(AS / CW), rowsA = Math.floor(AS / CH), perAtlas = cols * rowsA;
  const atlasCount = Math.ceil(N / perAtlas);
  const atlases = [];
  for (let a = 0; a < 4; a++) {
    const c = document.createElement("canvas"); c.width = c.height = a < atlasCount ? AS : 4;
    const ctx = c.getContext("2d"); const tex = new THREE.CanvasTexture(c);
    tex.flipY = false; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
    atlases.push({ c: c, ctx: ctx, tex: tex, dirty: false });
  }
  function cellOf(i) { const a = Math.floor(i / perAtlas), k = i % perAtlas; return [a, (k % cols) * CW, Math.floor(k / cols) * CH]; }

  // A text card for every item, so the wall is readable before (or without) images.
  function textCard(i) {
    const it = items[i], cell = cellOf(i), ctx = atlases[cell[0]].ctx, x = cell[1], y = cell[2];
    const g = ctx.createLinearGradient(x, y, x, y + CH);
    if (it.t === "b") { g.addColorStop(0, "#3a2a17"); g.addColorStop(1, "#1a120a"); } else { g.addColorStop(0, "#14243a"); g.addColorStop(1, "#0a111c"); }
    ctx.fillStyle = g; ctx.fillRect(x, y, CW, CH);
    ctx.strokeStyle = it.t === "b" ? "rgba(255,210,122,.45)" : "rgba(143,220,255,.45)"; ctx.lineWidth = 1;
    ctx.strokeRect(x + 3.5, y + 3.5, CW - 7, CH - 7);
    ctx.fillStyle = "#f2ede0"; ctx.textBaseline = "top";
    const fs = Math.round(CW / 7.5); ctx.font = "600 " + fs + "px Georgia, serif";
    const words = it.n.split(/\s+/); let line = "", ly = y + CH * 0.18; const lines = [];
    words.forEach(function (w) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > CW - 14 && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    lines.slice(0, 5).forEach(function (l) { ctx.fillText(l, x + 7, ly); ly += fs * 1.2; });
    ctx.font = Math.round(fs * 0.78) + "px system-ui, sans-serif"; ctx.fillStyle = "rgba(242,237,224,.65)";
    ctx.fillText(String(it.t === "b" ? (it.a || "") : (it.y || "")).slice(0, 22), x + 7, y + CH - fs * 1.9);
  }
  for (let i = 0; i < N; i++) textCard(i);
  atlases.forEach(function (a) { a.tex.needsUpdate = true; });

  /* ---------- the wall ---------- */
  const geo = new THREE.PlaneGeometry(TILE_W, TILE_H);
  const aCell = new Float32Array(N * 3), aState = new Float32Array(N * 3), aKind = new Float32Array(N);
  const mesh = new THREE.InstancedMesh(geo, null, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const tileAngle = new Float32Array(N), tileY = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const row = Math.floor(i / perRow), k = i % perRow;
    const ang = (k + (row % 2) * 0.5) / perRow * Math.PI * 2, y = -row * ROW_H;
    tileAngle[i] = ang; tileY[i] = y;
    pos.set(Math.sin(ang) * R, y, Math.cos(ang) * R);
    q.setFromAxisAngle(up, ang + Math.PI);
    m4.compose(pos, q, one); mesh.setMatrixAt(i, m4);
    const c = cellOf(i); aCell.set([c[0], c[1] / AS, c[2] / AS], i * 3);
    aKind[i] = items[i].t === "b" ? 0 : 1;
  }
  geo.setAttribute("aCell", new THREE.InstancedBufferAttribute(aCell, 3));
  const stateAttr = new THREE.InstancedBufferAttribute(aState, 3); stateAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aState", stateAttr);
  geo.setAttribute("aKind", new THREE.InstancedBufferAttribute(aKind, 1));
  mesh.material = new THREE.ShaderMaterial({
    uniforms: {
      uA0: { value: atlases[0].tex }, uA1: { value: atlases[1].tex }, uA2: { value: atlases[2].tex }, uA3: { value: atlases[3].tex },
      uCell: { value: new THREE.Vector2(CW / AS, CH / AS) }, uBg: { value: new THREE.Color("#04070c") }, uTime: { value: 0 }
    },
    vertexShader: [
      "attribute vec3 aCell; attribute vec3 aState; attribute float aKind;",
      "varying vec2 vUv; varying vec3 vCell; varying vec3 vState; varying float vDist; varying float vKind;",
      "void main(){",
      "  vec3 p = position * (1.0 + 0.14 * aState.x);",
      "  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);",
      "  w.xz -= normalize(w.xz) * aState.x * 0.55;",          // lifted tiles lean in towards you
      "  vUv = uv; vCell = aCell; vState = aState; vKind = aKind;",
      "  vDist = length(cameraPosition - w.xyz);",
      "  gl_Position = projectionMatrix * viewMatrix * w;",
      "}"].join("\n"),
    fragmentShader: [
      "uniform sampler2D uA0, uA1, uA2, uA3; uniform vec2 uCell; uniform vec3 uBg;",
      "varying vec2 vUv; varying vec3 vCell; varying vec3 vState; varying float vDist; varying float vKind;",
      "void main(){",
      "  vec2 uv = vCell.yz + vec2(vUv.x, 1.0 - vUv.y) * uCell;",
      "  vec4 c = vCell.x < 0.5 ? texture2D(uA0, uv) : vCell.x < 1.5 ? texture2D(uA1, uv) : vCell.x < 2.5 ? texture2D(uA2, uv) : texture2D(uA3, uv);",
      "  vec3 col = c.rgb;",
      "  float edge = max(smoothstep(0.03, 0.0, min(vUv.x, 1.0 - vUv.x)), smoothstep(0.02, 0.0, min(vUv.y, 1.0 - vUv.y)));",
      "  vec3 glow = vKind < 0.5 ? vec3(1.0, 0.82, 0.48) : vec3(0.56, 0.86, 1.0);",
      "  col = mix(col, glow, edge * (0.25 + 0.75 * vState.x));",
      "  col *= mix(1.0, 0.16, vState.y) * (1.0 + 0.18 * vState.x);",
      "  float fog = smoothstep(9.0, 30.0, vDist) * 0.88;",
      "  gl_FragColor = vec4(mix(col, uBg, fog), 1.0);",
      "}"].join("\n")
  });
  scene.add(mesh);

  // Shelf lines under each row, a bright rim at the top, and the floor glow at the bottom.
  const shelfMat = new THREE.LineBasicMaterial({ color: 0x8a6a3a, transparent: true, opacity: 0.35 });
  for (let r = 0; r < rows; r++) {
    const pts = []; for (let k = 0; k <= 96; k++) { const a = k / 96 * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * (R + 0.04), -r * ROW_H - TILE_H / 2 - 0.14, Math.cos(a) * (R + 0.04))); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), shelfMat));
  }
  const rimPts = []; for (let k = 0; k <= 160; k++) { const a = k / 160 * Math.PI * 2; rimPts.push(new THREE.Vector3(Math.sin(a) * (R + 0.1), TILE_H / 2 + 0.5, Math.cos(a) * (R + 0.1))); }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rimPts), new THREE.LineBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.6 })));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "varying vec2 vU; void main(){ float d = length(vU - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vec3(0.12, 0.35, 0.95) * (0.4 + 0.9 * a), a * 0.85); }"
  }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = bottomY - TILE_H / 2 - 1.4; scene.add(floor);

  /* ---------- particles: dust, the lift platform and the owl ---------- */
  const ptMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 1 }, uTime: { value: 0 } },
    vertexShader: [
      "attribute vec3 color; attribute float size; varying vec3 vC;",
      "uniform float uPx;",
      "void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uPx / -mv.z; gl_Position = projectionMatrix * mv; }"].join("\n"),
    fragmentShader: "varying vec3 vC; void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c,c); if (d > 0.25) discard; gl_FragColor = vec4(vC * (smoothstep(0.25, 0.1, d) * 0.85 + exp(-d * 28.0) * 0.35), 1.0); }"
  });
  // The owl is drawn with depth so its far side hides behind its near side (no eyes showing through).
  const solidMat = ptMat.clone();
  solidMat.blending = THREE.NormalBlending; solidMat.transparent = false; solidMat.depthWrite = true; solidMat.depthTest = true;
  solidMat.fragmentShader = "varying vec3 vC; void main(){ vec2 c = gl_PointCoord - 0.5; if (dot(c,c) > 0.2) discard; gl_FragColor = vec4(vC * 1.25, 1.0); }";
  solidMat.uniforms = ptMat.uniforms;
  function points(arrP, arrC, arrS, mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(arrP, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(arrC, 3));
    g.setAttribute("size", new THREE.Float32BufferAttribute(arrS, 1));
    return new THREE.Points(g, mat || ptMat);
  }
  const r2 = rnd(3);
  // Dust drifting through the well.
  (function () {
    const P = [], C = [], S = [];
    for (let i = 0; i < (mobile ? 350 : 700); i++) {
      const a = r2() * 6.283, rr = Math.sqrt(r2()) * (R - 0.6);
      P.push(Math.sin(a) * rr, 2 - r2() * (rows * ROW_H + 4), Math.cos(a) * rr);
      const b = 0.15 + r2() * 0.35; C.push(b * 0.6, b * 0.8, b); S.push(0.6 + r2() * 1.2);
    }
    const dust = points(P, C, S); dust.name = "dust"; scene.add(dust);
  })();
  // The lift: rings of light the owl stands on.
  const lift = new THREE.Group(); scene.add(lift);
  (function () {
    const P = [], C = [], S = [];
    [[0.85, 90, 1.0], [0.6, 64, 0.7], [0.35, 40, 0.5]].forEach(function (ring) {
      for (let k = 0; k < ring[1]; k++) { const a = k / ring[1] * 6.283; P.push(Math.sin(a) * ring[0], 0, Math.cos(a) * ring[0]); C.push(0.3 * ring[2], 0.7 * ring[2], 1.0 * ring[2]); S.push(3.2); }
    });
    lift.add(points(P, C, S));
  })();
  // The owl: body, head (eyes, beak, ear tufts) and two wings, all particles.
  const owl = new THREE.Group(); owl.scale.setScalar(0.72); lift.add(owl);
  const head = new THREE.Group(); head.position.set(0, 1.0, 0); owl.add(head);
  const wingL = new THREE.Group(), wingR = new THREE.Group();
  wingL.position.set(0.27, 0.78, -0.02); wingR.position.set(-0.27, 0.78, -0.02); owl.add(wingL); owl.add(wingR);
  const CY = [0.56, 0.86, 1.0], AMB = [1.0, 0.8, 0.45];
  // Invisible depth-only shells just inside the particle surfaces, so the owl's far side is hidden.
  const occl = new THREE.MeshBasicMaterial({ colorWrite: false });
  function shell(parent, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), occl);
    m.position.set(x, y, z); m.scale.set(rx * 0.95, ry * 0.95, rz * 0.95); m.renderOrder = -1; parent.add(m);
  }
  shell(owl, 0, 0.55, 0, 0.3, 0.4, 0.27);
  shell(head, 0, 0.06, 0, 0.27, 0.23, 0.25);
  function ell(n, cx, cy, cz, rx, ry, rz, col, size, P, C, S, keep) {
    for (let i = 0; i < n; i++) {
      const u = r2() * 2 - 1, th = r2() * 6.283, s = Math.sqrt(1 - u * u);
      const x = s * Math.cos(th), y = u, z = s * Math.sin(th);
      if (keep && !keep(x, y, z)) continue;
      const b = 0.4 + r2() * 0.35;
      P.push(cx + x * rx, cy + y * ry, cz + z * rz); C.push(col[0] * b, col[1] * b, col[2] * b); S.push(size);
    }
  }
  (function () {
    let P = [], C = [], S = [];
    ell(mobile ? 900 : 1500, 0, 0.55, 0, 0.3, 0.4, 0.27, CY, 1.6, P, C, S);
    // Chest feathers: rows of small chevrons.
    for (let r = 0; r < 6; r++) for (let k = -3; k <= 3; k++) {
      const y = 0.75 - r * 0.08, x = k * 0.05 + (r % 2) * 0.025, z = Math.sqrt(Math.max(0, 1 - (x / 0.3) ** 2 - ((y - 0.55) / 0.4) ** 2)) * 0.27 + 0.01;
      P.push(x, y - Math.abs(k) * 0.008, z); C.push(0.8, 0.95, 1.0); S.push(1.4);
    }
    for (let k = 0; k < 40; k++) { const s = k % 2 ? 1 : -1; P.push(s * (0.06 + r2() * 0.05), 0.13, 0.08 + r2() * 0.06); C.push(AMB[0] * 0.7, AMB[1] * 0.7, AMB[2] * 0.7); S.push(1.3); } // feet
    for (let k = 0; k < 60; k++) { P.push((r2() - 0.5) * 0.18, 0.18 - r2() * 0.12, -0.24 - r2() * 0.06); C.push(0.4, 0.65, 0.8); S.push(1.3); } // tail
    owl.add(points(P, C, S, solidMat));
    P = []; C = []; S = [];
    ell(mobile ? 650 : 1000, 0, 0.06, 0, 0.27, 0.23, 0.25, CY, 1.6, P, C, S);
    [-1, 1].forEach(function (s) {
      for (let k = 0; k < 70; k++) { // ear tufts
        const t = r2(); P.push(s * (0.15 + t * 0.07), 0.2 + t * 0.17, (r2() - 0.5) * 0.06); C.push(CY[0], CY[1], CY[2]); S.push(1.4);
      }
      for (let k = 0; k < 90; k++) { // facial disc ring
        const a = k / 90 * 6.283; P.push(s * 0.105 + Math.cos(a) * 0.105, 0.07 + Math.sin(a) * 0.1, 0.205); C.push(0.75, 0.92, 1.0); S.push(1.3);
      }
    });
    const headPts = points(P, C, S, solidMat); head.add(headPts);
    P = []; C = []; S = [];
    [-1, 1].forEach(function (s) {
      for (let k = 0; k < 46; k++) { const a = k / 46 * 6.283; P.push(s * 0.105 + Math.cos(a) * 0.05, 0.07 + Math.sin(a) * 0.05, 0.24); C.push(AMB[0], AMB[1], AMB[2]); S.push(1.8); }
      for (let k = 0; k < 14; k++) { P.push(s * 0.105 + (r2() - 0.5) * 0.03, 0.07 + (r2() - 0.5) * 0.03, 0.25); C.push(1, 1, 1); S.push(2.4); }
    });
    const eyes = points(P, C, S, solidMat); head.add(eyes); head.userData.eyes = eyes;
    P = []; C = []; S = [];
    for (let k = 0; k < 40; k++) { const t = r2(); P.push((r2() - 0.5) * 0.05 * (1 - t), 0.0 - t * 0.07, 0.24 + t * 0.05); C.push(AMB[0], AMB[1] * 0.9, AMB[2] * 0.7); S.push(1.5); }
    head.add(points(P, C, S, solidMat));
    [[wingL, 1], [wingR, -1]].forEach(function (w) {
      P = []; C = []; S = [];
      for (let k = 0; k < (mobile ? 320 : 520); k++) {
        const v = r2(), u = r2(); // a curved feather fan hanging from the shoulder
        const y = -v * 0.62, x = w[1] * (0.03 + Math.sin(v * 2.6) * 0.07 * u), z = (u - 0.5) * 0.4 * (1 - v * 0.5);
        P.push(x, y, z); const b = 0.5 + 0.5 * (1 - v); C.push(CY[0] * b, CY[1] * b, CY[2] * b); S.push(1.5);
      }
      w[0].add(points(P, C, S, solidMat));
    });
  })();

  /* ---------- controls ---------- */
  const S = { t: 0, tT: 0.02, yaw: 0, yawV: 0, hot: -1, sel: -1, filter: "all", lastMove: 0, vel: 0 };
  function setT(v) { S.tT = Math.max(0, Math.min(1, v)); }
  canvas.addEventListener("wheel", function (e) { e.preventDefault(); setT(S.tT + e.deltaY * 0.0005); hint.classList.add("is-gone"); }, { passive: false });
  let drag = null;
  canvas.addEventListener("pointerdown", function (e) { drag = { x: e.clientX, y: e.clientY, mode: null, moved: 0, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", function (e) {
    const r = canvas.getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); mouseIn = true;
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (!drag.mode && drag.moved > 6) drag.mode = (e.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) ? "v" : "h";
    if (drag.mode === "h") { S.yawV = -dx * 0.006; S.yaw += S.yawV; }
    if (drag.mode === "v") setT(S.tT - dy * 0.0016);
    drag.x = e.clientX; drag.y = e.clientY; hint.classList.add("is-gone");
  });
  canvas.addEventListener("pointerup", function (e) {
    const d = drag; drag = null;
    if (d && d.moved < 8) {
      const r = canvas.getBoundingClientRect();
      mouse.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); mouseIn = true;
      pick(); if (S.hot >= 0) openCard(S.hot); else closeCard();
    }
  });
  canvas.addEventListener("pointerleave", function () { mouseIn = false; });
  function onKey(e) {
    if (e.key === "Escape") { if (!card.hidden) closeCard(); else close(); }
    else if (e.key === "ArrowDown") setT(S.tT + 0.03);
    else if (e.key === "ArrowUp") setT(S.tT - 0.03);
    else if (e.key === "ArrowLeft") S.yawV = 0.05;
    else if (e.key === "ArrowRight") S.yawV = -0.05;
    else return;
    e.preventDefault();
  }
  document.addEventListener("keydown", onKey);
  root.querySelector(".lib-back").addEventListener("click", close);
  root.querySelector(".lib-card-x").addEventListener("click", closeCard);

  /* ---------- filters ---------- */
  const dimT = new Float32Array(N), liftT = new Float32Array(N);
  function matches(it, f) {
    switch (f) {
      case "b": case "f": return it.t === f;
      case "done": return it.s === "r";
      case "want": return it.s === "w";
      case "five": return it.r === 5;
      case "fav": return !!it.fav;
      case "rev": return !!it.v;
      default: return true;
    }
  }
  root.querySelectorAll(".lib-filters button").forEach(function (b) {
    b.addEventListener("click", function () {
      S.filter = b.dataset.f;
      root.querySelectorAll(".lib-filters button").forEach(function (o) { o.setAttribute("aria-pressed", o === b); });
      for (let i = 0; i < N; i++) dimT[i] = matches(items[i], S.filter) ? 0 : 1;
    });
  });

  /* ---------- hover, info line and card ---------- */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let mouseIn = false;
  function pick() {
    if (!mouseIn) { S.hot = -1; return; }
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObject(mesh, false)[0];
    S.hot = hit && hit.instanceId != null && dimT[hit.instanceId] < 0.5 ? hit.instanceId : -1;
  }
  let shownNow = -2;
  function showNow(i) {
    if (i === shownNow) return; shownNow = i;
    if (i < 0) { now.classList.remove("is-on"); return; }
    const it = items[i];
    now.querySelector("small").textContent = (it.t === "b" ? "Book" : "Film") + " · " + STATUS[it.t][it.s];
    now.querySelector("h2").textContent = it.n;
    now.querySelector("p").textContent = [it.t === "b" ? it.a : it.y, stars(it.r)].filter(Boolean).join(" · ");
    now.classList.add("is-on");
  }
  function openCard(i) {
    const it = items[i]; S.sel = i;
    const big = imgLarge(it);
    cardBody.innerHTML =
      (big ? '<img src="' + big + '" alt="" referrerpolicy="no-referrer" draggable="false">' : "") +
      '<p class="lib-k">' + (it.t === "b" ? "Book" : "Film") + " &middot; " + esc(STATUS[it.t][it.s]) + (it.fav ? " &middot; Favourite" : "") + "</p>" +
      "<h3>" + esc(it.n) + "</h3>" +
      "<p class=\"lib-by\">" + esc(it.t === "b" ? (it.a || "") + (it.y ? " · " + it.y : "") : it.y || "") + "</p>" +
      (it.r ? '<p class="lib-stars" aria-label="My rating ' + it.r + ' of 5">' + stars(it.r) + "</p>" : "") +
      (it.v ? "<blockquote>" + esc(it.v) + "</blockquote>" : "") +
      '<a class="lib-link" href="' + esc(it.u) + '" target="_blank" rel="noopener">' + (it.t === "b" ? "Goodreads" : "Letterboxd") + ' <span aria-hidden="true">&nearr;</span></a>';
    const im = cardBody.querySelector("img"); if (im) im.addEventListener("error", function () { im.remove(); });
    card.hidden = false; requestAnimationFrame(function () { card.classList.add("is-open"); });
  }
  function closeCard() {
    S.sel = -1; card.classList.remove("is-open");
    setTimeout(function () { if (!card.classList.contains("is-open")) card.hidden = true; }, 250);
  }

  /* ---------- image loading, nearest first ---------- */
  const state = new Uint8Array(N); // 0 waiting, 1 loading, 2 done, 3 failed
  let active = 0, lastPrio = 0, queue = [];
  const MAXQ = mobile ? 4 : 6;
  function prioritise() {
    const camAng = Math.atan2(Math.sin(S.yaw), Math.cos(S.yaw)), y = camera.position.y;
    queue = [];
    for (let i = 0; i < N; i++) {
      if (state[i] || !imgSmall(items[i])) continue;
      let da = Math.abs(tileAngle[i] - camAng) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
      queue.push([da * 3 + Math.abs(tileY[i] - y) * 0.6, i]);
    }
    queue.sort(function (a, b) { return a[0] - b[0]; });
  }
  function pump() {
    while (active < MAXQ && queue.length) {
      const i = queue.shift()[1]; if (state[i]) continue;
      state[i] = 1; active++;
      const im = new Image(); im.crossOrigin = "anonymous"; im.decoding = "async"; im.referrerPolicy = "no-referrer";
      im.onload = function () {
        active--; state[i] = 2;
        const c = cellOf(i), a = atlases[c[0]];
        // Cover-fit into the cell.
        const s = Math.max(CW / im.naturalWidth, CH / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
        a.ctx.save(); a.ctx.beginPath(); a.ctx.rect(c[1], c[2], CW, CH); a.ctx.clip();
        a.ctx.drawImage(im, c[1] + (CW - w) / 2, c[2] + (CH - h) / 2, w, h); a.ctx.restore();
        a.dirty = true;
      };
      im.onerror = function () { active--; state[i] = 3; };
      im.src = imgSmall(items[i]);
    }
  }

  /* ---------- size ---------- */
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w / h < 0.8 ? 74 : 60; camera.updateProjectionMatrix();
    ptMat.uniforms.uPx.value = h * renderer.getPixelRatio() / 105;
  }
  resize(); window.addEventListener("resize", resize);

  /* ---------- frame ---------- */
  const look = new THREE.Vector3(), camPos = new THREE.Vector3(), upV = new THREE.Vector3();
  let raf = 0, last = performance.now(), lastUpload = 0, alive = true, blinkAt = 2;
  function frame(nowT) {
    if (!alive) return;
    const dt = Math.min(0.05, (nowT - last) / 1000), t = nowT / 1000; last = nowT;
    const prevT = S.t;
    S.t = lerp(S.t, S.tT, 1 - Math.pow(0.002, dt));
    S.vel = (S.t - prevT) / Math.max(dt, 1e-3);
    if (!drag) { S.yaw += S.yawV; S.yawV *= Math.pow(0.04, dt); if (!reduced && S.sel < 0 && Math.abs(S.yawV) < 1e-4) S.yaw += dt * 0.025; }

    // Above the well looking down, then level out behind the owl and ride the lift down.
    const e = smooth(S.t / 0.16), py = lerp(TILE_H / 2 + 0.9, bottomY - TILE_H / 2 + 0.25, smooth((S.t - 0.08) / 0.92));
    const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
    lift.position.set(0, py, 0);
    owl.rotation.y = S.yaw;
    const topPos = [fx * -0.01, 11, fz * -0.01], topLook = [0, bottomY * 0.7, 0];
    const tpPos = [-fx * 3.6, py + 1.85, -fz * 3.6], tpLook = [fx * R, py + 1.15, fz * R];
    camPos.set(lerp(topPos[0], tpPos[0], e), lerp(topPos[1], tpPos[1], e), lerp(topPos[2], tpPos[2], e));
    look.set(lerp(topLook[0], tpLook[0], e), lerp(topLook[1], tpLook[1], e), lerp(topLook[2], tpLook[2], e));
    upV.set(fx * (1 - e), e, fz * (1 - e)).normalize();
    camera.position.copy(camPos); camera.up.copy(upV); camera.lookAt(look);
    depthBar.style.transform = "translateY(" + (S.t * 100).toFixed(1) + "%)";
    scrollCue.classList.toggle("is-on", S.tT < 0.06 && S.t < 0.08);

    // Owl life: bob, flap when the lift moves fast, look at what you point at, blink.
    owl.position.y = 0.06 + Math.sin(t * 2.1) * 0.025;
    const flap = Math.min(1, Math.abs(S.vel) * 6);
    const wa = flap * (0.5 + 0.5 * Math.sin(t * 22)) * 1.1 + 0.06 * Math.sin(t * 1.7);
    wingL.rotation.z = wa; wingR.rotation.z = -wa;
    let hy = Math.sin(t * 0.6) * 0.25;
    if (S.hot >= 0) { let d = tileAngle[S.hot] - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); hy = Math.max(-1.3, Math.min(1.3, d)); }
    head.rotation.y = lerp(head.rotation.y, hy, 1 - Math.pow(0.01, dt));
    if (t > blinkAt) { blinkAt = t + 2.5 + Math.random() * 3; head.userData.blink = t; }
    const bk = head.userData.blink ? Math.max(0, 1 - Math.abs(t - head.userData.blink - 0.08) / 0.08) : 0;
    head.userData.eyes.scale.y = 1 - bk * 0.9;
    const dust = scene.getObjectByName("dust"); if (dust) dust.position.y = (t * 0.05) % 2;

    // Hover and lift animation.
    if (!drag || drag.moved < 8) pick();
    showNow(S.sel >= 0 ? S.sel : S.hot);
    canvas.style.cursor = S.hot >= 0 ? "pointer" : (drag ? "grabbing" : "grab");
    let changed = false;
    for (let i = 0; i < N; i++) {
      liftT[i] = (i === S.hot || i === S.sel) ? 1 : 0;
      const o = i * 3, l = aState[o], d = aState[o + 1];
      const nl = l + (liftT[i] - l) * Math.min(1, dt * 10), nd = d + (dimT[i] - d) * Math.min(1, dt * 7);
      if (Math.abs(nl - l) > 1e-4 || Math.abs(nd - d) > 1e-4) { aState[o] = nl; aState[o + 1] = nd; changed = true; }
    }
    if (changed) stateAttr.needsUpdate = true;

    // Stream covers in, nearest first; upload atlases a few times a second at most.
    if (nowT - lastPrio > 600) { lastPrio = nowT; prioritise(); }
    pump();
    if (nowT - lastUpload > 300) { atlases.forEach(function (a) { if (a.dirty) { a.dirty = false; a.tex.needsUpdate = true; } }); lastUpload = nowT; }

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function close() {
    if (!alive) return;
    alive = false; cancelAnimationFrame(raf);
    root.classList.remove("is-in");
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", resize);
    setTimeout(function () {
      renderer.dispose(); geo.dispose(); mesh.material.dispose(); atlases.forEach(function (a) { a.tex.dispose(); });
      scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      root.remove();
      document.documentElement.style.overflow = prevOverflow;
      if (opts.onClose) opts.onClose();
    }, 350);
  }
  root.querySelector(".lib-back").focus({ preventScroll: true });
  return close;
}
