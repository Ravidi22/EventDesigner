// Eve's guide: the character that leads the tour and stands on the loading, error and empty screens. PURE.
//
// THE CHARACTER IS FILES, NOT CODE. Every moment is two pictures in public/guide: `<moment>.webp`, which
// stands still, and `<moment>-moving.webp`, the same picture moving. Another character is the same names
// with other pictures in them: nothing here says which animal it is, and nothing here may.

/** Whether the guide is shown at all: the tour, the character on the screens, the no-connection card and the
 *  card for an approved event. UNSET IS OFF, and then every screen is as it was before the guide.
 *  NEXT_PUBLIC_*: read at build time, so a change needs a new deployment. */
export const guideOpen = (): boolean => process.env.NEXT_PUBLIC_GUIDE_OPEN?.trim() === "1";

/** What the character is doing. Named for the act, never for the clothes or the animal. */
export type GuideMoment =
  | "wave" // welcome
  | "plan" // showing a hall's plan
  | "paint" // designing
  | "flowers" // bringing flowers
  | "show" // a hand towards the room
  | "list" // going over a list: money and clients
  | "call" // calling the crew
  | "cheer" // done
  | "approved" // a client said yes
  | "walk" // a long wait
  | "think" // something broke
  | "idea" // this way out
  | "sleep"; // no connection

/** Every picture is this tall against its width; the walk has room to walk in. */
const WIDE = 644 / 380;
const PLAIN = 398 / 380;
export const guideRatio = (m: GuideMoment): number => (m === "walk" ? WIDE : PLAIN);

/** Where the feet stand in a picture, as a part of its height counted from the bottom. What the character
 *  stands on (the tour's card) overlaps it by this much. */
export const GUIDE_FEET = 0.09;

export const guideStill = (m: GuideMoment): string => `/guide/${m}.webp`;
export const guideMoving = (m: GuideMoment): string => `/guide/${m}-moving.webp`;

/** A wait shorter than this never shows the character: it would flash and vanish. */
export const GUIDE_WAIT_MS = 900;

/** What a client sees has no guide on it: the client's own area, the meeting, a presentation, a shared 3D
 *  link. A dead link of theirs lands on the app's one 404, so that page asks too. */
const CLIENT_PATHS = ["/client", "/present", "/meeting", "/v"];
export const guideAllowed = (pathname: string): boolean => !CLIENT_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
