#!/usr/bin/env python3
"""Bakes one picture of an event into the files components/event-film plays (docs/decisions/first-run.md,
"The event films"). Run by hand when an event is added; nothing in the app or its build calls it.

    pip install opencv-python-headless scikit-image pillow numpy
    python scripts/event-film/bake.py <photo> <line-drawing> <out-folder> <name> --lamps lamps.json

<photo>         the finished picture, 16:9 (jpg), or a cut-out with a transparent ground (png)
<line-drawing>  the same frame as dark lines on white, line for line over the photo
lamps.json      [[x, y, "chandelier" | "candle"], ...] in pixels of a 1344-wide photo: what is lit, and where

It writes <name>.webp, -ink, -map, -bloom, -spark and the phone's -s sizes. The map holds, for every pixel, WHEN:
R the thread is drawn, G the cloth arrives, B the light reaches it, in seconds of an 8-second span.
"""
import argparse, heapq, json, math, os
import cv2
import numpy as np
from PIL import Image
from skimage.morphology import skeletonize

SPAN, WIDE = 8.0, 1344
AROUND = [(0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)]


def soft(a, s):
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)


def strokes(line):
    """The drawing as pen strokes: its skeleton, walked from end to end, joined where a line carries straight on."""
    paper = soft(cv2.dilate(line, np.ones((9, 9))), 8)
    mark = cv2.morphologyEx(((paper - line) > 40).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((2, 2)))
    bones = skeletonize(mark > 0).astype(np.uint8)
    met = cv2.filter2D(bones, -1, np.ones((3, 3)), borderType=0) * bones - bones
    left = set(map(tuple, np.argwhere(bones * (met <= 2))))

    def walk(p):
        way = [p]
        left.discard(p)
        while True:
            y, x = way[-1]
            on = [(y + a, x + b) for a, b in AROUND if (y + a, x + b) in left]
            if not on:
                return way
            if len(way) > 3:
                vy, vx = y - way[-4][0], x - way[-4][1]
                on.sort(key=lambda q: -((q[0] - y) * vy + (q[1] - x) * vx))
            way.append(on[0])
            left.discard(on[0])

    ends = [p for p in sorted(left) if sum((p[0] + a, p[1] + b) in left for a, b in AROUND) <= 1]
    runs = [r for r in (walk(p) for p in ends + sorted(left) if p in left) if len(r) >= 3]

    def heading(run, end):
        a, b = (run[-1], run[-min(6, len(run))]) if end else (run[0], run[min(5, len(run) - 1)])
        n = math.hypot(a[0] - b[0], a[1] - b[1]) or 1
        return (a[0] - b[0]) / n, (a[1] - b[1]) / n

    cells = {}
    for i, run in enumerate(runs):
        for end in (0, 1):
            p = run[-1] if end else run[0]
            cells.setdefault((p[0] // 4, p[1] // 4), []).append((i, end, p, heading(run, end)))
    pairs = []
    for (a, b), here in cells.items():
        near = [w for da in (0, 1) for db in (-1, 0, 1) for w in cells.get((a + da, b + db), [])]
        for i, e, p, d in here:
            for j, f, q, c in near:
                straight = -(d[0] * c[0] + d[1] * c[1])
                if (i, e) < (j, f) and i != j and math.dist(p, q) < 5 and straight > 0.72:
                    pairs.append((-straight, i, e, j, f))
    link = {}
    for _, i, e, j, f in sorted(pairs):
        if (i, e) not in link and (j, f) not in link:
            link[i, e], link[j, f] = (j, f), (i, e)
    used, out = set(), []
    for first in [i for i in range(len(runs)) if (i, 0) not in link or (i, 1) not in link] + list(range(len(runs))):
        i, e, way = first, 0 if (first, 0) not in link else 1, []
        while i not in used:
            used.add(i)
            way += runs[i][::-1] if e else runs[i]
            if (i, 1 - e) not in link:
                break
            i, e = link[i, 1 - e]
        if len(way) >= 6:
            out.append(np.array(way, np.float32)[:, ::-1])
    return out


def nearest(T):
    """Every pixel takes the time of the stroke nearest to it."""
    empty = np.isnan(T)
    _, ix = cv2.distanceTransformWithLabels(empty.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    lut = np.zeros(ix.max() + 1, np.float32)
    lut[ix[~empty]] = T[~empty]
    return lut[ix], ~empty


def thread(shape, pen, away):
    rng, T = np.random.RandomState(4), np.full(shape, np.nan, np.float32)
    for p in pen:
        if away(*p[0]) > away(*p[-1]):
            p = p[::-1]
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        long, at = max(d[-1], 1), 0.1 + 2.75 * away(*p[0]) ** 0.85 + rng.rand() * 0.22
        q = np.arange(0, long, 0.8)
        x, y = (np.interp(q, d, p[:, k]).round().astype(int).clip(0, shape[1 - k] - 1) for k in (0, 1))
        T[y, x] = at + q / long * np.clip(long / 230, 0.35, 1.5)
    return nearest(T)


def cloth(T, drawn, grey, away):
    """The cloth grows out of its own lines and does not cross an edge easily, so it comes fold by fold."""
    h, w = T.shape[0] // 2, T.shape[1] // 2
    start = np.full((h, w), 1e9)
    y, x = np.where(drawn)
    np.minimum.at(start, (np.minimum(y // 2, h - 1), np.minimum(x // 2, w - 1)), T[y, x] + 0.95)
    g = soft(cv2.resize(grey, (w, h), interpolation=cv2.INTER_AREA), 1)
    edge = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1))
    cost = ((2 / 62.0) * (1 + np.clip(edge / 60, 0, 3))).tolist()
    best = start.tolist()
    queue = [(start[a, b], int(a), int(b)) for a, b in np.argwhere(start < 1e8)]
    heapq.heapify(queue)
    while queue:
        d, a, b = heapq.heappop(queue)
        if d > best[a][b]:
            continue
        for i, j in AROUND:
            u, v = a + i, b + j
            if 0 <= u < h and 0 <= v < w:
                e = d + math.hypot(i, j) * cost[u][v]
                if e < best[u][v]:
                    best[u][v] = e
                    heapq.heappush(queue, (e, u, v))
    yy, xx = np.mgrid[:h, :w] * 2
    base = 1.0 + 2.75 * np.clip(away(xx, yy), 0, 1) ** 0.85
    late = soft(np.array(best, np.float32), 1.6) - base
    late = np.where(late > 0.9, 0.9 + (1 - np.exp(-(late - 0.9))) * 0.45, late)  # no corner is left waiting
    return cv2.resize(soft(base + late, 1.2), (T.shape[1], T.shape[0]), interpolation=cv2.INTER_CUBIC)


def light(shape, lamps, away):
    yy, xx = np.mgrid[: shape[0], : shape[1]]
    out = np.full(shape, 0.0 if not lamps else 99.0, np.float32)
    for x, y, kind in lamps:
        big = kind == "chandelier"
        out = np.minimum(out, (0 if big else 0.45) + 0.68 * float(away(x, y)) + np.hypot(xx - x, yy - y) / (330 if big else 150))
    return soft(out, 6)


def near_lamps(shape, lamps):
    out = np.zeros(shape, np.uint8)
    for x, y, kind in lamps:
        cv2.circle(out, (int(x), int(y)), 105 if kind == "chandelier" else 26, 255, -1)
    return soft(out / 255.0, 8)


def bloom(rgb, lit):
    f = rgb.astype(np.float32) / 255 * lit[..., None]
    f *= np.clip((f.max(2, keepdims=True) - 0.5) / 0.5, 0, 1)
    f = cv2.resize(f, None, fx=0.7, fy=0.7, interpolation=cv2.INTER_AREA)
    return (np.clip(0.5 * soft(f, 3) + 0.6 * soft(f, 11) + 0.7 * soft(f, 34), 0, 1) * 255).astype(np.uint8)


def sparks(rgb, lit, count=150):
    top = rgb.max(2).astype(np.float32)
    peak, rng = (top - soft(top, 3)) * lit, np.random.RandomState(1)
    out = np.zeros((*top.shape, 3), np.float32)
    for _ in range(count):
        y, x = np.unravel_index(peak.argmax(), peak.shape)
        if peak[y, x] < 8:
            break
        peak[max(0, y - 9) : y + 10, max(0, x - 9) : x + 10] = 0
        r, phase = rng.randint(5, 10), rng.rand()
        for v in range(max(0, y - r), min(top.shape[0], y + r + 1)):
            for u in range(max(0, x - r), min(top.shape[1], x + r + 1)):
                a, b = u - x, v - y
                star = math.exp(-(a * a + b * b) / 1.2) + 0.8 * math.exp(-abs(a) / (r * 0.22) - b * b * 3) + 0.8 * math.exp(-abs(b) / (r * 0.26) - a * a * 3)
                star *= max(0.0, 1 - math.hypot(a, b) / r)
                if star > out[v, u, 0]:
                    out[v, u] = min(star, 1), phase, 0
    return (out * 255).astype(np.uint8)


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("photo"), ask.add_argument("line"), ask.add_argument("out"), ask.add_argument("name")
    ask.add_argument("--lamps"), ask.add_argument("--centre", nargs=2, type=float, help="where it begins; the first chandelier if not given")
    a = ask.parse_args()
    lamps = json.load(open(a.lamps)) if a.lamps else []
    photo, line = Image.open(a.photo), Image.open(a.line).convert("L")
    cut = photo.mode == "RGBA"
    photo = photo.convert("RGBA" if cut else "RGB")
    size = (WIDE, round(photo.height * WIDE / photo.width))
    small = np.array(photo.resize(size, Image.LANCZOS))
    rgb = (small[..., :3] * (small[..., 3:] / 255.0)).astype(np.uint8) if cut else small
    cx, cy = a.centre or next((l[:2] for l in lamps if l[2] == "chandelier"), (size[0] / 2, 0 if cut else size[1] / 3))
    away = lambda x, y: np.minimum(np.hypot((x - cx) * 0.72, (y - cy) * 1.12), 620) / 620
    pen = strokes(np.array(line.resize(size, Image.LANCZOS)))
    T, drawn = thread(size[::-1], pen, away)
    M = cloth(T, drawn, cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), away)
    when = np.dstack([T, M, light(size[::-1], lamps, away)])
    if when.max() >= SPAN:
        raise SystemExit(f"the map runs to {when.max():.1f}s, past its {SPAN:.0f}s span")

    fine = np.array(line).astype(np.float32)
    ink = Image.fromarray((np.clip((soft(cv2.dilate(fine, np.ones((9, 9))), 8) - fine - 10) / 165, 0, 1) * 255).astype(np.uint8))
    os.makedirs(a.out, exist_ok=True)
    put = lambda im, what, **k: im.save(os.path.join(a.out, f"{a.name}{what}.webp"), "WEBP", method=6, **k)
    fit = lambda im, w: im.resize((w, round(w * photo.height / photo.width)), Image.LANCZOS)
    for w, s in ((1400 if cut else 2048, ""), (840 if cut else 1152, "-s")):
        put(fit(photo, w), s, quality=80)
        put(fit(ink, w), f"-ink{s}", quality=62)
    put(Image.fromarray((when * 255 / SPAN).clip(0, 255).round().astype(np.uint8)).resize((896, round(896 * size[1] / size[0])), Image.BOX), "-map", lossless=True)
    lit = near_lamps(size[::-1], lamps)
    glow = bloom(rgb, lit)
    if cut:  # a cut-out carries its shade under its glow
        shade = soft(cv2.resize(small[..., 3], glow.shape[1::-1], interpolation=cv2.INTER_AREA), 7).astype(np.uint8)
        glow = np.concatenate([glow, np.dstack([shade] * 3)])
    put(Image.fromarray(glow), "-bloom", quality=84)
    put(Image.fromarray(sparks(rgb, lit)), "-spark", quality=70)
    print(f"{a.name}: {len(pen)} strokes; thread to {T.max():.1f}s, cloth to {M.max():.1f}s")


if __name__ == "__main__":
    main()
