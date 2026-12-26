// Simulations faites une fois, relues image par image : node scripts/bake-sim.mjs <dossier node_modules>
// -> src/baked.js (image) + scripts/events.json (son)
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import { pathToFileURL } from "node:url";
const here = path.join(path.dirname(new URL(import.meta.url).pathname), ".."), nm = path.resolve(process.argv[2]);
const ctx = { window: {} }; ctx.globalThis = ctx; vm.createContext(ctx); for (const f of ["config", "glyphs"]) vm.runInContext(fs.readFileSync(`${here}/src/${f}.js`, "utf8"), ctx); const CFG = ctx.window.CFG, G = ctx.window.GLYPHS;
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const events = [], out = {};

// ---------- 1. casse-briques : vraies collisions, angles de raquette choisis par recherche, puis calage des chocs sur les doubles croches
{
  const g = CFG.game, F = G.disp, bricks = [];
  for (const [s, y] of g.rows) { let x = 0; const row = []; const A = [...s]; A.forEach((ch, i) => { const gl = F.g[ch]; row.push({ ch, x, gl }); x += gl.w + (F.k[ch + (A[i + 1] ?? "")] || 0) + (0.03); }); const w = x - 0.03;
    for (const b of row) { if (b.ch === " ") continue; let a = [9, 9, -9, -9]; for (const c of b.gl.c) { const n = c.filter((v) => typeof v === "number"); for (let i = 0; i < n.length; i += 2) a = [Math.min(a[0], n[i]), Math.min(a[1], n[i + 1]), Math.max(a[2], n[i]), Math.max(a[3], n[i + 1])]; } const X = (b.x - w / 2) * g.size; bricks.push({ ch: b.ch, x: X, y, b: [X + a[0] * g.size, y + a[1] * g.size, X + a[2] * g.size, y + a[3] * g.size] }); } }
  out.bricks = bricks.map(({ ch, x, y, b }) => ({ ch, x: +x.toFixed(4), y, b: b.map((v) => +v.toFixed(3)) }));
  const SP = 15, dt = 1 / 960, yp = g.py + g.ph / 2 + g.r;
  function fly(x, y, ang, alive) { // de la raquette à la raquette
    let vx = Math.sin(ang) * SP, vy = Math.cos(ang) * SP, t = 0; const hits = [], al = new Set(alive);
    while (t < 4) { x += vx * dt; y += vy * dt; t += dt;
      if (x < -g.W + g.r && vx < 0) { vx = -vx; hits.push({ t, k: "mur", x, y }); } if (x > g.W - g.r && vx > 0) { vx = -vx; hits.push({ t, k: "mur", x, y }); } if (y > g.top - g.r && vy > 0) { vy = -vy; hits.push({ t, k: "mur", x, y }); }
      for (const i of al) { const b = bricks[i].b, cx = Math.max(b[0], Math.min(x, b[2])), cy = Math.max(b[1], Math.min(y, b[3])), dx = x - cx, dy = y - cy; if (dx * dx + dy * dy < g.r * g.r) { al.delete(i); hits.push({ t, k: "lettre", i, x, y, vx, vy }); if (Math.abs(dx) > Math.abs(dy)) vx = Math.sign(dx || -vx) * Math.abs(vx); else vy = Math.sign(dy || -vy) * Math.abs(vy); break; } }
      if (y < yp && vy < 0) { hits.push({ t, k: "raquette", x, y: yp }); let u = 0; for (const h of hits) { if (h.t - u < 0.032) return null; u = h.t; } return { t, x, hits, al }; } if (!al.size && !hits.done) hits.done = t; }
    return null; }
  // calage : au moins une double croche entre deux chocs, durée totale imposée ; on garde la partie qui se déforme le moins
  const total = Math.round((g.end - g.bounce) / 0.0625);
  function snap(seq) { const raw = [{ t: 0, k: "raquette", x: 0.9, y: yp }]; let t0 = 0; for (const s of seq) { for (const h of s.hits) raw.push({ ...h, t: t0 + h.t }); t0 += s.t; }
    const N = raw.length, scale = total / raw[N - 1].t, D = raw.slice(1).map((r, i) => (r.t - raw[i].t) * scale); let S = Array.from({ length: total + 1 }, () => [1e9, -1]); S[0] = [0, -1]; const back = [];
    for (const d of D) { const n = Array.from({ length: total + 1 }, () => [1e9, -1]); for (let a = 0; a <= total; a++) if (S[a][0] < 1e9) for (let k = 1; a + k <= total && k < 28; k++) { const c = S[a][0] + Math.log(k / d) ** 2 + ((a + k) % 2 ? 0.06 : 0); if (c < n[a + k][0]) n[a + k] = [c, a]; } back.push(n); S = n; } return { raw, D, back, cost: S[total][0], worst: 0 }; }
  const R = rng(11); let beam = [{ x: 0.9, t: 0, al: new Set(bricks.keys()), seq: [] }]; const done = [];
  for (let d = 0; d < 7; d++) { const next = []; for (const s of beam) for (let k = 0; k < 70; k++) { const a = (R() * 2 - 1) * 1.02; if (Math.abs(a) < 0.12) continue; const r = fly(s.x, yp, a, s.al); if (!r || Math.abs(r.x) > g.W - 1.2) continue; const n = { x: r.x, t: s.t + r.t, al: r.al, seq: [...s.seq, { ...r, a, x0: s.x }] }; if (!r.al.size) done.push(n); else if (r.al.size < s.al.size) next.push(n); }
    next.sort((p, q) => p.t + p.al.size * 0.3 - (q.t + q.al.size * 0.3)); beam = next.slice(0, 400); console.log(d, 'suite', next.length, 'finies', done.length, 'reste mini', Math.min(...next.map((n) => n.al.size))); if (!beam.length) break; }
  let best = null, sn = null; for (const n of done) { if (n.seq.length < 4 || n.t < 3.4) continue; const z = snap(n.seq); if (!sn || z.cost < sn.cost) { sn = z; best = n; } } const { raw, D, back } = sn; console.log("parties", done.length, "retenues"); console.log("parties trouvées", done.length, "déformation", sn.cost.toFixed(2));
  const q = [total]; for (let i = back.length - 1; i >= 0; i--) q.unshift(back[i][q[0]][1]); raw.forEach((r, i) => (r.t = +(g.bounce + q[i] * 0.0625).toFixed(4)));
  out.rally = raw.map(({ t, k, x, y, i, vx, vy }) => ({ t, k, x: +x.toFixed(3), y: +y.toFixed(3), ...(i != null ? { i, vx: +vx.toFixed(2), vy: +vy.toFixed(2) } : {}) }));
  console.log("jeu :", bricks.length, "lettres,", best.seq.length, "échanges,", best.t.toFixed(2), "s simulées ->", (g.end - g.bounce).toFixed(2), "s ; chocs", raw.length); console.log("  vitesses relatives", D.map((d, i) => ((q[i + 1] - q[i]) / d).toFixed(2)).join(" "));
  for (const r of out.rally) events.push({ t: r.t, k: r.k, x: r.x, y: r.y });
}
// ---------- 2. gravité : Newton intégré (Verlet), même planète pour les trois lancers
{
  const g = CFG.grav, r0 = g.R + g.h, GM = (4 * Math.PI ** 2 * r0 ** 3) / g.T ** 2, vc = Math.sqrt(GM / r0); out.throws = [];
  for (const th of g.throws) { let x = 0, y = r0, vx = vc * th.k, vy = 0, t = 0; const dt = 1 / 2400, P = [[x, y]]; let hit = null; const lim = th.k >= 1 ? g.T : 9; const acc = () => { const r = Math.hypot(x, y); return [(-GM * x) / r ** 3, (-GM * y) / r ** 3]; }; let [ax, ay] = acc(), n = 0;
    while (t < lim) { vx += (ax * dt) / 2; vy += (ay * dt) / 2; x += vx * dt; y += vy * dt; [ax, ay] = acc(); vx += (ax * dt) / 2; vy += (ay * dt) / 2; t += dt; n++; if (n % 20 === 0) P.push([x, y]); if (Math.hypot(x, y) < g.R + 0.16) { hit = t; P.push([x, y]); break; } }
    out.throws.push({ t: th.t, hit: hit && +hit.toFixed(4), dt: 20 / 2400, p: P.flat().map((v) => +v.toFixed(3)) }); console.log("lancer ×" + th.k, "->", hit ? `touche à ${hit.toFixed(2)} s, angle ${(Math.atan2(x, y) * 57.3).toFixed(0)}°` : `fait le tour, écart au retour ${Math.hypot(x, y - r0).toFixed(4)}`);
    events.push({ t: th.t, k: "lancer", v: th.k }); if (hit) events.push({ t: +(th.t + hit).toFixed(4), k: "retombe", v: th.k }); }
}
// ---------- 3. les pièces : corps rigides, chute, chocs
{
  const RAPIER = (await import(pathToFileURL(`${nm}/@dimforge/rapier3d-compat/dist/rapier.mjs`))).default; await RAPIER.init(); const c = CFG.cash, w = new RAPIER.World({ x: 0, y: 0, z: -26 }); w.timestep = 1 / 240; const R = rng(5);
  w.createCollider(RAPIER.ColliderDesc.cuboid(40, 40, 0.5).setTranslation(0, 0, -0.5).setFriction(0.55).setRestitution(0.32)); const wall = (x, y, a, b) => w.createCollider(RAPIER.ColliderDesc.cuboid(a, b, 20).setTranslation(x, y, 20)); wall(-9.5, 0, 0.3, 9); wall(9.5, 0, 0.3, 9); wall(0, 8, 9, 0.3); wall(0, -8, 9, 0.3);
  const F = Math.round((c.sort - c.t) * 60) + 1, B = [], pour = 1.25, t1 = 0.3; const data = new Int16Array(F * c.n * 7), imp = [];
  const born = Array.from({ length: c.n }, (_, i) => t1 + (i / c.n) * pour); let steps = 0;
  for (let f = 0; f < F; f++) { for (let s = 0; s < 4; s++) { const t = steps / 240; while (B.length < c.n && born[B.length] <= t) { const i = B.length, u = i / c.n, x = -4.6 + 9.2 * u, a = R() * 6.28, ax = R() - 0.5; const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x + (R() - 0.5) * 0.7, 0.9 + (R() - 0.5) * 0.6, 4.6 + R() * 0.5).setLinvel((R() - 0.4) * 3, -2.5 - R() * 3.5, -4).setAngvel({ x: (R() - 0.5) * 16, y: (R() - 0.5) * 16, z: 0 }).setRotation({ x: Math.sin(a) * Math.sin(ax), y: Math.cos(a) * Math.sin(ax), z: 0, w: Math.cos(ax) }).setLinearDamping(0.12).setAngularDamping(0.35).setCcdEnabled(true));
          // le cylindre de Rapier a son axe en y : on le couche pour qu'il soit en z
          w.createCollider(RAPIER.ColliderDesc.cylinder(c.th / 2, c.rad).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }).setFriction(0.5).setRestitution(0.3).setDensity(1), b); B.push({ b, vz: -3, last: -1 }); }
        w.step(); steps++; B.forEach((o, i) => { const v = o.b.linvel(), j = v.z - o.vz; o.vz = v.z; const tt = steps / 240; if (j > 2.2 && tt - o.last > 0.05) { o.last = tt; imp.push([+(c.t + tt).toFixed(4), +Math.min(1, j / 14).toFixed(3), +o.b.translation().x.toFixed(2)]); } }); }
      for (let i = 0; i < c.n; i++) { const o = (f * c.n + i) * 7; if (!B[i]) { data[o + 2] = 32767; data[o + 6] = 32767; continue; } const p = B[i].b.translation(), q = B[i].b.rotation(); [p.x / 16, p.y / 16, p.z / 16, q.x, q.y, q.z, q.w].forEach((v, k) => (data[o + k] = Math.round(Math.max(-1, Math.min(1, v)) * 32767))); } }
  out.coins = { F, n: c.n, born: born.map((v) => +v.toFixed(4)), b64: Buffer.from(data.buffer).toString("base64") }; const last = B.map((o) => Math.hypot(o.b.linvel().x, o.b.linvel().y, o.b.linvel().z)); console.log("pièces :", B.length, "chocs", imp.length, "vitesse max à la fin", Math.max(...last).toFixed(2)); for (const [t, v, x] of imp) events.push({ t, k: "piece", v, x });
}
for (const [n, m] of Object.entries(CFG.msg)) { [...m.s].forEach((ch, i) => { const t = m.t0 + i * m.dt; if (t >= 0) events.push({ t: +t.toFixed(4), k: "touche", ch, i }); }); events.push({ t: m.send, k: "envoi", n }); }
events.sort((a, b) => a.t - b.t);
fs.writeFileSync(`${here}/src/baked.js`, "window.BAKED=" + JSON.stringify(out) + ";\n"); fs.writeFileSync(`${here}/scripts/events.json`, JSON.stringify({ cfg: CFG, events })); console.log((fs.statSync(`${here}/src/baked.js`).size / 1024).toFixed(0), "ko ;", events.length, "événements"); process.exit(0);
