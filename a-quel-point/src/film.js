// Moteur du film : render(t) dessine l'image à t secondes, sans mémoire d'une image à l'autre.
window.Film = (() => {
  const W = 1920, H = 1080, ASP = W / H, M = 96;
  const BPM = 120, SPB = 60 / BPM, b = (n) => n * SPB;
  const C = { ice: "#D6DFE3", iceInk: "#0E2430", blue: "#2391D2", white: "#F7FBFD", red: "#FF4322", cream: "#FFF1DE",
    dark: "#120A08", darkInk: "#FFE2C4", peri: "#8EA6FF", ultra: "#0B1E8C", yellow: "#FFD400", ink: "#0A0A0A", paperRed: "#E0220A" };
  const lin = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.substr(i, 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const L = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, lin(v)]));

  // ---- maths
  const clamp = (x, a = 0, z = 1) => Math.min(z, Math.max(a, x)), lerp = (a, z, k) => a + (z - a) * k;
  const E = { lin: (k) => k, in2: (k) => k * k, in3: (k) => k ** 3, in5: (k) => k ** 5, out2: (k) => 1 - (1 - k) ** 2, out3: (k) => 1 - (1 - k) ** 3, out5: (k) => 1 - (1 - k) ** 5,
    io: (k) => k * k * (3 - 2 * k), io3: (k) => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, io5: (k) => k < .5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2,
    expo: (k) => k >= 1 ? 1 : 1 - 2 ** (-10 * k), back: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2,
    spring: (k) => k <= 0 ? 0 : 1 - Math.exp(-6.2 * k) * Math.cos(11 * k) };
  const seg = (t, a, z, e = E.io, x = 0, y = 1) => lerp(x, y, e(clamp((t - a) / (z - a))));

  // ---- repères (en temps de 0,5 s)
  const T = { push: b(5), zero: b(6), rise0: b(12), c0: b(14), rise1: b(18), c100: b(20), rise2: b(23.5), dark: b(25), iron: b(26), rise3: b(31), sun: b(32),
    dive: b(39), core: b(40), clear: b(46), hush: b(47), hit: b(48), rise5: b(52.5), planck: b(54), hole: b(57), fall: b(60.5), out: b(62), land: b(64), last: b(67), end: b(72) };

  let gl, tc, tx, texT, progs = {}, fbo = {}, vao, FONT = {};
  const FAM = [["wide", "ArchivoWide"], ["norm", "ArchivoNorm"], ["cond", "ArchivoCond"], ["xcond", "ArchivoXCond"]];

  // ---- typographie : chiffres à chasse fixe, le nombre remplit la largeur
  function measureFonts() {
    for (const [k, f] of FAM) { tx.font = `900 200px ${f}`; const adv = {}; for (const c of "0123456789-−,°C.? ") adv[c] = tx.measureText(c).width / 200;
      adv.d = Math.max(...[..."0123456789"].map((c) => adv[c])); FONT[k] = { fam: f, adv }; }
  }
  const adv = (F, c) => c === " " ? .17 : /\d/.test(c) ? F.adv.d : c === "°" ? F.adv[c] * .98 : F.adv[c];
  const wid = (F, s) => [...s].reduce((a, c) => a + adv(F, c), 0);
  function fit(s, maxW, maxCap) { let best = null;
    for (const [k] of FAM) { const F = FONT[k], z = Math.min(maxW / wid(F, s), maxCap / .686); if (!best || z > best.z * 1.02) best = { F, z, w: wid(F, s) * z }; }
    return best; }
  function group(n) { const s = Math.round(n).toLocaleString("fr-FR", { useGrouping: false, maximumFractionDigits: 0 }); let o = ""; for (let i = 0; i < s.length; i++) { if (i && (s.length - i) % 3 === 0) o += " "; o += s[i]; } return o; }

  // o : x, y (ligne de base), rise(i) 0..1, scale, alpha
  function line(s, f, x, y, o = {}) {
    const { F, z } = f; tx.font = `900 ${z}px ${F.fam}`; tx.textBaseline = "alphabetic"; tx.textAlign = "center"; let cx = x, i = 0; const cap = z * .686;
    for (const c of s) { const a = adv(F, c) * z; const k = o.rise ? o.rise(i) : 1;
      if (c !== " " && k > 0) { if (k < 1) { tx.save(); tx.beginPath(); tx.rect(cx - z, y - cap * 1.32, a + 2 * z, cap * 1.32 + z * .16); tx.clip(); tx.fillText(c, cx + a / 2, y + (1 - k) * cap * 1.5); tx.restore(); } else tx.fillText(c, cx + a / 2, y); }
      cx += a; if (c !== " ") i++; }
  }

  // ---- le thermomètre
  const LV = [-273.15, 0, 100, 1538, 5500, 15e6, 5.5e12];
  function value(t) {
    if (t < T.rise0) return "−273,15"; if (t < T.c0) { const v = lerp(-273.15, 0, E.in2(seg(t, T.rise0, T.c0 - .04, E.lin))); return v < -.5 ? "−" + group(-v) : "0"; }
    if (t < T.rise1) return "0"; if (t < T.c100) return group(lerp(0, 100, seg(t, T.rise1, T.c100 - .04, E.in2)));
    if (t < T.rise2) return "100"; if (t < T.iron) return group(100 * (15.38 ** seg(t, T.rise2, T.iron - .04, E.lin)));
    if (t < T.rise3) return "1 538"; if (t < T.sun) return group(1538 * ((5500 / 1538) ** seg(t, T.rise3, T.sun - .04, E.lin)));
    if (t < T.dive) return "5 500"; if (t < T.core) return group(5500 * ((15e6 / 5500) ** seg(t, T.dive, T.core - .04, E.lin)));
    if (t < T.hit) return "15 000 000"; if (t < T.hit + .5) return group(15e6 * ((5.5e12 / 15e6) ** seg(t, T.hit, T.hit + .46, E.lin)));
    if (t < T.rise5) return "5 500 000 000 000"; return group(5.5e12 * (10 ** (seg(t, T.rise5, T.planck, E.lin) * 5.6)));
  }
  const PG = ["141", "678", "400", "000", "000", "000", "000", "000", "000", "000", "000", "°C"];

  // point du « ? » et point final, en pixels
  const Q = { x: 1548, y: 984, z: 1130 }, END = { x: M, y1: 520, y2: 770 };
  let endFit, endDot;
  const px2u = (x, y) => [(x - W / 2) / (H / 2), (H / 2 - y) / (H / 2)];

  function drawText(t) {
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = "source-over"; tx.fillStyle = "#000"; tx.fillRect(0, 0, W, H); tx.fillStyle = "#fff"; let mode = "";
    if (t < T.zero + .3) { // la question
      const k = seg(t, T.push, T.push + .55, E.in3); const B = ballQ(); const s = 1 + k * 5;
      if (k < 1) { tx.save(); tx.translate(B.px * (1 - 0) - k * 0, B.py); tx.scale(s, s); tx.translate(-B.px, -B.py);
        const F = FONT.cond, z = 242; tx.textAlign = "left"; tx.font = `900 ${z}px ${F.fam}`; tx.textBaseline = "alphabetic";
        const rows = [["À quel", 0], ["point", b(.5)], ["je suis", b(1)], ["chaud", b(1.5)]]; rows.forEach(([r, d], i) => { const kk = i === 0 ? 1 : E.expo(clamp((t - d) / .4)); if (t < d) return; const y = 279 + i * 235;
          tx.save(); tx.beginPath(); tx.rect(0, y - z * .93, 1300, z * 1.17); tx.clip(); tx.fillText(r, M - 10, y + (1 - kk) * z * 1.1); tx.restore(); });
        const q = clamp((t - b(1.5)) / b(.5)); if (q > 0) { const dy = q < 1 ? -(1 - q * q) * 1150 : -26 * Math.abs(Math.sin((t - b(2)) * 11)) * Math.exp(-(t - b(2)) * 8);
          tx.save(); tx.beginPath(); tx.rect(1000, -2000, 1400, 2000 + Q.y - Q.z * .205 + dy); tx.clip(); tx.font = `900 ${Q.z}px ${FONT.norm.fam}`; tx.textAlign = "center"; tx.fillText("?", Q.x, Q.y + dy); tx.restore(); }
        tx.restore(); }
    }
    if (t >= T.zero && t < T.planck && !(t >= T.clear + .35 && t < T.hit)) {
      const s = value(t) + " °C"; const cap = t < T.c0 ? 420 : t < T.sun ? 500 : 420; const f = fit(s, W - 2 * M, cap); let y = 984;
      if (t >= T.dive - .001 && t < T.core) f.z = f.z; let rise;
      if (t >= T.hit && t < T.hit + 1) rise = null;
      const o = {}; if (t < T.zero + 1) o.rise = (i) => t >= T.zero ? 1 : 0;
      if (t >= T.clear && t < T.hit) { const k = seg(t, T.clear, T.clear + .35, E.in3); o.rise = (i) => 1 - k; }
      line(s, f, M - f.z * .03, y, o);
    }
    if (t >= T.planck && t < T.out) {
      const rows = ["000 000 000"]; const f = { F: FONT.cond, z: 0 }; const gap = 34, cap = (H - 2 * 52 - 3 * gap) / 4; f.z = cap / .686; const mx = (W - wid(f.F, rows[0]) * f.z) / 2; const gw = wid(f.F, "000 ") * f.z;
      PG.forEach((g, i) => { const t0 = T.planck + i * b(.25); if (t < t0) return; const k = E.expo(clamp((t - t0) / .22)); const s = lerp(1.55, 1, k); const r = Math.floor(i / 3), c = i % 3; const x = mx + c * gw, y = 52 + cap + r * (cap + gap), w = wid(f.F, "000") * f.z;
        tx.save(); tx.translate(x + w / 2, y - cap / 2); tx.scale(s, s); tx.translate(-x - w / 2, -y + cap / 2); line(g, f, x, y); tx.restore(); });
    }
    if (t >= T.out) { const rise = (t0) => (i) => E.expo(clamp((t - t0 - i * .022) / .5));
      const put = (s, y, t0) => { const f = endFit; tx.font = `900 ${f.z}px ${f.F.fam}`; tx.textAlign = "left"; tx.textBaseline = "alphabetic"; let x = END.x - f.z * .05; const cap = f.z * .686; [...s].forEach((c, i) => { const k = rise(t0)(i); if (k > 0) { tx.save(); tx.beginPath(); tx.rect(x - 200, y - cap * 1.36, 700, cap * 1.36 + f.z * .24); tx.clip(); tx.fillText(c, x, y + (1 - k) * cap * 1.7); tx.restore(); } x += tx.measureText(c).width - f.z * (c === "f" ? .026 : .012); }); };
      put("Échauffement", END.y1, T.out + .3); put("terminé", END.y2, T.out + .52); }
  }

  const ballQ = () => { const r = 118; const px = Q.x - 6, py = Q.y - r + 8; const [x, y] = px2u(px, py); return { x, y, r: r / (H / 2), px, py }; };
  // position de la bille : [t, x, y, r, ease]
  const PATH = () => { const q = ballQ(); return [[0, q.x, q.y, q.r], [T.push, q.x, q.y, q.r], [T.zero + .12, .86, .26, .66, E.io5], [T.rise0 + .1, .86, .26, .66], [T.c0 + .1, .03, -.10, .68, E.io3], [T.rise1, .03, -.10, .68],
    [T.c100 + .1, .90, .14, .70, E.io3], [T.rise2, .90, .14, .70], [T.iron, .80, .30, .60, E.io], [T.rise3 + .1, .80, .30, .60], [T.sun - .06, .62, .22, .46, E.in2], [T.sun, .60, .2, .56, E.in3]]; };
  function ball(t) { const P = PATH(); let i = 0; while (i < P.length - 2 && t >= P[i + 1][0]) i++; const a = P[i], z = P[i + 1]; const k = (z[4] || E.lin)(clamp((t - a[0]) / (z[0] - a[0]))); return [1, 2, 3].map((j) => lerp(a[j], z[j], k)); }

  // ---- WebGL
  function program(name, vs, fs) { const p = gl.createProgram(); for (const [ty, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(name + ": " + gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ": " + gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = { l: gl.getUniformLocation(p, a.name), t: a.type }; } return progs[name] = { p, u }; }
  function use(name, v) { const { p, u } = progs[name]; gl.useProgram(p); for (const k in v) { const q = u[k]; if (!q) continue; const x = v[k];
      if (q.t === gl.FLOAT) gl.uniform1f(q.l, x); else if (q.t === gl.FLOAT_VEC2) gl.uniform2fv(q.l, x); else if (q.t === gl.FLOAT_VEC3) gl.uniform3fv(q.l, x); else if (q.t === gl.FLOAT_VEC4) gl.uniform4fv(q.l, x); else gl.uniform1i(q.l, x); } }
  function target(s) { if (fbo[s]) return fbo[s]; const w = W * s, h = H * s, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); const lv = Math.floor(Math.log2(Math.max(w, h))) + 1; gl.texStorage2D(gl.TEXTURE_2D, lv, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("fbo"); return fbo[s] = { t, f, w, h, s }; }
  const full = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  function init(canvas) {
    gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true }); gl.getExtension("EXT_color_buffer_float"); gl.getExtension("OES_texture_float_linear");
    tc = document.createElement("canvas"); tc.width = W; tc.height = H; tx = tc.getContext("2d", { willReadFrequently: true }); measureFonts();
    const S = SHADERS; for (const n of ["WATER", "IRON", "SUN", "HOLE", "FLAT", "POST"]) program(n, S.FULL_VS, S[n]); program("PROTON", S.PROTON_VS, S.PROTON_FS); program("TRACK", S.TRACK_VS, S.TRACK_FS); program("SPARK", S.SPARK_VS, S.SPARK_FS); program("TEXTQ", S.TEXTQ_VS, S.TEXTQ_FS);
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    texT = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    { const F = FONT.norm; tx.font = `900 200px ${F.fam}`; const w = tx.measureText("Échauffement").width / 200 - .012 * 12; const z = (W - 2 * M) / w; endFit = { F, z }; END.y1 = 470; END.y2 = 470 + z * .98; tx.font = `900 ${z}px ${F.fam}`; let x = END.x - z * .05; for (const c of "terminé") x += tx.measureText(c).width - z * .012; const r = z * .135; const [ux, uy] = px2u(x + z * .085 + r, END.y2 - r); endDot = { x: ux, y: uy, r: r / (H / 2) }; }
  }

  // ---- l'image à t
  function render(t) {
    t = clamp(t, 0, T.end - .0001);
    drawText(t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texT); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, tc); gl.generateMipmap(gl.TEXTURE_2D);
    const isCore = t >= T.core && t < T.hit; const F = target(isCore ? 1.5 : 1); gl.bindFramebuffer(gl.FRAMEBUFFER, F.f); gl.viewport(0, 0, F.w, F.h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const [bx, by, br] = ball(t); const base = { uT: t, uRes: [F.w, F.h], uText: 0, uB: [bx, by, br, 1], uKey: 1, uWave: [bx, by, -1], uWallA: L.ice, uInkA: L.iceInk, uWallB: L.ice, uInkB: L.iceInk };
    const post = { uRes: [W, H], uS: 1, uBloom: 0, uBT: .55, uTone: 0, uGrain: .012, uVig: .10, uZoomB: 0, uZC: [bx / ASP * .5 + .5, by * .5 + .5], uDirB: [0, 0], uCa: 0, uSeed: Math.floor(t * 30 + .01) % 97 };
    const vel = (f, h = .008) => (f(t + h) - f(t - h)) / (2 * h);

    if (t < T.dark + .1) {                                        // givre → glace → eau
      const wave = (a) => { const k = seg(t, a, a + .75, E.io3); return [bx, by, -.02 + 3.1 * k]; };
      const u = { ...base }; if (t < T.c100 - .5) { u.uWallB = L.blue; u.uInkB = L.white; u.uWave = wave(T.rise0 + .35); } else { u.uWallA = L.blue; u.uInkA = L.white; u.uWallB = L.red; u.uInkB = L.cream; u.uWave = wave(T.rise1 + .4); }
      const agi = seg(t, T.rise0, T.c0 + 1.2, E.io);
      u.uFrost = 1 - seg(t, T.rise0 + .25, T.c0 + .75, E.io) * 1.0; u.uClear = seg(t, T.c0 + .3, T.c0 + 1.7);
      const bump = (a) => t < a ? 0 : Math.exp(-(t - a) * 2.6);
      u.uWob = u.uClear * (.012 + .030 * bump(T.c0 + 1.05) + .035 * bump(T.c100 - .25) + .012 * seg(t, T.rise1, T.c100));
      u.uBoil = seg(t, T.rise1 + .3, T.c100 + .5) ; u.uSteam = seg(t, T.c100 - .3, T.c100 + .6) * .34 + seg(t, T.rise2 - .15, T.dark - .06, E.in2) * .72;
      const dk = seg(t, T.dark - .04, T.dark + .04, E.lin); u.uSteamCol = [0, 1, 2].map((i) => lerp([.95, .88, .84][i], .012, dk)); u.uShrink = 0;
      if (t < T.push + .8) u.uWob = 0;
      use("WATER", u); full();
      if (t >= T.push && t < T.zero + .3) post.uZoomB = Math.min(.5, Math.abs(vel((s) => Math.log(ball(s)[2]))) * .055);
      if (t < T.rise0) { post.uGrain = .010; post.uSeed = 3; }     // zéro absolu : même le grain est figé
      const vx = vel((s) => ball(s)[0]) * .5 / ASP, vy = vel((s) => ball(s)[1]) * .5; void vx; void vy;
    } else if (t < T.sun) {                                       // fer
      const h = seg(t, T.dark, T.iron + .4, E.io, .26, .62) + seg(t, T.iron + .4, T.iron + 1.6, E.io, 0, .18) + seg(t, T.rise3, T.sun, E.in2, 0, .45);
      use("IRON", { ...base, uWallA: L.red, uInkA: L.cream, uWallB: L.dark, uInkB: L.darkInk, uWave: [bx, by, 9], uKey: 0, uHeat: h, uDrip: seg(t, T.iron + .35, T.iron + 1.4) * (1 - seg(t, T.rise3 + .1, T.sun, E.io)), uSteam: 1 - seg(t, T.dark, T.iron + .7, E.io), uFlash: seg(t, T.sun - .2, T.sun, E.in3) }); full();
      if (t > T.iron) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use("SPARK", { uT: t, uAsp: ASP, uRate: seg(t, T.iron + .2, T.iron + 1.2) * .55 + seg(t, T.rise3, T.sun) * .45, uT0: T.iron + .2, uBurst: seg(t, T.rise3 + .2, T.sun), uB: [bx, by, br, 1] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 420); gl.disable(gl.BLEND); }
      Object.assign(post, { uBloom: .55, uTone: .92, uVig: .14, uGrain: .018 });
    } else if (t < T.core) {                                      // étoile
      const k = E.expo(clamp((t - T.sun) / .9)); const dv = seg(t, T.dive - .25, T.core, E.in5); const r = lerp(.56, 2.02, k) * (1 + .018 * (t - T.sun)) * (1 + dv * 7);
      const cx = lerp(.60, .14, k) * (1 - dv), cy = lerp(.2, -1.33, k) * (1 - dv) - dv * .8;
      use("SUN", { ...base, uC: [cx, cy, r], uDive: seg(t, T.core - .16, T.core, E.in2), uSpot: seg(t, T.sun + .12, T.sun + .65) }); full();
      if (t < T.sun + .9) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use("SPARK", { uT: t, uAsp: ASP, uRate: .7 * (1 - seg(t, T.sun + .15, T.sun + .7)), uT0: T.iron + .2, uBurst: .5, uB: [cx, cy, r, 1] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 420); gl.disable(gl.BLEND); }
      Object.assign(post, { uBloom: .32, uTone: .95, uVig: .10, uGrain: .016, uZoomB: .20 * (1 - k) ** 2 * (t < T.sun + .5 ? 1 : 0) + .55 * dv, uZC: [.5, .35], uCa: 0 });
    } else if (t < T.hit) {                                       // cœur
      const clr = seg(t, T.clear - .1, T.hush, E.in3);
      use("FLAT", { ...base, uWallA: L.peri, uInkA: L.ultra, uWave: [0, 0, -1], uText01: 0, uShock: [0, 0, 0, 0] }); full();
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.DEPTH_BUFFER_BIT);
      const adv = (s) => 8 * (s - T.core) + 16 * (1 - Math.exp(-(s - T.core) * 3)) + 20 * seg(s, T.clear - .2, T.hush, E.in2); const z = adv(t);
      if (clr < 1) { use("PROTON", { uT: t, uAsp: ASP, uZ: z, uMode: 0, uClearOut: clr * 1.6, uSpread: 1, uFog: L.peri.map((v) => v * 1.02), uHot: 0, uPair: [0, 0, 0, 0] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 2600); }
      if (t < T.clear + .4) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); use("TEXTQ", { uText: 0, uDepth: 2.7 / 30, uCol: L.ultra.map((v) => v * .30) }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); }
      const ap = seg(t, T.clear + .25, T.hit - .30, E.io3, 0, .62), go = seg(t, T.hit - .30, T.hit, E.in3); const X = lerp(lerp(4.6, 1.42, E.out3(clamp((t - T.clear - .15) / .55))), .22, go) ; void ap;
      if (t > T.clear + .1) { gl.clear(gl.DEPTH_BUFFER_BIT); use("PROTON", { uT: t, uAsp: ASP, uZ: 0, uMode: 1, uSpread: lerp(1, .34, seg(t, T.hit - .42, T.hit - .05, E.in2)), uFog: L.peri, uHot: go * .7, uPair: [X, 0, 3.0, .62] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 2); }
      gl.disable(gl.DEPTH_TEST); const wh = 1 - seg(t, T.core, T.core + .45, E.out2);
      Object.assign(post, { uBloom: .9 + .8 * wh, uBT: lerp(1.15, .55, wh), uTone: 0, uVig: .06, uGrain: .012, uZC: [.5, .5], uZoomB: Math.min(.16, .0055 * Math.max(0, vel(adv) - 8.6)) * (1 - seg(t, T.hush - .1, T.hush)), uDirB: [go * .05 * (t < T.hit ? 1 : 0), 0] });
    } else if (t < T.hole) {                                      // collision
      const a = t - T.hit + .03; const out = seg(t, T.planck - .1, T.planck + 1.1, E.in3); const zb = 1 - Math.exp(-a * 7);
      use("FLAT", { ...base, uWallA: L.yellow, uInkA: L.ink, uWave: [0, 0, -1], uText01: 0, uShock: [0, .16, a * 3.2, Math.exp(-a * 3.2)] }); full();
      if (out < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); use("TRACK", { uT: t, uAsp: ASP, uAge: a, uYaw: .10 + .34 * a * .8, uZoom: lerp(.55, 1.0, zb) * (1 + .05 * a), uPts: 230, uOut: out, uCtr: [0, .22], uI1: L.ink, uI2: L.paperRed, uFade: 1 - out }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 230 * 300); gl.disable(gl.BLEND); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); use("TEXTQ", { uText: 0, uDepth: .5, uCol: L.ink }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
      const pi = (t - T.planck) / b(.25), hitK = t >= T.planck && pi < 12 ? Math.exp(-(pi % 1) * 5) : 0;
      Object.assign(post, { uVig: .07, uGrain: .012, uZC: [.5, .61], uZoomB: .22 * Math.exp(-a * 9) + hitK * .012, uCa: 0 });
    } else {                                                      // trou noir, puis point final
      const g = E.back(clamp((t - T.hole) / .7)), fl = seg(t, T.fall, T.out - .1, E.in3); const sh = seg(t, T.fall + .3, T.out - .06, E.io3);
      const br0 = .06 * Math.sin((t - T.hole) * 0); let rs = (.50 * g + br0) * lerp(1, 0, sh); rs = Math.max(rs, 0); const D = endDot; const out = t >= T.out - .06;
      let dx = 0, dy = 0, sq = 0; const G = 13.5; if (t >= T.out) { const T1 = T.land - T.out, s = t - T.out; if (s < T1) { const v = (D.y + .5 * G * T1 * T1) / T1; dx = D.x * s / T1; dy = v * s - .5 * G * s * s; } else { dx = D.x; let r = s - T1, vb = 1.75, y = 0, e0 = r; while (vb > .12) { const d = 2 * vb / G; if (r < d) { y = vb * r - .5 * G * r * r; break; } r -= d; vb *= .42; } dy = D.y + y; sq = .30 * Math.exp(-e0 * 16); } }
      const heatD = t < T.land ? 1 : Math.exp(-(t - T.land) * .95); const dr = D.r * (t < T.out ? 1 : 1);
      use("HOLE", { ...base, uInkA: out && t >= T.out ? L.iceInk : L.ice, uWave: [0, 0, -1], uH: out ? [0, 0, 0, 0] : [0, 0, rs, rs * 1.28 + .5 * fl], uFall: out ? 99 : .10 * (t - T.hole) * g + 11 * fl, uSwirl: .22 * g + .16 * (t - T.hole) + 7.5 * fl, uPaper: L.yellow, uPInk: L.ink, uB: [dx, dy, dr, 0], uDot: out ? 1 : seg(t, T.out - .16, T.out - .06, E.lin), uDotHeat: heatD, uSquash: sq }); full();
      Object.assign(post, { uVig: .08, uGrain: .012, uZC: [.5, .5], uZoomB: .10 * Math.max(0, fl * (1 - sh)), uCa: .003 * fl * (out ? 0 : 1) });
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F.t); if (post.uBloom > 0) gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); use("POST", post); full(); gl.finish();
  }
  return { init, render, T, b, C };
})();
