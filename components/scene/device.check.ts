// npm run check:scene-device — which picture a machine gets (EVE-227): the card's name read over real
// renderer strings, the three profiles, and the one step down.
import { SETTINGS_LOD_MM } from "@/lib/scene/tableware";
import { CAPABLE, LIGHT, MODEST, SLOW_MS, SLOW_STRETCHES, decide, detectDevice, easedProfile, hasSteppedDown, isModest, shownProfile, slowWatch, stepDown } from "./device";
import { type GpuClass, gpuClass } from "./gpu";
import { CHAIR_BOX_MM, lodVisibility } from "./scene-rules";

function assert(ok: boolean, what: string): void {
  if (!ok) throw new Error(`FAILED: ${what}`);
}
const same = (a: object, b: object) => {
  const sorted = (o: object) => JSON.stringify(Object.entries(o).sort(([x], [y]) => x.localeCompare(y)));
  return sorted(a) === sorted(b);
};
const d3d = (vendor: string, card: string, id = "0x00001638") => `ANGLE (${vendor}, ${card} (${id}) Direct3D11 vs_5_0 ps_5_0, D3D11)`;

// ── the names ──
const NAMES: Record<GpuClass, string[]> = {
  discrete: [
    d3d("NVIDIA", "NVIDIA GeForce RTX 3060", "0x00002503"),
    d3d("NVIDIA", "NVIDIA GeForce RTX 4050 Laptop GPU", "0x000028A1"),
    d3d("NVIDIA", "NVIDIA GeForce MX350", "0x00001C94"),
    "ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11-31.0.15.3623)",
    "ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1060 6GB/PCIe/SSE2, OpenGL 4.5.0)",
    "ANGLE (NVIDIA, Vulkan 1.3.242 (NVIDIA NVIDIA RTX A2000 (0x00002531)), NVIDIA)",
    "NVIDIA GeForce GTX 980, or similar",
    "ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar",
    "Quadro P1000/PCIe/SSE2",
    "NV137",
    d3d("AMD", "AMD Radeon RX 6600", "0x000073FF"),
    d3d("AMD", "AMD Radeon RX 6600M"),
    d3d("AMD", "Radeon RX 580 Series", "0x000067DF"),
    d3d("AMD", "Radeon RX Vega", "0x0000687F"),
    d3d("AMD", "AMD Radeon R9 200 Series"),
    d3d("AMD", "AMD Radeon HD 7700 Series"),
    d3d("AMD", "AMD Radeon VII"),
    d3d("AMD", "AMD Radeon Pro W6600"),
    "ANGLE (AMD, AMD Radeon RX 6700 XT (navi22, LLVM 15.0.7, DRM 3.49, 6.2.0), OpenGL 4.6)",
    "AMD Radeon Graphics (radeonsi, navi31, LLVM 16.0.6, DRM 3.54, 6.5.0)",
    "AMD Radeon Pro 5500M OpenGL Engine",
    "ANGLE (ATI Technologies Inc., AMD Radeon Pro 560X OpenGL Engine, OpenGL 4.1)",
    d3d("Intel", "Intel(R) Arc(TM) A770 Graphics", "0x000056A0"),
    d3d("Intel", "Intel(R) Arc(TM) A370M Graphics", "0x00005693"),
    d3d("Intel", "Intel(R) Arc(TM) B580 Graphics", "0x0000E20B"),
    d3d("Intel", "Intel(R) Arc(TM) Pro A40 Graphics"),
    "ANGLE (Intel, Vulkan 1.3.255 (Intel(R) Arc(tm) A770 Graphics (DG2) (0x000056A0)), Intel open-source Mesa driver)",
    "Mesa Intel(R) Arc(tm) A750 Graphics (DG2)",
    d3d("Intel", "Intel(R) Arc(TM) Pro B70 Graphics"),
    "AMD Radeon Graphics (radeonsi, gfx1201, LLVM 19.1.7, DRM 3.61, 6.14.0)",
    "AMD Radeon Graphics (RADV NAVI31)",
    "ANGLE (AMD, Vulkan 1.4.305 (AMD Radeon RX 7600 (RADV NAVI33) (0x00007480)), radv)",
    d3d("NVIDIA", "NVIDIA GeForce GTX 960M"),
    d3d("NVIDIA", "NVIDIA GeForce GTX 1050"),
  ],
  weak: [
    d3d("NVIDIA", "NVIDIA GeForce MX150", "0x00001D10"),
    d3d("NVIDIA", "NVIDIA GeForce MX250"),
    d3d("NVIDIA", "NVIDIA GeForce MX330"),
    d3d("NVIDIA", "NVIDIA GeForce 940MX", "0x0000134D"),
    d3d("NVIDIA", "NVIDIA GeForce 920M"),
    d3d("NVIDIA", "NVIDIA GeForce GT 710", "0x0000128B"),
    d3d("NVIDIA", "NVIDIA GeForce GT 1030"),
    "NVIDIA GeForce GT 730/PCIe/SSE2",
    d3d("AMD", "AMD Radeon R5 M330", "0x00006660"),
    d3d("AMD", "AMD Radeon R7 M260"),
  ],
  integrated: [
    d3d("Intel", "Intel(R) UHD Graphics 620", "0x00005917"),
    d3d("Intel", "Intel(R) UHD Graphics", "0x00009A60"),
    d3d("Intel", "Intel(R) HD Graphics 4000", "0x00000166"),
    d3d("Intel", "Intel(R) HD Graphics 530"),
    d3d("Intel", "Intel(R) Iris(R) Xe Graphics", "0x000046A6"),
    d3d("Intel", "Intel(R) Iris(R) Plus Graphics"),
    d3d("Intel", "Intel(R) Graphics", "0x0000A7A8"),
    d3d("Intel", "Intel(R) Arc(TM) Graphics", "0x00007D55"),
    d3d("Intel", "Intel(R) Arc(TM) 140V GPU (16GB)", "0x000064A0"),
    d3d("Intel", "Intel(R) Arc(TM) 130T GPU (16GB)"),
    d3d("Intel", "Intel(R) Arc(TM) B390 GPU"),
    "ANGLE (Intel Inc., Intel(R) Iris(TM) Plus Graphics 655, OpenGL 4.1)",
    "ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)",
    "Mesa Intel(R) Xe Graphics (TGL GT2)",
    "Mesa DRI Intel(R) HD Graphics 520 (Skylake GT2)",
    "Intel Iris OpenGL Engine",
    "Intel(R) HD Graphics 400, or similar",
    "ANGLE (Intel, Intel(R) HD Graphics Direct3D11 vs_5_0 ps_5_0), or similar",
    d3d("AMD", "AMD Radeon(TM) Graphics", "0x00001638"),
    d3d("AMD", "AMD Radeon Graphics"),
    "ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11-30.0.13025.1000)",
    d3d("AMD", "AMD Radeon(TM) Vega 8 Graphics", "0x000015D8"),
    d3d("AMD", "AMD Radeon(TM) RX Vega 10 Graphics", "0x000015DD"),
    d3d("AMD", "AMD Radeon 780M Graphics", "0x000015BF"),
    d3d("AMD", "AMD Radeon(TM) 680M"),
    d3d("AMD", "AMD Radeon(TM) 890M Graphics"),
    d3d("AMD", "AMD Radeon(TM) R5 Graphics"),
    d3d("AMD", "AMD Radeon HD 7660D"),
    "AMD Radeon Graphics (radeonsi, renoir, LLVM 15.0.7, DRM 3.49, 6.2.0-39-generic)",
    "ANGLE (AMD, AMD Radeon Graphics (radeonsi, rembrandt, LLVM 17.0.6, DRM 3.57, 6.8.0), OpenGL 4.6)",
    "ANGLE (AMD, Radeon HD 3200 Graphics Direct3D11 vs_5_0 ps_5_0), or similar",
    "ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-85 GPU (0x36334330) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Mali-G78",
    "AMD Radeon Graphics (RADV RENOIR)",
    "ANGLE (AMD, Vulkan 1.3.274 (AMD Radeon Graphics (RADV RENOIR) (0x00001638)), radv)",
    "AMD Radeon Graphics (radeonsi, gfx1103_r1, LLVM 17.0.6, DRM 3.57, 6.8.0)",
    "AMD Custom GPU 0405 (radeonsi, vangogh, LLVM 17.0.6, DRM 3.54, 6.5.0)",
    "AMD Custom GPU 0405",
    "AMD RAVEN (DRM 3.35.0, 5.4.0-42-generic, LLVM 10.0.0)",
    "AMD RAVEN",
    "ANGLE (Intel, Vulkan 1.3.289 (Intel(R) Arc(TM) 140V GPU (16GB) (0x000064A0)), Intel open-source Mesa driver)",
  ],
  software: [
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
    "Google SwiftShader",
    "ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "ANGLE (Mesa, llvmpipe (LLVM 17.0.6, 256 bits), OpenGL 4.5)",
    "SVGA3D; build: RELEASE;  LLVM;",
    "ANGLE (VMware, VMware SVGA 3D (0x00000405) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  ],
  apple: ["ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)", "ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)", "Apple M2", "Apple M1, or similar"],
  unknown: [
    "",
    "WebKit WebGL",
    "Mozilla",
    "Apple GPU",
    "Generic Renderer",
    "Some Future Card 9000",
    // Firefox's buckets that hold both kinds: a big RX and a laptop's Vega; every Arc; an HD 5850 and an APU.
    "ANGLE (AMD, Radeon R9 200 Series Direct3D11 vs_5_0 ps_5_0), or similar",
    "Radeon HD 5850, or similar",
    "ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics Direct3D11 vs_5_0 ps_5_0), or similar",
    d3d("AMD", "AMD Radeon(TM) 8060S Graphics"),
    "AMD Radeon Graphics (radeonsi, gfx1151, LLVM 19.1.7, DRM 3.61, 6.14.0)",
  ],
};
let names = 0;
for (const [want, list] of Object.entries(NAMES))
  for (const name of list) {
    assert(gpuClass(name) === want, `"${name}" is ${want} (was read ${gpuClass(name)})`);
    names++;
  }
assert(gpuClass(null) === "unknown", "no name is unknown");

// ── phones and cards of their own: what they had before EVE-227, to the field ──
const BEFORE_FULL = { shadows: true, maxDpr: 1.5, pointLights: 8, lodScale: 1, areaScale: 1, fogScale: 1, touch: false, transmission: true };
const BEFORE_PHONE = { shadows: false, maxDpr: 1.25, pointLights: 0, lodScale: 0.5, areaScale: 1, fogScale: 0.6, touch: true, transmission: false };
const at = (renderer: string | null, touch = false, cores = 12, force?: string) => decide({ touch, cores, renderer: () => renderer, force });
for (const name of NAMES.discrete) assert(same(at(name).profile, { ...BEFORE_FULL, stillShadows: false, phone: false, watch: false }), `${name}: as it was, and never watched`);
const unasked = () => {
  throw new Error("FAILED: a phone's card is never asked for");
};
assert(same(decide({ touch: true, cores: 8, renderer: unasked }).profile, { ...BEFORE_PHONE, stillShadows: false, phone: true, watch: false }), "a phone: as it was");
assert(same(decide({ touch: false, cores: 4, renderer: unasked }).profile, { ...BEFORE_PHONE, touch: false, stillShadows: false, phone: true, watch: false }), "four cores: as it was");
assert(isModest(MODEST) && !isModest(CAPABLE) && !isModest(LIGHT) && !isModest(undefined) && !isModest({ shadows: false }), "only a phone's room is BUILT with fewer flowers: a light machine's export has them all");

// Six cores is a computer, five is a small machine.
for (const [cores, tier] of [[5, "phone"], [6, "full"], [7, "full"]] as const) assert(at(NAMES.discrete[0], false, cores).tier === tier, `${cores} cores: ${tier}`);
for (const [cores, tier] of [[5, "phone"], [6, "light"], [7, "light"]] as const) assert(at(NAMES.integrated[0], false, cores).tier === tier, `${cores} cores, integrated: ${tier}`);

// ── the light profile ──
for (const name of [...NAMES.integrated, ...NAMES.software]) assert(same(at(name).profile, LIGHT), `${name}: light`);
for (const name of [...NAMES.weak, ...NAMES.apple, ...NAMES.unknown]) assert(same(at(name).profile, { ...CAPABLE, watch: true }), `${name}: full, and watched`);
assert(same(at(null).profile, { ...CAPABLE, watch: true }), "no answer at all: full, and watched");
const programs = (p: typeof CAPABLE) => `${p.shadows}|${p.pointLights}|${p.transmission}|${p.fogScale}`;
assert(programs(LIGHT) === programs(CAPABLE), "light changes nothing a program or an export depends on");
assert(LIGHT.maxDpr === 1 && LIGHT.areaScale === 0.5 && LIGHT.stillShadows, "light: fewer pixels, an area's petals nearer, a map drawn when the room changes");
// A 10 × 8 m hall opens with its tables 15–18 m away: a computer that draws less still draws them LAID.
const full = { ...CAPABLE, watch: true };
for (const [name, p] of [["light", LIGHT], ["light, stepped down", easedProfile(LIGHT)], ["full, stepped down", easedProfile(full)]] as const)
  for (let d = 500; d <= 40000; d += 500) {
    const settings = { tier: "near", beyondMm: SETTINGS_LOD_MM } as const;
    const fill = { tier: "near", beyondMm: 15000 } as const;
    for (const [what, lod, box] of [["a place setting", settings, false], ["a chair", undefined, true], ["a small flower", fill, false]] as const)
      assert(same(lodVisibility(lod, box, d, p.lodScale, p.areaScale), lodVisibility(lod, box, d, CAPABLE.lodScale, CAPABLE.areaScale)), `${name}: ${what} at ${d / 1000} m is drawn as the full picture draws it`);
  }
assert(lodVisibility({ tier: "near", beyondMm: SETTINGS_LOD_MM }, false, 18000, LIGHT.lodScale, LIGHT.areaScale).main && CHAIR_BOX_MM >= 25000 && SETTINGS_LOD_MM >= 22000, "tables 18 m away are laid");
const petals = { tier: "near", beyondMm: 5500, area: true } as const;
assert(lodVisibility(petals, false, 2700, LIGHT.lodScale, LIGHT.areaScale).main && !lodVisibility(petals, false, 2800, LIGHT.lodScale, LIGHT.areaScale).main, "…and a flower area alone gives its petals up at half the distance");

// ── by hand ──
assert(at("Apple M2", false, 12, "light").tier === "light" && at(NAMES.integrated[0], false, 12, "full").tier === "full" && at(NAMES.integrated[0], false, 12, "nonsense").tier === "light", "?gpu= names a profile, and nothing else");
assert(!at("Apple M2", false, 12, "light").profile.watch && !at(null, false, 12, "full").profile.watch, "a profile by hand stays put");

// ── the step down ──
for (const p of [LIGHT, { ...CAPABLE, watch: true }]) {
  const e = easedProfile(p);
  assert(programs(e) === programs(p) && e.maxDpr < p.maxDpr && e.areaScale < p.areaScale && e.lodScale === p.lodScale && e.stillShadows && !e.watch, "a step down compiles nothing, draws less, and is the last");
}
// …from the ratio really drawn at, min(the screen's, the cap): at 100 % scaling a full machine draws at 1.
for (const [what, p, ratio, before, after] of [["full, 100 %", CAPABLE, 1, 1, 0.75], ["full, 125 %", CAPABLE, 1.25, 1.25, 1], ["full, 200 %", CAPABLE, 2, 1.5, 1], ["light, 100 %", LIGHT, 1, 1, 0.75], ["light, 200 %", LIGHT, 2, 1, 0.75], ["full, 110 %", CAPABLE, 1.1, 1.1, 0.75]] as const) {
  const drawn = (q: typeof CAPABLE) => Math.min(ratio, q.maxDpr);
  assert(drawn(p) === before && drawn(easedProfile(p, ratio)) === after, `${what}: from ${before} to ${after}`);
}
const feed = (ms: (i: number) => number, frames: number) => {
  const push = slowWatch();
  let fired = 0;
  let atMs = 0;
  let sum = 0;
  for (let i = 0; i < frames; i++) {
    sum += ms(i);
    if (push(ms(i))) {
      fired++;
      atMs = sum;
    }
  }
  return { fired, atMs };
};
assert(feed(() => 16.7, 5000).fired === 0 && feed(() => 33.4, 5000).fired === 0, "60 and 30 a second are never slow (30: a browser's battery saver)");
const slow = feed(() => 80, 5000);
assert(slow.fired === 1 && slow.atMs >= 4000 && slow.atMs < 4500, `12 a second for ${Math.round(slow.atMs)} ms: once, and never again`);
assert(feed(() => 700, 50).fired === 1, "a software renderer's 700 ms are frames");
assert(feed((i) => (i % 3 === 2 ? 150 : 16.7), 5000).fired === 1, "two quick frames and a stop, over and over: 16 a second, slow");
assert(feed((i) => (i % 30 === 0 ? 400 : 16.7), 5000).fired === 0, "a hitch twice a second in a quick turn is not a slow machine");
assert(feed((i) => (i % 5 === 0 ? 66.7 : 33.4), 5000).fired === 0, "30 a second with a frame missed now and then is not");
assert(feed((i) => (i === 100 || i === 220 ? 1900 : 16.7), 5000).fired === 0, "two long stalls in a turn are not");
assert(feed((i) => (i < 40 ? 80 : 16.7), 5000).fired === 0, "slow once, then smooth: no step");
assert(feed(() => 5000, 50).fired === 0, "a tab put away is not a frame");
assert(SLOW_MS === 45 && SLOW_STRETCHES === 2 && feed(() => 44, 5000).fired === 0 && feed(() => 46, 5000).fired === 1, "slow is over 45 ms a frame: 22 a second, clear of 30");

// ── the page: its name asked once, its step remembered ──
{
  const asked: { type: string; opts: { powerPreference?: string } }[] = [];
  let lost = 0;
  const gl = { RENDERER: 1, getParameter: () => NAMES.integrated[0], getExtension: (n: string) => (n === "WEBGL_lose_context" ? { loseContext: () => lost++ } : null) };
  const put = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const page = { cores: 8, search: "" };
  const page0 = { matchMedia: () => ({ matches: false }), location: page };
  put("window", page0);
  put("navigator", { maxTouchPoints: 0, get hardwareConcurrency() { return page.cores; } });
  put("document", { createElement: () => ({ getContext: (type: string, opts: object) => (asked.push({ type, opts }), gl) }) });
  const info = console.info;
  const lines: string[] = [];
  console.info = (s: string) => void lines.push(s);
  assert(same(detectDevice(), LIGHT) && same(detectDevice(), LIGHT) && asked.length === 1 && lost === 1, "this machine's name is asked once a page, and its context let go");
  assert(asked[0].type === "webgl2" && asked[0].opts.powerPreference === "high-performance", "asked for as the viewer asks: a laptop with two cards names the one that will draw");
  assert(!hasSteppedDown() && same(shownProfile(LIGHT, hasSteppedDown()), LIGHT), "nothing has stepped down yet");
  stepDown();
  assert(hasSteppedDown() && same(shownProfile(LIGHT, hasSteppedDown()), easedProfile(LIGHT)), "stepped down: a viewer mounted again with the profile it had starts there");
  assert(same(detectDevice(), easedProfile(LIGHT)) && same(shownProfile(detectDevice(), hasSteppedDown()), easedProfile(LIGHT)), "…and so does one opened after it, and it is one step, not two");
  assert(same(shownProfile(CAPABLE, true), CAPABLE), "a card nobody times never steps");
  Object.assign(page0, { devicePixelRatio: 1 });
  assert(shownProfile({ ...CAPABLE, watch: true }, true).maxDpr === 0.75, "the page's own screen is what is asked: at 100 % a full machine steps to 0.75");
  Object.assign(page0, { devicePixelRatio: 2 });
  assert(shownProfile({ ...CAPABLE, watch: true }, true).maxDpr === 1, "…at 200 % to 1");
  page.search = "?gpu=light";
  assert(same(detectDevice(), { ...LIGHT, watch: false }), "…nor a profile set by hand");
  assert(lines.length === 2 && lines[0].includes("light (integrated)"), "the console says the profile once, and the step");
  console.info = info;
}

console.log(`device: ${names} renderer names, three profiles and the step down OK`);
