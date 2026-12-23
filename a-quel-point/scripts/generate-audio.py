"""Bande-son entièrement synthétisée : python3 scripts/generate-audio.py -> assets/audio/score.wav
Mêmes repères que src/film.js (120 BPM, 1 temps = 0,5 s). Le filtre du synthé suit le thermomètre."""
import os
import numpy as np, scipy.signal as sg, numba as nb
from scipy.io import wavfile
SR = 48000; DUR = 36.0; N = int(SR * DUR); rng = np.random.default_rng(56)
mix = {k: np.zeros((N + SR * 6, 2)) for k in ("dry", "duck", "verb", "vduck")}
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR
def put(x, t, g=1., pan=0., bus="dry", send=0.):
    if x.ndim == 1: a = (pan + 1) * np.pi / 4; x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.414 * .8
    i = int(round(t * SR)); j = 0
    if i < 0: j = -i; i = 0
    n = min(len(x) - j, len(mix[bus]) - i)
    if n <= 0: return
    mix[bus][i:i + n] += x[j:j + n] * g
    if send: mix["vduck" if bus == "duck" else "verb"][i:i + n] += x[j:j + n] * g * send
def bp(x, lo, hi, o=2): return sg.sosfilt(sg.butter(o, [lo, hi], "bandpass", fs=SR, output="sos"), x, axis=0)
def lp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, "lowpass", fs=SR, output="sos"), x, axis=0)
def hp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, "highpass", fs=SR, output="sos"), x, axis=0)
def noise(d, st=False): return rng.standard_normal((int(d * SR), 2) if st else int(d * SR))
@nb.njit(cache=True)
def svf(x, fc, q):                                   # passe-bas résonant à coupure variable
    y = np.zeros_like(x); a = 0.; b = 0.
    for i in range(len(x)):
        g = np.tan(np.pi * min(fc[i], 20000.) / 48000.); k = 1. / q; a1 = 1. / (1. + g * (g + k)); a2 = g * a1; a3 = g * a2
        v3 = x[i] - b; v1 = a1 * a + a2 * v3; v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; y[i] = v2
    return y
@nb.njit(cache=True)
def saw(f, ph):                                      # dent de scie sans repliement (polyBLEP)
    y = np.empty_like(f); p = ph
    for i in range(len(f)):
        dt = f[i] / 48000.; v = 2 * p - 1
        if p < dt: u = p / dt; v -= u + u - u * u - 1
        elif p > 1 - dt: u = (p - 1) / dt; v -= u * u + u + u + 1
        y[i] = v; p += dt
        if p >= 1: p -= 1
    return y
env = lambda t, a, d: np.minimum(1, t / a) * np.exp(-np.maximum(0, t - a) / d)
def fade(x, a=.003, b=.01):
    n = len(x); e = np.minimum(1, np.minimum(np.arange(n) / (a * SR), (n - np.arange(n)) / (b * SR))); return x * (e if x.ndim == 1 else e[:, None])

# ---------------------------------------------------------------- instruments
def kick(d=.42, f0=170, f1=47, drive=1.7, click=.5):
    t = tt(d); f = f1 + (f0 - f1) * np.exp(-t / .028); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (d * .42))
    x = np.tanh(x * drive) / np.tanh(drive); x[:int(.006 * SR)] += click * noise(.006) * np.linspace(1, 0, int(.006 * SR)) * .5; return fade(x, .0005, .03)
def clap():
    t = tt(.32); e = np.exp(-t / .075) * .8
    for k in (0, .011, .021): e += (t >= k) * np.exp(-np.maximum(0, t - k) / .006)
    return bp(noise(.32), 900, 5200) * e * .8
def hat(d=.04, lo=8000): t = tt(max(.06, d * 5)); return hp(noise(len(t) / SR), lo, 4) * np.exp(-t / d) * .6
def tick(f=2600, d=.012): t = tt(.06); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.71 * t)) * np.exp(-t / d)
def glass(m, d=1.6, br=1.):                          # verre : partiels inharmoniques
    t = tt(d); f = hz(m); x = 0
    for r, a, k in ((1, 1, 1), (2.756, .42 * br, .55), (5.404, .20 * br, .3), (8.93, .10 * br, .16)): x = x + a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d * .33 * k))
    return fade(x, .001, .05) * .5
