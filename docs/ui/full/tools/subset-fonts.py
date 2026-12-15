# Makes small "latin" companions of the OFL fonts (docs/ui/look2/assets/fonts) for the full UI: ASCII, digits and the
# typographic signs of Russian text only (the Cyrillic files are used as they are). Run from the repo root:
#   pip install fonttools brotli && python3 docs/ui/full/tools/subset-fonts.py
import glob, os
from fontTools import subset
SRC, OUT = 'docs/ui/look2/assets/fonts', 'docs/ui/full/tokens/fonts'
KEEP = 'U+0020-007E,U+00A0,U+00AB,U+00B7,U+00BB,U+00D7,U+2010-2014,U+2026,U+2116,U+2192,U+2212'
os.makedirs(OUT, exist_ok=True)
for f in sorted(glob.glob(f'{SRC}/*-latin-*.woff2')):
    name = os.path.basename(f)
    if not any(k in name for k in ('fira', 'cormorant', 'oswald')): continue
    out = f'{OUT}/{name.replace("-latin-", "-basic-")}'
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['kern', 'liga', 'tnum', 'lnum']
    font = subset.load_font(f, opts); s = subset.Subsetter(opts)
    s.populate(unicodes=subset.parse_unicodes(KEEP)); s.subset(font); subset.save_font(font, out, opts)
    print(name, os.path.getsize(f), '->', os.path.getsize(out))
