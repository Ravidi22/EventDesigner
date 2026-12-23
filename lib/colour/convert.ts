// Colour arithmetic for the colour picker (EVE-142): hex ↔ RGB ↔ HSV, and reading what a person
// typed. PURE — no React, no DB. Every hex that leaves this module is lowercase `#rrggbb`, the one
// spelling the app stores, so two picks of one colour always compare equal.

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** h 0–360, s and v 0–1. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const byte = (n: number) => clamp(Math.round(n), 0, 255);

/** `#rrggbb` (lowercase) for a stored or typed hex — `#abc`, `ABCDEF`, `#AbCdEf` — or null. */
export function normaliseHex(text: string | undefined | null): string | null {
  if (typeof text !== "string") return null;
  const raw = text.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(raw)) return `#${raw.split("").map((c) => c + c).join("")}`.toLowerCase();
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw}`.toLowerCase();
  return null;
}

export function hexToRgb(hex: string): Rgb | null {
  const h = normaliseHex(hex);
  if (!h) return null;
  return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return "#" + [r, g, b].map((n) => byte(n).toString(16).padStart(2, "0")).join("");
}

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const R = byte(r) / 255;
  const G = byte(g) / 255;
  const B = byte(b) / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const H = ((h % 360) + 360) % 360;
  const S = clamp(s, 0, 1);
  const V = clamp(v, 0, 1);
  const c = V * S;
  const x = c * (1 - Math.abs(((H / 60) % 2) - 1));
  const m = V - c;
  const [r, g, b] =
    H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x];
  return { r: byte((r + m) * 255), g: byte((g + m) * 255), b: byte((b + m) * 255) };
}

export const hsvToHex = (hsv: Hsv) => rgbToHex(hsvToRgb(hsv));

export function hexToHsv(hex: string): Hsv | null {
  const rgb = hexToRgb(hex);
  return rgb ? rgbToHsv(rgb) : null;
}

/** What a person typed into the hex field, read as a colour: "#abc", "aabbcc", "rgb(1, 2, 3)",
 *  "1,2,3" or "1 2 3". Answers `#rrggbb` or null. Channels out of 0–255 are refused, not clamped:
 *  "300,0,0" is a typo, and a typo should not quietly become red. */
export function parseColourText(text: string): string | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const hex = normaliseHex(t);
  if (hex) return hex;
  const m = /^(?:rgba?\s*\()?\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*(?:[,\s]\s*[\d.]+\s*)?\)?$/.exec(t);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map(Number);
  if ([r, g, b].some((n) => n > 255)) return null;
  return rgbToHex({ r, g, b });
}

/** Whether ink should be dark or light on this colour — the picker's check mark over a swatch. */
export function isLight(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return true;
  return 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b > 160;
}
