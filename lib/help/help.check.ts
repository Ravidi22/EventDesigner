// npm run check:help — help says what the app says (EVE-38). Every label an article quotes **like this** is
// looked up in the app's own source, every shortcut row is held to the line that handles it, every link
// leads to a page, and the contact card never offers what is not set up.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ARTICLES, FLOWER_AREAS, labelled } from "./articles";
import { SHORTCUTS, SHORTCUTS_FOR } from "./shortcuts";
import { cleanMessage, MESSAGE_MAX, reachable, supportFrom } from "./support";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
};

// ── the labels ──
const source: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (path !== join("lib", "help") && path !== join("components", "help")) walk(path);
    } else if (/\.tsx?$/.test(name) && !/\.check\.tsx?$/.test(name)) {
      // A comment naming an old button is not the button.
      source.push(readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""));
    }
  }
};
["app", "components", "lib"].forEach(walk);
const app = source.join("\n");
let labels = 0;
const settingsNav = readFileSync(join("app", "(app)", "settings", "settings-pending.tsx"), "utf8");
// The flower areas' article is held to the screens before it is shown, too.
const shown = { ...ARTICLES, studio: [...ARTICLES.studio.filter((a) => a !== FLOWER_AREAS), FLOWER_AREAS] };
for (const [kind, articles] of Object.entries(shown)) {
  assert(new Set(articles.map((a) => a.id)).size === articles.length, `${kind}: every article once`);
  for (const a of articles) {
    const lines = [...(a.steps ?? []), ...(a.body ?? [])];
    assert(lines.length > 0, `${kind}/${a.id} says something`);
    for (const line of lines) {
      assert((line.match(/\*\*/g)?.length ?? 0) % 2 === 0, `${kind}/${a.id}: every ** is closed`);
      for (const part of labelled(line)) {
        if (!part.label) continue;
        labels++;
        assert(app.includes(part.text), `${kind}/${a.id} quotes "${part.text}", which no screen shows`);
      }
    }
    if (a.link) {
      const [path, section] = a.link.href.split("#");
      const at = path.replace(/^\//, "");
      // A route group, (list) or (ledger), is a folder the address does not name.
      const dirs = [join("app", "(app)", at), join("app", at)].filter((dir) => existsSync(dir));
      const pages = dirs.flatMap((dir) => [dir, ...readdirSync(dir).filter((d) => d.startsWith("(")).map((d) => join(dir, d))]);
      assert(pages.some((dir) => existsSync(join(dir, "page.tsx"))), `${kind}/${a.id} links to a page (${a.link.href})`);
      // The settings open on their first section when the one in the address is not theirs, without a word.
      if (section) assert(at === "settings" && settingsNav.includes(`{ id: "${section}",`), `${kind}/${a.id} links to a settings section (${a.link.href})`);
    }
  }
}

// ── the keys: each row, and the code that answers it ──
const STUDIO = "app/(app)/studio/studio-screen.tsx";
const HALLS = "app/(app)/halls/halls-screen.tsx";
const HISTORY = "lib/studio/use-history.ts";
const CANVAS = "components/plan-canvas.tsx";
const PRESENT = "app/present/present-screen.tsx";
const HANDLED_BY: Record<string, [string, string | RegExp]> = {
  "plan.pan": [CANVAS, /(code|key) === "(Space| )"/],
  "plan.zoom": [CANVAS, /key === "\+"/],
  "plan.tape": [CANVAS, 'e.key === "m" || e.key === "M"'],
  "plan.escape": [STUDIO, 'e.key === "Escape"'],
  "plan.undo": [HISTORY, 'isShortcut(e, "z") && !e.shiftKey'],
  "plan.redo": [HISTORY, 'isShortcut(e, "y") || (isShortcut(e, "z") && e.shiftKey)'],
  "studio.copy": [STUDIO, 'isShortcut(e, "c") || isShortcut(e, "x")'],
  "studio.duplicate": [STUDIO, 'isShortcut(e, "d")'],
  "studio.all": [STUDIO, 'mod && !typing && isShortcut(e, "a")'],
  "studio.group": [STUDIO, 'mod && !typing && isShortcut(e, "g")'],
  "studio.ungroup": [STUDIO, 'mod && !typing && isShortcut(e, "g")'],
  "studio.lock": [STUDIO, 'e.shiftKey && !typing && e.code === "KeyL"'],
  "studio.order": [STUDIO, 'e.code === "BracketRight" ? "front" : "back"'],
  "studio.nudge": [STUDIO, 'e.key === "ArrowLeft"'],
  "studio.delete": [STUDIO, 'e.key === "Delete"'],
  "halls.walls": [HALLS, 'isShortcut(e, "w")'],
  "halls.hand": [HALLS, 'e.code === "KeyH"'],
  "halls.finish": [HALLS, 'e.key === "Enter" && mode === "walls"'],
  "halls.length": [CANVAS, "parseFloat(entry.length)"],
  "halls.nudge": [HALLS, 'e.key === "ArrowRight" ? step'],
  "halls.order": [HALLS, 'const up = e.code === "BracketRight"'],
  "scene.walk": ["components/scene", /KeyW/],
  "scene.height": ["components/scene", /KeyE/],
  "present.turn": [PRESENT, 'e.key === "ArrowLeft") go(1)'],
  "present.like": [PRESENT, 'e.key === "l"'],
  "present.close": [PRESENT, 'e.key === "Escape") close()'],
};
const read = (path: string) => (path.endsWith(".tsx") || path.endsWith(".ts") ? readFileSync(path, "utf8") : readdirSync(path).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(join(path, f), "utf8")).join("\n"));
const rows = SHORTCUTS.flatMap((g) => g.rows.map((r) => `${g.id}.${r.id}`));
for (const row of rows) {
  const handled = HANDLED_BY[row];
  assert(!!handled, `the shortcut ${row} names the code that answers it`);
  const [path, line] = handled;
  const text = read(path);
  assert(typeof line === "string" ? text.includes(line) : line.test(text), `${row} is still answered in ${path}`);
}
assert(Object.keys(HANDLED_BY).length === rows.length, "no handler is listed for a row that is gone");
for (const shown of Object.values(SHORTCUTS_FOR)) assert(shown.every((id) => SHORTCUTS.some((g) => g.id === id)), "every group shown exists");

// ── the way to reach us ──
const none = supportFrom({});
assert(!reachable(none) && !none.email && !none.form, "nothing set up, nothing offered");
const all = supportFrom({ SUPPORT_EMAIL: " help@example.test ", OPERATOR_EMAILS: "ops@example.test" });
assert(all.email === "help@example.test" && all.form, "each set variable is offered");
assert(!supportFrom({ SUPPORT_EMAIL: "not an address" }).email && !supportFrom({ SUPPORT_EMAIL: 'x"@y' }).email, "a value that is no address is not offered");
assert(cleanMessage("   ") === null && cleanMessage(7) === null && cleanMessage(null) === null, "an empty message is not sent");
assert(cleanMessage(" שורה\r\nשנייה\u0000 ") === "שורה\nשנייה", "line breaks stay, control characters go");
assert(cleanMessage("א".repeat(9000))!.length === MESSAGE_MAX, "a message is cut to size");

console.log(`check:help ok — ${labels} labels, ${rows.length} shortcuts`);
