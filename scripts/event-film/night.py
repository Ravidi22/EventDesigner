#!/usr/bin/env python3
"""Dyes an event's brown cloth midnight blue: the same room, for the dark theme (docs/decisions/first-run.md,
"The event films"). Run by hand when an event is added; nothing in the app or its build calls it.

    pip install opencv-python-headless pillow numpy
    python scripts/event-film/night.py <photo> <out-folder> <name> [--chalk] [--blue flowers.json] [--candles 0.5]

--chalk: a picture whose pieces are still a drawing (the first steps' `draped` hall): nothing in it is gold yet.
--blue: [[x, y, r], ...] in parts of the photo's width: the white flowers there become light blue ones.

It writes <name>-night.webp and <name>-night-s.webp in the photo's own frame, so the drawing, the map of WHEN, the
glow and the sparks baked from the day's picture (bake.py) hold for both.

What is brown and what is gold are told apart by hue alone: cloth lies on the red side of orange, and brass,
candlelight and cream flowers on the yellow side. They keep their own colour, and so does the light they throw.
"""
import argparse, json, os
import cv2
import numpy as np
from PIL import Image

# Lightness of the brown → the blue that replaces it. The theme's own night: --film-card and .film-ground.
STEPS = np.array([0, 0.06, 0.16, 0.30, 0.48, 0.70, 1.0])
BLUES = np.array([(3, 6, 13), (11, 20, 40), (24, 44, 80), (48, 82, 135), (98, 139, 194), (172, 205, 240), (246, 249, 255)]) / 255


def soft(a, s):
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def night(photo, chalk=False, flowers=(), candles=0.5):
    p = np.asarray(photo.convert("RGB")).astype(np.float32) / 255
    # Hue is read off a slightly softened picture: a webp's blocks carry their own.
    q = soft(p, 1.6)
    r, g, b = q[..., 0], q[..., 1], q[..., 2]
    grey = p @ np.array([0.3, 0.59, 0.11], np.float32)
    warm = np.maximum(r - b, 0)
    red = np.where(warm > 0.012, (r - g) / np.maximum(warm, 0.012), 0.6)
    brown = ss(0.44, 0.56, red) * ss(0.02, 0.09, warm / np.maximum(r, 0.05))
    # A petal in shade is a pale brown by hue, and still a petal: pale AND light is never cloth.
    brown *= 1 - ss(0.30, 0.48, soft(grey, 2.5)) * (1 - ss(0.30, 0.44, soft(warm / np.maximum(r, 0.05), 2.5)))
    # …and the wax of a lit candle is a bright one: looked for only as high as candles stand, or lit drapes pass for wax.
    low = np.arange(p.shape[0])[:, None] > candles * p.shape[0]
    brown *= 1 - low * ss(0.44, 0.56, soft(grey, 2)) * (1 - ss(0.60, 0.72, soft(warm / np.maximum(r, 0.05), 2)))
    dark = 1 - ss(0.05, 0.16, soft(grey, 1.6))  # too dark to have a hue: it is the room
    cloth = np.ones_like(grey) if chalk else np.maximum(brown, dark)
    cloth = np.clip(soft(cloth, 0.9), 0, 1)[..., None]
    lift = np.clip(grey, 0, 1) ** 0.94
    blue = np.dstack([np.interp(lift, STEPS, BLUES[:, k]) for k in range(3)])
    # Candles and lamps still throw their gold on the cloth beside them.
    flame = ss(0.62, 0.9, p.max(2)) * ss(0.12, 0.4, p[..., 0] - p[..., 2]) * (1 - cloth[..., 0])
    near = np.clip(soft(flame, 9) * 0.9 + soft(flame, 30) * 1.1, 0, 0.42)[..., None]
    blue = blue * (1 - near) + (p * np.array([1.05, 0.95, 0.85]) + blue * 0.25) * near
    # White flowers cool a little, as they would in a blue room; brass and flame do not.
    cream = ((1 - ss(0.10, 0.34, (r - b) / np.maximum(r, 0.05))) * ss(0.2, 0.5, grey))[..., None]
    rest = p * (1 - cream * (1 - np.array([0.955, 0.985, 1.05])))
    # Light blue flowers among the white: only the petals inside each circle, so no leaf, glass or candle turns.
    if len(flowers):
        yy, xx = np.mgrid[: p.shape[0], : p.shape[1]] / p.shape[1]
        spot = np.zeros_like(grey)
        # A flower's edge is its petals', not a circle's: light petals carry the colour a little further out.
        wave = np.clip((soft(grey, 1.5) - soft(grey, 9)) * 1.6, -0.22, 0.22)
        for x, y, r in flowers:
            spot = np.maximum(spot, 1 - ss(0.88, 1.08, np.hypot(xx - x, yy - y) / r - wave))
        green = ss(0.0, 0.05, soft(p[..., 1] - np.maximum(p[..., 0], p[..., 2]), 1.2))
        petal = spot * (1 - ss(0.30, 0.48, soft((p[..., 0] - p[..., 2]) / np.maximum(p[..., 0], 0.05), 1.2))) * ss(0.16, 0.42, soft(grey, 1.2)) * (1 - green)
        dyed = np.clip(grey, 0, 1)[..., None] ** np.array([1.55, 1.14, 0.80]) * np.array([0.80, 0.93, 1.03])
        rest = rest * (1 - petal[..., None]) + dyed * petal[..., None]
    out = rest * (1 - cloth) + blue * cloth
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8))


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("photo"), ask.add_argument("out"), ask.add_argument("name")
    ask.add_argument("--chalk", action="store_true"), ask.add_argument("--blue")
    ask.add_argument("--candles", type=float, default=0.5, help="how high candles stand, from the top, as a part of the height")
    a = ask.parse_args()
    dyed = night(Image.open(a.photo), a.chalk, json.load(open(a.blue)) if a.blue else (), a.candles)
    for width, size in ((2048, ""), (1152, "-s")):
        width = min(width, dyed.width)
        small = dyed.resize((width, round(width * dyed.height / dyed.width)), Image.LANCZOS)
        small.save(os.path.join(a.out, f"{a.name}-night{size}.webp"), "WEBP", method=6, quality=80)


if __name__ == "__main__":
    main()
