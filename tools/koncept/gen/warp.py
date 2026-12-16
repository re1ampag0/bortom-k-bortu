# The flat table of K5 → a 3/4 view (a homography), and the nest centres after it.
import numpy as np, json, sys
from PIL import Image, ImageFilter
src = Image.open('/home/user/bortom-k-bortu/report/koncept/assets/k5-flat.png').convert('RGBA')
S = 4; W0, H0 = 430, src.size[1] / S
OW, OH, K = 430, 446, 2          # output box (css px) and its scale
dst = [(66, 8), (364, 8), (426, 440), (4, 440)]   # TL TR BR BL of the table after the tilt
srcp = [(0, 0), (W0, 0), (W0, H0), (0, H0)]
def H(a, b):  # homography mapping points a -> b
    A = []
    for (x, y), (u, v) in zip(a, b):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    rhs = np.array([c for p in b for c in p], float)
    h = np.linalg.solve(np.array(A, float), rhs); return np.append(h, 1).reshape(3, 3)
out2in = H([(x * K, y * K) for x, y in dst], [(x * S, y * S) for x, y in srcp])
c = (out2in / out2in[2, 2]).flatten()[:8]
img = src.transform((OW * K, OH * K), Image.PERSPECTIVE, tuple(c), Image.BICUBIC)
# soft shadow of the table on the room, down-right (light from the upper left)
sh = Image.new('RGBA', img.size, (0, 0, 0, 0)); a = img.split()[3].point(lambda v: 150 if v > 10 else 0)
sh.putalpha(a.filter(ImageFilter.GaussianBlur(14))); base = Image.new('RGBA', img.size, (0, 0, 0, 0)); base.alpha_composite(sh, (10, 16)); base.alpha_composite(img)
base.save('/home/user/bortom-k-bortu/report/koncept/assets/k5-table.png')
in2out = H(srcp, dst)
def fw(x, y):
    p = in2out @ np.array([x, y, 1.0]); return p[0] / p[2], p[1] / p[2]
sy = 146.4 + 14; sh_ = 430 * 380 / 823
nests = {'И': (.159 * 430, sy + .25 * sh_), 'Г': (.814 * 430, sy + .25 * sh_), 'Ж': (.159 * 430, sy + .776 * sh_), 'М': (.814 * 430, sy + .776 * sh_)}
res = {}
for k, (x, y) in nests.items():
    X, Y = fw(x, y + 18); X2, Y2 = fw(x + 40, y + 18); scale = (X2 - X) / 40
    res[k] = [round(X, 1), round(Y, 1), round(62 * scale, 1)]
print(json.dumps(res, ensure_ascii=False))
