"""Translate a manikin render (render_hand.py: -tone.png, -lines.png, -pts.json) into the set's drawing language:
three flat skin tones (light / half / shadow, no gradients), an outer contour that is thin towards the light and
thicker in shadow, thin tapered inner lines, and optionally (style 'engrave') hatching of the half tone (one
direction) and the shadow (crossed).  Writes an SVG fragment <g> in scene units.

  python stylize.py <job.json>
job: { src: prefix of the render, out: fragment .svg, ppu: render pixels per scene unit,
       place: { from: point name | [px, py], to: [x, y] } (scene units), tone: {lit, half, shadow, outline},
       th: [shadow_below, lit_above] (render luminance 0..1), light: [lx, ly] (2D, where the light comes FROM),
       line: {outer: [min, max], inner: w} (scene units), style: 'flat' | 'engrave',
       hatch: {step, w, angle, color, opacity}, cut: [[x0, y0], [x1, y1]] (px: keep the side left of the line) }"""
import json, math, sys
import numpy as np, cv2
from PIL import Image

job = json.load(open(sys.argv[1]))
src = job['src']
pts = json.load(open(src + '-pts.json'))['points']
if 'upm' in job:               # scene units per metre of the manikin (one scale for every view)
    js = json.load(open(src + '-pts.json')); ppu = js['size'][0] / js['ortho'] / job['upm']
elif 'scale_to' in job:          # [pointA, pointB, distance in scene units]
    a, b, du = job['scale_to']; ppu = math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) / du
else: ppu = job['ppu']
tone = np.asarray(Image.open(src + '-tone.png').convert('RGBA')).astype(np.float32) / 255
H, W = tone.shape[:2]
mask = (tone[..., 3] > .5).astype(np.uint8)
if job.get('cut'):
    (x0, y0), (x1, y1) = job['cut']
    yy, xx = np.mgrid[0:H, 0:W]
    keep = ((x1 - x0) * (yy - y0) - (y1 - y0) * (xx - x0)) < 0
    mask &= keep.astype(np.uint8)
L = (.3 * tone[..., 0] + .59 * tone[..., 1] + .11 * tone[..., 2]) / np.maximum(tone[..., 3], 1e-3)
idm0 = cv2.imread(src + '-id.png', cv2.IMREAD_UNCHANGED)
prop = (idm0[..., 3] > 128) & (idm0[..., 2] > 230)
prop = cv2.dilate(prop.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
k = lambda u: max(1, int(round(u * ppu)))          # scene units -> px


def clean(m, open_u=.25, min_area_u=1.2):
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k(open_u) | 1, k(open_u) | 1)))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k(open_u) | 1, k(open_u) | 1)))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    out = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= (min_area_u * ppu) ** 2: out[lab == i] = 1
    return out


def smooth_ring(c, sigma):
    """Gaussian smoothing of a closed contour along its arc (sigma in px)."""
    c = c.astype(np.float64)
    if len(c) < 8 or sigma <= 0: return c
    # resample to ~1px spacing
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.vstack([c, c[:1]]), axis=0).T))]
    n = max(8, int(d[-1]))
    t = np.linspace(0, d[-1], n, endpoint=False)
    cc = np.vstack([c, c[:1]])
    c = np.c_[np.interp(t, d, cc[:, 0]), np.interp(t, d, cc[:, 1])]
    r = int(3 * sigma) + 1
    g = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma ** 2)); g /= g.sum()
    pad = np.vstack([c[-r:], c, c[:r]])
    return np.c_[np.convolve(pad[:, 0], g, 'valid'), np.convolve(pad[:, 1], g, 'valid')]


def ring_path(c, step):
    c = c[::max(1, step)]
    if len(c) < 3: return ''
    # quadratic B-spline through midpoints: smooth, no overshoot
    m = (c + np.roll(c, -1, axis=0)) / 2
    s = f'M{m[-1][0]:.1f} {m[-1][1]:.1f}'
    for i in range(len(c)): s += f'Q{c[i][0]:.1f} {c[i][1]:.1f} {m[i][0]:.1f} {m[i][1]:.1f}'
    return s + 'Z'


def region_path(m, sigma_u=.22, step_u=.5):
    cs, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    d = ''
    for c in cs:
        c = c[:, 0, :]
        if len(c) < 6: continue
        d += ring_path(smooth_ring(c, sigma_u * ppu), max(1, int(step_u * ppu)))
    return d


th = job.get('th', [.3, .62])
sil = clean(mask, .2, 2)
lit = clean(((L > th[1]) & (sil > 0)).astype(np.uint8))
shd = clean(((L < th[0]) & (sil > 0)).astype(np.uint8))
T = job['tone']
cid = job.get('id', 'h3d')
d_sil = region_path(sil, .18, .35)

