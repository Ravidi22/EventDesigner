// A running scroll of acanthus, one repeat high, as a sculptor would lay it: from a stem that waves along the band a
// thick curl turns into each hollow and closes on a flower, and broad lobed leaves roll off its back. A field of
// heights, like ./craft-mask.ts: every lobe is a row of rounded drops, so light finds a round edge on all of them.
//
// Pure: no canvas. ./craft-patterns.ts paints it.

/** The field, `n` × `n`, its first row the TOP; it runs on into itself sideways. Every height is 0…1. */
export function scrollField(n: number): Float32Array {
  const f = new Float32Array(n * n);
  const drop = (x: number, y: number, r: number, h: number) => {
    const [cx, cy, pr] = [x * n, (1 - y) * n, Math.max(0.8, r * n)];
    for (let j = Math.max(0, Math.floor(cy - pr)); j <= Math.min(n - 1, Math.ceil(cy + pr)); j++)
      for (let i = Math.floor(cx - pr); i <= Math.ceil(cx + pr); i++) {
        const q = 1 - ((i - cx) ** 2 + (j - cy) ** 2) / (pr * pr);
        if (q <= 0) continue;
        const k = j * n + (((i % n) + n) % n);
        f[k] = Math.max(f[k], h * Math.sqrt(q));
      }
  };
  /** A drop-shaped lobe from (x, y) along `a`, bending as it goes: narrow at its root, full, then a soft tip. */
  const lobe = (x: number, y: number, a: number, long: number, wide: number, bend: number, h: number) => {
    const steps = Math.max(12, Math.round((long * n) / 3));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      drop(x, y, wide * (Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.8 * (1 - t * 0.4) + 0.04), h * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t + 0.15))));
      x += (Math.cos(a + bend * t) * long) / steps;
      y += (Math.sin(a + bend * t) * long) / steps;
    }
  };
  /** A leaf: five broad lobes down each side of a rib that bends, overlapping, the middle ones longest. */
  const leaf = (x: number, y: number, a: number, long: number, bend: number, h: number) => {
    const N = 4;
    const rib = [{ x, y, a }];
    for (let i = 1; i <= N; i++) {
      const b = a + (bend * i) / N, p = rib[i - 1];
      rib.push({ x: p.x + (Math.cos(b) * long) / N, y: p.y + (Math.sin(b) * long) / N, a: b });
    }
    for (let i = 0; i < N; i++) {
      const l = long * (0.24 + 0.3 * Math.sin((Math.PI * (i + 0.5)) / (N + 0.2)));
      for (const s of [1, -1]) {
        lobe(rib[i].x, rib[i].y, rib[i].a + s * 1.05, l * 0.85, l * 0.3, -s * 0.9, h * 0.82);
        lobe(rib[i].x, rib[i].y, rib[i].a + s * 0.5, l, l * 0.27, -s * 0.5, h * 0.95);
      }
    }
    lobe(rib[N - 1].x, rib[N - 1].y, rib[N - 1].a, long * 0.36, long * 0.085, bend * 0.2, h);
    for (let i = 0; i < N; i++)
      for (let q = 0; q < 1; q += 0.04) drop(rib[i].x + (rib[i + 1].x - rib[i].x) * q, rib[i].y + (rib[i + 1].y - rib[i].y) * q, long * 0.036 * (1 - (0.6 * (i + q)) / N), h * 1.05);
  };
  const TURN = 2 * Math.PI;
  const wave = (t: number) => 0.5 + 0.27 * Math.cos(t * TURN);
  for (let i = 0; i <= 400; i++) drop(i / 400, wave(i / 400), 0.024, 0.62);
  for (const [cx, cy, up] of [[0, 0.41, 1], [0.5, 0.59, -1]] as const) {
    // The curl: off the crest of the wave, in and round, thinning as it closes.
    const at = (t: number) => {
      const a = up * (Math.PI * 0.62 + t * 7.2), r = 0.25 * (1 - t) ** 0.9 + 0.075;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
    };
    const along = (t: number) => Math.atan2(at(t + 0.01)[1] - at(t)[1], at(t + 0.01)[0] - at(t)[0]);
    for (const [t, long, side] of [[0.02, 0.3, -1], [0.14, 0.32, -1], [0.27, 0.3, -1], [0.42, 0.2, -1], [0.09, 0.19, 1], [0.24, 0.17, 1], [0.4, 0.12, 1]] as const) {
      const [x, y] = at(t);
      leaf(x, y, along(t) + side * up * 0.55, long, side * up * 1.1, 0.8);
    }
    for (let i = 0; i <= 300; i++) drop(...at(i / 300), 0.036 - (0.016 * i) / 300, 0.86);
    for (let k = 0; k < 6; k++) lobe(cx, cy, (k * TURN) / 6 + 0.3, 0.1, 0.04, 0, 0.95);
    drop(cx, cy, 0.034, 1);
  }
  // Where the wave crosses the middle, a leaf lies along it each way; small ones fill the band's corners.
  for (const [x, s] of [[0.25, -1], [0.75, 1]] as const) {
    leaf(x, 0.5, s * 1.05, 0.3, -s * 0.9, 0.84);
    leaf(x, 0.5, s * 1.05 + Math.PI, 0.3, -s * 0.9, 0.84);
  }
  for (const [x, y, a, b] of [[0.27, 0.9, 0.2, -0.6], [0.23, 0.9, Math.PI - 0.2, 0.6], [0.77, 0.1, -0.2, 0.6], [0.73, 0.1, Math.PI + 0.2, -0.6]] as const) leaf(x, y, a, 0.24, b, 0.7);
  // Old stone: pitted all over, on the ground and across the leaves alike.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {
    const [cx, cy, r, deep] = [rnd() * n, rnd() * n, n * (0.0016 + rnd() * 0.005), 0.2 + 0.5 * rnd()];
    for (let j = Math.max(0, Math.floor(cy - r)); j <= Math.min(n - 1, cy + r); j++)
      for (let k = Math.floor(cx - r); k <= cx + r; k++) {
        const q = 1 - ((k - cx) ** 2 + (j - cy) ** 2) / (r * r), at = j * n + (((k % n) + n) % n);
        if (q > 0) f[at] = Math.max(0, f[at] * (1 - deep * q) - 0.05 * q);
      }
  }
  return f;
}
