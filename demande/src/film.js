/* « Demande » : un champ blanc, un curseur orange. Tout ce qu'on voit est l'un des deux. render(t) ne dépend que de t. */
(() => {
  const { T, U, lin, solid, ground, view, draw, RBox, glyph, text } = Eng, C = CFG, PI = Math.PI;
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, u = (t, a, b) => cl((t - a) / (b - a));
  const io = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2), io2 = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2), out = (x) => 1 - (1 - x) ** 4, outE = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)), inn = (x) => x * x * x;
  const back = (x, s = 1.6) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2, ring = (t, f = 7, d = 9) => (t < 0 ? 0 : Math.exp(-t * d) * Math.sin(t * f * 2 * PI)), kick = (t, d = 14) => (t < 0 ? 0 : Math.exp(-t * d));
  const h1 = (i, s = 0) => { let x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }, h2 = (i, s) => h1(i, s) * 2 - 1;
  const on = (o, v) => { o.visible = !!v; return !!v; };
  let S = {}, M = {}, ready = false;

  // ---------- fabrique
  const mesh = (g, m, p) => { const o = new T.Mesh(g, m); o.frustumCulled = false; p && p.add(o); return o; };
  const pillMesh = (mat, p, nc = 24, nf = 9) => { const b = new RBox(nc, nf), o = mesh(b.g, mat, p); o.box = b; o.shape = (...a) => (b.set(...a), o); return o; };
  const say = (str, size, mat, p, align = 0.5) => { const g = text(str, { size, mat, flat: true, align }); p && p.add(g); g.words = []; let w = null; g.letters.forEach((l) => { if (l.ch === " ") { w = null; return; } if (!w) g.words.push((w = [])); w.push(l); }); return g; };
  // légende imprimée au sol : les mots se posent un à un, puis disparaissent d'un coup
  const stamp = (g, t, a, b, gap = 0.07) => { if (!on(g, t >= a && t < b)) return; g.words.forEach((w, i) => { const k = u(t, a + i * gap, a + i * gap + 0.12), e = 1.18 - 0.18 * out(k), c = (w[0].x + w[w.length - 1].x + w[w.length - 1].w) / 2; w.forEach((l) => { l.m.visible = k > 0; l.m.scale.set(g.size * e, g.size * e, 1); l.m.position.set(c + (l.x - c) * e, -0.3 * g.size * (e - 1), 0); }); }); };
  const line = (str, size, mat, p, x, y, align) => { const g = say(str, size, mat, p, align); g.size = size; g.position.set(x, y, 0.012); return g; };
  const v0 = new T.Vector3(), q0 = new T.Quaternion(), e0 = new T.Euler();
  function putLetter(m, w, cx, cy, z, size, rx = 0, ry = 0, rz = 0, dz = 1, sc = 1) { // centre de la lettre, rotations autour du centre
    m.scale.set(size * sc, size * sc, size * dz * sc); m.quaternion.setFromEuler(e0.set(rx, ry, rz)); v0.set(-w / 2, -0.3 * size, -0.1 * size * dz).multiplyScalar(sc).applyQuaternion(m.quaternion); m.position.set(cx + v0.x, cy + v0.y, z + 0.1 * size * dz + v0.z); }

  // ---------- le champ
  function makeField() {
    const g = new T.Group(); Eng.scene.add(g); const f = { g, body: pillMesh(M.field, g, 28, 10), txt: {}, back: {} }; const fit = (s, max, wmax) => { const e = Eng.layout(s, "disp", -0.012).w; return Math.min(max, wmax / e); };
    for (const [k, m] of Object.entries(C.msg)) { const size = k === "who" ? 2.7 : fit(m.s, 1.9, 12.1), t = text(m.s, { size, mat: M.ink }); t.size = size; g.add(t); f.txt[k] = t; t.keys = C.keys(m); }
    const flipG = new T.Group(); flipG.rotation.x = PI; g.add(flipG); f.under = flipG;
    f.back.name = text(C.say.name, { size: 3.5, mat: M.white }); f.back.name.size = 3.5; flipG.add(f.back.name);
    f.code = { pre: text("if (balle.y ", { font: "mono", size: 0.62, mat: M.white, track: 0, align: 0 }), bad: text("===", { font: "mono", size: 0.62, mat: M.ink, track: 0, align: 0 }), good: text(">=", { font: "mono", size: 0.62, mat: M.ink, track: 0, align: 0 }), post: text("raquette.y) rebond()", { font: "mono", size: 0.62, mat: M.white, track: 0, align: 0 }) }; Object.values(f.code).forEach((o) => flipG.add(o));
    f.back.end = text(C.say.end, { size: 3.9, mat: M.white }); f.back.end.size = 3.9; flipG.add(f.back.end); return f;
  }
  // état du champ : { x,y,z,w,h,d,r, flip, key: message affiché, side: texte au dos }
  function setField(t, s) {
    const f = S.field; if (!on(f.g, s)) return; const { x = 0, y = 0, z = 0, w, h, d = 1, r = h / 2, flip = 0, key, side, sc = 1, rx = 0, ry = 0, rz = 0, gone = 0 } = s; f.body.shape(w, h, d, r, s.f ?? Math.min(0.42, d * 0.45, h / 2));
    let dip = 0, tilt = 0; const tx = key && f.txt[key]; Object.entries(f.txt).forEach(([k, o]) => on(o, k === key && Math.cos(flip) > -0.2));
    if (tx) tx.keys.forEach((k, i) => { const a = t - k; if (a > 0 && a < 0.5) { dip += 0.07 * kick(a, 16); tilt += (0.05 * kick(a, 12) * (tx.letters[i].x + 0.2)) / 6; } });
    const lift = Math.sin(cl(flip / PI) * PI) * (h * 0.52);
    f.g.position.set(x, y, z + d / 2 + lift - dip); f.g.rotation.set(-flip + rx, tilt + ry, rz); f.g.scale.setScalar(sc);
    if (tx) { tx.position.set(0, -0.36 * tx.size, d / 2); tx.letters.forEach((l, i) => { if (!l.m) return; const k = tx.keys[i], p = u(t, k - 0.06, k + 0.02); l.m.visible = p > 0 && !gone; if (!l.m.visible) return; const q = t - k, sq = q > 0 ? 1 - 0.55 * kick(q, 22) * Math.cos(q * 40) : 1.25; putLetter(l.m, l.w, l.x + l.w / 2, 0.3 * tx.size, (1 - p) * 2.4, tx.size, 0, 0, 0, sq, 1); }); }
    const showB = Math.cos(flip) < 0.2; f.under.position.z = -d / 2; Object.entries(f.back).forEach(([k, o]) => { if (on(o, showB && side === k)) o.position.set(0, -0.31 * o.size, 0); });
    const cd = showB && side === "code"; Object.values(f.code).forEach((o) => on(o, cd)); if (cd) { const cw = 0.6 * 0.62, fx = u(t, C.game.fix, C.game.fix + 0.16), n = mix(35, 34, io2(fx)), x0 = (-n / 2) * cw, yb = -0.2, { pre, bad, good, post } = f.code; pre.position.set(x0, yb, 0); const bx = x0 + 12 * cw; bad.position.set(bx, yb, 0); post.position.set(bx + (n - 34 + 3) * cw, yb, 0);
      const j = t - C.game.fix; bad.letters.forEach((l, i) => { l.m.visible = j < 0.45; const k = Math.max(0, j); putLetter(l.m, l.w, l.x + l.w / 2 + h2(i, 3) * 3 * k, 0.19 + 5 * k, 7 * k - 6 * k * k, 0.62, 9 * k, 5 * k * h2(i, 4), 0); });
      on(good, j > -0.06); good.position.set(bx, yb, (1 - u(j, -0.06, 0.06)) * 2.5); good.scale.set(1, 1, 1 + 0.6 * kick(j, 12)); }
    return f;
  }
  // curseur : capsule qui peut se ramasser en balle (b=1)
  function setCursor(o, { x, y, z = 0, h = 2, w = 0.3, d = 0.5, b = 0, r = 0.32, show = 1, rz = 0, rx = 0 }) { if (!on(o, show > 0.001)) return; const W = mix(w, 2 * r, b), H = mix(h, 2 * r, b), D = mix(d, 2 * r, b); o.shape(W, H, D, Math.min(W, H) / 2, Math.min(W, H, D) / 2); o.scale.set(1, 1, show); o.rotation.set(rx, 0, rz); o.position.set(x, y, z + (D / 2) * show); }
  const blink = (t, t0) => ((((t - t0) % 1) + 1) % 1 < 0.55 ? 1 : 0);
  function cursorAt(t, key, fx, fy, fz) { const tx = S.field.txt[key], n = tx.keys.filter((k) => k <= t).length, i = Math.min(n, tx.letters.length), l = tx.letters[Math.min(i, tx.letters.length - 1)], xs = i === 0 ? tx.letters[0].x : i >= tx.letters.length ? l.x + l.w + 0.16 : l.x; const last = tx.keys[tx.keys.length - 1]; return { x: fx + xs + 0.12, y: fy + 0.02, z: fz, h: tx.size * 1.12, w: 0.2 + tx.size * 0.05, d: 0.35, show: t > tx.keys[0] - 0.1 && t < last + 0.3 ? 1 : blink(t, last + 0.3) }; }

  // ---------- le jeu
  const G = C.game, yb = G.py + G.ph / 2 + G.r;
  function makeGame() {
    const g = new T.Group(); Eng.scene.add(g); const s = { g, br: BAKED.bricks.map((b) => { const m = mesh(glyph("disp", b.ch), M.white, g); return { ...b, m, w: GLYPHS.disp.g[b.ch].w * G.size }; }), pad: pillMesh(M.field, g, 12, 6), ball: mesh(new T.SphereGeometry(1, 48, 32), M.orange, g), hit: {} };
    BAKED.rally.forEach((r) => { if (r.i != null) s.hit[r.i] = r; }); s.wallL = null;
    s.dbg = new T.Group(); g.add(s.dbg); const D = s.dbg; s.ln = mesh(new T.PlaneGeometry(1, 0.07), M.whiteFlat, D); s.g1 = mesh(s.ball.geometry, M.orange, D); s.g2 = mesh(s.ball.geometry, M.orange, D); s.c1 = mesh(s.ball.geometry, M.white, D); s.c2 = mesh(s.ball.geometry, M.white, D);
    s.n = ["596", "600", "604"].map((k, i) => line(k, 0.92, M.white, D, 4.6, 0, 0)); s.cap = line("596, puis 604 : jamais pile 600.", 0.68, M.white, D, 0, -6.35); return s;
  }
  function ballAt(t) { // position, avec le bug puis la vraie partie
    const A = [G.W - G.r, -0.06], B = [0.9, yb], wall = G.through - 0.5, dir = (k) => [mix(A[0], B[0], k), mix(A[1], B[1], k)];
    if (t < wall) return null; if (t < G.through + 0.25) { const [x, y] = dir((t - wall) / 0.5); return { x, y }; }
    if (t < 13) return null; if (t < G.bounce) { const [x, y] = dir((t - 13) / 0.5); return { x, y }; }
    const R = BAKED.rally; if (t >= G.end) return { x: R[R.length - 1].x, y: yb }; let i = 0; while (i < R.length - 2 && R[i + 1].t <= t) i++; const p = R[i], q = R[i + 1], k = (t - p.t) / (q.t - p.t); return { x: mix(p.x, q.x, k), y: mix(p.y, q.y, k) }; }
  function padAt(t) { const P = [[4, 0], [G.through - 0.45, 0], [G.through - 0.08, 0.75], [13.0, 0.75], [13.4, 0.9]]; BAKED.rally.forEach((r) => r.k === "raquette" && P.push([r.t, r.x * 0.97])); let i = 0; while (i < P.length - 1 && P[i + 1][0] <= t) i++; if (i === P.length - 1) return P[i][1]; const [a, x] = P[i], [b, y] = P[i + 1]; return mix(x, y, io(u(t, a + (b - a) * 0.08, b - (b - a) * 0.12))); }
  function game(t, solo) {
    const s = S.game, bug = solo && t < 13; let shake = 0;
    s.br.forEach((b, i) => { const h = s.hit[i], a = t - h.t, cx = b.x + b.w / 2, cy = b.y + 0.3 * G.size; if (solo && t < 5.45) { b.m.visible = false; return; }
      let near = 0; if (t > 13) BAKED.rally.forEach((r) => { const q = t - r.t; if (r.i != null && r.i !== i && q > 0 && q < 0.4) { const d = Math.hypot(r.x - cx, r.y - cy); near += Math.exp(-d * 0.7) * ring(q - d * 0.02, 6, 11); } });
      if (a < 0) { b.m.visible = true; putLetter(b.m, b.w, cx, cy, 0.25 * Math.abs(near), G.size, near * 0.25, near * 0.3, near * 0.12); b.m.material = M.white; return; }
      if (a > 0.95) { b.m.visible = false; return; } shake += kick(a, 16); const sp = Math.hypot(h.vx, h.vy); const k = 1 - Math.exp(-a * 2.2), vx = (h.vx / sp) * 15 + h2(i, 1) * 3, vy = (h.vy / sp) * 15 + 5; b.m.visible = true; b.m.material = M.orange; putLetter(b.m, b.w, cx + (vx * k) / 2.2 * 1.6, cy + (vy * k) / 2.2 * 1.6, 15 * a - 4 * a * a, G.size, a * (6 + 5 * h1(i, 5)) * (h2(i, 6) > 0 ? 1 : -1), a * 7 * h2(i, 7), a * 4 * h2(i, 8), 1, 1 - inn(u(a, 0.72, 0.95))); });
    const px = padAt(t); let sq = 0, tl = 0; BAKED.rally.forEach((r) => { if (r.k === "raquette") { const q = t - r.t; if (q > 0 && q < 0.5) { sq += ring(q, 5, 9); tl += (r.x - px) * 0.1 * kick(q, 8); } } }); if (bug) { const q = t - G.through - 0.25; tl += q > 0 && q < 0.7 ? 0.16 * Math.sin(q * 26) * Math.exp(-q * 3) : 0; }
    const dg = solo ? io(u(t, G.lost + 2.75, G.lost + 3.1)) * (1 - io(u(t, G.rewind, G.rewind + 0.3))) : 0;
    if (on(s.pad, !solo || (t >= 5.2 && t < G.end + 0.25))) { s.pad.shape(mix(G.pw, 7.4, dg) * (1 + 0.1 * sq), mix(G.ph, 1.05, dg) * (1 - 0.25 * sq), 0.62, 1, 0.26); s.pad.position.set(mix(px, -3.2, dg), mix(G.py - 0.18 * Math.max(0, sq), -3.95, dg), 0.31); s.pad.rotation.set(0, 0, tl); }
    const b = ballAt(t); if (on(s.ball, b && (!solo || t < G.end))) { s.ball.scale.setScalar(G.r); s.ball.position.set(b.x, b.y, G.r); }
    // autopsie : deux images de suite, aucune à 600 pile
    if (on(s.dbg, solo && dg > 0.02)) { const y0 = -3.95, st = 1.12, a = G.lost + 3; { const L = 10.6 * out(u(t, a, a + 0.35)); s.ln.position.set(-6.9 + L / 2, y0, 0.012); s.ln.scale.set(L, 1, 1); } const pop = (k) => (k <= 0 ? 0.0001 : back(cl(k), 2)); const gone = 1 - io(u(t, G.rewind, G.rewind + 0.2));
      [[s.g1, s.c1, 1, a + 0.5], [s.g2, s.c2, -1, a + 1]].forEach(([o, c, sg, ta]) => { const k = pop(u(t, ta, ta + 0.22)) * gone, r = 0.6; o.position.set(1.9 + 0.5 * sg, y0 + st * sg - 0.24, 0.6); o.scale.setScalar(r * k); c.position.set(o.position.x, o.position.y - 0.23, o.position.z + r * 0.93); c.scale.setScalar(0.1 * k); });
      s.n.forEach((o, i) => { o.position.set(4.9, y0 + st * (1 - i) - 0.31, 0.012); stamp(o, t, [a + 0.5, a + 0.2, a + 1][i], G.rewind); }); stamp(s.cap, t, a + 1.25, G.rewind, 0.06); }
    return { shake, b };
  }

  // ---------- la gravité
  const V = C.grav, PZ = 2.3, GY = -0.95;
  function makeGrav() {
    const g = new T.Group(); Eng.scene.add(g); const s = { g, earth: mesh(new T.SphereGeometry(1, 128, 80), M.earth, g), cur: pillMesh(M.orange, g, 8, 6), balls: V.throws.map(() => mesh(S.game.ball.geometry, M.orange, g)) };
    const dg = new T.SphereGeometry(1, 14, 10); s.dots = new T.InstancedMesh(dg, M.white, 400); s.dots.frustumCulled = false; g.add(s.dots);
    s.cap = [line(C.say.g1, 0.62, M.ink, g, 1.35, 3.5), line(C.say.g2, 0.64, M.ink, g, 1.5, 3.6), line(C.say.g3, 0.72, M.ink, g, 0, 3.72), line(C.say.g4, 0.72, M.ink, g, 0, 3.72)]; return s;
  }
  const thr = (i, a) => { const B = BAKED.throws[i], n = B.p.length / 2; if (B.hit && a >= B.hit) return [B.p[2 * n - 2], B.p[2 * n - 1]]; if (!B.hit) a = ((a % V.T) + V.T) % V.T; const f = a / B.dt, k = Math.min(n - 2, Math.floor(f)), q = cl(f - k); return [mix(B.p[2 * k], B.p[2 * k + 2], q), mix(B.p[2 * k + 1], B.p[2 * k + 3], q)]; };
  const mt = new T.Matrix4();
  function grav(t, solo) {
    const s = S.grav, pop = solo ? u(t, 21, 21.7) : 1, endk = solo ? io(u(t, 30.62, 30.97)) : 0; s.earth.visible = !solo || (t >= 21.05 && t < 31); s.earth.position.set(0, GY, PZ); s.earth.scale.setScalar(V.R); s.earth.rotation.set(0.35, 0, 0.41); M.earth.uniforms.uSpin.value = 0.95 - (t - 21) * 0.13; M.earth.uniforms.uGrow.value = mix(-1.05, 0, out(pop)) - 1.1 * endk;
    let n = 0; const dot = (x, y, r) => { mt.makeScale(r, r, r).setPosition(x, y + GY, PZ); s.dots.setMatrixAt(n++, mt); };
    let whip = 0; V.throws.forEach((th, i) => { const a = t - th.t, b = s.balls[i], B = BAKED.throws[i], vis = a > 0 && (solo ? t < 31.0 : i === 2); on(b, vis); whip += a < 0 && a > -0.35 ? 0.5 * io2(u(a, -0.35, -0.08)) - 1.0 * inn(u(a, -0.08, 0)) : a >= 0 ? -0.5 * kick(a, 5) * Math.cos(a * 16) : 0; if (!vis) return;
      const [x, y] = thr(i, a); let sq = B.hit && a > B.hit ? 1 - 0.4 * kick(a - B.hit, 14) * Math.cos((a - B.hit) * 34) : 1; b.position.set(x, y + GY, PZ); b.scale.set(0.24, 0.24, 0.24); b.rotation.z = -Math.atan2(x, y); b.scale.y *= sq; b.scale.x *= 2 - sq; if (i < 2) b.scale.multiplyScalar(1 - endk);
      const lim = Math.min(a, B.hit || V.T); for (let k = 1; k * 0.0625 < lim; k++) { const [X, Y] = thr(i, k * 0.0625); dot(X, Y, 0.062 * (1 - endk) * u(a - k * 0.0625, 0, 0.1)); } });
    const a3 = t - V.throws[2].t;
    // au retour, le curseur se baisse
    const duck = a3 > 3.6 ? kick(Math.abs(((a3 + 0.4) % V.T) - 0.42), 9) : 0, up = solo ? back(u(t, 21.3, 21.6), 1.8) * (1 - endk) : 1; if (on(s.cur, (!solo || (t > 21.3 && t < 31.1)) && up > 0.01)) { const hh = (V.h - 0.1) * up * (1 - 0.55 * duck); s.cur.shape(0.34 + 0.12 * duck, hh, 0.34, 0.17, 0.17); const an = whip; s.cur.position.set(Math.sin(-an) * hh * 0.5, GY + V.R + Math.cos(an) * hh * 0.5 - 0.04, PZ); s.cur.rotation.set(0, 0, an); }
    s.dots.count = n; s.dots.instanceMatrix.needsUpdate = true; on(s.dots, n > 0);
    [[21.75, 23.75], [23.9, 26.2], [26.6, 28.75], [28.9, 30.75]].forEach(([a, b], i) => stamp(s.cap[i], solo ? t : -1, a, b));
  }

  // ---------- l'argent
  const K = C.cash, PX = 0.52, BY = -2.85; let coin = null;
  function makeCash() {
    const g = new T.Group(); Eng.scene.add(g); const b = new RBox(9, 3).set(2 * K.rad, 2 * K.rad, K.th, K.rad, 0.045), N = K.n + 99, s = { g, m: new T.InstancedMesh(b.g, M.coin, N) }; s.m.frustumCulled = false; g.add(s.m); s.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3);
    const raw = atob(BAKED.coins.b64), by = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) by[i] = raw.charCodeAt(i); s.d = new Int16Array(by.buffer);
    // du tas vers les colonnes : les pièces de gauche vont à gauche
    const F = BAKED.coins.F, L = Array.from({ length: K.n }, (_, i) => { const o = ((F - 1) * K.n + i) * 7; return { i, x: s.d[o], y: s.d[o + 1] }; }).sort((a, b) => a.x - b.x); s.to = []; let k = 0; K.cat.forEach(([nm, v], c) => { const n = v / K.unit, part = L.slice(k, k + n).sort((a, b) => a.y - b.y); part.forEach((p, j) => (s.to[p.i] = { c, j, n })); k += n; });
    s.cx = (c) => -6 + 3 * c; s.cell = (c, j) => [s.cx(c) + ((j % 5) - 2) * PX, BY + (Math.floor(j / 5) + 0.5) * PX];
    s.lab = K.cat.map(([nm], c) => line(nm, 0.56, M.white, g, s.cx(c), BY - 0.72)); s.val = K.cat.map(([nm, v], c) => line(v + " €", 0.6, M.white, g, s.cx(c), BY + Math.ceil(v / 50) * PX + 0.2)); s.c1 = line(C.say.c1, 0.78, M.white, g, 2.55, 2.55);
    s.num = Array.from({ length: 12 }, (_, i) => { const v = 90 * (i + 1); return line((v >= 1000 ? "1 0" + (v - 1000) : v) + " €", 2.3, M.white, g, 4.25, 3.95, 1); }); s.an = Array.from({ length: 12 }, (_, i) => line(i === 11 ? "par an" : i + 1 + " mois", 1.05, M.white, g, 4.25, 2.75, 1)); s.c3 = line("Plus d’un loyer et demi.", 0.66, M.white, g, 4.25, 1.78, 1); return s;
  }
  function cash(t, solo) {
    const s = S.cash, F = BAKED.coins.F, tt = t - K.t, f = cl(tt * 60, 0, F - 1.001), i0 = Math.floor(f), fr = f - i0, D = s.d, mm = s.m, so = K.sort, small = 0.235 / K.rad; let n = 0; const O = lin(C.col.orange), Wt = lin(C.col.white); const p = new T.Vector3(), q = new T.Quaternion(), q2 = new T.Quaternion(), sc = new T.Vector3(), blow = solo ? t - 40.5 : -1;
    const put = (x, y, z, r, k) => { if (blow > 0) { const d = Math.hypot(x, y) + 0.01, a = Math.max(0, blow - d * 0.008); x += (x / d) * a * 26; y += (y / d) * a * 26; z += 9 * a - 10 * a * a; q.setFromEuler(e0.set(a * 9 * h2(n, 2), a * 9 * h2(n, 3), 0)); } mt.compose(p.set(x, y, Math.max(z, 0.05)), q, sc.setScalar(r)); mm.setMatrixAt(n, mt); mm.instanceColor.setXYZ(n, mix(O.x, Wt.x, k), mix(O.y, Wt.y, k), mix(O.z, Wt.z, k)); n++; };
    const hl = solo ? out(u(t, 36.5, 36.7)) : 1;
    if (tt > 0.2 && blow < 1) for (let i = 0; i < K.n; i++) { if (tt < BAKED.coins.born[i]) continue; const a = (i0 * K.n + i) * 7, b = a + K.n * 7, r = (o, k) => D[o + k] / 32767; q.set(r(a, 3), r(a, 4), r(a, 5), r(a, 6)); q2.set(r(b, 3), r(b, 4), r(b, 5), r(b, 6)); q.slerp(q2, fr).normalize(); let x = 16 * mix(r(a, 0), r(b, 0), fr), y = 16 * mix(r(a, 1), r(b, 1), fr), z = 16 * mix(r(a, 2), r(b, 2), fr);
      const to = s.to[i], st = so + to.c * 0.07 + to.j * (0.32 / to.n), k = u(t, st, st + 0.42), e = io(k); if (k > 0) { const [X, Y] = s.cell(to.c, to.j); x = mix(x, X, e); y = mix(y, Y, e); z = mix(z, K.th * small * 0.5, e) + Math.sin(PI * e) * 1.7; q.slerp(q2.set(0, 0, 0, 1), e); }
      put(x, y, z, mix(1, small, e), to.c === 4 ? 0 : hl * e); }
    if (t > K.year && blow < 1) for (let k = 0; k < 99; k++) { const j = k + 9, mth = Math.floor(j / 9), ta = K.year + mth * 0.125, a = u(t, ta - 0.16, ta); if (a <= 0) continue; const [X, Y] = s.cell(4, j); q.set(0, 0, 0, 1); put(X, Y, K.th * small * 0.5 + (1 - a) * 5, small * (0.4 + 0.6 * a), 0); }
    mm.count = n; mm.instanceMatrix.needsUpdate = true; mm.instanceColor.needsUpdate = true; on(mm, n > 0); const en = 40.45;
    s.lab.forEach((o, c) => stamp(o, solo ? t : -1, so + 0.35 + c * 0.07, en)); s.val.forEach((o, c) => stamp(o, solo ? t : -1, so + 0.7 + c * 0.07, c === 4 ? K.year : en)); stamp(s.c1, solo ? t : -1, 36.4, K.year);
    s.num.forEach((o, i) => stamp(o, solo ? t : -1, K.year + i * 0.125, i === 11 ? en : K.year + (i + 1) * 0.125, 0)); s.an.forEach((o, i) => stamp(o, solo ? t : -1, K.year + i * 0.125, i === 11 ? en : K.year + (i + 1) * 0.125, 0)); stamp(s.c3, solo ? t : -1, K.year + 1.75, en);
  }

  // ---------- la musique
  const Z = C.song, CP = 0.92, BW = 15.4, BH = 8.1, BD = 0.6;
  function makeSong() { const g = new T.Group(); Eng.scene.add(g); const s = { g, board: pillMesh(M.field, g, 20, 6), head: pillMesh(M.orange, g, 10, 6) }; s.board.shape(BW, BH, BD, 1.05, 0.24); const b = new RBox(10, 4).set(0.76, 0.76, 0.3, 0.38, 0.1); s.m = new T.InstancedMesh(b.g, M.coin, 128); s.m.frustumCulled = false; g.add(s.m); s.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(384).fill(1), 3); return s; }
  const bar = (t) => cl(Math.floor((t - Z.t) / 2), 0, Z.bars - 1);
  function song(t, solo) {
    const s = S.song, a = t - Z.t; on(s.board, !solo || a >= 0); s.board.position.set(0, 0, BD / 2 - (solo ? 0 : 0)); const st = a / Z.step, O = lin(C.col.orange), Gy = lin("#DCD6CB"), b = bar(t), pb = Math.max(0, b - 1), into = a - b * 2, hits = []; if (a < -0.05) { on(s.m, false); on(s.head, false); return; } on(s.m, true);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 16; c++) for (let bb = b; bb >= pb; bb--) if (Z.pat[bb][r][c] === "x") { const q = a - (bb * 2 + c * Z.step); if (q >= 0 && q < 0.9) hits.push([r, c, q, r === 7 ? 1.5 : r === 6 ? 1.1 : 0.7]); if (q >= 0) break; }
    const X = (c) => (c - 7.5) * CP, Y = (r) => (3.5 - r) * CP; let n = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 16; c++) { const nw = Z.pat[b][r][c] === "x", od = b > 0 && Z.pat[b - 1][r][c] === "x", wait = c * 0.012 + r * 0.01, k = u(into, wait, wait + 0.18), first = b === 0; const born = first ? back(u(a, c * Z.step - 0.02, c * Z.step + 0.16), 2) : 1; let lvl = first ? (nw ? 1 : 0) : od === nw ? +nw : mix(+od, +nw, k); let z = 0, s1 = mix(0.36, 1, lvl); if (od !== nw && !first) s1 *= 1 + 0.35 * Math.sin(PI * k);
      let own = 9; hits.forEach(([hr, hc, q, p]) => { const dx = (hc - c) * CP, dy = (hr - r) * CP, d = Math.sqrt(dx * dx + dy * dy); if (d < 0.01) own = Math.min(own, q); else if (d < 6) { const w = q - d * 0.045; if (w > 0) z += p * 0.42 * Math.exp(-d * 0.42) * Math.exp(-w * 7) * Math.sin(Math.min(w * 22, PI)); } }); if (own < 9) { const jump = own < 0.42 ? 2 * 4 * (own / 0.42) * (1 - own / 0.42) : 0.22 * Math.abs(Math.sin((own - 0.42) * 12)) * Math.exp(-(own - 0.42) * 9); z += jump; s1 *= 1 + 0.22 * kick(own, 9); }
      mt.makeScale(Math.max(1e-4, s1 * born), Math.max(1e-4, s1 * born), Math.max(1e-4, mix(0.35, 1, lvl) * born)).setPosition(X(c), Y(r), BD + z + 0.15 * mix(0.35, 1, lvl)); s.m.setMatrixAt(n, mt); const fl = own < 9 ? kick(own, 10) * 0.28 : 0; s.m.instanceColor.setXYZ(n, mix(mix(Gy.x, O.x, lvl), 1, fl), mix(mix(Gy.y, O.y, lvl), 1, fl), mix(mix(Gy.z, O.z, lvl), 1, fl)); n++; }
    s.m.instanceMatrix.needsUpdate = true; s.m.instanceColor.needsUpdate = true; const phx = a >= 0 ? (st % 16) : 0; if (on(s.head, a > 0.0)) { s.head.shape(0.26, BH + 0.7, 0.3, 0.13, 0.13); s.head.position.set(X(phx), 0, BD + 0.62); } return X(phx);
  }

  // ---------- caméra : images clés, chacune avec sa durée
  const cams = [ // [arrivée, durée, réglages, courbe]
    [-1, 0, { x: 0, y: 0, z: 0.5, w: 16.6, tilt: 0.4, az: 0 }], [1.55, 0.5, { tilt: 0.3 }, io], [3.0, 0.45, { tilt: 0.42, w: 16.2 }, io], [5.35, 0.75, { z: 0, w: 16.4, tilt: 0.36 }, io],
    [7.25, 0.7, { y: -6, tilt: 0.4 }, io], [13.0, 0.5, { y: 0, tilt: 0.36 }, io], [18.6, 0.55, { z: 0.5, w: 16, tilt: 0.42 }, io],
    [21.6, 0.8, { x: 1.35, y: 1.15, z: 1.2, w: 10.2, tilt: 0.36 }, io], [24.15, 0.7, { x: 1.5, y: 0.45, w: 12.6 }, io], [26.9, 0.9, { x: 0, y: -0.05, z: 0, w: 16.6, tilt: 0.38 }, io], [31.3, 0.5, { z: 0.5, w: 16, tilt: 0.42 }, io],
    [33.8, 0.75, { y: 1.0, z: 0.6, w: 17.6, tilt: 0.5 }, io], [36.0, 0.7, { y: 0, z: 0, w: 16.6, tilt: 0.3 }, io], [38.0, 0.95, { y: 2.35, x: 0, w: 23.5, tilt: 0.24 }, io2], [40.5, 0.55, { y: 0, z: 0.5, w: 16, tilt: 0.42 }, io], [42.05, 0.4, { w: 17.2, tilt: 0.4, z: 0.6 }, io] ];
  function camera(t, dx, head) {
    const c = { ...cams[0][2] }; for (let i = 1; i < cams.length; i++) { const [at, d, v, e] = cams[i]; const k = e(u(t, at - d, at)); if (k <= 0) break; for (const n in v) c[n] = mix(c[n], v[n], k); }
    c.shadow = 1; if (t >= 44 && t < 50) { // la musique : trois angles, coupés sur la mesure
      if (t < 46) { const k = (t - 44) / 2; Object.assign(c, { x: mix(-4.2, 2.6, k), y: -1.2, z: 0.6, w: mix(9.5, 10.5, k), tilt: 1.02, az: mix(-0.5, -0.32, k), shadow: 1.7 }); }
      else if (t < 48) { const k = (t - 46) / 2; Object.assign(c, { x: mix(-3.4, 3.8, k), y: 0.7, z: 0.6, w: 11, tilt: 0.92, az: mix(0.62, 0.42, k), shadow: 1.6 }); }
      else { const k = io2(u(t, 48, 50)); Object.assign(c, { x: 0, y: mix(-0.6, 0, k), z: 0.6, w: mix(13, 16.4, k), tilt: mix(0.98, 0.4, k), az: mix(-0.12, 0, k), shadow: mix(1.7, 1, k) }); } }
    if (t >= 50) { const k = io(u(t, 50, 51.6)), k2 = io(u(t, 52.3, 53.5)), k3 = io(u(t, 54.1, 55)), k4 = io(u(t, 55.8, 56.6)); Object.assign(c, { x: mix(8, 0, k), y: mix(-4.5, 0, k), z: mix(0.6, 0, k), w: mix(mix(mix(mix(16.4, 32.4, k), 43, k2), 40, k3), 40, k4), tilt: mix(0.4, 0.3, k), az: 0, shadow: 1 }); if (t > 53.4) c.tilt = mix(0.3, 0.42, io(u(t, 53.4, 54))); }
    c.x += dx || 0; return c;
  }
  const flood = (a, b, x = 0, y = 0, r = -1) => { ground.uniforms.uG0.value.copy(a); ground.uniforms.uG1.value.copy(b); ground.uniforms.uIris.value.set(x, y, r, 0); };

  function init(canvas) {
    Eng.init(canvas); const c = C.col; M = { field: solid(c.white, { back: c.orange }), white: solid(c.white), ink: solid(c.ink, { gloss: 0.8 }), orange: solid(c.orange), coin: solid("#FFFFFF", { gloss: 0.7 }), whiteFlat: solid(c.white, { gloss: 0, lift: 0.1 }) };
    { const raw = atob(EARTH.b64), by = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) by[i] = raw.charCodeAt(i); const tx = new T.DataTexture(by, EARTH.w, EARTH.h, T.RedFormat, T.UnsignedByteType); tx.minFilter = tx.magFilter = T.LinearFilter; tx.wrapS = T.RepeatWrapping; tx.unpackAlignment = 1; tx.needsUpdate = true; M.earth = Eng.earth(c.white, c.land, tx); }
    S.ground = mesh(new T.PlaneGeometry(900, 900), ground, Eng.scene); { const a = U.uSM.value, b = U.uSW.value; U.uSM.value = U.uSW.value = null; S.homeMat = ground.clone(); U.uSM.value = a; U.uSW.value = b; } for (const k in U) S.homeMat.uniforms[k] = U[k]; S.homeMat.uniforms.uG0.value = lin(c.home); S.homeMat.uniforms.uG1.value = lin(c.song); S.home = mesh(new T.PlaneGeometry(900, 900), S.homeMat, Eng.scene); S.home.position.z = -3.2;
    ["game", "grav", "cash", "song"].forEach((k, i) => ground.uniforms["uT" + i].value.copy(lin(c[k])));
    S.field = makeField(); S.cur = pillMesh(M.orange, Eng.scene, 14, 8); S.game = makeGame(); S.grav = makeGrav(); S.cash = makeCash(); S.song = makeSong();
    S.slab = pillMesh(Eng.slabMat, Eng.scene, 24, 8); S.fly = {}; for (const k of ["game", "grav"]) { const g = new T.Group(); Eng.scene.add(g); S.fly[k] = S.field.txt[k].letters.map((l) => l.m && mesh(l.m.geometry, M.ink, g)); S.fly[k].g = g; }
    ready = true;
  }

  const SZ = { who: [14.4, 4.7], game: [14.6, 3.1], bug: [14.2, 2.6], grav: [14.2, 2.6], cash: [14.2, 2.6], song: [14.2, 2.8] }, hx = {};
  function render(t) {
    if (!ready) return; const { game: g, grav: gr, cash: ca, song: so } = S, col = Object.fromEntries(Object.entries(C.col).map(([k, v]) => [k, (hx[k] = hx[k] || lin(v))])), fin = t >= C.fin.out; let F = null, cu = null, cam = null, kx = 0, ky = 0;
    [g, gr, ca, so].forEach((o) => { on(o.g, false); o.g.position.set(0, 0, 0); o.g.rotation.set(0, 0, 0); o.g.scale.set(1, 1, 1); }); on(S.slab, false); on(S.home, false); on(S.ground, true); on(S.fly.game.g, false); on(S.fly.grav.g, false); const m = C.msg, press = (ts) => -0.32 * (t > ts - 0.08 ? Math.sin(PI * u(t, ts - 0.08, ts + 0.16)) : 0), iris = (ts, R = 21) => R * io2(u(t, ts, ts + 0.7));

    if (t < 5.2) { // A : « t’es qui ? » -> « Claude. » -> « fais-moi un jeu »
      flood(col.home, col.game, 0, 0, t < m.game.send ? -1 : iris(m.game.send)); const f1 = io(u(t, 1, 1.5)), f2 = io(u(t, 2.55, 3.0)), k = io(u(t, 2.5, 3.0)); const flip = PI * (f1 + f2), q = u(t, 4.58, 5.2), e = io(q);
      F = { w: mix(mix(SZ.who[0], SZ.game[0], k), G.pw, e), h: mix(mix(SZ.who[1], SZ.game[1], k), G.ph, e), d: mix(1.1, 0.62, e), y: mix(0, G.py, e), z: press(1) + press(m.game.send), flip: flip % (2 * PI), key: t < 1.3 ? "who" : t > 2.7 && t < m.game.send + 0.1 ? "game" : null, side: "name", f: mix(0.42, 0.26, e) }; if (t >= 3.0) F.flip = 0;
      if (t < 1.02) cu = cursorAt(t, "who", 0, 0, 1.1 + F.z); else if (t > 2.98 && t < 4.6) cu = cursorAt(t, "game", 0, 0, 1.1 + F.z); }
    if (t >= 4.6 && t < 6.02) { const c0 = cursorAt(4.55, "game", 0, 0, 1.1), k = u(t, 4.6, 6.0), b = io(u(t, 4.6, 4.85)); cu = { ...c0, x: mix(c0.x, G.W - G.r, io2(u(t, 4.7, 6))), y: mix(c0.y, -0.06, k), z: mix(1.1, 0, k) + 4 * 3.4 * k * (1 - k), b, show: 1 }; }
    if (t >= 4.6 && t < 5.45) { on(S.fly.game.g, true); const tx = S.field.txt.game; let bi = 0; tx.letters.forEach((l, i) => { if (!l.m) return; const b = g.br[bi++], o = S.fly.game[i], a = 4.6 + i * 0.012, k = u(t, a, a + 0.62), e = io(k), w = GLYPHS.disp.g[l.ch].w; o.material = k > 0.5 ? M.white : M.ink; const land = t - a - 0.62; putLetter(o, mix(l.w, b.w, e), mix(l.x + l.w / 2, b.x + b.w / 2, e), mix(-0.01 * tx.size, b.y + 0.3 * G.size, e), mix(1.1, 0, e) + Math.sin(PI * k) * 3.4, mix(tx.size, G.size, e), 0, Math.sin(PI * k) * 0.001 + PI * 2 * e, 0, land > 0 ? 1 - 0.3 * kick(land, 14) * Math.cos(land * 40) : 1); }); }

    if (t >= 5.2 && t < 18.75) { // B : le jeu, le bug, la correction, la vraie partie
      if (t >= 5.2) flood(col.home, col.game, 0, 0, 60); on(g.g, true); const r = game(t, true); kx = r.shake * 0.05 * Math.sin(t * 90); ky = r.shake * 0.05 * Math.cos(t * 77);
      const fy = -8.5; if (t > 6.5 && t < 13) { const fl = PI * io(u(t, m.bug.send, m.bug.send + 0.5)); F = { x: 0, y: fy, w: SZ.bug[0], h: SZ.bug[1], d: 1, z: press(m.bug.send) - 0.22 * kick(t - G.fix, 14) * (t > G.fix), flip: fl, key: "bug", side: "code" }; }
      if (t >= G.through + 0.25 && t < 13) { // la balle perdue tombe dans le champ et devient le curseur ; plus tard, retour arrière
        const c1 = cursorAt(7.3, "bug", 0, fy, 1), path = (k) => { const e = k, x0 = -1.89 - 0.0, y0 = -3.975, X = (1 - e) ** 2 * x0 + 2 * e * (1 - e) * -5.6 + e * e * c1.x, Y = (1 - e) ** 2 * y0 + 2 * e * (1 - e) * -5.6 + e * e * c1.y; return { ...c1, x: X, y: Y, z: mix(0, 1, u(e, 0.35, 0.8)) + 2.2 * Math.sin(PI * u(e, 0.3, 1)), show: 1 }; };
        if (t < 7.35) { const k = u(t, G.through + 0.25, 7.2); cu = { ...path(k), b: 1 - io(u(t, 7.12, 7.35)) }; } else if (t < m.bug.send + 0.02) cu = cursorAt(t, "bug", 0, fy, 1 + press(m.bug.send)); else if (t >= G.rewind) { const k = u(t, G.rewind, G.rewind + 0.5), e = io2(k); if (e < 0.55) cu = { ...path(1 - e / 0.55), b: 1 }; else { const q = (e - 0.55) / 0.45, a = [-1.89, -3.975], b = [G.W - G.r, -0.06]; cu = { x: mix(a[0], b[0], q), y: mix(a[1], b[1], q), b: 1, show: 1 }; } } } 
      if (t < 13 && t > G.rewind + 0.25) F = null;
      if (t >= G.end) { const k = io(u(t, G.end + 0.05, G.end + 0.55)), px = padAt(G.end); on(g.pad, k <= 0); if (k > 0) F = { x: mix(px, 0, k), y: mix(G.py, 0, k), w: mix(G.pw, SZ.grav[0], k), h: mix(G.ph, SZ.grav[1], k), d: mix(0.62, 1, k), z: 0, key: "grav", f: mix(0.26, 0.42, k) }; const c2 = cursorAt(18.7, "grav", 0, 0, 1), b0 = ballAt(G.end); cu = { ...c2, x: mix(b0.x, c2.x, k), y: mix(yb, c2.y, k), z: mix(0, 1, k) + Math.sin(PI * k) * 1.5, b: 1 - io(u(t, 18.45, 18.7)), show: 1 }; } }

    if (t >= 18.75 && t < 31.0) { // C : la gravité
      flood(col.game, col.grav, 0, 0, t < m.grav.send ? -1 : iris(m.grav.send)); const k = io(u(t, 20.6, 21.05)); if (t < 21.05) { const R2 = 2 * V.R; F = { w: mix(SZ.grav[0], R2, k), h: mix(SZ.grav[1], R2, k), d: mix(1, R2, k), y: mix(0, GY, k), z: press(m.grav.send) + (PZ - V.R) * k, key: t < 20.6 ? "grav" : null, f: mix(0.42, V.R, k) }; }
      if (t < 20.6) cu = cursorAt(t, "grav", 0, 0, 1 + F.z); else if (t < 21.35) { const c0 = cursorAt(20.45, "grav", 0, 0, 1), q = io(u(t, 20.6, 21.35)); cu = { x: mix(c0.x, 0, q), y: mix(c0.y, GY + V.R + 0.45, q), z: mix(1, PZ - 0.2, q) + 2.4 * Math.sin(PI * q), h: mix(c0.h, 0.95, q), w: mix(c0.w, 0.34, q), d: 0.34, rz: -PI * 2 * q, show: 1 }; }
      if (t >= 20.6 && t < 21.4) { on(S.fly.grav.g, true); const tx = S.field.txt.grav; tx.letters.forEach((l, i) => { if (!l.m) return; const a = t - 20.6, o = S.fly.grav[i], d = 0.3 + h1(i, 9) * 0.3, k = u(a, 0, d), cx = l.x + l.w / 2, x = cx * (1 + 0.25 * Math.sin(PI * k)) * (1 - inn(k)), y = mix(0, GY, inn(k)) + h2(i, 12) * 2.2 * Math.sin(PI * k) * 1.0; o.visible = k < 1; o.material = M.ink; putLetter(o, l.w, x, y, mix(1, PZ, k) + 1.2 * Math.sin(PI * k), tx.size, a * 6 * h2(i, 13), a * 6 * h2(i, 14), 0, 1, 1 - 0.75 * inn(k)); }); }
      if (t >= 21.05) { on(gr.g, true); grav(t, true); } }

    if (t >= 31 && t < 40.5) { // D : l’argent
      const k = io(u(t, 31, 31.3)), R2 = 2 * V.R; flood(col.grav, col.cash, 0, 0, t < m.cash.send ? -1 : iris(m.cash.send)); const s = t - m.cash.send; if (s < 0.1) F = { w: mix(R2, SZ.cash[0], k), h: mix(R2, SZ.cash[1], k), d: mix(R2, 1, k), y: mix(GY, 0, k), z: mix(PZ - V.R, 0, k) + press(m.cash.send), key: "cash", f: mix(V.R, 0.42, k) };
      else if (s < 2.2) { const e = io(u(s, 0.1, 0.42)), v = u(s, 0.3, 1.55), x = mix(-4.6, 4.6, v) * u(s, 0.1, 0.34), o = inn(u(s, 1.6, 2.15)); F = { w: mix(SZ.cash[0], 5.2, e), h: mix(SZ.cash[1], 2, e), d: mix(1, 1.1, e), x: x - 2.0 * e + 6 * o, y: 1.3 * e + 9 * o, z: 5.3 * e + 5 * o + 0.12 * Math.sin(s * 40) * (s > 0.3 && s < 1.55), ry: 0.62 * e, rz: -0.22 * e, key: s < 0.16 ? "cash" : null }; }
      const c0 = cursorAt(31.24, "cash", 0, 0, 1); if (t < 31.3) { const [bx, by] = thr(2, 31 - V.throws[2].t), q = io(u(t, 31, 31.28)); cu = { ...c0, x: mix(bx, c0.x, q), y: mix(by + GY, c0.y, q), z: mix(PZ - 0.24, 1, q) + 1.5 * Math.sin(PI * q), b: 1 - io(u(t, 31.15, 31.3)), r: 0.24, show: 1 }; } else if (s < 0.1) cu = cursorAt(t, "cash", 0, 0, 1 + press(m.cash.send));
      if (s > 0.1) { on(ca.g, true); cash(t, true); } }

    if (t >= 40.3 && t < 50) { // E : la musique
      const s = t - m.song.send; flood(col.cash, col.song, 0, 0, s < 0 ? -1 : 21 * io2(u(s, 0, 0.42))); if (t >= 40.5 && t < 41.5) { on(ca.g, true); cash(t, true); }
      if (s < 0) { const k = u(t, 40.3, 40.5), q = t - 40.5; F = { w: SZ.song[0], h: SZ.song[1], d: 1, z: 13 * (1 - k * k) + press(m.song.send) + (q > 0 ? 0.5 * Math.abs(Math.sin(q * 16)) * Math.exp(-q * 9) : 0), key: "song", sc: 1 }; if (t > 40.5) cu = cursorAt(t, "song", 0, 0, 1 + F.z); }
      else { on(so.g, true); song(t, true); const k = back(u(s, 0, 0.27), 1.1); if (s < 0.27) { on(so.board, false); F = { w: mix(SZ.song[0], BW, k), h: mix(SZ.song[1], BH, k), d: mix(1, BD, cl(k)), r: mix(SZ.song[1] / 2, 1.05, cl(k)), f: mix(0.42, 0.24, cl(k)) }; } } }

    if (fin) { // F : les quatre d’un coup, puis le monde redevient un champ
      const fl1 = io(u(t, 53.4, 54.0)), fl2 = io(u(t, 55.9, 56.45)), sh = io(u(t, 53.45, 54.1)); on(S.ground, false); on(S.home, true); on(S.slab, true); const w = mix(32, 34, sh), h = mix(18, 12.5, sh), d = mix(1.2, 2.4, sh); S.slab.shape(w, h, d, mix(0.9, h / 2, sh), mix(0.35, 1, sh)); const fz = Math.sin(PI * fl1) * 9.5 + Math.sin(PI * fl2) * 7, imp = 0.35 * (kick(t - 54, 12) * (t > 54) + kick(t - 56.45, 12) * (t > 56.45)); S.slab.position.set(0, 0, -d / 2 + fz - imp + 1.2 * sh); S.slab.rotation.set(-PI * (fl1 + fl2), 0, 0); Eng.slabMat.uniforms.uTop.value = t > 53.7 ? 1 : 0;
      if (fl1 < 0.5) { const T0 = t - 50; [[g, -8, 4.5, () => game(13.5 + T0, false), 50.5, 53], [gr, 8, 4.5, () => grav(27.4 + T0, false), 50.25, 53.0625], [ca, -8, -4.5, () => cash(33.25 + T0, false), 50.375, 53.125], [so, 8, -4.5, () => song(t, false), 0, 53.1875]].forEach(([o, x, y, fn, a, b]) => { const k = (a ? back(u(t, a, a + 0.3), 1.6) : 1) * (1 - inn(u(t, b, b + 0.22))); if (!on(o.g, k > 0.001 && t >= a)) return; fn(); o.g.position.set(x, y, 0.001); o.g.scale.setScalar(k); });
      const ry = 34 * (1 - io2(u(t, 50, 51.1))) - 1; Eng.slabMat.uniforms.uIris.value.set(8, -4.5, ry, 0); S.homeMat.uniforms.uIris.value.set(8, -4.5, ry, 0); }
      const e = S.endG || (S.endG = (() => { const p = new T.Group(); Eng.scene.add(p); const x = text(C.say.end, { size: 9, mat: M.white }); x.position.set(0, -0.36 * 9, 0); p.add(x); return p; })()); const ang = PI * (fl1 + fl2); if (on(e, fl1 > 0.35 && fl2 < 0.65)) { e.position.set(0, 0, S.slab.position.z); e.rotation.set(-ang + PI, 0, 0); e.children[0].position.z = d / 2; }
      if (t >= 56.35) cu = { x: -12.6, y: 0, z: S.slab.position.z + d / 2, h: 6.4, w: 1.05, d: 1.1, show: t < 57 ? out(u(t, 56.4, 56.55)) : t < 57.4 ? 0 : 1 }; } else if (S.endG) on(S.endG, false);

    setField(t, F); if (cu) setCursor(S.cur, cu); else on(S.cur, false); cam = camera(t); cam.x += kx; cam.y += ky; view(cam); draw(cam.w > 25 ? 1.2 : 1.7);
  }
  window.Film = { init, render, S, M };
})();
