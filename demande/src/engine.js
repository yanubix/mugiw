/* Petit moteur : objets mats en 3D, ombres douces (variance shadow map floutée), lettres extrudées, pastille déformable. */
(() => {
  const T = THREE, W = 1920, H = 1080, FOV = 14;
  const lin = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return new T.Vector3(f(n >> 16), f((n >> 8) & 255), f(n & 255)); };
  const L = new T.Vector3(-0.52, 0.62, 1).normalize();
  const U = { uL: { value: L }, uSM: { value: null }, uSW: { value: null }, uSMat: { value: new T.Matrix4() }, uCam: { value: new T.Vector3() }, uCtr: { value: new T.Vector4(0, 0, 16, 9) }, uRange: { value: 1 } };

  const VERT = `
    varying vec3 vN, vW, vC; varying vec4 vS; varying float vZ; varying vec2 vP;
    uniform mat4 uSMat;
    void main(){ vec4 p = vec4(position, 1.); vec3 n = normal; vC = vec3(1.); vZ = position.z; vP = position.xy;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; mat3 m = mat3(instanceMatrix); n = m * (n / vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2])));
      #endif
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #endif
      vec4 w = modelMatrix * p; mat3 k = mat3(modelMatrix); vN = k * (n / vec3(dot(k[0],k[0]), dot(k[1],k[1]), dot(k[2],k[2]))); vW = w.xyz; vS = uSMat * w; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const LIGHT = `
    uniform vec3 uL, uCam; uniform sampler2D uSM, uSW; uniform vec4 uCtr;
    float vsm(sampler2D s, vec3 q, float mv, float bleed){ vec2 m = texture2D(s, q.xy).xy; float d = q.z - m.x; if (d <= 0.) return 1.; float v = max(m.y - m.x*m.x, mv); return clamp((v/(v + d*d) - bleed)/(1. - bleed), 0., 1.); }
    vec3 shade(vec3 a, vec3 N, vec3 P, vec4 S, float gloss, float lift){
      vec3 q = S.xyz; float inb = step(0., q.x)*step(q.x, 1.)*step(0., q.y)*step(q.y, 1.);
      float ndl = dot(N, uL); q.z -= .0006 + .0022*(1. - clamp(ndl, 0., 1.));
      float s = mix(1., vsm(uSM, q, .0000006, .22), inb), w = mix(1., vsm(uSW, q, .000004, .05), inb);
      float key = smoothstep(-.12, .95, ndl) * s;
      float sky = .5 + .5*N.z;
      float e = .30*sky + .13*(.5 - .5*N.y) + .70*key; e *= mix(.80, 1., w); e += lift;
      vec2 g = (P.xy - uCtr.xy)/uCtr.zw; e *= 1.035 - .10*dot(g, vec2(.62, -.55));
      vec3 deep = a*a*.55 + a*.45;                         /* les ombres se saturent au lieu de griser */
      vec3 c = mix(deep, a, clamp(e, 0., 1.)) * e;
      vec3 V = normalize(uCam - P), Hh = normalize(V + vec3(-.62, .66, .16)); float sp = smoothstep(.93, 1., dot(N, Hh))*gloss*mix(.35, 1., s); float fr = pow(1. - max(dot(N, V), 0.), 4.)*.10*gloss*sky;
      return c + sp*.42 + fr; }
    vec3 srgb(vec3 c){ c = clamp(c, 0., 1.); vec3 o = mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c));
      vec2 g = floor(gl_FragCoord.xy); float n = fract(52.9829189*fract(dot(g, vec2(.06711056, .00583715)))) + fract(52.9829189*fract(dot(g + 37.7, vec2(.00583715, .06711056)))) - 1.; return o + n*1.6/255.; }`;
  const FRAG = `
    precision highp float; varying vec3 vN, vW, vC; varying vec4 vS; varying float vZ; varying vec2 vP;
    uniform vec3 uA, uB; uniform float uSplit, uGloss, uLift, uAlpha; ${LIGHT}
    void main(){ vec3 a = uA*vC; if (uSplit > .5) a = mix(uB, a, smoothstep(-.5, .5, vZ/max(fwidth(vZ), 1e-5)));
      vec3 N = normalize(vN); gl_FragColor = vec4(srgb(shade(a, N, vW, vS, uGloss, uLift)), uAlpha); }`;
  const solid = (hex, o = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: !!o.transparent, side: o.side ?? T.FrontSide, uniforms: { ...U, uA: { value: lin(hex) }, uB: { value: lin(o.back || hex) }, uSplit: { value: o.back ? 1 : 0 }, uGloss: { value: o.gloss ?? 1 }, uLift: { value: o.lift ?? 0 }, uAlpha: { value: 1 } }, extensions: { derivatives: true } });

  // sol : quatre tuiles, ou une couleur qui en inonde une autre depuis un point
  const ground = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: `
    precision highp float; varying vec3 vN, vW, vC; varying vec4 vS; varying float vZ; varying vec2 vP;
    uniform vec3 uG0, uG1, uT0, uT1, uT2, uT3; uniform vec4 uIris; uniform float uTiles; ${LIGHT}
    void main(){ vec2 p = vP; float d = length((p - uIris.xy)) - uIris.z; vec3 a = mix(uG1, uG0, smoothstep(-.5, .5, d/fwidth(d)));
      if (uTiles > .5) { vec2 f = smoothstep(-.5, .5, p/fwidth(p)); a = mix(mix(uT2, uT3, f.x), mix(uT0, uT1, f.x), f.y); }
      gl_FragColor = vec4(srgb(shade(a, normalize(vN), vW, vS, 0., .05)), 1.); }`,
    uniforms: { ...U, uG0: { value: lin("#000000") }, uG1: { value: lin("#000000") }, uT0: { value: lin("#000000") }, uT1: { value: lin("#000000") }, uT2: { value: lin("#000000") }, uT3: { value: lin("#000000") }, uIris: { value: new T.Vector4(0, 0, -1, 0) }, uTiles: { value: 0 } } });

  // la Terre : océan blanc, terres en couleur, qui poussent depuis leur centre
  const earth = (a, b, map) => new T.ShaderMaterial({ vertexShader: VERT.replace("varying vec2 vP;", "varying vec2 vP; varying vec3 vO;").replace("vP = position.xy;", "vP = position.xy; vO = position;"), fragmentShader: `
    precision highp float; varying vec3 vN, vW, vC, vO; varying vec4 vS; varying float vZ; varying vec2 vP; uniform vec3 uA, uB; uniform sampler2D uMap; uniform float uSpin, uGrow; ${LIGHT}
    void main(){ vec3 o = normalize(vO); float lon = atan(o.x, o.z) + uSpin, lat = asin(clamp(o.y, -1., 1.)); vec2 q = vec2(lon/6.2831853 + .5, .5 - lat/3.14159265); float d = texture2D(uMap, vec2(q.x, q.y)).r*2. - 1. + uGrow, w = .035; vec3 a = mix(uA, uB, smoothstep(-w, w, d)); gl_FragColor = vec4(srgb(shade(a, normalize(vN), vW, vS, .3, .03)), 1.); }`,
    uniforms: { ...U, uA: { value: lin(a) }, uB: { value: lin(b) }, uMap: { value: map }, uSpin: { value: 0 }, uGrow: { value: 0 } } });
  const slabMat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: `
    precision highp float; varying vec3 vN, vW, vC; varying vec4 vS; varying float vZ; varying vec2 vP; uniform vec3 uT0, uT1, uT2, uT3, uA, uB; uniform float uTop; uniform vec4 uIris; ${LIGHT}
    void main(){ vec2 f = smoothstep(-.5, .5, vP/fwidth(vP)); vec3 a = mix(mix(uT2, uT3, f.x), mix(uT0, uT1, f.x), f.y); float dy = length(vP - uIris.xy) - uIris.z; a = mix(a, uA, max(uTop, step(vZ, .24))); a = mix(uT3, a, smoothstep(-.5, .5, dy/fwidth(dy))); a = mix(uB, a, smoothstep(-.5, .5, vZ/max(fwidth(vZ), 1e-5)));
      gl_FragColor = vec4(srgb(shade(a, normalize(vN), vW, vS, .8*uTop, mix(.05, 0., uTop))), 1.); }`,
    uniforms: { ...U, uT0: ground.uniforms.uT0, uT1: ground.uniforms.uT1, uT2: ground.uniforms.uT2, uT3: ground.uniforms.uT3, uA: { value: lin("#FBFAF6") }, uB: { value: lin("#F0562A") }, uTop: { value: 0 }, uIris: { value: new T.Vector4(0, 0, -1, 0) } } });

  // profondeur vue de la lumière
  const depthMat = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: `varying float vD; void main(){ vec4 p = vec4(position, 1.);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * p; vD = gl_Position.z*.5 + .5; }`,
    fragmentShader: `precision highp float; varying float vD; void main(){ gl_FragColor = vec4(vD, vD*vD, 0., 1.); }` });
  const blurMat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new T.Vector2() } }, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D t; uniform vec2 d;
      void main(){ vec2 s = texture2D(t, v).xy*.196482; s += (texture2D(t, v + d*1.411764).xy + texture2D(t, v - d*1.411764).xy)*.296906; s += (texture2D(t, v + d*3.294117).xy + texture2D(t, v - d*3.294117).xy)*.094470; s += (texture2D(t, v + d*5.17647).xy + texture2D(t, v - d*5.17647).xy)*.010381; gl_FragColor = vec4(s, 0., 1.); }` });

  let R, scene, cam, sun, rt = {}, quad, qs, qc;
  const SM = 1024, SS = 256;
  function init(canvas) {
    R = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    R.setPixelRatio(1); R.setSize(canvas.width, canvas.height, false); R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping; R.autoClear = true;
    scene = new T.Scene(); cam = new T.PerspectiveCamera(FOV, W / H, 1, 1000); sun = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mk = (n, f = T.LinearFilter) => new T.WebGLRenderTarget(n, n, { type: T.FloatType, minFilter: f, magFilter: f, depthBuffer: n === SM, generateMipmaps: false });
    R.getContext().getExtension("OES_texture_float_linear"); R.getContext().getExtension("EXT_color_buffer_float");
    rt = { a: mk(SM), b: mk(SM), c: mk(SS), d: mk(SS) }; qs = new T.Scene(); qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new T.Mesh(new T.PlaneGeometry(2, 2), blurMat); quad.frustumCulled = false; qs.add(quad);
    U.uSM.value = rt.a.texture; U.uSW.value = rt.d.texture; return scene;
  }
  const blur = (src, dst, x, y) => { blurMat.uniforms.t.value = src.texture; blurMat.uniforms.d.value.set(x, y); R.setRenderTarget(dst); R.render(qs, qc); };
  // caméra : cible, largeur visible à la cible, inclinaison, azimut, roulis
  function view({ x = 0, y = 0, z = 0, w = 16, tilt = 0.42, az = 0, roll = 0, shadow = 1 }) {
    const d = w / 2 / Math.tan((FOV * Math.PI) / 360) / (W / H), s = Math.sin(tilt), c = Math.cos(tilt);
    cam.near = d * 0.2; cam.far = d * 6; cam.updateProjectionMatrix();
    cam.position.set(x - Math.sin(az) * s * d * -1, y - Math.cos(az) * s * d, z + c * d); cam.up.set(Math.sin(roll) * 1 + Math.sin(az) * 0, Math.cos(roll), 0.0001); cam.up.set(-Math.sin(az) + Math.sin(roll), Math.cos(az), s > 0.9 ? 1 : 0.0001); cam.lookAt(x, y, z); cam.updateMatrixWorld();
    U.uCam.value.copy(cam.position); U.uCtr.value.set(x, y, w, (w * 9) / 16);
    const e = w * 0.74 * shadow, far = w * 1.2 + 14; sun.left = -e; sun.right = e; sun.top = e * 0.86; sun.bottom = -e * 0.86; sun.near = 0; sun.far = far * 2; sun.position.set(x + L.x * far, y + L.y * far, L.z * far); sun.up.set(0, 1, 0); sun.lookAt(x, y, 0); sun.updateProjectionMatrix(); sun.updateMatrixWorld();
    U.uSMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(sun.projectionMatrix).multiply(sun.matrixWorldInverse);
  }
  const cc = new T.Color(1, 1, 1), c0 = new T.Color(0, 0, 0);
  function draw(softness = 1) {
    scene.overrideMaterial = depthMat; R.setClearColor(cc, 1); R.setRenderTarget(rt.a); R.clear(); R.render(scene, sun); scene.overrideMaterial = null;
    const p = softness / SM; blur(rt.a, rt.b, p, 0); blur(rt.b, rt.a, 0, p); blur(rt.a, rt.c, 2.2 / SS, 0); blur(rt.c, rt.d, 0, 2.2 / SS); blur(rt.d, rt.c, 4 / SS, 0); blur(rt.c, rt.d, 0, 4 / SS);
    R.setRenderTarget(null); R.setClearColor(c0, 1); R.render(scene, cam);
  }

  // ---------- géométries
  // boîte arrondie w×h×d, rayon r dans le plan, congé f ; w=h=d=2r=2f donne une sphère
  class RBox {
    constructor(nc = 16, nf = 8) {
      this.nu = 4 * (nc + 1); this.nc = nc; this.nf = nf; this.rows = 2 * (nf + 1); const n = this.nu * this.rows + 2; this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3); const ix = [], nu = this.nu;
      for (let j = 0; j < this.rows - 1; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + ((i + 1) % nu), c = a + nu, d = b + nu; ix.push(a, c, b, b, c, d); }
      const top = n - 2, bot = n - 1, lb = (this.rows - 1) * nu; for (let i = 0; i < nu; i++) { ix.push(top, i, (i + 1) % nu); ix.push(bot, lb + ((i + 1) % nu), lb + i); }
      this.g = new T.BufferGeometry(); this.g.setAttribute("position", new T.BufferAttribute(this.p, 3)); this.g.setAttribute("normal", new T.BufferAttribute(this.n, 3)); this.g.setIndex(ix); this.key = "";
    }
    set(w, h, d, r, f) {
      r = Math.min(r, w / 2, h / 2); f = Math.min(f, r, d / 2); const key = [w, h, d, r, f].join(); if (key === this.key) return this; this.key = key; const { p, n, nu, nc, nf } = this;
      for (let q = 0; q < 4; q++) for (let k = 0; k <= nc; k++) { const a = (q + k / nc) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1, cx = sx * (w / 2 - r), cy = sy * (h / 2 - r), i = q * (nc + 1) + k;
        for (let j = 0; j < this.rows; j++) { const up = j <= nf, ph = up ? (j / nf) * Math.PI / 2 : ((j - 1) / nf) * Math.PI / 2, sp = Math.sin(ph), cp = Math.cos(ph), o = (j * nu + i) * 3, rr = r - f + f * sp; p[o] = cx + ca * rr; p[o + 1] = cy + sa * rr; p[o + 2] = (up ? 1 : -1) * (d / 2 - f) + f * cp; n[o] = ca * sp; n[o + 1] = sa * sp; n[o + 2] = cp; } }
      const t = nu * this.rows * 3; p.set([0, 0, d / 2, 0, 0, -d / 2], t); n.set([0, 0, 1, 0, 0, -1], t); this.g.attributes.position.needsUpdate = true; this.g.attributes.normal.needsUpdate = true; return this;
    }
  }
  const area = (P) => { let a = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p.x * q.y - q.x * p.y; } return a / 2; };
  const cache = {};
  // faces plates bien plates, flancs et chanfreins lissés : les normales du dessus ne se mélangent jamais à celles des bords
  function smooth(g) {
    const P = g.attributes.position.array, n = new Float32Array(P.length);
    g.groups.forEach((r, k) => {
      if (k % 2 === 0) { for (let i = r.start; i < r.start + r.count; i++) n[i * 3 + 2] = P[(r.start + Math.floor((i - r.start) / 3) * 3) * 3 + 2] > 0.1 ? 1 : -1; return; }
      const h = new T.BufferGeometry(); h.setAttribute("position", new T.BufferAttribute(P.slice(r.start * 3, (r.start + r.count) * 3), 3)); n.set(T.toCreasedNormals(h, 0.75).attributes.normal.array, r.start * 3); });
    const o = new T.BufferGeometry(); o.setAttribute("position", new T.BufferAttribute(P, 3)); o.setAttribute("normal", new T.BufferAttribute(n, 3)); return o;
  }
  function shapes(font, ch) {
    const cs = GLYPHS[font].g[ch].c.map((c) => { const s = new T.Shape(); s.moveTo(c[0], c[1]); for (let i = 2; i < c.length;) { const o = c[i]; if (o === "L") { s.lineTo(c[i + 1], c[i + 2]); i += 3; } else if (o === "Q") { s.quadraticCurveTo(c[i + 1], c[i + 2], c[i + 3], c[i + 4]); i += 5; } else { s.bezierCurveTo(c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5], c[i + 6]); i += 7; } } const pts = s.getPoints(6); return { s, a: area(pts), pts }; });
    const big = cs.reduce((m, c) => (Math.abs(c.a) > Math.abs(m) ? c.a : m), 0), out = cs.filter((c) => c.a * big > 0), inn = cs.filter((c) => c.a * big < 0);
    const inside = (p, P) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i].y > p.y !== P[j].y > p.y && p.x < ((P[j].x - P[i].x) * (p.y - P[i].y)) / (P[j].y - P[i].y) + P[i].x) r = !r; return r; };
    out.forEach((o) => { o.s.holes = inn.filter((h) => inside(h.pts[0], o.pts)).map((h) => h.s); }); return out.map((o) => o.s);
  }
  // lettre : 1 em de haut, 1 d'épaisseur (à mettre à l'échelle) ; part = indice d'un morceau (le point du j)
  function glyph(font, ch, flat, part) {
    const k = font + ch + (flat ? "f" : "") + (part ?? ""); if (cache[k]) return cache[k]; let s = shapes(font, ch); if (part != null) s = Array.isArray(part) ? part.map((i) => s[i]) : [s[part]];
    let g; const B = 0.014; if (!s.length) return null;
    g = flat ? new T.ExtrudeGeometry(s, { depth: 0.001, bevelEnabled: false, curveSegments: 6 }) : smooth(new T.ExtrudeGeometry(s, { depth: 0.2 - 2 * B, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelOffset: -B * 0.6, bevelSegments: 3, curveSegments: 7 }).translate(0, 0, B));
    return (cache[k] = g);
  }
  // ligne de texte -> lettres positionnées (unités : em)
  function layout(str, font = "disp", track = 0) { const F = GLYPHS[font]; let x = 0; const L = []; const A = [...str]; A.forEach((ch, i) => { const g = F.g[ch]; if (!g) throw new Error("glyphe absent : " + ch); L.push({ ch, x, w: g.w }); x += g.w + (F.k[ch + (A[i + 1] ?? "")] || 0) + track; }); return { L, w: x - track }; }
  function text(str, o = {}) {
    const { font = "disp", size = 1, mat, flat = false, depth = 1, align = 0.5, track = -0.012, split } = o, lay = layout(str, font, track), g = new T.Group(); g.letters = []; g.w = lay.w * size;
    lay.L.forEach((l, i) => { const x0 = (l.x - lay.w * align) * size; if (l.ch === " ") { g.letters.push({ ch: " ", x: x0, w: l.w * size, m: null }); return; } const m = new T.Mesh(glyph(font, l.ch, flat), mat); m.scale.set(size, size, flat ? 1 : size * depth); m.position.set(x0, 0, 0); m.frustumCulled = false; g.add(m); g.letters.push({ ch: l.ch, x: x0, w: l.w * size, m, i }); }); return g;
  }
  window.Eng = { earth, slabMat, T, U, lin, solid, ground, init, view, draw, RBox, glyph, shapes, layout, text, L, get cam() { return cam; }, get scene() { return scene; }, get R() { return R; } };
})();
