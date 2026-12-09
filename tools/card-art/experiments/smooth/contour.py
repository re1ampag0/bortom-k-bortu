# Traces the silhouettes measure.mjs rendered and counts the kinks of their outer contour.
#   python3 tools/card-art/experiments/smooth/contour.py report/art/measure
# A kink: the tangent turns more than LIM degrees within WIN units of arc (0.3 units ~ 1 printed pixel at 300 dpi),
# after a light smoothing that removes the pixel staircase. Prints a table and writes kinks.json; marks the kinks
# in red on <lib>-<part>-kinks.png.
import sys, json, math
import numpy as np
from PIL import Image, ImageDraw
d = sys.argv[1]; LIM = 15.0; WIN = 0.3
L = json.load(open(f'{d}/list.json'))

def trace(m):
    # Moore-neighbour tracing of the outer boundary of the largest blob, starting at the top-left foreground pixel
    H, W = m.shape; ys, xs = np.nonzero(m)
    if not len(ys): return []
    i = np.lexsort((xs, ys))[0]; start = (int(ys[i]), int(xs[i]))
    nb = [(-1,0),(-1,1),(0,1),(1,1),(1,0),(1,-1),(0,-1),(-1,-1)]
    def fg(p): return 0 <= p[0] < H and 0 <= p[1] < W and m[p]
    out = [start]; cur = start; back = 6  # came from the west
    for _ in range(4 * (H + W) * 50):
        found = False
        for k in range(8):
            dd = (back + 1 + k) % 8; q = (cur[0] + nb[dd][0], cur[1] + nb[dd][1])
            if fg(q): back = (dd + 4) % 8; cur = q; found = True; break
        if not found or (cur == start and len(out) > 2): break
        out.append(cur)
    return out

res = []
for e in L:
    im = Image.open(e['file']); a = np.array(im)[:, :, 3] > 127; px = e['px']
    c = np.array(trace(a), float)[:, ::-1]  # x, y
    # resample to equal arc steps of 0.05 units, smooth (sigma 0.06 units)
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[c, c[:1]], axis=0).T))]; tot = seg[-1]
    st = 0.05 * px; n = int(tot / st); s = np.linspace(0, tot, n, endpoint=False)
    cc = np.r_[c, c[:1]]; P = np.c_[np.interp(s, seg, cc[:, 0]), np.interp(s, seg, cc[:, 1])]
    k = np.exp(-0.5 * (np.arange(-4, 5) * 0.05 / 0.06) ** 2); k /= k.sum()
    P = np.c_[[np.convolve(np.r_[P[-4:, j], P[:, j], P[:4, j]], k, 'valid') for j in (0, 1)]].T
    h = int(round(WIN / 2 / 0.05))  # samples each side
    tan = lambda i0, i1: math.atan2(*(P[i1 % n] - P[i0 % n])[::-1])
    turn = np.array([abs((math.degrees(tan(i, i + h) - tan(i - h, i)) + 180) % 360 - 180) for i in range(n)])
    # local maxima above the limit, merged within WIN
    ks = [i for i in range(n) if turn[i] > LIM and turn[i] >= turn[(i - 1) % n] and turn[i] >= turn[(i + 1) % n]]
    merged = []
    for i in ks:
        if merged and i - merged[-1] < 2 * h: continue
        merged.append(i)
    col = Image.open(e['file'].replace('-sil.png', '-col.png')).convert('RGB'); dr = ImageDraw.Draw(col)
    for i in merged:
        x, y = P[i]; dr.ellipse((x - 9, y - 9, x + 9, y + 9), outline=(230, 0, 0), width=3)
    col.save(e['file'].replace('-sil.png', '-kinks.png'))
    res.append({'lib': e['lib'], 'part': e['name'], 'contour_units': round(tot / px, 1), 'kinks': len(merged),
                'max_turn_deg': round(float(turn.max()), 1)})
json.dump(res, open(f'{d}/kinks.json', 'w'), indent=1, ensure_ascii=False)
print(f"{'part':16} {'lib':4} {'contour,u':>9} {'kinks>15deg/0.3u':>17} {'max turn':>9}")
for r in res: print(f"{r['part']:16} {r['lib']:4} {r['contour_units']:9} {r['kinks']:17} {r['max_turn_deg']:9}")
