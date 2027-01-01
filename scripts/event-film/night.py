#!/usr/bin/env python3
"""Dyes an event's brown cloth midnight blue: the same room, for the dark theme (docs/decisions/first-run.md,
"The event films"). Run by hand when an event is added; nothing in the app or its build calls it.

    pip install opencv-python-headless pillow numpy
    python scripts/event-film/night.py <photo> <out-folder> <name> [--chalk] [--candles 0.5] [--floor floor.json]

--chalk: a picture whose pieces are still a drawing (the first steps' `draped` hall): nothing in it is gold yet.
--floor: where the dance floor is ({"floor": [polygon, ...], "keep": [what stands on it, ...],
"wax": [candles and glass on it, ...]}, in pixels of a 2048-wide
photo). Its hard spots of light are taken out, and it gets a soft pool of light and the candles' reflections instead.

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


def calm_floor(p, shapes):
    """The photo with the spots of light gone from its floor; where the floor is; and the light those spots were."""
    k = p.shape[1] / 2048
    draw = lambda polys: cv2.fillPoly(np.zeros(p.shape[:2], np.uint8), [np.round(np.array(s) * k).astype(np.int32) for s in polys], 1)
    wax = draw(shapes["wax"])
    floor = draw(shapes["floor"]) * (1 - draw(shapes["keep"])) * (1 - wax)
    stem = ss(-0.03, 0.02, soft(p[..., 1] - p[..., 0], 0.8)) * ss(0.06, 0.14, soft(p[..., 1] - p[..., 2], 0.8))
    floor = floor * (1 - cv2.dilate((stem > 0.4).astype(np.uint8), np.ones((1, 3), np.uint8)))
    near = cv2.dilate(draw(shapes["floor"]), np.ones((9, 15), np.uint8))
    grey = p @ np.array([0.3, 0.59, 0.11], np.float32)
    # A spot is flat and wide: taller than a few pixels, or upright, it is a stem or a glass and it stays.
    tall = np.ones((round(23 * k) | 1, 1), np.uint8)
    spot = ((grey - cv2.morphologyEx(grey, cv2.MORPH_OPEN, tall)) > 0.035).astype(np.uint8)
    spot = cv2.morphologyEx(spot, cv2.MORPH_OPEN, np.ones((1, 7), np.uint8))
    spot = cv2.dilate(spot, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 7))) * floor
    # Filled from floor alone: a petal beside the hole would bleed into it.
    bare = cv2.inpaint((p * 255).astype(np.uint8), np.maximum(spot, near * (1 - floor)), 5, cv2.INPAINT_TELEA).astype(np.float32) / 255
    smooth = cv2.GaussianBlur(bare, (0, 0), sigmaX=9, sigmaY=3)
    hole = soft(spot, 1.2)[..., None]
    pool = cv2.GaussianBlur(grey * spot, (0, 0), sigmaX=46 * k, sigmaY=13 * k)
    hole = hole * floor[..., None]
    return p * (1 - hole) + smooth * hole, floor, near * (1 - wax), pool


def night(photo, chalk=False, candles=0.5, shapes=None):
    p = np.asarray(photo.convert("RGB")).astype(np.float32) / 255
    floor = near_floor = np.zeros(p.shape[:2], np.float32)
    if shapes:
        p, floor, near_floor, pool = calm_floor(p, shapes)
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
    low = low * (1 - near_floor)
    brown *= 1 - low * ss(0.44, 0.56, soft(grey, 2)) * (1 - ss(0.60, 0.72, soft(warm / np.maximum(r, 0.05), 2)))
    dark = 1 - ss(0.05, 0.16, soft(grey, 1.6))  # too dark to have a hue: it is the room
    cloth = np.ones_like(grey) if chalk else np.maximum(brown, dark)
    cloth = np.clip(soft(np.maximum(cloth, floor), 0.9), 0, 1)[..., None]
    lift = np.clip(grey, 0, 1) ** 0.94
    blue = np.dstack([np.interp(lift, STEPS, BLUES[:, k]) for k in range(3)])
    # Candles and lamps still throw their gold on the cloth beside them.
    flame = ss(0.62, 0.9, p.max(2)) * ss(0.12, 0.4, p[..., 0] - p[..., 2]) * (1 - cloth[..., 0])
    near = np.clip(soft(flame, 9) * 0.9 + soft(flame, 30) * 1.1, 0, 0.42)[..., None]
    blue = blue * (1 - near) + (p * np.array([1.05, 0.95, 0.85]) + blue * 0.25) * near
    if shapes:
        # Candles and flowers stand in the polished floor too: what is light above it runs down into it, and fades.
        lit = p * (ss(0.35, 0.7, grey) * (1 - cloth[..., 0]))[..., None]
        fall, run = np.zeros_like(lit), np.zeros_like(lit[0])
        for y in range(len(lit)):
            run = run * 0.965 + lit[y] * 0.035 * (1 - floor[y])[:, None]
            fall[y] = run
        fall = cv2.GaussianBlur(fall, (0, 0), sigmaX=3.5, sigmaY=2.5)
        blue = blue + soft(floor, 1.5)[..., None] * (fall * np.array([0.62, 0.50, 0.40]) + pool[..., None] * np.array([0.10, 0.15, 0.22]))
    # White flowers cool a little, as they would in a blue room; brass and flame do not.
    cream = ((1 - ss(0.10, 0.34, (r - b) / np.maximum(r, 0.05))) * ss(0.2, 0.5, grey))[..., None]
    rest = p * (1 - cream * (1 - np.array([0.955, 0.985, 1.05])))
    out = rest * (1 - cloth) + blue * cloth
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8))


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("photo"), ask.add_argument("out"), ask.add_argument("name")
    ask.add_argument("--chalk", action="store_true")
    ask.add_argument("--candles", type=float, default=0.5, help="how high candles stand, from the top, as a part of the height")
    ask.add_argument("--floor")
    a = ask.parse_args()
    dyed = night(Image.open(a.photo), a.chalk, a.candles, json.load(open(a.floor)) if a.floor else None)
    for width, size in ((2048, ""), (1152, "-s")):
        width = min(width, dyed.width)
        small = dyed.resize((width, round(width * dyed.height / dyed.width)), Image.LANCZOS)
        small.save(os.path.join(a.out, f"{a.name}-night{size}.webp"), "WEBP", method=6, quality=80)


if __name__ == "__main__":
    main()
