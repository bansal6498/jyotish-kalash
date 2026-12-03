"""Recolour the black-on-white primary logo into the brand palette and write the app's assets.

Usage (from mobile/):  python3 scripts/generate-brand-assets.py [preview.png]
Needs Pillow and numpy. Colours must match src/theme/colors.ts and app.config.ts.
Writes: icon, adaptive icon (foreground/background/monochrome), splash-icon, favicon,
logo.png (emblem + wordmark) and logo-mark.png (emblem only).
"""
from PIL import Image, ImageDraw
import numpy as np, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'assets', 'brand', 'logo-primary.webp')
OUT = os.path.join(HERE, '..', 'assets')
PREVIEW = sys.argv[1] if len(sys.argv) > 1 else None
SAFFRON=(0xA6,0x4B,0x0A); MAROON=(0x7A,0x1F,0x2B); CREAM=(0xFF,0xF8,0xEF); GOLD=(0xE8,0xB0,0x30)
CX, CY = 999, 811          # zodiac ring centre in the 2000px source
R_INNER = 380              # inside the inner circle: the JK monogram + flame
R_FIT = 735                # radius that holds the whole emblem (star tip included)
EMBLEM_BOTTOM = 1397       # wordmark starts below this row

g = np.asarray(Image.open(SRC).convert('L')).astype(np.float32)
alpha = np.clip((255 - g - 12) * 255 / 230, 0, 255)       # ink -> alpha, drop paper noise
H, W = alpha.shape
yy, xx = np.mgrid[0:H, 0:W]
dist = np.hypot(xx - CX, yy - CY)
# Monogram = every ink shape that reaches inside the inner circle (whole shapes, so its tips
# below the circle keep one colour; the thin inner circle line and the sun never get that close).
def dilate(b):
    d = b.copy()
    d[1:] |= b[:-1]; d[:-1] |= b[1:]; d[:, 1:] |= b[:, :-1]; d[:, :-1] |= b[:, 1:]
    return d
ink = alpha > 40
inner = ink & (dist < R_INNER - 10)
while True:   # grow the seeds through connected ink until nothing changes
    nxt = dilate(inner) & ink
    if nxt.sum() == inner.sum(): break
    inner = nxt
inner = dilate(dilate(inner))  # include the anti-aliased edge
emblem = yy < EMBLEM_BOTTOM

def paint(mask_alpha, colour_of):
    """colour_of: HxWx3 array. Returns RGBA image."""
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., :3] = colour_of
    rgba[..., 3] = mask_alpha.astype(np.uint8)
    return Image.fromarray(rgba)

def two_tone(outer_c, inner_c, word_c=None):
    c = np.empty((H, W, 3), np.uint8); c[:] = outer_c
    c[inner & emblem] = inner_c
    if word_c is not None: c[~emblem] = word_c
    return c

def emblem_square(img):
    """Square crop centred on the ring, sized so the whole emblem sits in the inscribed circle."""
    a = np.array(img); a[EMBLEM_BOTTOM:, :, 3] = 0
    img = Image.fromarray(a)
    return img.crop((CX - R_FIT, CY - R_FIT, CX + R_FIT, CY + R_FIT))

def place(fg, size, diameter, bg=None):
    canvas = Image.new('RGBA', (size, size), bg or (0, 0, 0, 0))
    f = fg.resize((diameter, diameter), Image.LANCZOS)
    o = (size - diameter) // 2
    canvas.alpha_composite(f, (o, o))
    return canvas

def radial_bg(size, centre=(0xBA,0x5A,0x14), edge=(0x86,0x3A,0x06)):
    y, x = np.mgrid[0:size, 0:size]
    t = np.clip(np.hypot(x - size/2, y - size/2) / (size*0.72), 0, 1)[..., None]
    c = np.array(centre)*(1-t) + np.array(edge)*t
    return Image.fromarray(np.dstack([c.astype(np.uint8), np.full((size,size),255,np.uint8)]))

os.makedirs(OUT, exist_ok=True)
on_light = paint(alpha, two_tone(SAFFRON, MAROON, MAROON))   # for cream backgrounds
on_brand = paint(alpha, two_tone(CREAM, GOLD))               # for saffron backgrounds
mono     = paint(alpha, two_tone((255,255,255), (255,255,255)))

# Full logo (emblem + Devanagari wordmark), trimmed, for in-app use.
full = on_light.crop(on_light.getbbox()); pad = 24
logo = Image.new('RGBA', (full.width + 2*pad, full.height + 2*pad)); logo.alpha_composite(full, (pad, pad))
logo.thumbnail((900, 900), Image.LANCZOS); logo.save(f'{OUT}/logo.png', optimize=True)

mark_light = emblem_square(on_light)
mark_light.resize((600, 600), Image.LANCZOS).save(f'{OUT}/logo-mark.png', optimize=True)

# Native splash (Android 12+ masks to a circle: emblem stays inside the inscribed circle).
place(mark_light, 1024, 1024).save(f'{OUT}/splash-icon.png', optimize=True)

mark_brand = emblem_square(on_brand)
# Launcher icon (full bleed, also used by Play Store listing): saffron with cream/gold emblem.
icon = radial_bg(1024); icon.alpha_composite(place(mark_brand, 1024, 980)); icon.convert('RGB').save(f'{OUT}/icon.png', optimize=True)
# Adaptive icon: launchers show the middle 72/108 (~683px) through a mask. The emblem is drawn at
# 740px: the outer ring keeps a small margin inside that circle; the star tip may touch it.
ADAPTIVE = 740
place(mark_brand, 1024, ADAPTIVE).save(f'{OUT}/android-icon-foreground.png', optimize=True)
radial_bg(1024).convert('RGB').save(f'{OUT}/android-icon-background.png', optimize=True)
place(emblem_square(mono), 1024, ADAPTIVE).save(f'{OUT}/android-icon-monochrome.png', optimize=True)
icon.convert('RGB').resize((48, 48), Image.LANCZOS).save(f'{OUT}/favicon.png', optimize=True)

# Optional preview sheet: launcher (circle mask), splash on cream, in-app logo.
prev = Image.new('RGBA', (1500, 560), CREAM + (255,))
ic = icon.resize((400, 400), Image.LANCZOS); m = Image.new('L', (400, 400)); ImageDraw.Draw(m).ellipse((0,0,399,399), fill=255)
prev.paste(ic, (40, 80), m)
ad = radial_bg(1024); ad.alpha_composite(place(mark_brand, 1024, ADAPTIVE))
v = (1024 - 683) // 2   # what a circular launcher mask shows
prev.paste(ad.crop((v, v, v + 683, v + 683)).resize((400, 400), Image.LANCZOS), (480, 80), m)
prev.alpha_composite(logo.resize((int(logo.width*480/logo.height), 480), Image.LANCZOS), (950, 40))
if PREVIEW: prev.save(PREVIEW)
print('ok')
