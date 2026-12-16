# Style variants of the kit ship renders (K.ship of tools/card-art/scenes/kit, cropped by ../look/scripts/make-ships.py).
# usage: python3 make-ships2.py <in dir = docs/ui/look/assets/ships> <out dir = docs/ui/look2/assets/ships>
# Waterline: 89.4 % of the picture height, as in look 1. Only the variants the look 2 styles need are written.
import sys, os
from PIL import Image, ImageFilter, ImageOps, ImageEnhance, ImageChops
src, out = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3] if len(sys.argv) > 3 else None  # e.g. 'toon' or 'poster': write only that variant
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

for kind in (KINDS if ONLY in (None, 'poster', 'glass') else []):
    for r in ['', '-r']:
        day = no_foam(load(kind, 'day', r)); a = solid_alpha(day)
        # glass: posterised jewel tones, lead came between the tone areas and around the ship
        if ONLY == 'glass': W, H = day.size; a.paste(0, (int(W * .78), int(H * .86), W, H))  # foam specks right of the stern
        rgb = ImageOps.equalize(day.convert('RGB'), mask=a)
        rgb = Image.blend(day.convert('RGB'), rgb, .3 if kind == 'pearl' else .55)
        rgb = ImageEnhance.Color(rgb).enhance(1.7).filter(ImageFilter.ModeFilter(9)).filter(ImageFilter.ModeFilter(9))
        q = rgb.quantize(colors=7, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').filter(ImageFilter.ModeFilter(11)).filter(ImageFilter.ModeFilter(9))
        lab = q.convert('L')  # lead came 3–4 px between the panes and around the ship; no noise
        edges = lab.filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 6 else 0).filter(ImageFilter.MaxFilter(5))
        rim = ImageChops.subtract(a.filter(ImageFilter.MaxFilter(7)), a.filter(ImageFilter.MinFilter(3)))
        lead = ImageChops.lighter(ImageChops.multiply(edges, a), rim)
        g = Image.new('RGBA', day.size, (0, 0, 0, 0)); g.paste(q.convert('RGBA'), mask=a)
        g.paste(Image.new('RGBA', day.size, (22, 18, 16, 255)), mask=lead)
        if ONLY in (None, 'glass'): save(g, f'{kind}-glass{r}')
        # poster: four flat inks by luminance, clean edges, no rigging hair
        lum = ImageOps.equalize(ImageOps.grayscale(day), mask=a)
        lum = Image.blend(ImageOps.autocontrast(ImageOps.grayscale(day), cutoff=2), lum, .3 if kind == 'pearl' else .6).filter(ImageFilter.MedianFilter(5))
        mid = (217, 71, 43) if kind == 'revenge' else (214, 148, 84)  # «Месть» keeps vermilion sails: a Pirate, not the Company
        lum = lum.filter(ImageFilter.ModeFilter(9))
        p = ramp(lum, [(58, (24, 36, 56)), (112, (46, 82, 98)), (176, mid), (255, (246, 233, 204))]).filter(ImageFilter.ModeFilter(9)).filter(ImageFilter.ModeFilter(7))
        pa = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
        pi = Image.new('RGBA', day.size, (0, 0, 0, 0)); pi.paste(p.convert('RGBA'), mask=pa)
        if ONLY in (None, 'poster'): save(pi, f'{kind}-poster{r}')
        # sun (tropical noon): richer colour, a thin dark-blue outline (no rigging in the outline)
        s = ImageEnhance.Brightness(ImageEnhance.Color(day).enhance(1.3)).enhance(1.05)
        oa = solid_alpha(day, 90).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MaxFilter(5))
        base = Image.new('RGBA', day.size, (0, 0, 0, 0)); base.paste(Image.new('RGBA', day.size, (16, 52, 74, 255)), mask=oa)
        base.alpha_composite(s)
        if not ONLY: save(base, f'{kind}-sun{r}')
        # oil: the dusk render with painted blotches and a warm varnish
        dusk = no_foam(load(kind, 'dusk', r)); da = dusk.getchannel('A')
        o = dusk.convert('RGB').filter(ImageFilter.ModeFilter(7)).filter(ImageFilter.SMOOTH_MORE)
        o = Image.blend(o, Image.new('RGB', o.size, (120, 70, 20)), .12)
        o = ImageEnhance.Contrast(o).enhance(1.12)
        oi = o.convert('RGBA'); oi.putalpha(da.filter(ImageFilter.ModeFilter(5)))
        if not ONLY: save(oi, f'{kind}-oil{r}')
def toon(day, kind):  # cartoon: a few flat colours (median cut, no dither) in three tones, no rigging hair, a thick navy contour
    a = solid_alpha(day).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    rgb = day.convert('RGB')
    W, H = day.size; a.paste(0, (int(W * .78), int(H * .86), W, H))  # specks of foam right of the stern
    if kind == 'pearl': rgb = ImageEnhance.Color(ImageEnhance.Brightness(rgb).enhance(1.6)).enhance(.35)  # black, not Company blue
    else: rgb = ImageEnhance.Brightness(rgb).enhance(1.28)  # noon: lighter and more saturated
    rgb = ImageEnhance.Color(rgb).enhance(1.5).filter(ImageFilter.ModeFilter(7))
    q = rgb.quantize(colors=7, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').filter(ImageFilter.ModeFilter(9)).filter(ImageFilter.ModeFilter(7))
    q = ImageEnhance.Contrast(q).enhance(1.12)
    tone_edges = q.convert('L').filter(ImageFilter.FIND_EDGES).point(lambda x: 255 if x > 18 else 0)
    o = Image.new('RGBA', day.size, (0, 0, 0, 0))
    o.paste(Image.new('RGBA', day.size, (18, 44, 66, 255)), mask=a.filter(ImageFilter.MaxFilter(7)))
    c = q.convert('RGBA'); c.putalpha(a); o.alpha_composite(c)
    o.paste(Image.new('RGBA', day.size, (18, 44, 66, 170)), mask=ImageChops.multiply(tone_edges, a.filter(ImageFilter.MinFilter(3))))
    return o
if ONLY == 'toon':
    for kind in KINDS:
        for r in ['', '-r']: save(toon(no_foam(load(kind, 'day', r)), kind), f'{kind}-toon{r}')
print('ok')
