# Style variants of the kit ship renders (K.ship of tools/card-art/scenes/kit, cropped by ../look/scripts/make-ships.py).
# usage: python3 make-ships2.py <in dir = docs/ui/look/assets/ships> <out dir = docs/ui/look2/assets/ships>
# Waterline: 89.4 % of the picture height, as in look 1. Only the variants the look 2 styles need are written.
import sys, os
from PIL import Image, ImageFilter, ImageOps, ImageEnhance, ImageChops
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
KINDS = ['pearl', 'revenge', 'endeavour', 'dutch']
def save(im, name): im.save(os.path.join(out, name + '.webp'), 'WEBP', quality=84, method=6)
def load(kind, light, r): return Image.open(os.path.join(src, f'{kind}-{light}{r}.webp')).convert('RGBA')
def solid_alpha(im, t=110): return im.getchannel('A').point(lambda v: 255 if v > t else 0)
def no_foam(im):  # the kit draws foam and a wake under the waterline; flat styles draw their own water
    W, H = im.size; cut = Image.new('L', im.size, 255); cut.paste(0, (0, int(H * .905), W, H))
    im.putalpha(ImageChops.multiply(im.getchannel('A'), cut)); return im
def ramp(lum, stops):  # luminance → flat colours: stops = [(upper lum, (r,g,b)), ...]
    lut = []
    for v in range(256):
        for t, c in stops:
            if v <= t: lut.append(c); break
    r = Image.new('L', lum.size); g = Image.new('L', lum.size); b = Image.new('L', lum.size)
    return Image.merge('RGB', [lum.point([c[i] for c in lut]) for i in range(3)])

for kind in KINDS:
    for r in ['', '-r']:
        day = no_foam(load(kind, 'day', r)); a = solid_alpha(day)
        # glass: posterised jewel tones, lead came between the tone areas and around the ship
        rgb = ImageOps.equalize(day.convert('RGB'), mask=a)
        rgb = Image.blend(day.convert('RGB'), rgb, .3 if kind == 'pearl' else .55)
        rgb = ImageEnhance.Color(rgb).enhance(1.7).filter(ImageFilter.ModeFilter(7))
        q = rgb.quantize(colors=8, method=Image.Quantize.MEDIANCUT).convert('RGB').filter(ImageFilter.ModeFilter(9))
        lab = q.convert('L')
        edges = lab.filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 6 else 0).filter(ImageFilter.MaxFilter(3))
        rim = ImageChops.subtract(a.filter(ImageFilter.MaxFilter(5)), a.filter(ImageFilter.MinFilter(3)))
        lead = ImageChops.lighter(ImageChops.multiply(edges, a), rim)
        g = Image.new('RGBA', day.size, (0, 0, 0, 0)); g.paste(q.convert('RGBA'), mask=a)
        g.paste(Image.new('RGBA', day.size, (22, 18, 16, 255)), mask=lead)
        save(g, f'{kind}-glass{r}')
        # poster: four flat inks by luminance, clean edges, no rigging hair
        lum = ImageOps.equalize(ImageOps.grayscale(day), mask=a)
        lum = Image.blend(ImageOps.autocontrast(ImageOps.grayscale(day), cutoff=2), lum, .3 if kind == 'pearl' else .6).filter(ImageFilter.MedianFilter(5))
        p = ramp(lum, [(58, (24, 36, 56)), (112, (46, 82, 98)), (176, (214, 148, 84)), (255, (246, 233, 204))])
        pa = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
        pi = Image.new('RGBA', day.size, (0, 0, 0, 0)); pi.paste(p.convert('RGBA'), mask=pa)
        save(pi, f'{kind}-poster{r}')
        # sun (tropical noon): richer colour, a thin dark-blue outline (no rigging in the outline)
        s = ImageEnhance.Brightness(ImageEnhance.Color(day).enhance(1.3)).enhance(1.05)
        oa = solid_alpha(day, 90).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MaxFilter(5))
        base = Image.new('RGBA', day.size, (0, 0, 0, 0)); base.paste(Image.new('RGBA', day.size, (16, 52, 74, 255)), mask=oa)
        base.alpha_composite(s); save(base, f'{kind}-sun{r}')
        # oil: the dusk render with painted blotches and a warm varnish
        dusk = no_foam(load(kind, 'dusk', r)); da = dusk.getchannel('A')
        o = dusk.convert('RGB').filter(ImageFilter.ModeFilter(7)).filter(ImageFilter.SMOOTH_MORE)
        o = Image.blend(o, Image.new('RGB', o.size, (120, 70, 20)), .12)
        o = ImageEnhance.Contrast(o).enhance(1.12)
        oi = o.convert('RGBA'); oi.putalpha(da.filter(ImageFilter.ModeFilter(5)))
        save(oi, f'{kind}-oil{r}')
print('ok')
