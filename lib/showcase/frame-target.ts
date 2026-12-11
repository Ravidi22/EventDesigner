// Where a rendered frame of the landing film may be written. The dev-only frame sink
// (app/api/dev/dive-frame) takes a folder and a name from the query string, so BOTH are checked against a
// closed list / a strict pattern here — a name can never carry a separator or a dot-dot.
import path from "node:path";

export const FRAME_FOLDERS = ["wide", "tall", "welcome", "docs", "plan"] as const;
const NAME = /^[a-z0-9-]{1,40}\.(png|svg)$/;

/** The path under `.dive-out/` for an allowed folder and a plain file name; null for anything else. */
export function frameTarget(folder: string, name: string): string | null {
  if (!(FRAME_FOLDERS as readonly string[]).includes(folder)) return null;
  if (!NAME.test(name)) return null;
  return path.posix.join(process.cwd().replace(/\\/g, "/"), ".dive-out", folder, name);
}
