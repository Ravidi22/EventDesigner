// THE FORMS OF A THING THAT STANDS MANY TIMES (EVE-228). A rose in a centrepiece is 1,224 triangles, and a
// hall of twenty-four laid tables holds some three thousand five hundred of them. Each keeps its full shape
// near the camera; farther, the same mesh draws it in a simpler one, made from the full shape itself and
// held to a distance (lib/scene/simplify.ts). Which one is asked of EVERY INSTANCE, not of the body: a
// body is the whole room's (forty tables' chairs are one mesh), so its nearest instance is always close.
//
// WHEN a form is used follows from what it costs to look at: it may stand off the full shape by `offM`,
// and it is drawn from where that is under FORM_PX of the picture. So a bigger window or a denser screen
// keeps the full shape farther, and a zoomed view does too.
//
// HOW it is drawn: one more instanced mesh per form in the SAME material (no program is compiled), hung
// under the full one, and the instances' matrices are dealt out between them. Only when the camera
// settles, as every level of detail here (./scene-nodes.tsx).
//
// THE FORMS ARE MADE IN A WORKER (./forms-worker.ts), from the moment the room is mounted and while the camera
// moves too: until one is ready the finer one is drawn, and a hall in its full shapes is four times the
// triangles, on a weak laptop just when its room is first turned (EVE-227). Where no worker starts they are
// made here WHILE NOTHING MOVES, a few milliseconds at a time (`FormMaker.slice`). A big shape is a fifth of a
// second of work on a desktop and more than a second on a phone, so it is never done in one go: the thread is
// handed back every SLICE_MS, and a camera that starts to move puts the work down where it is. Bodies that share a shape (one
// rose in fourteen colours) share its forms.
import { BufferGeometry, type Camera, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, type Sphere, Vector3 } from "three";
import { cornersOf, type Shape, simplifying } from "@/lib/scene/simplify";
import type { BodyNode, MaterialRef } from "@/lib/scene/types";

/** The forms, finest first: what `simplify` is held to, and how far off the full shape the result was
 *  measured to stand at most (about half of it; `check:scene-forms`), both in metres. */
export const FORMS = [
  { limitM: 0.0015, offM: 0.00095 },
  { limitM: 0.0035, offM: 0.0022 },
  { limitM: 0.009, offM: 0.0049 },
  { limitM: 0.022, offM: 0.0125 },
] as const;

/** How much of a pixel a form may stand off the full shape by. */
export const FORM_PX = 0.75;
/** A body is given forms when its full shape, times how often it stands, is more than this: under it the
 *  extra draws cost more than the triangles. */
export const FORMS_FROM_TRIANGLES = 6000;
/** A form that saves less than this share of the one before it is not worth a mesh. */
const WORTH = 0.8;

const FORMED = new Set<string>(["tableware", "chair", "flowers", "cloth"]);

/** THINGS THAT LIE ON ONE ANOTHER keep their order: a plate stands three millimetres off its charger, and a
 *  form sunk by four would show the charger through it from anywhere in the hall, however small the error
 *  is. So what is laid on a table is held this many times tighter in height than sideways. */
export const LAID_STRETCH = 16;
export const stretchOf = (body: Pick<BodyNode, "tag">): number => (body.tag.type === "tableware" && !body.tag.loose ? LAID_STRETCH : 1);

/** A solid of see-through crystal (lib/scene/crystal-arms.ts). */
const solidGlass = (m: MaterialRef): boolean => m.kind === "crystal" && (m.glass === "clear-solid" || m.glass === "tinted");

/** Whether this body may be drawn in forms: something laid, sat on or grown that stands many times. Of a
 *  cloth only its fall: the sheet on top is two millimetres of fabric whose rim lies exactly on the fall's,
 *  and with fewer corners the fall shows past it. Cut crystal too, whatever it hangs on, and a chandelier's arms and dishes of solid crystal: nothing lies on them. A bead, a wire or a bud that says so (`BodyNode.fine`) as well. Never another item (its bands and prints stand under a
 *  millimetre proud of it), a drawn flower area (its own near and far, one budget), a one-item room's parts (they are picked), or a
 *  surface cut out of a picture (its card is its shape already). */
