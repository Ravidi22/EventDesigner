// A value as the host's settings page stored it, without what a paste left round it.
//
// 2026-12-04, the first day on evestudio.co.il: GOOGLE_REDIRECT_URI was pasted into Vercel with a
// character after its last letter. `new URL()` forgives that, so our own check passed; the value
// went to Google verbatim and Google answered every sign-in with "400 invalid_request … doesn't
// comply with Google's OAuth 2.0 policy" — the same page for a space, a line break, or one of the
// invisible direction marks a copy out of a right-to-left page carries. Nothing on that page says
// which. So a value that goes to another service word for word is read through here, and
// `npm run env:check` names every variable that has such an edge (lib/env/groups.ts).
//
// Pure, no imports: the browser bundle, the server and the check scripts may all read it.

// Whitespace (JS's \s, which includes U+00A0 and U+FEFF) and the zero-width and direction marks.
const EDGE = /^[\s​-‏‪-‮⁠⁦-⁩]+|[\s​-‏‪-‮⁠⁦-⁩]+$/g;

/** The value without spaces, line breaks or invisible marks at either end; undefined when nothing is left. */
export function cleanEnv(value: string | undefined): string | undefined {
  return value?.replace(EDGE, "") || undefined;
}

/** Does the stored value carry something at an end that `cleanEnv` would take off? */
export function hasStrayEdge(value: string | undefined): boolean {
  return !!value && value.replace(EDGE, "") !== value;
}
