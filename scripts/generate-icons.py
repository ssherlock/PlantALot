"""Generate the PWA icons and iOS splash screens from assets/icon.png.

Run from anywhere with: python3 scripts/generate-icons.py (requires Pillow).
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
STATIC = ROOT / "static"
GREEN = "#285d3c"

# Portrait iPhone resolutions; iOS only shows a splash image with an exact match.
SPLASH_SIZES = [
    (750, 1334), (828, 1792), (1125, 2436), (1170, 2532), (1179, 2556), (1206, 2622),
    (1242, 2208), (1242, 2688), (1260, 2736), (1284, 2778), (1290, 2796), (1320, 2868),
]

# Only the artwork's transparency is used; its darkened edge pixels would otherwise show as outlines.
source = Image.open(ROOT / "assets" / "icon.png").convert("RGBA")
alpha = source.getchannel("A")
source = Image.new("RGBA", source.size, "white")
source.putalpha(alpha)

# The leaf is a transparent cut-out, so put green behind it while keeping the corners clear.
tile = Image.new("RGBA", source.size)
ImageDraw.Draw(tile).rounded_rectangle(
    (60, 60, source.width - 61, source.height - 61), radius=source.width // 5, fill=GREEN
)
tile.alpha_composite(source)


def scaled(size):
    return tile.resize((size, size), Image.Resampling.LANCZOS)


def on_canvas(size, icon_size, colour):
    canvas = Image.new("RGBA", size, colour)
    canvas.alpha_composite(scaled(icon_size), ((size[0] - icon_size) // 2, (size[1] - icon_size) // 2))
    return canvas.convert("RGB")


def save(image, name):
    image.save(STATIC / name, optimize=True)


save(scaled(512), "icon.png")
save(scaled(192), "icon-192.png")
# Android may crop to a circle, so the leaf has to sit within the central 80%.
save(on_canvas((512, 512), 410, "white"), "icon-maskable-512.png")
save(on_canvas((180, 180), 162, "white"), "apple-touch-icon.png")
for width, height in SPLASH_SIZES:
    save(on_canvas((width, height), width * 2 // 5, GREEN), f"splash-{width}x{height}.png")
