"""Every Budtale icon size, made from the one master (docs/brand/budtale-icon-1024.png).

Run from the repo root after changing the master:  python3 docs/brand/make-icons.py
The Android launcher and Play icons (web/android/.../mipmap-*, docs/play-store/icon-512.png)
were cut from the same artwork.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
MASTER = Image.open(ROOT / 'docs/brand/budtale-icon-1024.png').convert('RGBA')
# Corner radius of the rounded icon, as a share of its side (the old logo's 18/64).
RADIUS = 18 / 64


def square(size: int) -> Image.Image:
    return MASTER.resize((size, size), Image.LANCZOS)


def rounded(size: int) -> Image.Image:
    big = size * 4  # draw the mask large, then shrink, for smooth corners
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=round(big * RADIUS), fill=255)
    icon = square(size)
    icon.putalpha(mask.resize((size, size), Image.LANCZOS))
    return icon


def save(img: Image.Image, rel: str, **kw) -> None:
    path = ROOT / rel
    img.save(path, **kw)
    print(f'{rel}  {img.size[0]}px  {path.stat().st_size // 1024} KB')


for folder in ('web/public', 'site'):
    save(rounded(32), f'{folder}/favicon-32.png', optimize=True)
    save(rounded(192), f'{folder}/favicon-192.png', optimize=True)
    # iOS rounds the corners itself and wants no transparency.
    save(square(180).convert('RGB'), f'{folder}/apple-touch-icon.png', optimize=True)
# The in-app logo (shown up to 80px, so 256px covers 3x screens).
save(rounded(256), 'web/src/assets/brand/budtale-icon.webp', quality=90, method=6)