# outlines: the outer contour as a ribbon of varying width (light side thin, shadow side thick), plus Freestyle's
# inner lines; both rasterised, then traced into filled shapes
lr = np.zeros((H, W), np.uint8)
lx, ly = job.get('light', [-.25, -.97]); ln = math.hypot(lx, ly); lx, ly = lx / ln, ly / ln
wmin, wmax = job.get('line', {}).get('outer', [.7, 1.1])
cs, _ = cv2.findContours(sil, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
for c in cs:
    c = smooth_ring(c[:, 0, :], .18 * ppu)
    tg = np.roll(c, -3, axis=0) - np.roll(c, 3, axis=0)
    nrm = np.c_[tg[:, 1], -tg[:, 0]]; nrm /= np.maximum(np.hypot(nrm[:, 0], nrm[:, 1]), 1e-6)[:, None]
    # outward normal: test a point a little outside
    p = (c + nrm * 3).astype(int); p[:, 0] = p[:, 0].clip(0, W - 1); p[:, 1] = p[:, 1].clip(0, H - 1)
    if sil[p[:, 1], p[:, 0]].mean() > .5: nrm = -nrm
    face = nrm[:, 0] * lx + nrm[:, 1] * ly            # 1 = faces the light
    face = np.convolve(np.r_[face[-20:], face, face[:20]], np.ones(41) / 41, 'valid')
    w = wmin + (wmax - wmin) * np.clip(.5 - .5 * face, 0, 1) ** .8
    # no hand contour where a prop (the purse) is in front: that edge is the prop's own outline
    q = (c + nrm * 4).astype(int); q[:, 0] = q[:, 0].clip(0, W - 1); q[:, 1] = q[:, 1].clip(0, H - 1)
    w = np.where(prop[q[:, 1], q[:, 0]], 0, w)
    for (x, y), ww in zip(c[::2], w[::2]):
        if ww <= 0: continue
        cv2.circle(lr, (int(round(x * 4)), int(round(y * 4))), max(1, int(round(ww * ppu * 2))), 1, -1, lineType=cv2.LINE_8, shift=2)
# inner lines: where the depth jumps (a finger in front of another, the thumb over the palm) or the surface turns
# sharply (the crease between fingers); thinned to a centre line, short bits dropped, then drawn with tapered ends
from skimage.morphology import skeletonize
geo = cv2.imread(src + '-geo.png', cv2.IMREAD_UNCHANGED).astype(np.float64)
geo = geo[..., [2, 1, 0, 3]] / (65535.0 if geo.max() > 255 else 255.0)
gm_ = geo[..., 3] > .5 if geo.shape[2] == 4 else sil > 0
dep = geo[..., 2] * .6                                   # metres (the map range spans 0.6 m)
nx, ny = geo[..., 0] * 2 - 1, geo[..., 1] * 2 - 1
nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
mpp = job.get('mpp')                                     # metres per pixel (from the render)
dthr = job.get('depth_jump', .006)                       # 6 mm in depth
def shift(a, dx, dy): return np.roll(np.roll(a, dy, 0), dx, 1)
edge = np.zeros((H, W), bool)
def disc(dx, dy):
    """a step in depth to the next pixel, much bigger than the slope on either side of it"""
    d1 = shift(dep, dx, dy); d0 = shift(dep, -dx, -dy); d2 = shift(dep, 2 * dx, 2 * dy)
    st = np.abs(dep - d1); side = np.maximum(np.abs(d0 - dep), np.abs(d1 - d2))
    return (st > dthr * .3) & (st > 3 * side + 1e-4) & gm_ & shift(gm_, dx, dy)
for dx, dy in ((1, 0), (0, 1), (1, 1), (1, -1)):
    jump = disc(dx, dy); d2 = shift(dep, dx, dy)
    # mark the nearer side only (the line belongs to the occluding form)
    edge |= (jump & (dep < d2)) | shift(jump & (d2 < dep), -dx, -dy)
# boundaries between parts (palm, thumb, each finger): a line where two different fingers meet, or the thumb meets
# anything; where a finger meets the palm only if the depth also steps (a curled finger in front of the palm)
idm = cv2.imread(src + '-id.png', cv2.IMREAD_UNCHANGED)
part = np.rint(idm[..., 2].astype(np.float64) / 40 - 1).astype(int); part[(idm[..., 3] < 128) | (idm[..., 2] > 230)] = -1
pthr = job.get('palm_jump', .0025)
for dx, dy in ((1, 0), (0, 1)):
    p2 = shift(part, dx, dy); d2 = shift(dep, dx, dy)
    diff = (part != p2) & (part >= 0) & (p2 >= 0)
    palm = (part == 0) | (p2 == 0)
    thumbish = (part == 1) | (p2 == 1)
    ok = diff & (~palm | thumbish)
    edge |= ok
valley = np.zeros((H, W), bool)
if job.get('debug'):
    dbg = np.zeros((H, W, 3), np.uint8); dbg[sil > 0] = 60; dbg[valley] = (0, 200, 255); dbg[edge] = (0, 0, 255)
    cv2.imwrite(job['debug'], cv2.resize(dbg, (W // 2, H // 2), interpolation=cv2.INTER_AREA))
    pass
edge &= cv2.erode(sil, np.ones((3, 3), np.uint8), iterations=max(1, k(.35))) > 0
edge = cv2.morphologyEx(edge.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
sk = skeletonize(edge > 0)
# drop short strokes
n_, lab_, st_, _ = cv2.connectedComponentsWithStats(sk.astype(np.uint8), connectivity=8)
minlen = job.get('min_line', 1.6) * ppu
keepl = np.zeros(n_, bool); keepl[1:] = st_[1:, cv2.CC_STAT_AREA] >= minlen
sk = keepl[lab_]
# taper: width grows from the stroke's ends (distance along the skeleton, BFS) to the full inner width
iw = job.get('line', {}).get('inner', .55)
ys, xs = np.nonzero(sk)
nb = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
S = set(zip(ys.tolist(), xs.tolist()))
deg = {p: sum((p[0] + a, p[1] + b) in S for a, b in nb) for p in S}
from collections import deque
dist = {p: 0 for p in S if deg[p] <= 1}
q = deque(dist.keys())
while q:
    p = q.popleft()
    for a, b in nb:
        r = (p[0] + a, p[1] + b)
        if r in S and r not in dist: dist[r] = dist[p] + 1; q.append(r)
ramp = job.get('taper', 1.4) * ppu
inner = np.zeros((H, W), np.uint8)
for p in S:
    t = min(1, dist.get(p, ramp) / ramp)
    r = iw * ppu / 2 * (.25 + .75 * math.sin(t * math.pi / 2))
    cv2.circle(inner, (p[1] * 4, p[0] * 4), max(1, int(round(r * 4))), 1, -1, shift=2)
lr = np.maximum(lr, inner)
d_line = region_path(lr, .12, .25)

g = [f'<g id="{cid}">', f'<defs><clipPath id="{cid}-c"><path d="{d_sil}"/></clipPath></defs>',
     f'<path d="{d_sil}" fill="{T["half"]}"/>',
     f'<g clip-path="url(#{cid}-c)"><path d="{region_path(lit)}" fill="{T["lit"]}" fill-rule="evenodd"/>',
     f'<path d="{region_path(shd)}" fill="{T["shadow"]}" fill-rule="evenodd"/>']
if job.get('style') == 'engrave':
    hp = job.get('hatch', {}); step = hp.get('step', 1.9) * ppu; hw = hp.get('w', .5) * ppu
    a = math.radians(hp.get('angle', 35)); col = hp.get('color', T['outline']); op = hp.get('opacity', .8)
    def hatch(angle):
        ca, sa = math.cos(angle), math.sin(angle); R = math.hypot(W, H); s = ''
        for t in np.arange(-R, R, step):
            cx, cy = W / 2 + -sa * t, H / 2 + ca * t
            s += f'M{cx - ca * R:.0f} {cy - sa * R:.0f}L{cx + ca * R:.0f} {cy + sa * R:.0f}'
        return s
    half = ((sil > 0) & (lit == 0)).astype(np.uint8)
    for nm, m, angs in (('h', half, [a]), ('s', shd, [a, a + math.radians(90)])):
        g.append(f'<clipPath id="{cid}-{nm}"><path d="{region_path(m)}" fill-rule="evenodd"/></clipPath>')
        g.append(f'<g clip-path="url(#{cid}-{nm})" stroke="{col}" stroke-width="{hw:.2f}" opacity="{op}" fill="none">' + ''.join(f'<path d="{hatch(x)}"/>' for x in angs) + '</g>')
g.append('</g>')
g.append(f'<path d="{d_line}" fill="{T["outline"]}" fill-rule="nonzero"/>')
g.append('</g>')

fr = job['place']['from']
if isinstance(fr, str) and '+' in fr: a_, b_ = fr.split('+'); fr = [(pts[a_][0] + pts[b_][0]) / 2, (pts[a_][1] + pts[b_][1]) / 2]
elif isinstance(fr, str): fr = pts[fr][:2]
to = job['place']['to']
tr = f'translate({to[0]:.3f} {to[1]:.3f}) scale({1 / ppu:.5f}) translate({-fr[0]:.2f} {-fr[1]:.2f})'
svg = f'<g transform="{tr}">' + ''.join(g) + '</g>'
open(job['out'], 'w').write(svg)
# the placed points (scene units) for the scene to use (wrist, tips …)
P = {n: [to[0] + (p[0] - fr[0]) / ppu, to[1] + (p[1] - fr[1]) / ppu] for n, p in pts.items()}
json.dump(P, open(job['out'].replace('.svg', '-placed.json'), 'w'), indent=1)
print('wrote', job['out'], len(svg) // 1024, 'KB')
