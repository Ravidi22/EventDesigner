// What a graphics card's NAME says about it, and reading that name once (EVE-227). Plain DOM, no three.
//
// The name is what the browser says of the WebGL renderer. It comes in many wrappings:
//   ANGLE (Chrome, Edge)  "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)"
//   Mesa (Linux)          "Mesa Intel(R) UHD Graphics 620 (KBL GT2)"
//   Firefox               a BUCKET, never the card: "Radeon R9 200 Series, or similar" is said of a big RX
//                         card and of a laptop's Vega alike, "Intel(R) Arc(TM) A750 Graphics" of every Arc
//   Safari                "Apple GPU" for every Mac, an Intel one included
// so a name that can mean both kinds is `unknown`, and ./device.ts watches its real frames instead.

/** `software`: drawn by the processor. `integrated`: a graphics part inside the processor, sharing its
 *  memory. `discrete`: a card of its own. `weak`: one no faster than a good integrated part. `apple`: an M-series Mac. `unknown`: hidden, new or ambiguous. */
export type GpuClass = "software" | "integrated" | "discrete" | "weak" | "apple" | "unknown";

/** The card's own words: out of ANGLE's brackets, without the device id, the driver and the API (their
 *  digits would read as a model number). */
function cardOf(name: string): string {
  const angle = /^ANGLE \([^,]*, (.*)$/.exec(name);
  return (angle ? angle[1] : name)
    // ANGLE over Vulkan and over Metal says the API first and the card inside.
    .replace(/^Vulkan [\d.]+ \(/, "")
    .replace(/^ANGLE Metal Renderer: /, "")
    .replace(/\s*\((?:0x|radeonsi|RADV|LLVM|navi|DRM)[^)]*\)?.*$/i, "")
    .replace(/\s*(?:Direct3D|OpenGL (?:ES )?\d|Vulkan \d|vs_\d|\/PCIe).*$/i, "")
    .replace(/\((?:R|TM)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function gpuClass(raw: string | null | undefined): GpuClass {
  const name = (raw ?? "").trim();
  if (!name) return "unknown";
  if (/swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|svga3d|virgl|virtio|virtualbox|vmware|parallels|paravirtual/i.test(name)) return "software";
  const card = cardOf(name);
  // Firefox's bucket: `card` names the family, not the machine.
  const bucket = /, or similar$/i.test(name);

  // The laptop cards and the cheapest desktop ones: 920M-940MX, MX110-MX250 and the MX330 made of it, GT 710-1030.
  if (/\b(?:MX[12]\d\d|MX330|[89][1-4]\dM?X?|GT \d{3,4}M?)\b/i.test(card) && /nvidia|geforce/i.test(card)) return "weak";
  if (/nvidia|geforce|quadro|nouveau|^NV[0-9A-F]{2,3}$/i.test(card)) return "discrete";

  if (/\bArc\b/i.test(card)) {
    if (bucket) return "unknown";
    // A cards of their own: A310–A770(M), B570/B580, Pro A30M–A60, Pro B50/B60. "Arc Graphics", "Arc 140V",
    // "Arc B390" are inside a Core Ultra.
    return /\bArc (?:Pro )?(?:A\d{2,3}M?|B[57][5-8]0|B[5-7]0)\b/i.test(card) ? "discrete" : "integrated";
  }
  if (/intel/i.test(name)) return "integrated";

  if (/radeon|firepro|\bAMD\b|\bATI\b/i.test(card)) {
    if (bucket) return /HD 3200/i.test(card) ? "integrated" : "unknown";
    // Mesa says the chip where the name has no model: navi is a card, and so are the gfx numbers it goes by.
    if (/\bnavi ?\d\d|\bgfx(?:101\d|103[0-4]|110[0-2]|12\d\d)\b/i.test(name)) return "discrete";
    // Strix Halo by its chip, as below by its model.
    if (/\bgfx1151\b|\bstrix_?halo\b/i.test(name)) return "unknown";
    // A Steam Deck's, and older Mesa's bare chip names.
    if (/\bAMD Custom GPU\b|\bAMD (?:RAVEN2?|PICASSO|RENOIR|LUCIENNE|CEZANNE|BARCELO|REMBRANDT|MENDOCINO|VANGOGH|PHOENIX\d?|STONEY|CARRIZO|KAVERI|KABINI|MULLINS)\b/i.test(name)) return "integrated";
    // Strix Halo (8050S, 8060S): inside the processor, as fast as a laptop's card.
    if (/\b80[4-6]0S\b/i.test(card)) return "unknown";
    // Ryzen's: "Vega 8 Graphics", "RX Vega 10 Graphics", "780M"; the older A-series: "R7 Graphics", "HD 7660D".
    if (/\bVega \d{1,2} (?:Mobile )?Graphics|\bRadeon (?:Graphics )?\d{3}M\b|\bR[2-7] Graphics|\bHD \d{4}[DG]\b|\bHD (?:3200|4200|4250) Graphics/i.test(card)) return "integrated";
    // R5 M330, R7 M260: a laptop's small card.
    if (/\bR[57] M\d{3}\b/i.test(card)) return "weak";
    if (/firepro|\bRX\b|\bVII\b|\bVega\b|\bFury\b|\bPro (?:WX |W|V|SSG|Duo)?\s?\d|\bR[5-9] (?:M?\d{3}|Nano)|\bHD \d{4}/i.test(card)) return "discrete";
    // "AMD Radeon(TM) Graphics": no model number at all is a Ryzen's own.
    return /radeon (?:pro )?graphics$/i.test(card) ? "integrated" : "unknown";
  }

  if (/^Apple M\d/i.test(card)) return "apple";
  if (/adreno|mali|immortalis|powervr|videocore|panfrost/i.test(card)) return "integrated";
  return "unknown";
}

let read: string | null = null;

/** This machine's renderer name, "" where the browser hides it, null where there is no WebGL (asked
 *  again next time: a busy GPU must not be remembered). One tiny context, let go at once, once a page.
 *  Asked for as the viewer asks (`high-performance`), so a laptop with two cards names the one that
 *  will draw. */
export function gpuName(): string | null {
  if (read !== null) return read;
  if (typeof document === "undefined") return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext("webgl2", { powerPreference: "high-performance", antialias: false, depth: false });
    if (!gl) return null;
    let name = String(gl.getParameter(gl.RENDERER) ?? "");
    // Chrome and Safari put a mask here and the name behind the extension; Firefox says it here (and
    // warns in the console when the extension is asked for).
    if (!name || /^WebKit WebGL$/i.test(name)) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? "") : "";
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    read = name;
    return name;
  } catch {
    return null;
  }
}