def anvil(f=310, d=1.5):
    t = tt(d); x = 0
    for r, a, k in ((1, .6, 1), (1.483, .8, .8), (2.09, .9, .7), (2.96, .7, .5), (4.17, .6, .35), (5.43, .5, .25), (7.9, .35, .12)): x = x + a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t / (d * .30 * k))
    x[:int(.01 * SR)] += noise(.01) * np.linspace(1, 0, int(.01 * SR)); return np.tanh(x * .8) * .7
def boom(d=3., f0=95, f1=27):
    t = tt(d); f = f1 + (f0 - f1) * np.exp(-t / .22); x = np.tanh(1.8 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t / (d * .30))
    n = svf(noise(d), 9000 * np.exp(-t / .16) + 180, .8) * np.exp(-t / (d * .14)) * .75; return fade(x * .9 + n, .0005, .2)
def whoosh(d, f0, f1, peak=.75, w=1.2):              # bruit balayé, crête à peak
    t = tt(d); k = t / d; f = f0 * (f1 / f0) ** k; e = np.where(k < peak, (k / peak) ** 2.2, ((1 - k) / (1 - peak)) ** 1.6); out = []
    for c in range(2): out.append(svf(noise(d), f * w, 1.6) * e)
    x = np.stack(out, 1); return fade(hp(x, 120), .01, .02)
def bloop(f, d=.09): t = tt(d); ph = 2 * np.pi * np.cumsum(f * (1 + 1.5 * (t / d) ** 2)) / SR; return np.sin(ph) * env(t, .006, d * .33)
def chord(ms, d, cut, det=.10, voices=7, q=.8):
    n = int(d * SR); out = np.zeros((n, 2)); cut = np.broadcast_to(cut, n).astype(float).copy()
    for c in range(2):
        x = np.zeros(n)
        for m in ms:
            for v in range(voices): x += saw(np.full(n, hz(m + det * (v - (voices - 1) / 2) / ((voices - 1) / 2) + rng.uniform(-.015, .015))), rng.random())
        out[:, c] = svf(x / (len(ms) * voices) ** .62, cut, q)
    return out
def pluck(m, cut, d=.26, q=2.2, dec=.09): t = tt(d); f = np.full(len(t), hz(m)); x = saw(f, .1) * .6 + saw(f * 1.006, .6) * .5; return fade(svf(x, cut * np.exp(-t / dec) + 160, q) * np.exp(-t / (d * .5)), .001, .02)
def bass(m, d, cut, q=1.6, sub=.5): t = tt(d); f = np.full(len(t), hz(m)); x = saw(f, 0.) * .55 + saw(f * 1.004, .37) * .45; return fade(np.tanh(1.5 * svf(x, cut * (.35 + .65 * np.exp(-t / .12)) + 60, q)) * .75 + sub * np.sin(2 * np.pi * hz(m) * t), .004, .025)

# ---------------------------------------------------------------- 0–3 s : la question
for i, m in enumerate((74, 77, 79, 81)): put(glass(m, .9, .7), i * .25, .34, (-.4, .1, -.2, .3)[i], send=.35); put(tick(1500 + 200 * i, .008), i * .25, .16)
put(kick(.5, 120, 44, 1.3, .8), 1.0, .95, send=.10); put(anvil(520, .5), 1.0, .05, send=.4)
put(whoosh(.95, 240, 5200, .72), 2.33, .55, send=.2); put(boom(2.2, 70, 30), 3.02, .50, send=.25); put(glass(86, 3.2, 1.3), 3.02, .20, .2, send=.9)
# 3–6 s : zéro absolu, presque rien. Un souffle froid et de la glace qui craque
t = tt(3.4); air = np.stack([bp(noise(3.4), 3800, 9000) for _ in range(2)], 1) * (np.sin(np.pi * np.clip(t / 3.4, 0, 1)) ** .7)[:, None]; put(air, 3.0, .014)
put(np.sin(2 * np.pi * hz(98) * t) * np.minimum(1, t / .6) * np.minimum(1, (3.4 - t) / .3), 3.0, .010)
for a, m, p in ((4.0, 93, -.5), (4.75, 88, .5), (5.25, 95, .1)): put(glass(m, 1.4, 1.6), a, .055, p, send=1.2)
for a in (3.93, 4.71, 4.74, 5.52, 5.55, 5.61): put(bp(noise(.02), 2500, 9000) * np.exp(-tt(.02) / .003), a, .20, rng.uniform(-.7, .7), send=.5)