export function hasForms(body: Pick<BodyNode, "tag" | "lod" | "keepPieces" | "parts" | "fine">, material: MaterialRef, instances: number, triangles: number): boolean {
  return instances > 1 && !body.keepPieces && !body.lod?.area && (FORMED.has(body.tag.type) || !!body.fine || !!material.cut || solidGlass(material)) && (body.tag.type !== "cloth" || body.parts.every((p) => p.shape === "drape")) && material.kind !== "contact" && material.kind !== "leaves" && triangles * instances > FORMS_FROM_TRIANGLES;
}

/** How many pixels a metre is across, a metre from the camera (its zoom included); 0 for a camera with no
 *  perspective, where nothing is smaller for being far. */
export function pixelsPerMetre(camera: Camera, heightPx: number): number {
  const e = camera.projectionMatrix.elements;
  return e[15] === 0 ? (heightPx / 2) * e[5] : 0;
}

/** The form to draw at `distM`: 0 the full shape, n the n-th of FORMS. `lodScale` as everywhere: at 3 (an
 *  export) the full shape is kept three times as far. */
export function formAt(distM: number, pxPerM: number, lodScale: number): number {
  if (!(pxPerM > 0)) return 0;
  let form = 0;
  for (let i = 0; i < FORMS.length; i++) if (distM > ((FORMS[i].offM * pxPerM) / FORM_PX) * lodScale) form = i + 1;
  return form;
}

export const trianglesOf = (g: BufferGeometry): number => (g.index ? g.index.count : (g.getAttribute("position")?.count ?? 0)) / 3;

/** `g` in form `n` (1…): the corners `simplify` keeps, each with all it carried. Null where it saves nothing.
 *  `stretch`: how many times tighter its height is held (LAID_STRETCH). */
export function formOf(g: BufferGeometry, n: number, stretch = 1): BufferGeometry | null {
  const work = forming(g, n, stretch);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

/** The shape's own numbers, as the worker and `cornersOf` take them. */
function shapeOf(g: BufferGeometry): Shape {
  const of = (name: string) => g.getAttribute(name)?.array as Float32Array | undefined;
  return { index: g.index?.array ?? null, position: of("position")!, normal: of("normal"), uv: of("uv"), color: of("color") };
}

/** …in small steps (lib/scene/simplify.ts). */
function* forming(g: BufferGeometry, n: number, stretch: number): Generator<void, BufferGeometry | null> {
  const corners = cornersOf(shapeOf(g), stretch);
  yield;
  const keep = yield* simplifying(corners, FORMS[n - 1].limitM);
  return keep && keptOf(g, keep);
}

/** `g` with these of its corners alone, each with all it carried. */
function keptOf(g: BufferGeometry, keep: Uint32Array): BufferGeometry {
  const index = g.index?.array;
  const out = new BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const from = a.array;
    const to = new Float32Array(keep.length * a.itemSize);
    keep.forEach((c, i) => {
      const v = index ? index[c] : c;
      for (let k = 0; k < a.itemSize; k++) to[i * a.itemSize + k] = from[v * a.itemSize + k];
    });
    out.setAttribute(name, new Float32BufferAttribute(to, a.itemSize));
  }
  out.boundingSphere = g.boundingSphere?.clone() ?? null;
  return out;
}

// --- making them ----------------------------------------------------------------------------------------

interface Forms {
  /** By form less one: the shape, null = none worth it (the finer one is drawn), undefined = not made yet. */
  made: (BufferGeometry | null | undefined)[];
  users: number;
}

const keys = new WeakMap<BufferGeometry, string>();

