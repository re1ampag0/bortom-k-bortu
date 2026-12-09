# Crops the kit renders (tools/card-art/scenes/kit, K.ship) to one box and saves light WebP variants for the look styles.
# usage: python3 make-ships.py <dir with <kind>-<light>[-r].png> <out dir>
# Waterline of every output picture: 89.4 % of its height (the render puts it at y=650 of 720, the crop starts at 60).
import sys, glob, os
from PIL import Image, ImageOps, ImageFilter
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
def save(im, name): im.save(os.path.join(out, name + '.webp'), 'WEBP', quality=82, method=6)
for f in sorted(glob.glob(os.path.join(src, '*.png'))):
    name = os.path.basename(f)[:-4]
    im = Image.open(f).convert('RGBA').crop((0, 60, 1000, 720)).resize((600, 396), Image.LANCZOS)
    if '-fog' in name: continue
    save(im, name)
    if '-day' in name:  # ink (woodcut): ink, a hatched mid tone and paper inside the ship, ink edges; outside transparent
        g = ImageOps.grayscale(im); a = im.getchannel('A').point(lambda v: 255 if v > 110 else 0)
        edges = g.filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 38 else 0)
        W, H = im.size
        hatch = Image.new('L', im.size, 0); hp = hatch.load()
        for y in range(H):
            for x in range(W):
                if (x + y) % 4 < 2: hp[x, y] = 255
        lv = g.point(lambda v: 2 if v < 80 else (1 if v < 165 else 0))
        ink = Image.new('L', im.size, 0)
        ink.paste(255, mask=lv.point(lambda v: 255 if v == 2 else 0))
        ink.paste(255, mask=Image.composite(hatch, Image.new('L', im.size, 0), lv.point(lambda v: 255 if v == 1 else 0)))
        ink.paste(255, mask=edges)
        out_im = Image.new('RGBA', im.size, (0, 0, 0, 0))
        paper = Image.new('RGBA', im.size, (243, 233, 210, 255)); blk = Image.new('RGBA', im.size, (26, 20, 16, 255))
        out_im.paste(paper, mask=a); out_im.paste(blk, mask=Image.composite(ink, Image.new('L', im.size, 0), a))
        save(out_im, name.replace('-day', '-ink'))