# ---------------------------------------------------------------- compteur : des clics qui accélèrent
def counter(a, z, n, f0, f1, g, p=2.):
    for k in range(n): u = (k / n) ** (1 / p); put(tick(f0 * (f1 / f0) ** u, .006), a + u * (z - a), g * (.5 + .5 * u), rng.uniform(-.35, .35), send=.08)
counter(6.0, 6.96, 30, 1100, 2600, .13); counter(9.0, 9.96, 34, 1300, 3200, .12); counter(12.0, 12.5, 20, 1600, 3000, .08); counter(15.5, 15.94, 20, 1800, 4200, .10, 1.); counter(19.5, 19.96, 24, 2000, 5200, .10, 1.); counter(24.02, 24.48, 26, 2400, 5600, .09, 1.); counter(26.25, 26.98, 34, 1500, 6200, .12, 1.6)

# ---------------------------------------------------------------- 7–24 s : la machine chauffe. Dm9 – Bb – F – C
CH = {0: (50, 57, 60, 64, 65), 1: (46, 53, 57, 60, 62), 2: (41, 57, 60, 64, 67), 3: (48, 55, 60, 62, 64)}
bar = lambda x: 0 if x < 10 else (0 if x < 12 else 0 if x < 16 else int((x - 16) // 2) % 4)
ARP = (0, 2, 1, 3, 4, 2, 3, 1)
def heatcut(x): return float(np.interp(x, [7, 9, 10, 12, 16, 18, 20, 23], [700, 1100, 2000, 3000, 4300, 5200, 7500, 9500]))
KICKS = []
def K(x, g=.95, **k): put(kick(**k), x, g); KICKS.append(x)
put(whoosh(.9, 300, 3800, .8), 6.25, .36, send=.2)
for s in np.arange(7, 12.4, .25):                   # arpège : verre à 0 °C, scie quand ça bout
    i = int(round((s - 7) / .25)); m = CH[0][ARP[i % 8]] + 24; w = np.clip((s - 8.5) / 2.5, 0, 1); p = .5 * (-1) ** i
    put(glass(m, .7, .5 + w * .4), s, .17 * (1 - .55 * w), p, "duck", .45); put(pluck(m - 12, heatcut(s)), s, .24 * w + .02, -p, "duck", .30)
for s in (7, 8, 9): K(s, .60, f0=110, drive=1.1, click=.15)
for s, f in ((7.38, 520), (7.62, 700), (8.12, 430), (8.38, 610), (8.55, 820), (8.88, 560), (9.12, 640), (9.3, 900)): put(bloop(f, .11), s, .20, rng.uniform(-.6, .6), send=.55)
put(chord((38, 45, 53, 57), 3.0, np.linspace(220, 900, int(3 * SR))) * np.minimum(1, tt(3.) / 1.2)[:, None], 7.0, .20, bus="duck", send=.3)
put(whoosh(.85, 400, 6000, .82), 9.28, .36, send=.2)
for s in np.arange(10, 12.5, .5): K(s, .88, drive=1.5)
for s in np.arange(10.25, 12.4, .5): put(hat(.03), s, .15, .15); put(bass(38, .22, 420), s, .42, bus="duck")
for s in np.arange(10.5, 12.4, 1.): put(clap(), s, .22, send=.25)
for k in range(130):                                 # ébullition
    s = 9.7 + 2.75 * rng.random() ** .72; f = rng.uniform(260, 1300); put(bloop(f, rng.uniform(.025, .075)), s, .085 * rng.uniform(.5, 1.2), rng.uniform(-.8, .8), send=.12)
d = 1.75; t = tt(d); st = np.stack([bp(noise(d), 1800, 11000) for _ in range(2)], 1) * ((t / d) ** 2.4)[:, None]; put(fade(st, .01, .012), 10.75, .30, send=.12)

# 12,5 s : on coupe la lumière
put(anvil(140, .35), 12.5, .34, send=.35); put(kick(.3, 220, 60, 2.2, 1.), 12.5, .85); put(tick(900, .02), 12.545, .25)
d = 1.4; t = tt(d); put(np.stack([bp(noise(d), 900, 6500) for _ in range(2)], 1) * np.exp(-t / .36)[:, None], 12.5, .16, send=.3)
# 13–16 s : le fer
d = 3.44; t = tt(d); f = np.full(len(t), hz(26)); g = sum(saw(f * r, rng.random()) for r in (1, 1.007, .993, 2.004)) * .3
wob = 170 + 620 * (t / d) ** 1.6 * (.6 + .4 * np.sin(2 * np.pi * 2 * t - np.pi / 2)); gr = np.tanh(2.6 * svf(g, wob, 2.6)); put(fade(gr, .08, .02), 12.5, .36, bus="duck", send=.06); gm = np.tanh(3.2 * svf(hp(g, 160), wob * 3.2, 1.8)); put(fade(hp(gm, 220), .08, .02), 12.5, .20, bus="duck", send=.15)
for s, fr in ((13, 300), (14, 300), (14.75, 356), (15, 300)): put(anvil(fr, 1.5), s, .20, .25, send=.55)
for s in (13, 13.75, 14, 14.5, 14.75, 15, 15.25, 15.5): K(s, .92, drive=2.2)
for s in (13.5, 14.5): put(clap(), s, .30, send=.4)
for k in range(260):                                 # étincelles
    s = 13.2 + 2.7 * rng.random() ** .7; put(hp(noise(.012), 5000) * np.exp(-tt(.012) / .0018), s, .13 * rng.random() ** 2 + .01, rng.uniform(-.9, .9), send=.05)
for s, fq in ((13.62, 210), (14.35, 170), (14.98, 240), (15.4, 190)): put(bloop(fq, .16), s, .16, rng.uniform(-.2, .5), send=.3)
for k in range(24): u = k / 24; s = 14.94 + .98 * (1 - (1 - u) ** 1.55); put(clap()[:int(.09 * SR)] * np.linspace(1, 0, int(.09 * SR)), s, .07 + .22 * u, send=.15)
put(whoosh(1.9, 200, 9500, .985, 1.), 14.02, .46, send=.15)
d = 1.9; t = tt(d); put(fade(saw(hz(50) * 2 ** (2 * (t / d) ** 2), 0.) * (t / d) ** 2 * .5, .01, .01), 14.02, .16, send=.35)

# 16 s : DROP
def hit(x, g=.85): put(boom(), x, g, send=.22); put(bp(noise(1.6, True), 2500, 14000) * np.exp(-tt(1.6) / .35)[:, None], x, .17, send=.35)
hit(16.0)
for s in np.arange(16, 23.01, .5):
    K(s, 1.0, drive=1.9)
for s in np.arange(16.5, 23, 1.): put(clap(), s, .40, send=.28)
for s in np.arange(16.25, 23, .5): put(hat(.075, 6500), s, .26, .1, send=.05)
for s in np.arange(16, 23, .125): put(hat(.018, 9000), s, (.05 if s < 20 else .085) * (1.3 if int(round(s * 8)) % 2 else .8), -.25)
for b0 in np.arange(16, 23, 2.):
    c = CH[bar(b0)]; dd = min(2., 23.02 - b0); n = int(dd * SR); cc = np.linspace(heatcut(b0), heatcut(b0 + 2), n)
    put(fade(chord([m + 12 for m in c[1:]] + [c[0] + 12], dd, cc, .14), .004, .03), b0, .40, bus="duck", send=.22)
    root = {0: 38, 1: 34, 2: 41, 3: 36}[bar(b0)]
    for k in range(int(dd / .125)):
        if k % 4: put(bass(root + (12 if k % 8 == 7 else 0), .115, 900 + 60 * (b0 - 16) * 2), b0 + k * .125, .40, bus="duck")
    for k in range(int(dd / .125)):
        o = 24 if b0 < 20 else 36; m = c[ARP[k % 8]] + o; put(pluck(m, heatcut(b0) * 1.1, .22, 1.8, .07), b0 + k * .125, .17, .55 * (-1) ** k, "duck", .38)
LEAD = [(16, 77, .75), (16.75, 76, .25), (17, 74, .75), (17.75, 72, .25), (18, 74, 1.), (19, 77, .5), (19.5, 79, .5), (20, 81, .75), (20.75, 79, .25), (21, 77, .75), (21.75, 79, .25), (22, 84, .75), (22.75, 81, .27)]
for s, m, dd in LEAD:
    n = int((dd + .06) * SR); vib = 1 + .004 * np.sin(2 * np.pi * 5.5 * np.arange(n) / SR) * np.clip(np.arange(n) / SR / .3, 0, 1); x = sum(saw(hz(m) * r * vib, rng.random()) for r in (.994, 1., 1.006, .5)); put(fade(svf(x * .28, np.full(n, 4200.), .9), .006, .05), s, .20, bus="duck", send=.45)
put(whoosh(.75, 500, 11000, .9), 19.33, .50, send=.2); hit(20.0, .55)

# 23–24 s : on retient son souffle
d = .55; t = tt(d); put(fade(saw(hz(50) * 2 ** (-2.2 * t / d), 0.) * np.exp(-t / .25) * .5, .002, .1), 23.0, .28, send=.4); put(whoosh(.6, 7000, 300, .12), 23.0, .34, send=.3)
d = .45; t = tt(d); e = (t / d) ** 1.8
for r, p in ((1, -.9), (1.5, .9)): put(fade(np.sin(2 * np.pi * np.cumsum(hz(62) * r * 2 ** (2.6 * (t / d) ** 2)) / SR) * e, .01, .006), 23.5, .085, p, send=0)

# 24 s : collision
hit(24.0, 1.0); put(anvil(95, 2.4), 24.0, .30, send=.5)
for k in range(620):                                 # chaque trace laisse un grain
    s = 24.0 + rng.exponential(.38); f = rng.uniform(1400, 9500) * np.exp(-(s - 24) * .35)
    if s < 26.9: put(np.sin(2 * np.pi * f * tt(.014)) * np.exp(-tt(.014) / .0032), s, .075 * rng.uniform(.3, 1.) * np.exp(-(s - 24) * .5), rng.uniform(-1, 1), send=.22)
for s in (24.75, 25, 25.5, 25.75, 26, 26.5, 26.75): K(s, .95, drive=2.)
for s in (24.5, 25.5, 26.5): put(clap(), s, .36, send=.35)
for s in np.arange(24.5, 27, .25): put(hat(.022, 8500), s, .11, -.2)
for s, m in ((24.5, 38), (24.875, 38), (25.25, 41), (25.5, 36), (25.875, 36), (26.25, 34), (26.625, 34)): put(bass(m, .30, 1300, 2.2), s, .46, bus="duck")
for s, r in ((24.5, 0), (25.5, 3), (26.25, 1)): c = CH[r]; put(chord([m + 12 for m in c], .34, 4200 * np.exp(-tt(.34) / .10) + 200, .16) * np.exp(-tt(.34) / .16)[:, None], s, .52, bus="duck", send=.55)
put(whoosh(.8, 300, 8000, .95), 26.24, .34, send=.15)
# 27–28,5 s : douze paquets de zéros
for k in range(12):
    s = 27 + k * .125; g = .72 + .02 * k; put(kick(.16, 260, 62, 2.4, 1.), s, g); put(bp(noise(.07), 700, 6000) * np.exp(-tt(.07) / .014), s, .40, send=.12); m = 50 + k; put(chord((m, m + 7, m + 12), .11, 1500. + 420 * k, .1, 5) * np.exp(-tt(.11) / .07)[:, None], s, .50, send=.25)

# 28,5–31 s : trou noir. Le temps ralentit, puis tout est aspiré
hit(28.5, 1.0); d = 2.42; t = tt(d); low = np.sin(2 * np.pi * np.cumsum(41 - 13 * t / d) / SR) + .5 * np.sin(2 * np.pi * np.cumsum(61.5 - 19 * t / d + .8 * np.sin(2 * np.pi * .8 * t)) / SR); put(fade(np.tanh(1.4 * low) * np.minimum(1, .45 + .8 * t / d), .02, .008), 28.5, .42)
rum = np.stack([svf(noise(d), 260 + 2600 * (t / d) ** 4, 1.2) for _ in range(2)], 1) * (.25 + .9 * (t / d) ** 3)[:, None]; put(fade(rum, .1, .008), 28.5, .55)
s = 28.75; gap = .11
while s < 30.2: put(tick(2300 * np.exp(-(s - 28.75) * .75), .012), s, .22, send=.7); s += gap; gap *= 1.30
suck = whoosh(.72, 180, 12000, .985, 1.1); put(suck, 30.23, .85, send=0); d = .72; t = tt(d); put(fade(saw(hz(38) * 2 ** (4.2 * (t / d) ** 2.2), 0.) * (t / d) ** 1.6 * .5, .01, .004), 30.23, .26)

# 31–36 s : silence, puis le point final
put(bloop(420, .07), 31.0, .30, send=.25)
d = .9; t = tt(d); put(np.sin(2 * np.pi * np.cumsum(1500 * np.exp(-((t - .30) * .9) ** 2) - 900 * t ** 2) / SR) * np.sin(np.pi * t / d) ** 1.5, 31.06, .020, send=.5)
put(kick(.55, 150, 50, 1.4, .8), 32.0, 1.0, send=.14); put(anvil(880, .5), 32.0, .06, .1, send=.4); put(kick(.2, 170, 78, 1.1, .5), 32.26, .36, .1); put(kick(.12, 190, 95, 1., .4), 32.37, .16, .1)
d = 1.1; t = tt(d); put(bp(noise(d), 3000, 10000) * np.exp(-t / .3) * np.minimum(1, t / .02), 32.02, .035, .15)
for a, f, g in ((32.75, 2900, .07), (33.05, 3350, .05), (33.9, 2700, .035), (35.1, 3100, .022)): put(tick(f, .03), a, g, .2, send=.9)
for i, m in enumerate((38, 50, 57, 61, 64, 69, 74)): # ré majeur : la seule note chaude du film
    d = 2.6; t = tt(d); f = hz(m); x = (np.sin(2 * np.pi * f * t + 1.3 * np.exp(-t / .35) * np.sin(2 * np.pi * f * t)) + .15 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t / .12)) * env(t, .006, 1.05); put(fade(x, .002, .4), 33.5 + .028 * i, .15, (i - 3) * .15, send=.5)

# ---------------------------------------------------------------- mixage
L = N + SR * 6; t = np.arange(L) / SR; duck = np.ones(L)
for k in KICKS: i = int(k * SR); n = int(.30 * SR); u = np.arange(n) / n; duck[i:i + n] = np.minimum(duck[i:i + n], .16 + .84 * u ** 1.3)
ir_t = tt(2.6); ir = np.stack([lp(hp(noise(2.6), 260), 7800) * np.exp(-ir_t / .52) for _ in range(2)], 1); ir[:int(.012 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0))
def rev(x): return np.stack([sg.fftconvolve(x[:, c], ir[:, c])[:L] for c in range(2)], 1)
gate = np.ones(L)
for a, z in ((23.94, 24.0), (30.95, 31.0), (15.945, 16.0)):   # vrais silences
    gate *= 1 - np.clip((t - a) / .008, 0, 1) * (t < z)
y = (mix["dry"] + (mix["duck"] + rev(mix["vduck"]) * .9) * 1.45 * duck[:, None] + rev(mix["verb"]) * .9) * gate[:, None]
y = hp(y, 24)[:N]
y = y + (10 ** (-5.5 / 20) - 1) * lp(y, 130, 1) + .30 * hp(y, 3500, 1)     # équilibre : lisible aussi sur un téléphone
lo = sg.sosfiltfilt(sg.butter(2, 120, "lowpass", fs=SR, output="sos"), y, axis=0); y = y - lo + lo.mean(1, keepdims=True)   # graves en mono
import pyloudnorm as pyln
meter = pyln.Meter(SR); y *= 10 ** ((-13.6 - meter.integrated_loudness(y)) / 20)
w = int(.004 * SR); pk = np.maximum(1e-9, np.abs(y).max(1)); from scipy.ndimage import maximum_filter1d, uniform_filter1d
g = uniform_filter1d(np.minimum(1, .765 / maximum_filter1d(pk, 2 * w + 1)), w); y = y * g[:, None]
y = np.tanh(y * 1.02) / np.tanh(1.02) * .88 if np.abs(y).max() > .9 else y
y[-int(.35 * SR):] *= np.linspace(1, 0, int(.35 * SR))[:, None] ** 1.5
print("LUFS", round(meter.integrated_loudness(y), 1), "crête", round(20 * np.log10(np.abs(y).max()), 2), "dBFS")
os.makedirs("assets/audio", exist_ok=True); wavfile.write("assets/audio/score.wav", SR, (y * 32767).astype(np.int16))
