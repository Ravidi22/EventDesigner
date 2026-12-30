// npm run check:scene-contact — the contact shadows (./contact.ts) over the fixture (./fixture.ts):
// every standing thing gets exactly one, at the height of what it stands on, and nothing that hangs,
// lies flat or is laid out at a seat gets one. (A *.check.ts — never in the browser bundle, EVE-54.)
import { buildScene } from "./build";
import { FIXTURE_PRODUCTS, fixtureInput } from "./fixture";
import { primeCatalog } from "@/lib/catalog/storage";
import { CONTACT_LIFT_MM, CONTACT_STEP_MM, casts, contactRequest, contactSize, footprintBox } from "./contact";
import { SceneCollector } from "./collect";
import { transform, vec3, type BodyNode, type Transform } from "./types";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1) => Math.abs(a - b) < eps;
const sameSpot = (a: Transform, b: Transform, eps = 1) => near(a.at.x, b.at.x, eps) && near(a.at.y, b.at.y, eps) && near(a.at.z, b.at.z, eps);

// ── the pieces ────────────────────────────────────────────────────────────────────────────────────
{
  const s = contactSize(450, 500);
  assert(s.w > 450 && s.d > 500 && s.w % CONTACT_STEP_MM === 0 && s.d % CONTACT_STEP_MM === 0, `a contact reaches past its footprint, in whole steps (${s.w}×${s.d})`);
  assert(contactSize(452, 498).w === contactSize(449, 502).w, "…so things of nearly one size share a body");
  assert(contactRequest(0, 500) === null && contactRequest(500, Number.NaN) === null, "no footprint, no contact");
  assert(contactRequest(70, 70) === null && contactRequest(120, 140) === null, "a stem or a bud vase casts none (a dark patch under it read as a stain)");
  assert(contactRequest(160, 160) !== null && contactRequest(100, 900) !== null, "…a candlestick's foot, or anything long, does");
  const small = contactSize(200, 200);
  assert(small.w <= 400, `a small piece's contact stays about twice its size (${small.w} under a 200)`);
  assert(contactSize(1800, 800).w === 1800 + 2 * 50 * Math.ceil((80 + 0.15 * 800) / 50), "a table's keeps the full hand");
  const r = contactRequest(1800, 1800)!;
  assert(r.parts.length === 1 && r.parts[0].shape === "plane" && r.parts[0].at.z === CONTACT_LIFT_MM, "one plane, a hair over the floor it stands on");
  assert(r.material.kind === "contact" && r.castShadow === false && r.tag.type === "contact", "…in the contact material, casting nothing");
  const b = footprintBox({ kind: "custom", outline: [{ x: 100, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 200 }, { x: 100, y: 200 }] });
  assert(near(b.centre.x, 200) && near(b.centre.y, 100) && near(b.w, 200), "a drawn outline's contact sits under its box's middle");
  assert(footprintBox({ kind: "circle", diameterMm: 1000 }, 0.6).w === 600, "…and a share shrinks it");
  assert(!casts("chandelier") && !casts("chuppah") && !casts("pergola") && !casts("runner") && !casts("dance-floor"), "nothing hung, overhead, walked through or laid flat casts one");
  assert(casts("bar") && casts("sofa") && casts("candlestick") && casts(null), "a mass on the floor does — a box with no picture too");
  // Two chairs of one size are one body; their contact follows each one's turn.
  const out = new SceneCollector();
  out.contact(450, 500, transform(vec3(1000, 0, 300), 30));
  out.contact(450, 500, transform(vec3(2000, 0, 600), 90));
  const bodies = out.nodes().filter((n): n is BodyNode => n.kind === "body");
  assert(bodies.length === 1 && bodies[0].instances.length === 2 && bodies[0].instances[1].rotationDeg === 90 && bodies[0].instances[1].at.z === 600, "contacts of one size merge into one instanced body, each at its own turn and floor");
  const mixed = new SceneCollector();
  mixed.contact(450, 500, transform(vec3(0, 0, 0)));
  mixed.contact(450, 500, transform(vec3(0, 0, 600)));
  const refs = mixed.nodes().filter((n): n is BodyNode => n.kind === "body").map((n) => n.material);
  assert(refs.length === 2 && refs.filter((m) => m.floor).length === 1, "…but on the room's floor it is a body of its own, drawn before what stands there");
}

// ── the fixture ───────────────────────────────────────────────────────────────────────────────────
const scene = buildScene(fixtureInput(true));
const bodies = scene.nodes.filter((n): n is BodyNode => n.kind === "body");
const contactBodies = bodies.filter((b) => b.tag.type === "contact");
const contacts = contactBodies.flatMap((b) => b.instances);
const others = bodies.filter((b) => b.tag.type !== "contact");
const ofId = (id: string) => others.filter((b) => b.id === id || b.tag.id === id);
const contactsAt = (t: Transform) => contacts.filter((c) => sameSpot(c, t));

