"""Bande-son synthétisée depuis la même table que l'image : python3 scripts/generate-audio.py -> assets/audio/score.wav
Avant « mets de la musique », on n'entend que les objets. Ensuite, chaque pastille de la grille est une note."""
import json, os
import numpy as np, scipy.signal as sg, numba as nb
from scipy.io import wavfile
here = os.path.dirname(os.path.abspath(__file__)); J = json.load(open(here + "/events.json")); C = J["cfg"]; EV = J["events"]
SR = 48000; DUR = C["DUR"]; N = int(SR * DUR); rng = np.random.default_rng(12); BUS = ("foley", "music", "duck"); mix = {k: np.zeros((N + SR * 8, 2)) for k in BUS}; send = {"room": np.zeros((N + SR * 8, 2)), "hall": np.zeros((N + SR * 8, 2))}
hz = lambda m: 440 * 2 ** ((m - 69) / 12); tt = lambda d: np.arange(int(d * SR)) / SR; R = lambda a, b: rng.uniform(a, b)
def noise(d): return rng.standard_normal(int(d * SR))
def filt(x, kind, f, o=2): return sg.sosfilt(sg.butter(o, f, kind, fs=SR, output="sos"), x, axis=0)
bp = lambda x, a, b, o=2: filt(x, "bandpass", [a, b], o); lp = lambda x, f, o=2: filt(x, "lowpass", f, o); hp = lambda x, f, o=2: filt(x, "highpass", f, o)
def fade(x, a=.001, b=.01): n = len(x); return x * np.minimum(1, np.minimum(np.arange(n) / (a * SR), (n - np.arange(n)) / (b * SR)))
def put(x, t, g=1., pan=0., bus="foley", room=.18, hall=0.):
    if x.ndim == 1: a = (np.clip(pan, -1, 1) * .8 + 1) * np.pi / 4; x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
    i = int(round(t * SR)); j = max(0, -i); i = max(0, i); n = min(len(x) - j, len(mix[bus]) - i)
    if n <= 0: return
    s = x[j:j + n] * g; mix[bus][i:i + n] += s; send["room"][i:i + n] += s * room; send["hall"][i:i + n] += s * hall
@nb.njit(cache=True)
def svf(x, fc, q, mode):
    y = np.zeros_like(x); a = 0.; b = 0.
    for i in range(len(x)):
        g = np.tan(np.pi * min(max(fc[i], 20.), 20000.) / 48000.); k = 1. / q; a1 = 1. / (1. + g * (g + k)); a2 = g * a1; a3 = g * a2
        v3 = x[i] - b; v1 = a1 * a + a2 * v3; v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; y[i] = v2 if mode == 0 else v1
    return y
def saw(f, n, ph=0.):
    dt = np.broadcast_to(np.asarray(f, float) / SR, (n,)); p = (ph + np.cumsum(dt)) % 1; v = 2 * p - 1; m = p < dt; u = p[m] / dt[m]; v[m] -= u + u - u * u - 1; m = p > 1 - dt; u = (p[m] - 1) / dt[m]; v[m] -= u * u + u + u + 1; return v

# ---------- objets
def modes(f, rs, ds, amps, d, hit=.3, br=6000):
    t = tt(d); x = sum(a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t / k) for r, k, a in zip(rs, ds, amps)); n = int(.004 * SR); x[:n] += lp(noise(.004), br)[:n] * hit * np.linspace(1, 0, n); return fade(x, .0004, .01)
