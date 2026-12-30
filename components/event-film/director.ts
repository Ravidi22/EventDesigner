// The event films' clock: which picture is on, how far each part of it has come, and when to stop drawing.
// Plain, no React: ./event-film.tsx and ./steps-film.tsx hand it a canvas and tell it what to show.
//
// It draws only while something moves. A film ends, the room breathes for a while, and then the last frame
// simply stays: a sign-in page left open all day costs nothing.
import type { Level, Opening } from "@/lib/event-film/rotation";
import { createStage, type Drawn, type Loaded, type Stage, type Urls } from "./stage";
import type { FilmEvent, Plate, Sizes } from "./events/types";

/** `dive`: the chandelier is made, and then the camera goes in under it, to the hall it hangs in. */
export type SceneName = "hall" | "table" | "chandelier" | "dive";
/** `over`: arriving on top of the picture before it. `still`: finished, for a person who asked for less motion. */
type Way = Opening | "over" | "still";

const DONE = 99;
const LIVES = 18; // seconds the finished room breathes before the drawing stops

interface View {
  w: number;
  h: number;
  /** Where the page's card leaves the picture free, along x. */
  free: readonly [number, number];
  /** The card is under the picture, not beside it (a phone). */
  band: boolean;
}

interface Act {
  key: string;
  /** Seconds since it began, and how many it takes. */
  age: number;
  takes: number;
  /** From this age it hides all that is under it. */
  covers: number;
  /** Nothing in it is lit, so nothing in it breathes: once it stands, the drawing stops. */
  dark?: boolean;
  layers(view: View, age: number): Drawn[];
}

type Part = Pick<Act, "takes" | "covers" | "dark" | "layers">;

const HALL = { across: 0.4375, down: 0.5 };
const TABLE = { across: 0.75, down: 0.5 };

/** A 16:9 picture over the whole box, held at a point of it. */
function cover({ w, h }: View, at: { across: number; down: number }): Drawn["rect"] {
  const s = Math.max(w / 16, h / 9);
  return [(w - 16 * s) * at.across, (h - 9 * s) * at.down, 16 * s, 9 * s];
}

const slowPush = (age: number, takes: number) => 1 + 0.075 * Math.pow(1 - Math.min(1, age / takes), 2.2);

function room(textures: Loaded, way: Way, at = HALL): Part {
  const takes = { film: 9, lights: 2.8, over: 4.4, still: 0 }[way];
  return {
    takes,
    covers: 2.7,
    layers: (view, age) => [
      {
        kind: "room",
        textures,
        rect: cover(view, at),
        zoom: way === "film" ? slowPush(age, takes) : 1,
        over: way === "over",
        draw: way === "film" ? age : DONE,
        cloth: way === "film" ? age : way === "over" ? 1.1 + age * 2.1 : DONE,
        light: way === "still" ? DONE : age - { film: 4.1, lights: 0.25, over: 1.5 }[way],
      },
    ],
  };
}

function chandelier(piece: Loaded, plan: Loaded, way: Way): Part {
  return {
    takes: { film: 9.4, lights: 2.8, over: 6, still: 0 }[way],
    covers: 1.6,
    layers: (view, age) => {
      const middle = (view.free[0] + view.free[1]) / 2;
      const floor = view.h / 900;
      const size = Math.min((view.h / 900) * (view.band ? 1.5 : 1), (view.free[1] - view.free[0]) / 640);
      const quick = way === "over";
      const drawing = way === "film" || quick;
      const light = way === "still" ? DONE : age - { film: 6.2, lights: 0.25, over: 3.1 }[way];
      return [
        { kind: "floor", textures: plan, rect: [middle, 0, 0, 0], unit: floor, over: quick, cloth: age * 2, light, draw: drawing ? age * (quick ? 2 : 1) : DONE },
        {
          kind: "cutout",
          textures: piece,
          rect: [middle - 294 * size, 18 * size, 588 * size, 546 * size],
          unit: size,
          draw: drawing ? (quick ? age * 1.7 - 0.5 : age - 1.3) : DONE,
          cloth: drawing ? (quick ? age * 1.9 - 0.9 : age - 1.3) : DONE,
          light,
        },
      ];
    },
  };
}

const DIVE = 5; // seconds from the chandelier to the hall
const WALK = 0.24; // how far into the hall it ends (shader.ts, `push`)
const STAIRS = [0.372, 0.52] as const; // the point of the hall that is walked towards