/** What a shape is, by all its numbers and by which corners its triangles stand on: two bodies' own copies of
 *  one rose are the same shape. */
export function contentKey(g: BufferGeometry): string {
  const known = keys.get(g);
  if (known) return known;
  let a = 0x811c9dc5 | 0;
  let b = 0x1b873593 | 0;
  for (const name of Object.keys(g.attributes).sort()) {
    const attr = g.attributes[name];
    const bits = new Int32Array(attr.array.buffer, attr.array.byteOffset, Math.floor(attr.array.byteLength / 4));
    for (let i = 0; i < bits.length; i++) {
      a = Math.imul(a ^ bits[i], 16777619);
      b = (Math.imul(b, 31) + bits[i]) | 0;
    }
  }
  for (let i = 0, index = g.index?.array; index && i < index.length; i++) {
    a = Math.imul(a ^ index[i], 16777619);
    b = (Math.imul(b, 31) + index[i]) | 0;
  }
  const key = `${g.index ? "i" : ""}${trianglesOf(g)}:${a}:${b}`;
  keys.set(g, key);
  return key;
}

/** The camera must have been still this long before anything is made. */
export const STILL_MS = 150;
/** Two frames of a moving camera this near one another are one move. */
const SAME_MOVE_MS = 1000;
/** How long is worked at a time, and what is left between: a finger's press waits for one slice at most. */
export const SLICE_MS = 6;
const GAP_MS = 4;
/** A form made is shown at most this often: each time is a frame drawn. */
const TELL_MS = 250;

/** What the worker is asked: a shape's forms, or to forget it. `weight`: its triangles in the whole room. */
export type FormAsk = { key: string; shape: Shape; stretch: number; weight: number; limits: number[] } | { forget: string };
/** What it answers, a form at a time: which corners stay (null: nothing could go). */
export interface FormAnswer { key: string; n: number; keep: Uint32Array | null }
/** The worker, or what stands in for it in a check. */
export type FormHelper = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror">;

function startHelper(): FormHelper | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("./forms-worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
}

interface Job { key: string; from: BufferGeometry; n: number; stretch: number; work?: Generator<void, BufferGeometry | null> }

