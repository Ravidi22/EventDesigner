// npm run check:back-entry: the self-check of ./back-entry.ts, over a small stand-in for the browser's history.
import { backEntry } from "./back-entry";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

/** A phone on /studio, reached from /events. A step of ours lands only at `land()`, late, as a real one does. */
function phone() {
  const entries = [{ path: "/events", mark: false }, { path: "/studio", mark: false }];
  let at = 1;
  let inFlight = 0;
  let steps = 0;
  const sheets: string[] = [];
  const entry = backEntry({
    marked: () => entries[at].mark,
    path: () => entries[at].path,
    push: () => {
      entries.splice(at + 1);
      entries.push({ path: entries[at].path, mark: true });
      at++;
    },
    back: () => {
      inFlight++;
      steps++;
    },
    up: () => sheets.length > 0,
    closeTop: () => void sheets.pop(),
  });
  const move = (by: number) => {
    at = Math.max(0, at + by);
    entry.popped();
    entry.settle();
  };
  const land = () => {
    while (inFlight > 0) {
      inFlight--;
      move(-1);
    }
  };
  const then = (change: () => void) => () => {
    change();
    entry.settle();
    land();
  };
  return {
    entry,
    land,
    open: (name: string) => {
      sheets.push(name);
      entry.settle();
    },
    shut: () => void sheets.pop(),
    /** Closed by its own button. */
    close: then(() => sheets.pop()),
    /** One screen swapped for another in a commit: the sheet goes and another comes before the tick. */
    swap: then(() => sheets.splice(-1, 1, "other")),
    userBack: () => {
      move(-1);
      land();
    },
    userForward: () => {
      move(1);
      land();
    },
    /** Next rewrites the state of the current entry after a server action that revalidates. */
    refresh: () => void (entries[at].mark = false),
    /** A link: another page, and the screen gone with its sheets. */
    link: (path: string) =>
      then(() => {
        entries.splice(at + 1);
        entries.push({ path, mark: false });
        at++;
        sheets.length = 0;
      })(),
    is: (path: string, depth: number, up: number, steppedBack: number, m: string) =>
      assert(
        entries[at].path === path && at === depth && sheets.length === up && steps === steppedBack,
        `${m}: at ${entries[at].path} #${at}, ${sheets.length} up, ${steps} steps of ours`,
      ),
  };
}

// Opened and closed by its button, then Back: the page before.
let p = phone();
p.open("rail");
p.is("/studio", 2, 1, 0, "a sheet has an entry of its own");
p.close();
p.is("/studio", 1, 0, 1, "closed, the entry is gone");
p.userBack();
p.is("/events", 0, 0, 1, "one Back leaves the page");

p = phone();
p.open("rail");
p.userBack();
p.is("/studio", 1, 0, 0, "Back closes the sheet, and no step of ours follows");

// A product saved from the catalog sheet: Next takes the mark off (PR #221 review, N1).
p = phone();
p.open("rail");
p.refresh();
p.close();
p.is("/studio", 1, 0, 1, "the mark is gone, the entry is still taken off by one step");
p.userBack();
p.is("/events", 0, 0, 1, "and the next Back is not dead");

p = phone();
p.open("rail");
p.refresh();
p.userBack();
p.is("/studio", 1, 0, 0, "the mark is gone, Back still closes the sheet with no second step");

p = phone();
p.open("rail");
p.refresh();
p.open("more");
p.is("/studio", 2, 2, 0, "no second entry for a second sheet");
p.userBack();
p.is("/studio", 2, 1, 0, "Back closes the top one, and the other has an entry again");
p.userBack();
p.is("/studio", 1, 0, 0, "Back closes the other");

// A refresh once the sheet has gone.
p = phone();
p.open("rail");
p.close();
p.refresh();
p.entry.settle();
p.is("/studio", 1, 0, 1, "a refresh after the sheet has gone takes no second step");

// Asked again and again while our own step is in the air.
p = phone();
p.open("rail");
p.shut();
p.entry.settle();
p.entry.settle();
p.entry.settle();
p.land();
p.is("/studio", 1, 0, 1, "one step however often it is asked");

p = phone();
p.open("rail");
p.shut();
p.entry.settle();
p.open("panel");
p.land();
p.is("/studio", 2, 1, 1, "opened while the step is in the air: up, with an entry");

p = phone();
p.open("quote");
p.swap();
p.is("/studio", 2, 1, 0, "one screen swapped for another keeps the entry");

// Left by a link with the sheet up, with the mark and without it.
p = phone();
p.open("more");
p.link("/settings");
p.is("/settings", 3, 0, 0, "a link with a sheet up stays on the page it led to");
p.userBack();
p.is("/studio", 1, 0, 1, "Back from it steps over the entry left behind");
p = phone();
p.open("more");
p.refresh();
p.link("/settings");
p.is("/settings", 3, 0, 0, "the flag does not follow to another page");

p = phone();
p.open("rail");
p.userBack();
p.userForward();
p.is("/studio", 1, 0, 1, "Forward onto a spent entry steps off it");

// A popstate that never comes.
p = phone();
p.open("rail");
p.refresh();
p.shut();
assert(p.entry.settle(), "the step is taken");
p.entry.giveUp();
assert(!p.entry.settle(), "given up, the flag does not ask for it again");

console.log("back-entry: ok");