const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** The hall from where the dive ends. */
function inside(hall: Loaded, way: Way): Part {
  const part = room(hall, way);
  return { ...part, layers: (view, age) => part.layers(view, age).map((layer) => ({ ...layer, eye: STAIRS, zoom: 1, push: WALK })) };
}

/** One movement: the camera sinks a little and goes forward, so the chandelier passes overhead and out of the
 *  picture while the hall's cloth arrives behind it. Nothing fades. `hall` answers null until its pictures are
 *  here: the chandelier simply hangs there until they are, and for good if they never come. */
function dive(piece: Loaded, plan: Loaded, hall: () => Loaded | null): Part {
  const made = chandelier(piece, plan, "film");
  let from = Infinity;
  return {
    get takes() {
      return from < Infinity ? from + DIVE : made.takes;
    },
    covers: made.covers,
    layers: (view, age) => {
      const room = hall();
      if (room && from === Infinity) from = Math.max(made.takes, age);
      const since = age - from;
      if (!room || since <= 0) return made.layers(view, age);
      if (location.search.includes("back")) {
        const full = cover(view, HALL), T = 4.6, g = ease(since / T);
        const [, hanging] = made.layers(view, age);
        const [x, y, w, h] = hanging.rect;
        const tw = full[2] * 0.163, th = (tw * h) / w;
        const tx = full[0] + full[2] * 0.137, ty = full[1] + full[3] * 0.287;
        const z = Math.pow(w / tw, 1 - g);
        const cx = tx + (x + w / 2 - tx) * ((z - 1) / (w / tw - 1)), cy = ty + (y + h / 2 - ty) * ((z - 1) / (w / tw - 1));
        const r = [cx - full[2] * 0.137 * z, cy - full[3] * 0.287 * z, full[2] * z, full[3] * z] as const;
        const hallAt = (cloth: number, over: boolean): Drawn => ({ kind: "room", textures: room, rect: r, over, draw: DONE, cloth, light: since - 1.2 });
        if (since >= T) return [hallAt(DONE, false)];
        const [floor] = made.layers(view, age);
        return [floor, hallAt(since * 2.6, true), { ...hanging, unit: (hanging.unit ?? 1) * (z * tw) / w, rect: [cx - (tw * z) / 2, cy - (th * z) / 2, tw * z, th * z] }, hallAt((since - 3.5) * 5, true)];
      }
      const rect = cover(view, HALL);
      const eye = [rect[0] + rect[2] * STAIRS[0], rect[1] + rect[3] * STAIRS[1]] as const;
      const gone = ease(since / DIVE);
      const arriving: Drawn = {
        kind: "room",
        textures: room,
        rect,
        eye: STAIRS,
        push: WALK * gone,
        over: since < DIVE,
        draw: DONE,
        cloth: since < DIVE ? since * 2.3 : DONE,
        light: since - 1.5,
      };
      if (since >= DIVE) return [arriving];
      const [floor, hanging] = made.layers(view, age);
      const near = 1 / (1 - 0.86 * gone);
      const [x, y, w, h] = hanging.rect;
      const sink = (y + h - eye[1] + view.h * 0.22) * Math.min(1, gone * 2.2);
      const far = 1 + gone * 1.4;
      return [
        { ...floor, unit: (floor.unit ?? 1) * far, rect: [eye[0] + (floor.rect[0] - eye[0]) * far, eye[1] * (1 - far), 0, 0] },
        arriving,
        { ...hanging, unit: (hanging.unit ?? 1) * near, rect: [eye[0] + (x - eye[0]) * near, eye[1] + (y - eye[1] - sink) * near, w * near, h * near] },
      ];
    },
  };
}

export interface Director {
  /** True once it is playing; false when something newer was asked for first, or it could not. */
  scene(event: FilmEvent, name: SceneName, opening: Opening): Promise<boolean>;
  /** Fetches scenes nobody asked for yet, so choosing one answers at once. */
  warm(event: FilmEvent, names: readonly SceneName[]): void;
  /** The first steps' hall: stands as `from`, and is built up to `to`. `fresh`: the drawing draws itself. */
  level(event: FilmEvent, from: Level, to: Level, fresh: boolean): Promise<boolean>;
  dispose(): void;
}

/** Null where the films cannot play. `onFail` when they stop being able to (a lost context, a picture that did
 *  not arrive): the caller shows the photograph. `beside` is the card that covers part of the picture. */