/** Every shape's forms, one per viewer. */
export class FormMaker {
  private readonly shapes = new Map<string, Forms>();
  /** The first of them is the one under way, once it has its `work`. */
  private readonly queue: Job[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** When the camera last moved, and how long it must have been still since. */
  private moved = -Infinity;
  private still = STILL_MS;
  /** Forms made that nobody was told of yet, and when they last were. */
  private untold = false;
  private toldAt = -Infinity;

  /** The worker: undefined = not started yet, null = none here, the slices make the forms. */
  private helper: FormHelper | null | undefined;
  /** What the worker still owes: a shape, and how many of its forms. */
  private readonly asked = new Map<string, { from: BufferGeometry; stretch: number; owed: Set<number> }>();

  /** Told after forms are made: something may now be drawn in them. */
  constructor(
    private readonly onMade: () => void,
    private readonly now: () => number = () => performance.now(),
    private readonly start: () => FormHelper | null = startHelper,
  ) {}

  /** A body starts using a shape's forms, `instances` times; they are asked for, finest last (the far ones save
   *  the most). */
  take(g: BufferGeometry, stretch = 1, instances = 1): { key: string; forms: Forms } {
    const key = `${contentKey(g)}:${stretch}`;
    let forms = this.shapes.get(key);
    if (!forms) {
      forms = { made: FORMS.map(() => undefined), users: 0 };
      this.shapes.set(key, forms);
      if (!this.ask(key, g, stretch, instances)) {
        for (let n = FORMS.length; n >= 1; n--) this.queue.push({ key, from: g, n, stretch });
        this.schedule();
      }
    }
    forms.users++;
    return { key, forms };
  }

  /** Hands a shape to the worker; false where there is none. */
  private ask(key: string, from: BufferGeometry, stretch: number, instances: number): boolean {
    if (this.helper === undefined) {
      const helper = (this.helper = this.start());
      if (helper) {
        helper.onmessage = (e: MessageEvent<FormAnswer>) => this.answered(e.data);
        helper.onerror = () => this.alone();
      }
    }
    if (!this.helper) return false;
    this.asked.set(key, { from, stretch, owed: new Set(FORMS.map((_, i) => i + 1)) });
    this.helper.postMessage({ key, shape: shapeOf(from), stretch, weight: trianglesOf(from) * instances, limits: FORMS.map((f) => f.limitM) } satisfies FormAsk);
    return true;
  }

  private answered({ key, n, keep }: FormAnswer): void {
    const job = this.asked.get(key);
    // Swept meanwhile, or asked for again since: an answer is taken once.
    if (!job?.owed.delete(n)) return;
    if (!job.owed.size) this.asked.delete(key);
    this.made(key, n, job.from, keep && keptOf(job.from, keep));
    this.tell(!this.asked.size);
  }

  /** The worker did not start or broke: what it owes is made here, and so is all that comes after. */
  private alone(): void {
    this.helper?.terminate();
    this.helper = null;
    for (const [key, { from, stretch, owed }] of this.asked) for (const n of [...owed].sort((a, b) => b - a)) this.queue.push({ key, from, n, stretch });
    this.asked.clear();
    this.schedule();
  }

  /** …and stops. The forms stay until `sweep`: an edit lets a mesh go and takes the same shape again. */
  drop(key: string): void {
    const forms = this.shapes.get(key);
    if (forms) forms.users--;
  }

  /** Lets go of the shapes nothing in the room draws any more. */
  sweep(): void {
    for (const [key, forms] of this.shapes) {
      if (forms.users > 0) continue;
      this.shapes.delete(key);
      for (const g of forms.made) g?.dispose();
      for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].key === key) this.queue.splice(i, 1);
      if (this.asked.delete(key)) this.helper?.postMessage({ forget: key } satisfies FormAsk);
    }
  }

  /** The camera moves: what is being made on this thread is put down, and taken up once it has been still for a while. */
  hold(): void {
    const now = this.now();
    // Where a frame takes longer than STILL_MS to draw, two of them are one and the same drag.
    const gap = now - this.moved;
    this.still = gap < SAME_MOVE_MS ? Math.max(STILL_MS, gap * 2) : STILL_MS;
    this.moved = now;
  }

  private schedule(): void {
    if (this.timer !== undefined || !this.queue.length) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.slice();
      this.schedule();
    }, Math.max(GAP_MS, this.moved + this.still - this.now()));
  }

  /** One turn of the work: nothing while the camera moves, else SLICE_MS of it. False when it did nothing. */
  slice(): boolean {
    const from = this.now();
    if (!this.queue.length || from - this.moved < this.still) return false;
    while (this.queue.length && this.now() - from < SLICE_MS) this.go();
    this.tell(!this.queue.length);
    return true;
  }

  private tell(last: boolean): void {
    if (!this.untold || !(last || this.now() - this.toldAt >= TELL_MS)) return;
    this.untold = false;
    this.toldAt = this.now();
    this.onMade();
  }

  /** The next small step of the job under way; the job is over when it answers. */
  private go(): void {
    const job = this.queue[0];
    job.work ??= forming(job.from, job.n, job.stretch);
    const step = job.work.next();
    if (!step.done) return;
    this.queue.shift();
    this.made(job.key, job.n, job.from, step.value);
  }

  /** Form `n` of a shape is there: kept where it is worth a mesh. */
  private made(key: string, n: number, from: BufferGeometry, g: BufferGeometry | null): void {
    const forms = this.shapes.get(key)!;
    // Against the ones already made, too: two forms of nearly one size are one mesh too many.
    const coarser = forms.made.slice(n).find((x) => x);
    const finer = forms.made.slice(0, n - 1).findLast((x) => x) ?? from;
    const worth = g && trianglesOf(g) < WORTH * trianglesOf(finer) && !(coarser && trianglesOf(coarser) > WORTH * trianglesOf(g));
    if (!worth) g?.dispose();
    forms.made[n - 1] = worth ? g : null;
    if (worth) this.untold = true;
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.queue.length = 0;
    this.asked.clear();
    this.helper?.terminate();
    // One that broke stays away; one that worked is started again by whoever takes a shape next.
    if (this.helper) this.helper = undefined;
    for (const forms of this.shapes.values()) for (const g of forms.made) g?.dispose();
    this.shapes.clear();
  }
}

