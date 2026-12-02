"""The game's WebP pair from a 1200 x 720 PNG: <out>/<slug>.webp (the card window) and <out>/thumb/<slug>.webp
240 x 144 (the hand). libwebp through Pillow at method 6 packs ~25 % tighter than the browser canvas at the same look.
  python3 tools/card-art/encode-webp.py <png dir> <out dir> [full quality, default 70] [thumb quality, default 80]
"""
import glob, os, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
q, tq = int(sys.argv[3]) if len(sys.argv) > 3 else 70, int(sys.argv[4]) if len(sys.argv) > 4 else 80
os.makedirs(os.path.join(out, 'thumb'), exist_ok=True)
n = full = thumb = 0
for p in sorted(glob.glob(os.path.join(src, '*.png'))):
    name = os.path.basename(p)[:-4] + '.webp'
    im = Image.open(p).convert('RGB')
    if im.size != (1200, 720): im = im.resize((1200, 720), Image.LANCZOS)
    im.save(os.path.join(out, name), 'WEBP', quality=q, method=6)
    im.resize((240, 144), Image.LANCZOS).save(os.path.join(out, 'thumb', name), 'WEBP', quality=tq, method=6)
    full += os.path.getsize(os.path.join(out, name)); thumb += os.path.getsize(os.path.join(out, 'thumb', name)); n += 1
print(f'{n} pictures: full {full} bytes (q {q}), thumb {thumb} bytes (q {tq}) -> {out}')
