"""Contours de lettres et polices statiques, tirés des polices variables (OFL).
   python3 scripts/bake-type.py <dossier node_modules>  ->  src/glyphs.js + assets/fonts/*.woff2"""
import json, sys, os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont as inst, OverlapMode
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.subset import Subsetter, Options
R = sys.argv[1] + "/@fontsource-variable"; here = os.path.dirname(os.path.abspath(__file__)) + "/.."
BRI = R + "/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2"
MONO = R + "/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2"
def woff(src, axes, name, text=None):
    f = inst(TTFont(src), axes); o = Options(); o.flavor = "woff2"; o.layout_features = ["kern", "liga", "calt", "mark", "tnum"] if "mono" not in name else ["kern"]
    s = Subsetter(o); s.populate(unicodes=[*range(32, 127), *range(0xA0, 0x180), 0x2019, 0x2026, 0x2013, 0x2014, 0x20AC, 0x202F, 0x2192, 0xD7]); s.subset(f); f.flavor = "woff2"; f.save(f"{here}/assets/fonts/{name}.woff2")
def bake(src, axes, chars, upm_round=4):
    f = inst(TTFont(src), axes, overlap=OverlapMode.REMOVE); gs = f.getGlyphSet(); cm = f.getBestCmap(); upm = f["head"].unitsPerEm; out = {}
    for ch in chars:
        if ord(ch) not in cm: print("absent", ch); continue
        p = DecomposingRecordingPen(gs); g = gs[cm[ord(ch)]]; g.draw(p); cs = []; cur = []
        r = lambda q: [round(q[0] / upm, 4), round(q[1] / upm, 4)]
        for op, a in p.value:
            if op == "moveTo": cur = r(a[0])
            elif op == "lineTo": cur += ["L", *r(a[0])]
            elif op == "qCurveTo":
                if a[-1] is None:                                   # contour sans point sur la courbe
                    a = a[:-1]; m = ((a[-1][0] + a[0][0]) / 2, (a[-1][1] + a[0][1]) / 2); cur = r(m); a = (*a, m)
                for i in range(len(a) - 1):
                    e = a[-1] if i == len(a) - 2 else ((a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2); cur += ["Q", *r(a[i]), *r(e)]
            elif op == "curveTo": cur += ["C", *r(a[0]), *r(a[1]), *r(a[2])]
            elif op in ("closePath", "endPath"): cs.append(cur)
        out[ch] = {"w": round(g.width / upm, 4), "c": cs}
    return out
def kern(path, chars):
    import uharfbuzz as hb
    tt = TTFont(path); tt.flavor = None; import io; b = io.BytesIO(); tt.save(b); font = hb.Font(hb.Face(b.getvalue())); upm = tt["head"].unitsPerEm; adv = {}; out = {}
    def w(s): bu = hb.Buffer(); bu.add_str(s); bu.guess_segment_properties(); hb.shape(font, bu, {"liga": False}); return [p.x_advance for p in bu.glyph_positions]
    for c in chars: adv[c] = w(c)[0]
    for a in chars:
        for b_ in chars:
            q = w(a + b_)
            if len(q) == 2 and q[0] != adv[a]: out[a + b_] = round((q[0] - adv[a]) / upm, 4)
    return out
if __name__ == "__main__":
    A = {"wght": 800, "wdth": 100, "opsz": 96}
    TXT = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789àâçéèêëîïôùûüÀÇÉÈÊ.,;:!?'’\"-–—()+=×€…%/→"
    MON = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789éèàùç.,;:()={}<>+-*/_' "
    woff(BRI, A, "bricolage-800"); woff(MONO, {"wght": 700}, "mono-700")
    g = bake(BRI, A, TXT); g[" "] = {"w": round(TTFont(f"{here}/assets/fonts/bricolage-800.woff2")["hmtx"]["space"][0] / TTFont(BRI)["head"].unitsPerEm, 4), "c": []}
    d = {"disp": {"g": g, "k": kern(f"{here}/assets/fonts/bricolage-800.woff2", TXT + " ")}, "mono": {"g": bake(MONO, {"wght": 700}, MON), "k": {}}}
    open(f"{here}/src/glyphs.js", "w").write("window.GLYPHS=" + json.dumps(d, ensure_ascii=False, separators=(",", ":")) + ";\n"); print(len(g), len(d["disp"]["k"]), "paires crénées")