// --- drawing with them ----------------------------------------------------------------------------------

const scratch = new Vector3();

/** One instanced mesh's instances, dealt out between it and a mesh per form. */
export class DealtMesh {
  private readonly matrices: Float32Array;
  private readonly colours: Float32Array | null;
  /** Each instance's middle in the world (metres), and how far its shape reaches from there. */
  private readonly at: Float32Array;
  private readonly forms: { key: string; forms: Forms };
  private readonly parts: (InstancedMesh | null)[] = FORMS.map(() => null);
  private readonly dealt: Uint8Array;
  private readonly sphere: Sphere | null;

  /** `mesh` holds every instance's matrix (and colour) and its own bounding sphere already. */
  constructor(
    private readonly mesh: InstancedMesh,
    private readonly maker: FormMaker,
    stretch = 1,
  ) {
    const n = mesh.count;
    this.matrices = (mesh.instanceMatrix.array as Float32Array).slice(0, n * 16);
    this.colours = mesh.instanceColor ? (mesh.instanceColor.array as Float32Array).slice(0, n * 3) : null;
    this.sphere = mesh.boundingSphere?.clone() ?? null;
    this.dealt = new Uint8Array(n);
    this.at = new Float32Array(n * 4);
    const g = mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const ball = g.boundingSphere!;
    const m = this.matrices;
    // The mirrored set's mesh wears the mirror itself (SET_MIRROR): x is turned over once more.
    const flip = mesh.scale.x < 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      const { x, y, z } = ball.center;
      const reach = Math.max(Math.hypot(m[o], m[o + 1], m[o + 2]), Math.hypot(m[o + 4], m[o + 5], m[o + 6]), Math.hypot(m[o + 8], m[o + 9], m[o + 10]));
      this.at[i * 4] = flip * (m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12]);
      this.at[i * 4 + 1] = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13];
      this.at[i * 4 + 2] = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14];
      this.at[i * 4 + 3] = reach * ball.radius;
    }
    this.forms = maker.take(g, stretch, n);
  }

  /** Deal the instances out for `camera`; true when any changed its form. */
  deal(camera: Camera, pxPerM: number, lodScale: number): boolean {
    const n = this.dealt.length;
    const made = this.forms.forms.made;
    const eye = scratch.setFromMatrixPosition(camera.matrixWorld);
    let changed = false;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      const d = Math.hypot(this.at[o] - eye.x, this.at[o + 1] - eye.y, this.at[o + 2] - eye.z) - this.at[o + 3];
      let form = formAt(d, pxPerM, lodScale);
      while (form > 0 && !made[form - 1]) form--;
      if (this.dealt[i] !== form) {
        this.dealt[i] = form;
        changed = true;
      }
    }
    if (!changed) return false;
    for (let form = 0; form <= FORMS.length; form++) this.fill(form);
    return true;
  }

  private fill(form: number): void {
    let mesh: InstancedMesh | null = form === 0 ? this.mesh : this.parts[form - 1];
    let count = 0;
    for (let i = 0; i < this.dealt.length; i++) if (this.dealt[i] === form) count++;
    if (!mesh) {
      if (!count) return;
      mesh = this.parts[form - 1] = this.part(this.forms.forms.made[form - 1]!);
    }
    const to = mesh.instanceMatrix.array as Float32Array;
    const tint = mesh.instanceColor?.array as Float32Array | undefined;
    let k = 0;
    for (let i = 0; i < this.dealt.length; i++) {
      if (this.dealt[i] !== form) continue;
      to.set(this.matrices.subarray(i * 16, i * 16 + 16), k * 16);
      if (tint && this.colours) tint.set(this.colours.subarray(i * 3, i * 3 + 3), k * 3);
      k++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** A mesh for one form, all the full one is but its shape. */
  private part(geometry: BufferGeometry): InstancedMesh {
    const full = this.mesh;
    const n = this.dealt.length;
    const part = new InstancedMesh(geometry, full.material, n);
    part.instanceMatrix.setUsage(DynamicDrawUsage);
    if (this.colours) part.instanceColor = new InstancedBufferAttribute(new Float32Array(n * 3), 3);
    part.castShadow = full.castShadow;
    part.receiveShadow = full.receiveShadow;
    part.customDepthMaterial = full.customDepthMaterial;
    part.renderOrder = full.renderOrder;
    part.userData = full.userData;
    // The whole set's, so a deal never has to measure it again.
    part.boundingSphere = this.sphere;
    full.add(part);
    return part;
  }

  /** What is drawn now, in triangles (for the checks and the console). */
  triangles(): number {
    return [this.mesh, ...this.parts].reduce((sum, m) => sum + (m ? m.count * trianglesOf(m.geometry) : 0), 0);
  }

  dispose(): void {
    for (const p of this.parts) {
      if (!p) continue;
      this.mesh.remove(p);
      p.dispose();
    }
    this.maker.drop(this.forms.key);
  }
}

// --- when they are dealt --------------------------------------------------------------------------------

/** How far (metres) the camera goes before the forms are dealt again while it moves. */
export const REDEAL_M = 0.5;
/** The height an export is judged at, whatever the window beside it: a 4K picture's. */
export const EXPORT_PX = 2160;
/** The height of the picture that distance is judged for: the canvas's own, and for a camera that is not the
 *  screen's (`lent`: an export's) never less than a 4K picture's. */
export const judgedHeight = (canvasPx: number, lent: boolean): number => (lent ? Math.max(canvasPx, EXPORT_PX) : canvasPx);

/** Every dealt mesh of a viewer, and the maker their forms come from (./scene-nodes.tsx LodRegistry). */
export class FormDealer {
  readonly dealt = new Set<DealtMesh>();
  readonly maker = new FormMaker(() => this.onMade());
  /** Where the camera stood at the last deal. */
  private readonly dealtFrom = new Vector3();
  private onMade: () => void = () => {};

  /** Called after forms are made; returns the undo. */
  onForm(told: () => void): () => void {
    this.onMade = told;
    return () => {
      this.onMade = () => {};
    };
  }

  /** Deal every thing the form its distance asks for; true when any changed. */
  deal(camera: Camera, lodScale: number, heightPx: number): boolean {
    camera.updateMatrixWorld();
    this.dealtFrom.setFromMatrixPosition(camera.matrixWorld);
    const px = pixelsPerMetre(camera, heightPx);
    let changed = false;
    for (const d of this.dealt) if (d.deal(camera, px, lodScale)) changed = true;
    return changed;
  }

  /** The camera is somewhere else than in the last frame: nothing is made meanwhile, and every REDEAL_M all is
   *  dealt again. Not while another camera's forms are on (`lent`). */
  cameraMoved(camera: Camera, lodScale: number, heightPx: number, lent: boolean): void {
    this.maker.hold();
    if (lent || scratch.setFromMatrixPosition(camera.matrixWorld).distanceTo(this.dealtFrom) < REDEAL_M) return;
    this.deal(camera, lodScale, heightPx);
  }
}
