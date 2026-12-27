#!/usr/bin/env python3
"""Create the application icon and the high-resolution installer icon."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

SIZE = 512
SCALE = 4
W = SIZE * SCALE
ROOT = Path(__file__).resolve().parent.parent
OUTPUTS = (
    (ROOT / "build" / "icon.png", 1024),
    (ROOT / "assets" / "icon.png", 512),
)


def p(*values):
    return tuple(round(value * SCALE) for value in values)


def gradient(top, bottom):
    strip = Image.new("RGBA", (1, W))
    pixels = strip.load()
    for y in range(W):
        t = y / max(1, W - 1)
        pixels[0, y] = tuple(
            round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)
        ) + (255,)
    return strip.resize((W, W))


def rounded_mask(inset, radius):
    mask = Image.new("L", (W, W), 0)
    ImageDraw.Draw(mask).rounded_rectangle(p(inset, inset, SIZE - inset, SIZE - inset), radius=round(radius * SCALE), fill=255)
    return mask


canvas = Image.new("RGBA", (W, W), (0, 0, 0, 0))
backdrop = gradient((5, 25, 42), (25, 82, 111))

# Warm glow and sun behind the peaks.
glow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse(p(292, 82, 438, 228), fill=(246, 170, 73, 150))
glow = glow.filter(ImageFilter.GaussianBlur(42 * SCALE))
backdrop = Image.alpha_composite(backdrop, glow)

draw = ImageDraw.Draw(backdrop)
draw.ellipse(p(338, 98, 448, 208), fill=(246, 170, 73, 255))

# Distant mountain.
draw.polygon(
    [p(34, 404), p(180, 204), p(286, 344), p(392, 238), p(486, 404), p(34, 404)],
    fill=(92, 145, 173, 255),
)
# Snowy central peak and its shaded right face.
draw.polygon([p(110, 470), p(282, 112), p(438, 470)], fill=(238, 248, 255, 255))
draw.polygon([p(282, 112), p(438, 470), p(300, 470)], fill=(173, 207, 225, 255))
# Soft snow detail.
draw.polygon([p(282, 112), p(235, 258), p(280, 236), p(314, 270), p(331, 238)], fill=(255, 255, 255, 255))
draw.polygon([p(282, 112), p(331, 238), p(345, 206)], fill=(196, 221, 236, 255))
# Right-hand mountain.
draw.polygon([p(346, 470), p(424, 326), p(500, 470)], fill=(126, 172, 197, 255))
draw.polygon([p(424, 326), p(500, 470), p(433, 470)], fill=(91, 138, 165, 255))

# Dark foreground ridge.
draw.polygon(
    [p(24, 482), p(120, 420), p(210, 476), p(300, 402), p(388, 470), p(460, 414), p(520, 458), p(520, 520), p(24, 520)],
    fill=(6, 30, 47, 238),
)

# A pair of wind strokes on the left.
for offset, alpha in ((0, 210), (24, 120)):
    target = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    stroke = ImageDraw.Draw(target)
    stroke.arc(p(62, 290 + offset, 284, 468 + offset), start=205, end=348, fill=(255, 255, 255, alpha), width=12 * SCALE)
    backdrop = Image.alpha_composite(backdrop, target)
    draw = ImageDraw.Draw(backdrop)

# Clip to a rounded square and downscale for smooth edges.
mask = rounded_mask(24, 108)
canvas.paste(backdrop, (0, 0), mask)
for path, output_size in OUTPUTS:
    path.parent.mkdir(parents=True, exist_ok=True)
    image = canvas.resize((output_size, output_size), Image.Resampling.LANCZOS)
    image.save(path, "PNG")
    print(f"Wrote {path} ({output_size}px)")