assert(contactBodies.length > 0, "the room has contact shadows");
assert(contactBodies.every((b) => b.id.startsWith("i:contact:") && b.material.kind === "contact" && b.castShadow === false), "every one is an instanced contact body that casts nothing");

// Every chair — round the tables, in the ceremony rows, behind the banquette on the deck, the venue's own rows.
const chairs = others.filter((b) => b.tag.type === "chair").flatMap((b) => b.instances);
assert(chairs.length > 0 && chairs.every((t) => contactsAt(t).length === 1), `every chair stands on exactly one contact (${chairs.filter((t) => contactsAt(t).length !== 1).length} of ${chairs.length} do not)`);
assert(chairs.some((t) => near(t.at.z, 600)) && chairs.filter((t) => near(t.at.z, 600)).every((t) => contactsAt(t).length === 1), "…the banquette's chairs on the 600 deck too");

// Every table.
const tables = others.filter((b) => b.tag.type === "table").flatMap((b) => b.instances);
assert(tables.length === 3 && tables.every((t) => contactsAt(t).length === 1), "every table stands on one contact");

// What is set out on a table: on its top, at 750.
for (const id of ["p-ring", "p-cluster", "p-lamp"]) {
  const b = ofId(id).find((x) => x.instances.length === 1)!;
  assert(!!b && contactsAt(b.instances[0]).length === 1 && near(b.instances[0].at.z, 750), `${id} has its contact on the table top`);
}
// What stands on the floor, a deck or a banquette.
for (const id of ["p-bar", "p-sofa", "p-screen"]) {
  const b = ofId(id).find((x) => x.instances.length === 1)!;
  assert(!!b && contactsAt(b.instances[0]).length === 1, `${id} stands on exactly one contact`);
}
// Light passes a clear glass vase: the patch would show through its own bottom. One of ceramic has it, on the
// banquette's top, as wide as its foot.
const perchedAt = ofId("p-perched-vase").find((x) => x.instances.length === 1)!.instances[0];
assert(contactsAt(perchedAt).length === 0, "a clear glass vase has no contact");
{
  const input = fixtureInput(true);
  primeCatalog(FIXTURE_PRODUCTS.map((p) => (p.id === "vase" ? { ...p, appearance: { shape: "circle" as const, content: "none" as const, material: "ceramic" as const } } : p)));
  const under = buildScene(input).nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "contact").filter((n) => n.instances.some((c) => sameSpot(c, perchedAt)));
  primeCatalog(FIXTURE_PRODUCTS);
  const part = under[0]?.parts[0];
  assert(under.length === 1 && perchedAt.at.z === 600 + 750 && part?.shape === "plane" && Math.max(...part.outline.outline!.map((q) => q.x)) <= 75, "…a ceramic one has, under its foot on the banquette's top");
}

// Nothing that hangs, lies flat, is walked under or through.
// (The chandelier hangs over table 1, whose own contact is under it on the floor: a hung thing is
// judged at its own height.)
for (const id of ["p-chandelier", "p-hung"]) {
  const b = ofId(id).find((x) => x.instances.length === 1);
  assert(!!b && contactsAt(b.instances[0]).length === 0, `${id} hangs with no contact`);
}
for (const id of ["p-chuppah", "p-pergola", "p-rug", "p-dance", "p-stage-rug"]) {
  const b = ofId(id).find((x) => x.instances.length === 1);
  assert(!!b && contacts.every((c) => !(near(c.at.x, b.instances[0].at.x, 5) && near(c.at.y, b.instances[0].at.y, 5))), `${id} has no contact`);
}
// No contact in the air: the highest thing anything stands on is the banquette's top on the deck.
assert(contacts.every((c) => c.at.z <= 600 + 750 + 1), `no contact over a stand-on height (max ${Math.max(...contacts.map((c) => c.at.z))})`);
// No place setting gets one (an illustration laid at a seat, not a mass).
const settings = others.filter((b) => b.tag.type === "tableware").flatMap((b) => b.instances);
assert(settings.length > 0 && settings.every((s) => contactsAt(s).length === 0), "no place setting has a contact");
// None on walls or ceilings: every contact stands under a thing that is no wall, ceiling or floor.
const room = new Set(["wall", "ceiling", "floor", "ground", "door", "window"]);
// (A table item's contact is at the top while the item itself may stand raised in its vase: any
// thing at the same spot at or above it.)
const stray = contacts.filter((c) => !others.some((b) => !room.has(b.tag.type) && b.instances.some((t) => near(t.at.x, c.at.x, 2) && near(t.at.y, c.at.y, 2) && t.at.z >= c.at.z - 1)));
assert(stray.length === 0, `every contact lies under a standing thing of its own (${stray.length} stray, e.g. ${JSON.stringify(stray[0]?.at)})`);

console.log(`check:scene-contact ok — ${contacts.length} contacts in ${contactBodies.length} bodies (${chairs.length} chairs, ${tables.length} tables)`);
