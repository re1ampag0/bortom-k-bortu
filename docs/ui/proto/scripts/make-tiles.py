# Seamless texture tiles for the prototypes, drawn procedurally (own art, no photos). Deterministic (seeded).
#   python3 docs/ui/proto/scripts/make-tiles.py   -> docs/ui/proto/assets/tiles/*.webp
import numpy as np, os
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'tiles')
rng = np.random.default_rng(7)

def pnoise(h, w, sy, sx=None):
    """Periodic smooth noise: white noise low-passed in the frequency domain (tiles seamlessly)."""
    sx = sy if sx is None else sx
    n = rng.standard_normal((h, w))
    fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.fftfreq(w)[None, :]
    g = np.exp(-((fy * sy) ** 2 + (fx * sx) ** 2) * 2 * np.pi ** 2)
    r = np.real(np.fft.ifft2(np.fft.fft2(n) * g))
    return (r - r.mean()) / (r.std() + 1e-9)

def save(name, arr, q=82):
    im = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'))
    p = os.path.join(OUT, name); im.save(p, 'WEBP', quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'KB')

def colorize(t, lo, hi):
    lo = np.array(lo, float); hi = np.array(hi, float)
    t = np.clip(t, 0, 1)[..., None]
    return lo + (hi - lo) * t

# 1 parchment (print kit paper): soft blotches + fibre grain
h = w = 256
t = 0.62 + 0.10 * pnoise(h, w, 28) + 0.05 * pnoise(h, w, 9) + 0.035 * pnoise(h, w, 1.2) + 0.02 * pnoise(h, w, 0.6, 4)
save('parchment.webp', colorize(t, (196, 172, 128), (252, 243, 222)))

# 2 deck planks: horizontal boards 96 px, grain stretched along x, seams, knots
h, w = 384, 512
grain = pnoise(h, w, 1.2, 40) * 0.55 + pnoise(h, w, 0.5, 14) * 0.25 + pnoise(h, w, 10, 60) * 0.35
rows = np.arange(h)[:, None] % 96
board = np.floor(np.arange(h) / 96)[:, None]
tone = (np.sin(board * 2.3) * 0.06)
t = 0.52 + 0.11 * grain + tone
t = np.where(rows < 2, 0.08, t); t = np.where(rows == 2, t - 0.12, t); t = np.where(rows > 93, t - 0.10, t)
# butt joints at different x per board
for b in range(4):
    x = (97 + b * 151) % w
    t[b * 96:(b + 1) * 96, x:x + 2] = 0.10
save('planks.webp', colorize(t, (58, 34, 18), (176, 120, 70)))

# 3 dark planks for the night table (cinema)
t2 = 0.45 + 0.10 * grain + tone
t2 = np.where(rows < 2, 0.0, t2); t2 = np.where(rows > 93, t2 - 0.12, t2)
for b in range(4):
    x = (97 + b * 151) % w; t2[b * 96:(b + 1) * 96, x:x + 2] = 0.0
save('planks-night.webp', colorize(t2, (12, 8, 6), (92, 62, 40)), 78)

# 4 sailcloth: tight weave + slubs
h = w = 128
yy, xx = np.mgrid[0:h, 0:w]
weave = 0.5 + 0.18 * np.sin(xx * np.pi / 2) * np.sin(yy * np.pi / 2) + 0.07 * pnoise(h, w, 0.6, 6) + 0.06 * pnoise(h, w, 6, 0.6) + 0.05 * pnoise(h, w, 10)
save('canvas.webp', colorize(weave, (176, 160, 126), (247, 238, 214)))

# 5 slate (chalk direction): dark blue-green stone, chalk dust haze
h = w = 256
t = 0.35 + 0.08 * pnoise(h, w, 20) + 0.05 * pnoise(h, w, 2) + 0.04 * pnoise(h, w, 0.7)
dust = np.clip(pnoise(h, w, 30) * 0.5 + 0.2, 0, 1) ** 2 * 0.25
save('slate.webp', colorize(t + dust, (18, 26, 26), (92, 108, 104)))

# 6 chart paper (admiralty blue print): cyanotype blue with fibres
t = 0.5 + 0.07 * pnoise(h, w, 24) + 0.05 * pnoise(h, w, 1.5) + 0.03 * pnoise(h, w, 0.5, 5)
save('cyanotype.webp', colorize(t, (10, 42, 82), (40, 92, 142)))

# 7 card stock for the toy theatre: warm board with fine tooth
t = 0.6 + 0.05 * pnoise(h, w, 16) + 0.05 * pnoise(h, w, 0.7)
save('board.webp', colorize(t, (210, 190, 150), (250, 236, 206)))
