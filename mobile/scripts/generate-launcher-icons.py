"""Launcher icons from the navy-and-gold logo: gold emblem on the logo's night-blue background.

Usage (from mobile/):  python3 scripts/generate-launcher-icons.py [preview.png]
Needs Pillow and numpy. Colours match NIGHT_* in app.config.ts and `night` in src/theme/colors.ts.
Source: assets/brand/logo-emblem-gold.png (transparent emblem, 614x679, star tip at the top).
Writes: icon.png, android-icon-foreground/background/monochrome.png, favicon.png and
splash-icon.png (native splash on night blue; the animated splash in src/components/AppSplash.tsx
starts from the same picture). In-app logos for light pages come from generate-brand-assets.py.
"""
from PIL import Image, ImageDraw
import numpy as np, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'assets', 'brand', 'logo-emblem-gold.png')
OUT = os.path.join(HERE, '..', 'assets')
PREVIEW = sys.argv[1] if len(sys.argv) > 1 else None

NIGHT_CENTRE = (0x24, 0x27, 0x5E)   # glow behind the emblem (as in the logo artwork)
NIGHT_EDGE = (0x10, 0x15, 0x2B)     # colors.night
CX, CY = 307, 376                   # zodiac ring centre in the source
R_FIT = 376                         # radius that holds the whole emblem, star tip included

src = Image.open(SRC).convert('RGBA')
# Square canvas centred on the ring, so the emblem sits in the inscribed circle of any mask.
side = 2 * R_FIT
emblem = Image.new('RGBA', (side, side))
emblem.alpha_composite(src, (R_FIT - CX, R_FIT - CY))


def place(fg, size, diameter):
    canvas = Image.new('RGBA', (size, size))
    o = (size - diameter) // 2
    canvas.alpha_composite(fg.resize((diameter, diameter), Image.LANCZOS), (o, o))
    return canvas


def radial_bg(size):
    y, x = np.mgrid[0:size, 0:size]
    t = np.clip(np.hypot(x - size / 2, y - size / 2) / (size * 0.72), 0, 1)[..., None]
    c = np.array(NIGHT_CENTRE) * (1 - t) + np.array(NIGHT_EDGE) * t
    return Image.fromarray(np.dstack([c.astype(np.uint8), np.full((size, size), 255, np.uint8)]))


# Full-bleed icon (iOS, Play listing, legacy Android): emblem fills most of the square.
icon = radial_bg(1024)
icon.alpha_composite(place(emblem, 1024, 900))
icon.convert('RGB').save(f'{OUT}/icon.png', optimize=True)

# Adaptive icon: launchers show the middle 72/108 (~683px of 1024) through a mask, so the
# emblem is drawn at 700px; its outer ring stays inside the visible circle.
ADAPTIVE = 700
place(emblem, 1024, ADAPTIVE).save(f'{OUT}/android-icon-foreground.png', optimize=True)
radial_bg(1024).convert('RGB').save(f'{OUT}/android-icon-background.png', optimize=True)
a = np.array(emblem)
a[..., :3] = 255  # themed (monochrome) icon: white shape, the launcher tints it
place(Image.fromarray(a), 1024, ADAPTIVE).save(f'{OUT}/android-icon-monochrome.png', optimize=True)
icon.convert('RGB').resize((48, 48), Image.LANCZOS).save(f'{OUT}/favicon.png', optimize=True)

# Native splash: transparent emblem filling the square (Android 12+ masks the icon to a circle, the
# ring is inscribed in it). app.config.ts puts it on colors.night.
emblem.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/splash-icon.png', optimize=True)

if PREVIEW:
    prev = Image.new('RGBA', (900, 480), (0xF8, 0xF6, 0xF0, 255))
    m = Image.new('L', (400, 400))
    ImageDraw.Draw(m).ellipse((0, 0, 399, 399), fill=255)
    prev.paste(icon.resize((400, 400), Image.LANCZOS), (40, 40), m)
    ad = radial_bg(1024)
    ad.alpha_composite(place(emblem, 1024, ADAPTIVE))
    v = (1024 - 683) // 2  # what a circular launcher mask shows
    prev.paste(ad.crop((v, v, v + 683, v + 683)).resize((400, 400), Image.LANCZOS), (460, 40), m)
    prev.save(PREVIEW)
print('ok')
