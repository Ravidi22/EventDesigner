// npm run check:day-part: the self-check of ./day-part.ts.
import { byDayOrder, dayPartOf, zoneClashes, slotPart, type DayPart } from "./day-part";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

assert(dayPartOf("10:00") === "morning", "ten is morning");
assert(dayPartOf("16:59") === "morning", "a minute before five is morning");
assert(dayPartOf("17:00") === "evening", "five is evening");
assert(dayPartOf("19:30:00") === "evening", "a database time reads the same");
assert(dayPartOf(undefined) === "evening" && dayPartOf("") === "evening" && dayPartOf("soon") === "evening", "no hour is evening");
assert(dayPartOf("15:30", "15:00") === "evening", "the studio moves the line");
assert(dayPartOf("15:30", "nope") === "morning", "a broken line is the default");
assert(slotPart("noon") === "morning" && slotPart("evening") === "evening", "a booking's slot");

const ev = (id: string, time: string, zoneIds: string[], over: object = {}) => ({ id, date: "2030-02-12", time, zoneIds, archived: false, ...over });
const part = (e: { time?: string }): DayPart => dayPartOf(e.time);
const HALLS = new Set(["garden", "crystal"]);
const clash = (...events: ReturnType<typeof ev>[]) => zoneClashes(events, part, HALLS);

assert(clash(ev("a", "10:00", ["garden"]), ev("b", "19:30", ["garden"])).ids.size === 0, "a morning and an evening share a hall");
assert(clash(ev("a", "19:00", ["crystal"]), ev("b", "19:30", ["garden"])).ids.size === 0, "two halls, one evening");
const two = clash(ev("a", "19:00", ["garden", "crystal"]), ev("b", "", ["garden"]), ev("c", "10:00", ["garden"]));
assert([...two.ids].sort().join() === "a,b", "the two of that evening, not the morning's");
assert(two.byDate.get("2030-02-12")?.count === 2 && two.byDate.get("2030-02-12")?.part === "evening", "the day says how many and when");
assert(clash(ev("a", "19:00", ["garden"]), ev("b", "19:00", ["garden"], { lostAt: 1 })).ids.size === 0, "a lost event holds nothing");
assert(clash(ev("a", "19:00", ["garden"]), ev("b", "19:00", ["garden"], { date: "2030-02-13" })).ids.size === 0, "another day");
assert(clash(ev("a", "19:00", ["kitchen"]), ev("b", "19:00", ["kitchen"])).ids.size === 0, "a service area is nobody's hall");
assert(clash(ev("a", "19:00", ["garden", "garden"])).ids.size === 0, "an event never clashes with itself");
assert(zoneClashes([ev("a", "19:00", ["garden"]), ev("b", "19:00", ["garden"])], part, HALLS, (e) => e.id !== "b").ids.size === 0, "a lapsed option holds nothing");

const order = [ev("late", "20:00", []), ev("none", "", []), ev("early", "09:30", [])].sort(byDayOrder(part)).map((e) => e.id);
assert(order.join() === "early,late,none", `by hour, none last: ${order}`);
console.log("day-part self-check passed");