def thock(f=420): return modes(f, (1, 2.32, 3.9, 6.1), (.035, .02, .012, .006), (1, .55, .35, .2), .16, .9, 7000)
def thud(f=62, d=.5, click=.5): t = tt(d); x = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.6 * np.exp(-t / .022))) / SR) * np.exp(-t / (d * .3)); x += .5 * lp(noise(d), 500) * np.exp(-t / .03) * 4; y = np.tanh(x * 1.5); y[:240] += click * hp(noise(.005), 1800)[:240] * np.linspace(1, 0, 240); return fade(y, .0005, .05)
def whoosh(d, f0, f1, q=1.6, shape=.5): n = int(d * SR); k = np.arange(n) / n; e = np.where(k < shape, (k / shape) ** 2, (1 - (k - shape) / (1 - shape)) ** 1.6); return svf(noise(d), f0 * (f1 / f0) ** k, q, 1) * e * .9
def pop(f0=260, f1=780, d=.09): t = tt(d); f = f0 + (f1 - f0) * (1 - np.exp(-t / .02)); return fade(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .028), .001, .01)
def marimba(m, d=1.1, br=1.): f = hz(m); k = min(1.6, (300 / f) ** .5); return modes(f, (1, 3.93, 9.2), (.34 * k, .085 * k, .03), (1, .34 * br, .12 * br), d, .35, 3000) * .8
def kalimba(m, d=1.4): f = hz(m); return modes(f, (1, 2.01, 5.4, 8.9), (.5, .22, .05, .02), (1, .16, .16, .06), d, .2, 5000) * .7
def coin(v=1.): f = R(2500, 3700); return modes(f, (1, 1.52, 2.31, 3.17, 4.2), (R(.03, .09), .05, .035, .02, .01), (.7, .9, .7, .5, .3), .3, .8, 12000) * .35
def slide(f0, f1, d, vib=0.): t = tt(d); k = t / d; f = f0 * (f1 / f0) ** k * (1 + vib * np.sin(2 * np.pi * 9 * t)); x = np.sin(2 * np.pi * np.cumsum(f) / SR); return fade((x + .18 * np.sin(2 * np.arcsin(np.clip(x, -1, 1)))) * np.sin(np.pi * np.clip(k, 0, 1)) ** .5, .01, .05) * .5
PENTA = [0, 2, 4, 7, 9]; penta = lambda i, base=68: base + 12 * (i // 5) + PENTA[i % 5]                         # la bémol pentatonique

# ---------- frappes et envois
for e in EV:
    if e["k"] == "touche":
        if e["ch"] == " ": put(thock(210), e["t"] + .012, .34, 0); continue
        n = e["i"]; put(thock(330 + 26 * (n % 7) + R(-22, 22)), e["t"] + .012, R(.5, .62), (n - 11) / 16); put(thud(110, .12, 0), e["t"] + .012, .16)
    if e["k"] == "envoi" and e["n"] != "song": put(thud(74, .34, .9), e["t"], .75); put(pop(200, 520), e["t"] + .01, .35)
def flip(t, d, big=1.): put(whoosh(d * 1.05, 220 / big ** .5, 1500 / big ** .5, 1.3, .55), t, 1.0 * big ** .4); put(thud(58 / big ** .35, .6, .7), t + d * .93, .95)
flip(1.0, .5); flip(2.52, .48)
for i, m in enumerate((56, 63, 68, 72)): put(marimba(m, 1.6), 1.47 + i * .012, .42, (i - 1.5) / 3, hall=.25)          # « Claude. »
# les lettres deviennent des briques
put(whoosh(.8, 300, 2600, 1.2, .35), 4.58, .9)
for i in range(13): put(thock(260 + 24 * i), 5.22 + i * .013, .42, (i - 6) / 9); put(marimba(penta(i // 2, 56), .6, .6), 5.22 + i * .013, .10, (i - 6) / 9)
put(pop(300, 900), 4.62, .4, .7); put(thock(520), 6.0, .7, .9)
# la balle passe au travers : pas de choc, une glissade
G = C["game"]; put(slide(1250, 170, .85, .012), G["through"] - .02, .5, -.2); put(thock(300), 7.02, .55, -.6); put(pop(240, 420), 7.12, .45, -.6)
for i, f in enumerate((640, 560)): put(pop(f, f * .72, .12), 6.98 + i * .16, .22, .1)
flip(9.5, .5)
for i, ch in enumerate("if (balle.y === raquette.y) rebond()"):
    if ch != " ": put(hp(thock(900 + 60 * (i % 5)), 700), 9.86 + i * .0135, .15, (i - 17) / 20)
put(whoosh(.35, 500, 1800, 2), 9.98, .25); put(pop(300, 700), 10.5, .5, .2); put(kalimba(68), 10.5, .3, .3); put(pop(300, 620), 11.0, .5, .2); put(kalimba(67), 11.0, .3, .3)
put(hp(whoosh(.3, 900, 3600, 2, .3), 500), 11.98, .4); put(thud(84, .4, 1.), G["fix"] + .0, .9); put(thock(620), G["fix"], .7)
for i, m in enumerate((68, 75, 80)): put(kalimba(m, 1.6), G["fix"] + .06 * i, .36, (i - 1) / 3, hall=.25)
# rembobinage : le vrai son du premier passage, à l'envers et deux fois plus vite
a, b = int(6.0 * SR), int(7.1 * SR); rv = mix["foley"][a:b][::-1][::2] * 1.4; put(rv, G["rewind"], 1.0); put(whoosh(.5, 700, 2600, 2.5, .8), G["rewind"], .5)
# la vraie partie : chaque choc est une note
k = 0
for e in EV:
    if e["k"] == "lettre": m = penta([5, 7, 6, 8, 9, 7, 10, 8, 11, 9, 12, 13, 15][k]); k += 1; put(marimba(m, 1.2, 1.3), e["t"], .56, e["x"] / 8, hall=.22); put(kalimba(m + 12, .8), e["t"], .16, e["x"] / 8, hall=.3); put(thock(480), e["t"], .5, e["x"] / 8); put(whoosh(.45, 700, 240, 1.4, .1), e["t"], .3, e["x"] / 7)
    if e["k"] == "mur": put(thock(560), e["t"], .5, e["x"] / 8); put(marimba(56 if e["y"] > 3 else 63, .5, .5), e["t"], .25, e["x"] / 8)
    if e["k"] == "raquette": put(thud(66, .42, .8), e["t"], .8, e["x"] / 10); put(marimba(44, 1.0), e["t"], .5, e["x"] / 10); put(marimba(56, .8), e["t"], .4, e["x"] / 10)
for i, m in enumerate((56, 63, 68, 72, 75, 80)): put(marimba(m, 1.8), 18.0 + i * .03, .34, (i - 2.5) / 4, hall=.3)
put(whoosh(.5, 260, 900, 1.3), 18.08, .5); put(thud(70, .3, .4), 18.55, .5)

# ---------- gravité
put(whoosh(.75, 1600, 200, 1.4, .75), 20.58, .9); put(thud(48, .9, .3), 21.12, .9)
for i in range(10): put(pop(R(500, 900), R(180, 300), .12), 20.95 + i * .028, .16, R(-.5, .5))
put(pop(220, 660, .14), 21.32, .5)
B = json.loads(open(here + "/../src/baked.js").read().split("=", 1)[1].rstrip().rstrip(";"))
for e in EV:
    if e["k"] == "lancer": v = e["v"]; put(whoosh(.3, 400, 1500 + 1800 * v, 2., .6), e["t"] - .2, .55 + .3 * v); t = tt(.35); put(fade(np.sin(2 * np.pi * np.cumsum(150 * (1 + .5 * np.exp(-t / .05) + .12 * np.sin(2 * np.pi * 17 * t))) / SR) * np.exp(-t / .1), .001, .02), e["t"], .5)
    if e["k"] == "retombe": put(thud(92, .3, .5), e["t"], .75, .3); put(marimba(51 if e["v"] < .5 else 56, .7), e["t"], .45, .3)
# l'orbite : un accord tenu qui tourne avec la balle, et une note à chaque quart de tour
d = 31.15 - 26.5; t = tt(d); th = 2 * np.pi * t / C["grav"]["T"]; x = np.zeros((len(t), 2)); e = np.minimum(1, t / .5) * np.minimum(1, (d - t) / .35)
for m, g in ((56, .5), (63, .4), (68, .32), (72, .22), (75, .16)): v = np.sin(2 * np.pi * hz(m) * t + .6 * np.sin(2 * np.pi * .7 * t + m)) * g; pan = .5 + .42 * np.sin(th + m * .02); x[:, 0] += v * np.cos(pan * np.pi / 2); x[:, 1] += v * np.sin(pan * np.pi / 2)
put(x * (e * (.75 + .25 * np.cos(th)))[:, None], 26.5, .26, room=.1, hall=.5); a = whoosh(d, 500, 500, .9, .5); put(np.stack([a * (1 - np.sin(th)) / 2, a * (1 + np.sin(th)) / 2], 1), 26.5, .10)
for i, m in enumerate((68, 75, 80, 84, 87)): put(kalimba(m), 26.5 + i, .6, [0, .8, 0, -.8, 0][i], hall=.45)
put(pop(500, 260, .16), 30.42, .4); put(whoosh(.35, 300, 1200, 1.6), 30.98, .6); put(thud(70, .3, .5), 31.27, .6)

# ---------- argent
put(whoosh(.5, 250, 900, 1.3, .7), 33.06, .7)
for e in EV:
    if e["k"] == "piece": put(coin(), e["t"], .16 + 1.0 * e["v"] ** 1.1, e["x"] / 8, room=.1)
put(bp(noise(1.4), 2600, 9000) * np.sin(np.pi * np.linspace(0, 1, int(1.4 * SR))) ** .7, 33.3, .05); put(whoosh(.5, 700, 200, 1.5), 34.55, .5)
K = C["cash"]; n0 = 0
for c, (nm, v) in enumerate(K["cat"]):
    n = v // K["unit"]
    for j in range(n): put(hp(thock(700 + 520 * j / 64), 400), K["sort"] + c * .07 + j * (.32 / n) + .40, .16 + .02 * (j % 5 == 0), (c - 2) / 2.6, room=.08)
    put(marimba(penta(c + 2, 56), 1.), K["sort"] + c * .07 + .82, .42, (c - 2) / 2.6, hall=.15)
put(pop(300, 800), 36.5, .4, .6); put(kalimba(75), 36.5, .4, .6, hall=.2)
for i in range(12): tm = K["year"] + i * .125; put(marimba(penta(i, 56), .8, 1.2), tm, .5 + .02 * i, .5, hall=.12); put(thud(80 + 4 * i, .2, .5), tm, .42, .5); [put(coin(), tm + R(0, .03), .14, .5) for _ in range(5)]
tm = K["year"] + 11 * .125; put(thud(46, 1.1, .8), tm, 1.1)
for i, m in enumerate((44, 56, 63, 68, 72, 77)): put(marimba(m, 2.), tm + .008 * i, .42, (i - 2.5) / 5, hall=.35)
put(kalimba(80), 39.25, .3, .2, hall=.3)
put(whoosh(.45, 1800, 160, 1.2, .9), 40.08, 1.0); put(thud(40, 1.1, 1.), 40.5, 1.35); put(bp(noise(.5), 1500, 9000) * np.exp(-tt(.5) / .09), 40.5, .22)
for i in range(110): put(coin(), 40.5 + rng.exponential(.10), R(.05, .26), R(-1, 1))

# ---------- musique : la grille, case par case
S = C["song"]; T0 = S["t"]; ST = S["step"]
def kick():
    t = tt(.42); f = 48 + 150 * np.exp(-t / .020) + 34 * np.exp(-t / .075); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .17); x = np.tanh(x * 2.1) / np.tanh(2.1); x[:200] += hp(noise(.01), 2500)[:200] * np.linspace(.5, 0, 200); return fade(x, .0004, .04)
def clap():
    t = tt(.34); e = np.exp(-t / .07) * .7
    for q in (0, .010, .021, .030): e += (t >= q) * np.exp(-np.maximum(0, t - q) / .005) * .8
    return bp(noise(.34), 850, 6800) * e * .75
def hat(op=False): d = .22 if op else .055; t = tt(d); m = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (3271, 4583, 5417, 6791, 8123)) / 5; return fade(hp(.55 * m + .7 * noise(d), 7600, 4) * np.exp(-t / (.07 if op else .017)), .0005, .01) * .55
def bass(m, d): n = int(d * SR); t = np.arange(n) / SR; f = hz(m) * (1 + .5 * np.exp(-t / .006)); x = .6 * saw(f, n) + .5 * saw(f * 1.004, n, .3) ; x = svf(x, 160 + 1500 * np.exp(-t / .09), 1.5, 0); x = x + .9 * np.sin(2 * np.pi * np.cumsum(f) / SR); return fade(np.tanh(x * 1.1) * np.minimum(1, np.exp(-(t - d * .75) / .05)), .002, .02) * .55
def ep(m, d): t = tt(d); f = hz(m); i = 1.5 * np.exp(-t / .22); return fade(np.sin(2 * np.pi * f * t + i * np.sin(2 * np.pi * f * t) + .35 * np.exp(-t / .05) * np.sin(2 * np.pi * f * 14 * t)) * np.exp(-t / (d * .45)), .002, .05)
def stab(m, d, bright): n = int(d * SR); t = np.arange(n) / SR; x = sum(saw(hz(m) * (1 + q), n, R(0, 1)) for q in (-.0045, .0002, .005)) / 3; return fade(svf(x, 350 + bright * np.exp(-t / .16), 1.1, 0) * np.exp(-t / (d * .42)), .003, .05)
def bell(m, d=1.8): t = tt(d); f = hz(m); return fade(np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t / .25) * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t / .5), .001, .1) * .5 + kalimba(m, d) * .5
# accords par demi-mesure : [basse, notes]
H = [[(41, (56, 60, 63, 67))] * 2, [(41, (56, 60, 63, 67))] * 2, [(37, (56, 60, 63, 65))] * 2, [(39, (55, 58, 61, 65))] * 2, [(36, (55, 58, 63, 67)), (41, (56, 60, 63, 67))], [(37, (56, 60, 63, 65)), (39, (55, 60, 61, 65))]]
PL = [[75, 80, 79, 75, 72, 75], [75, 77, 79, 82, 80, 79], [79, 80, 84, 82, 80, 79], [80, 84, 82, 80, 87, 84]]; BE = {4: [87, 92, 91], 5: [89, 92, 94, 96, 99]}
kicks = []; pats = S["pat"]
for b in range(S["bars"]):
    row = pats[b]; cnt = {}
    for c in range(16):
        tm = T0 + b * 2 + c * ST; sw = .012 if c % 2 else 0; root, ch = H[b][c // 8]; pan = (c - 7.5) / 16
        for r in range(8):
            if row[r][c] != "x": continue
            i = cnt.get(r, 0); cnt[r] = i + 1
            if r == 7: put(kick(), tm, 1.0, 0, "music", 0, 0); kicks.append(tm)
            if r == 6: put(clap(), tm, .62 if c in (4, 12) else .38, .05, "music", .15, .12)
            if r == 5: put(hat(c % 4 == 2), tm + sw, (.5 if c % 4 == 2 else .32) * R(.85, 1.1), .25, "music", .04, 0)
            if r == 4: n = next((q for q in range(c + 1, 17) if q == 16 or row[4][q] == "x"), 16) - c; m = root + (12 if c in (6, 14) else 0) + (7 if c == 12 and b % 2 else 0); put(bass(m, min(n * ST, .34)), tm, .95, 0, "duck", 0, 0)
            if r == 3: [put(stab(m, .9, 1500 + 500 * b) + .8 * ep(m, .9), tm, .17, -.35 + .1 * q, "duck", .1, .22) for q, m in enumerate(ch[:2])]
            if r == 2: [put(stab(m, .9, 1900 + 600 * b) + .8 * ep(m, .9), tm, .17, .25 + .12 * q, "duck", .1, .25) for q, m in enumerate(ch[2:])]
            if r == 1: m = PL[b - 2][i % 6]; put(marimba(m, .8, 1.5) + .5 * kalimba(m, .8), tm + sw, .40, pan, "music", .1, .22)
            if r == 0: put(bell(BE[b][i % len(BE[b])]), tm, .30, -pan, "music", .1, .4)
put(whoosh(.35, 200, 1500, 1.2, .8), 41.72, .5, 0, "music"); t = tt(1.6); put(np.stack([hp(noise(1.6), 5000), hp(noise(1.6), 5000)], 1) * np.exp(-t / .4)[:, None], 50.0, .13, 0, "music", .1, .2)
for i, tm in enumerate((50.25, 50.375, 50.5)): put(pop(300 + 90 * i, 900 + 120 * i), tm, .5, (.7, -.6, -.6)[i])
for i, tm in enumerate((53.0, 53.0625, 53.125, 53.1875)): put(pop(800 - 90 * i, 300, .12), tm + .1, .34, (-.6, .6, -.6, .6)[i])
put(whoosh(.62, 170, 1300, 1.1, .6), 53.38, 1.1); put(thud(40, 1.4, .8), 54.0, 1.35); put(kick(), 54.0, .9, 0, "music", 0, .1); put(bass(32, .9), 54.0, .9, 0, "music", 0, .1)
for i, m in enumerate((56, 63, 67, 70, 72, 75)): put(stab(m, 2.4, 2600) * .7 + ep(m, 2.4), 54.0, .20, (i - 2.5) / 4, "music", .1, .5); put(marimba(m + 12, 1.8), 54.0 + .012 * i, .24, (2.5 - i) / 4, hall=.4)
flip(55.9, .56, 1.6); put(pop(260, 620, .12), 56.42, .5, -.5); put(thock(300), 57.4, .42, -.5)

# ---------- mixage
sc = np.ones(N + SR * 8); q = np.arange(int(.3 * SR)) / SR; dip = 1 - .72 * np.exp(-np.maximum(0, q - .02) / .075) * np.minimum(1, q / .004)
for tm in kicks: i = int(tm * SR); sc[i:i + len(q)] = np.minimum(sc[i:i + len(q)], dip)
mix["duck"] *= sc[:, None]
def ir(d, lo, hi, pre): n = int(d * SR); t = np.arange(n) / SR; x = np.stack([bp(noise(d), lo, hi, 1), bp(noise(d), lo, hi, 1)], 1) * np.exp(-t / (d / 5.5))[:, None]; x = np.concatenate([np.zeros((int(pre * SR), 2)), x]); return x / np.sqrt((x ** 2).sum(0))
wet = 0
for k, h, g in (("room", ir(.45, 250, 7000, .004), .75), ("hall", ir(2.4, 300, 6500, .022), .62)): w = np.stack([sg.fftconvolve(send[k][:, c], h[:, c])[:N + SR] for c in (0, 1)], 1); wet = wet + w * g
gate = np.ones(N + SR); i0 = int(53.95 * SR)
y = 1.18 * mix["foley"][:N + SR] + 1.22 * mix["music"][:N + SR] + 1.3 * mix["duck"][:N + SR] + wet; y = hp(y, 28)[:N]; low = lp(y, 130, 2); y = y - low + np.repeat(low.mean(1)[:, None], 2, 1)   # grave en mono
e = np.ones(N); e[-int(.08 * SR):] = np.linspace(1, 0, int(.08 * SR)); y *= e[:, None]
import pyloudnorm as pyln
meter = pyln.Meter(SR)
def limit(y, ceil=.86):                                          # limiteur à anticipation, crêtes inter-échantillons comprises
    up = np.abs(sg.resample_poly(y, 4, 1, axis=0)).max(1).reshape(-1, 4).max(1)[:len(y)]; g = np.minimum(1, ceil / np.maximum(up, 1e-9)); w = int(.004 * SR); from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = minimum_filter1d(g, 2 * w + 1); r = np.empty_like(g); s = 1.; k = np.exp(-1 / (.09 * SR))
    for i in range(len(g)): s = g[i] if g[i] < s else 1 - (1 - s) * k if 1 - (1 - s) * k < g[i] else g[i]; r[i] = s
    return y * uniform_filter1d(r, w)[:, None]
limit_core = limit
for _ in range(3): y = y * 10 ** ((-14.2 - meter.integrated_loudness(y)) / 20); y = limit_core(np.tanh(y * .9) / .9 if _ == 0 else y)
wavfile.write(here + "/../assets/audio/score.wav", SR, (np.clip(y, -1, 1) * 32767).astype(np.int16))
print("LUFS", round(meter.integrated_loudness(y), 1), "crête vraie dBFS", round(20 * np.log10(np.abs(sg.resample_poly(y, 4, 1, axis=0)).max()), 2))
for a, b, n in ((0, 5, "intro"), (5, 13, "bug"), (13, 18.5, "partie"), (20.5, 31, "gravité"), (33, 40, "argent"), (42, 46, "musique début"), (46, 54, "musique pleine"), (54, 58, "fin")): print(f"  {n:15s} {meter.integrated_loudness(y[int(a*SR):int(b*SR)]):6.1f} LUFS")