export function createDirector(
  canvas: HTMLCanvasElement,
  { beside, onFail }: { beside?: () => HTMLElement | null; onFail: () => void },
): Director | null {
  const stage: Stage | null = createStage(canvas);
  if (!stage) return null;

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pick = (sizes: Sizes) => sizes[canvas.clientWidth * window.devicePixelRatio > 1300 ? 0 : 1].src;
  const isDay = () => document.documentElement.dataset.theme !== "dark";
  // What the lights turning changes: a picture with a night of its own is swapped for it, in place.
  const twofold = new Map<Loaded, () => string>();
  const dress = async (textures: Loaded, photo: () => string) => {
    for (let url = ""; url !== photo(); ) {
      url = photo();
      textures.photo = (await stage.load({ photo: url })).photo;
    }
  };
  const hang = async (p: Plate, look: Pick<Plate, "photo" | "night"> = p): Promise<Loaded> => {
    const photo = () => pick((!isDay() && look.night) || look.photo);
    const urls: Urls = { photo: photo(), ink: pick(p.ink), map: p.map.src, bloom: p.bloom.src, spark: p.spark.src };
    const textures = await stage.load(urls);
    if (look.night) {
      if (photo() !== urls.photo) await dress(textures, photo);
      twofold.set(textures, photo);
    }
    return textures;
  };

  let acts: Act[] = [];
  let asked = "";
  let turn = 0;
  let gone = false;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let rested = 0; // seconds since the last act finished
  let scale = 1; // a slow machine is given fewer pixels, then no film at all
  let slow = 0;
  let onScreen = true;

  const measure = (): View => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const card = beside?.()?.getBoundingClientRect();
    if (!card) return { w, h, free: [0, w], band: h < w * 0.4 };
    const box = canvas.getBoundingClientRect();
    const before = card.left - box.left;
    const after = box.right - card.right;
    if (Math.max(before, after) < w * 0.25) return { w, h, free: [0, w], band: true };
    return { w, h, free: before > after ? [0, before] : [w - after, w], band: false };
  };

  const paint = () => {
    const view = measure();
    if (!view.w || !view.h) return;
    // 3.2 million pixels is a full laptop screen at 1.5: past it nobody sees the difference, and the card's
    // own typing would.
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (view.w * view.h))) * scale;
    stage.draw(acts.flatMap((act) => act.layers(view, act.age)), { day: isDay(), clock, ratio });
  };

  const tick = (now: number) => {
    frame = 0;
    // A hidden tab or a long task pauses the film: it never skips ahead.
    const took = last ? (now - last) / 1000 : 0;
    const step = Math.min(took, 0.1);
    last = now;
    clock += step;
    let moving = false;
    for (const act of acts) {
      act.age += step;
      if (act.age < act.takes) moving = true;
    }
    const top = acts[acts.length - 1];
    if (acts.length > 1 && top.age >= top.covers) acts = [top];
    if (moving) {
      // Under 25 a second. A phone saving its battery is held to 30, and is not slow.
      slow = took > 0.04 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 24) {
        slow = 0;
        if (scale > 0.6) scale *= 0.72;
        else if (took > 0.07) for (const act of acts) act.age = Math.max(act.age, act.takes);
      }
    }
    rested = moving ? 0 : rested + step;
    paint();
    if (moving || (rested < LIVES && !calm.matches && !top.dark)) wake();
    else {
      last = 0;
      // What stays is drawn sharp, whatever a slow machine was given while it moved.
      if (scale < 1) {
        scale = 1;
        paint();
      }
    }
  };
  const wake = () => {
    if (!frame && !gone && onScreen && acts.length) frame = requestAnimationFrame(tick);
  };
  // One frame, now, without moving time: a resize or the page's lights turning.
  const repaint = () => {
    if (!frame && !gone && acts.length) paint();
  };

  const sizes = new ResizeObserver(repaint);
  sizes.observe(canvas);
  const theme = new MutationObserver(() => {
    repaint();
    // A picture that does not come leaves the other theme's up.
    for (const [textures, photo] of twofold) dress(textures, photo).then(repaint, () => undefined);
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen && rested < LIVES) {
      last = 0;
      wake();
    } else if (!onScreen) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  });
  seen.observe(canvas);
  const lost = (e: Event) => {
    e.preventDefault();
    fail();
  };
  canvas.addEventListener("webglcontextlost", lost);

  const dispose = () => {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(frame);
    sizes.disconnect();
    theme.disconnect();
    seen.disconnect();
    canvas.removeEventListener("webglcontextlost", lost);
    stage.dispose();
  };
  const fail = () => {
    if (gone) return;
    dispose();
    onFail();
  };

  const play = (key: string, part: Part) => {
    // Two pictures at most: pressed quickly through the choices, the one half-way in is let go.
    if (acts.length > 1) acts = acts.slice(-1);
    acts.push(Object.assign(part, { key, age: 0 })); // not a copy: a dive's length is known only once it begins
    canvas.style.opacity = "1"; // it was let in with its first picture (./film-canvas.tsx)
    rested = 0;
    if (!frame) last = 0;
    wake();
  };

  /** Loads, then plays, unless something newer was asked for meanwhile. */
  const next = async (key: string, begin: (stale: () => boolean) => Promise<boolean>): Promise<boolean> => {
    if (asked === key) return false;
    asked = key;
    const mine = ++turn;
    try {
      return await begin(() => gone || mine !== turn);
    } catch (err) {
      if (gone || mine !== turn) return false;
      console.error("event film", err);
      if (acts.length) asked = acts[acts.length - 1].key; // the picture already up stays
      else fail();
      return false;
    }
  };

  const scenery = {
    hall: async (event: FilmEvent, way: () => Way) => {
      const hall = await hang(event.hall);
      return () => room(hall, way(), HALL);
    },
    table: async (event: FilmEvent, way: () => Way) => {
      const table = await hang(event.table);
      return () => room(table, way(), TABLE);
    },
    chandelier: async (event: FilmEvent, way: () => Way) => {
      const [piece, plan] = await Promise.all([hang(event.chandelier), stage.load({ ink: pick(event.plan.ink), map: event.plan.map.src })]);
      return () => chandelier(piece, plan, way());
    },
    dive: async (event: FilmEvent, way: () => Way) => {
      const room = hang(event.hall);
      // Only a first visit is walked in; every other finds the hall it leads to.
      if (way() !== "film") {
        const hall = await room;
        return () => inside(hall, way());
      }
      let hall: Loaded | null = null;
      room.then(
        (loaded) => {
          hall = loaded;
          wake(); // the chandelier may have come to rest while this was on its way
        },
        () => undefined,
      );
      const [piece, plan] = await Promise.all([hang(event.chandelier), stage.load({ ink: pick(event.plan.ink), map: event.plan.map.src })]);
      return () => dive(piece, plan, () => hall);
    },
  } satisfies Record<SceneName, unknown>;

  return {
    scene: (event, name, opening) => {
      const key = `${event.id}/${name}`;
      return next(key, async (stale) => {
        const way = (): Way => (calm.matches ? "still" : acts.length ? "over" : opening);
        const ready = await scenery[name](event, way);
        if (stale()) return false;
        play(key, ready());
        return true;
      });
    },

    warm(event, names) {
      // Best effort: a picture that does not come is asked for again when it is chosen.
      for (const name of names) scenery[name](event, () => "still").catch(() => undefined);
    },

    level: (event, from, to, fresh) =>
      next(`${event.id}/level-${to}`, async (stale) => {
        const [hall, draped] = await Promise.all([
          hang(event.hall),
          from === 1 || to === 1 ? hang(event.hall, event.draped) : null,
        ]);
        if (stale()) return false;
        // Off the bare drawing the cloth comes as it does at the front door, dyed into the paper; over a room
        // that already stands it comes as a layer.
        const over = from > 0;
        const standing = (level: Level, how: "stands" | "draws" | "arrives"): Part => ({
          takes: { stands: 0, draws: 3.4, arrives: 5.2 }[how],
          covers: over ? 3.6 : 0,
          dark: level < 3,
          layers: (view, age) => [
            {
              kind: "room",
              textures: level === 1 && draped ? draped : hall,
              rect: cover(view, { across: 0.5, down: 0.48 }),
              over: over && how === "arrives",
              draw: how === "draws" ? age * 1.4 : DONE,
              cloth: level === 0 ? -DONE : how === "arrives" ? 0.9 + age * 1.5 : DONE,
              light: level < 3 ? -DONE : how === "arrives" ? age - 2.4 : DONE,
            },
          ],
        });
        const moves = !calm.matches;
        if (!acts.length && (moves || from === to)) play(`level-${from}`, standing(from, moves && fresh && from === 0 && to === 0 ? "draws" : "stands"));
        if (to !== from) play(`level-${to}`, standing(to, moves ? "arrives" : "stands"));
        return true;
      }),

    dispose,
  };
}
