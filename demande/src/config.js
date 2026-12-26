/* Table commune à l'image, aux simulations et au son. 120 BPM : 1 temps = 0,5 s, une double croche = 0,125 s. */
(function (root) {
  const C = (root.CFG = {
    DUR: 58, FPS: 60,
    col: { home: "#B9A6FF", game: "#2347F0", grav: "#FF9DC2", cash: "#0C6B4E", song: "#FFC22E", white: "#FBFAF6", ink: "#1B1820", orange: "#F0562A", land: "#0C6B4E" },
    // messages : texte, première frappe, pas, envoi
    msg: {
      who: { s: "t’es qui ?", t0: -0.625, dt: 0.125, send: 1 },
      game: { s: "fais-moi un jeu", t0: 3.0625, dt: 0.0625, send: 4.5 },
      bug: { s: "euh, ça passe à travers", t0: 7.5, dt: 0.0625, send: 9.5 },
      grav: { s: "explique-moi la gravité", t0: 18.75, dt: 0.0625, send: 20.5 },
      cash: { s: "il part où, mon argent ?", t0: 31.25, dt: 0.0625, send: 33 },
      song: { s: "mets de la musique", t0: 40.625, dt: 0.05, send: 41.75 },
    },
    say: { name: "Claude.", end: "À toi.",
      bug: "Entre deux images, elle saute la ligne.",
      g1: "Tu lances. Ça retombe.", g2: "Plus fort : ça retombe plus loin.", g3: "Encore plus fort : ça tombe à côté.", g4: "Voilà une orbite. La Lune fait ça.",
      c1: "Tes abos : 90 € par mois", c2: "1 080 € par an", c3: "Presque deux mois de loyer." },
    // jeu
    game: { t: 4.5, drop: 5.5, through: 6.5, lost: 7, fix: 12, rewind: 12.5, replay: 13, bounce: 13.5, end: 18, W: 7.6, top: 4.25, py: -3.3, pw: 2.7, ph: 0.62, r: 0.32, size: 2.75, rows: [["fais-moi", 1.55], ["un jeu", -0.55]] },
    // gravité : rayon, point de lancer, période de l'orbite circulaire
    grav: { t: 20.5, R: 1.75, h: 1.05, T: 4, cy: -0.1, throws: [{ t: 22, k: 0.42 }, { t: 24, k: 0.74 }, { t: 26.5, k: 1.0 }] },
    cash: { t: 33, sort: 35.25, year: 37.5, unit: 10, cat: [["loyer", 640], ["courses", 310], ["essence", 140], ["sorties", 120], ["abos", 90]], n: 130, rad: 0.36, th: 0.15 },
    // seize pas par mesure, huit rangs ; une mesure par ligne de tableau
    song: { t: 42, bars: 6, step: 0.125, rows: ["cloche", "pluck", "accord", "accord", "basse", "charley", "clap", "kick"],
      pat: [
        ["................", "................", "................", "................", "................", "..x...x...x...x.", "................", "x...x...x...x..."],
        ["................", "................", "................", "................", "x..x..x...x.x...", "..x...x...x...x.", "....x.......x...", "x...x...x...x..."],
        ["................", "................", "x..x......x.....", "x..x......x.....", "x..x..x...x.x...", "x.x.x.x.x.x.x.xx", "....x.......x...", "x...x...x...x..."],
        ["................", "x..x..x..x..x.x.", "x..x......x.....", "x..x......x.....", "x..x..x...x.x...", "x.x.x.x.x.x.x.xx", "....x.......x..x", "x...x...x...x.x."],
        ["x.....x.....x...", "x..x..x..x..x.x.", "x..x......x.....", "x..x......x.....", "x..x..x...x.x...", "x.xxx.xxx.xxx.xx", "....x.......x...", "x...x...x...x..."],
        ["x.....x...x.x.x.", "x..x..x..x..x.x.", "x..x......x.....", "x..x......x.....", "x..x..x...x.x...", "x.xxx.xxx.xxx.xx", "....x.......xxxx", "x...x...x...x..."],
      ] },
    fin: { out: 50, slab: 52.5, flip: 53.75, flip2: 56, blink: 56.5 },
  });
  C.keys = (m) => [...m.s].map((ch, i) => m.t0 + i * m.dt);
})(typeof window !== "undefined" ? window : globalThis);
