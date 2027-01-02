"use client";
// The client's sketch: look at it, and — for an `editor` — propose changes to its tables.
//
// THE CANVAS IS THE STUDIO'S (CanvasStage over PlanCanvas, .claude/rules/plan-canvas.md),
// hosted here by a host a fraction of the studio's size: no rail, no inspector, no stage tools. The
// tables are always the client's to work with, and so is each item the studio OPENED to them (EVE-212,
// `sketch.open`); with none open the tables plane is the one worked in (`activeLayer = "tables"`), and
// with some the canvas is told what the pointer may take (`reach`). Anything else cannot even be picked
// up — the server's filter (lib/client-portal/filter.ts) would throw such a change away anyway, but a
// control that does nothing is a lie on screen.
//
// THE DRAWING IS A PROPOSAL (sketch_proposals). Three states, one screen:
//   view — no draft: the designer's sketch, and "הצעת שינויים" to start one;
//   edit — a draft: the client's copy, autosaved (one write in the air, the newest queued — the
//          studio's flush(), smaller), with the delta drawn over it and the list of changes;
//   sent — waiting for the designer: the client's copy, read-only, and "משיכת ההצעה".
import { keepOutBreaches, keepOutWords, meantAreas } from "@/lib/studio/keep-out";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Armchair, Eye, EyeOff, Loader2, Plus, Redo2, RotateCcw, Send, Shapes, Table2, Trash2, Undo2 } from "lucide-react";
import { CanvasStage, type SelectionRef } from "@/app/(app)/studio/canvas-stage";
import { initHistory, type Action, type History } from "@/lib/design-document/actions";
import { noTidy, sketchEdits } from "@/lib/studio/sketch-history";
import { changeRows, diffDocuments, mergeChanges, type DocChange } from "@/lib/design-document/delta";
import { expandToGroups, isUnnumbered, nextTableNumber, reserveLabels, tableLabel, tableNumber, duplicateNumbers } from "@/lib/design-document/groups";
import type { DesignDocumentContent, DesignTable, Placement, Point } from "@/lib/design-document/types";
import { eventPlan } from "@/lib/events/plan";
import { formatPrice, formatUnitPrice } from "@/lib/catalog/format";
import { primeCatalog } from "@/lib/catalog/storage";
import type { Product } from "@/lib/catalog/types";
import { defaultVariantId, resolve, seatLookups } from "@/lib/studio/catalog-resolver";
import { reserveLine, seatCount } from "@/lib/design-document/seat-count";
import { copySelection, pasteInto } from "@/lib/studio/clipboard";
import { ALL_PLANES_VISIBLE } from "@/lib/studio/planes";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { blockOf, clothOf, isTheirs, layCloth, likeOnEvery, placeItem, swapItem, tableFields, tablesLike } from "@/lib/client-portal/item-edits";
import { arrangedStructure } from "@/lib/design-document/features";
import { hangPointOf, hangTargetsOf, positionHungAt, tableUnderHang } from "@/app/(app)/studio/hang-targets";
import { tableBox, tableUnder } from "@/components/footprint-shape";
import { isShortcut, isTypingTarget } from "@/lib/keyboard";
import { describeRow } from "@/lib/proposals/describe";
import { deltaMarks } from "@/lib/proposals/marks";
import { SketchDelta } from "@/components/sketch-delta";
import { Bar, BarButton, PanelRow, Rotation, ltr } from "@/components/inspector-bar";
import { Popover } from "@/components/popover";
import { Tablecloth } from "@/components/tablecloth-icon";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useSeated } from "@/components/seating/use-seated";
import { useComments } from "@/components/comments/use-comments";
import { CommentPins, CommentsButton } from "@/components/comments/comment-pins";
import { CommentsCard } from "@/components/comments/comments-card";
import type { CanvasLayerContext } from "@/components/plan-canvas";
import { discardProposal, saveProposal, startProposal, submitProposal, withdrawProposal } from "@/lib/client-portal/actions";
import type { ClientSketch, ProposalView } from "@/lib/client-portal/types";
import { emptyHall, startLayouts, withStartLayout } from "@/lib/client-portal/layouts";
import { StartChoice, type StartPick } from "./start-choice";
import { ItemBar, OpenRows, type Pick, PickPopover } from "./open-items";

const NOOP = () => {};
const NO_CLEARANCE = { subjects: [], issues: [] };
const SAVE_DEBOUNCE_MS = 700;

const uid = () => crypto.randomUUID();
const rowOf = (variantId: string) => resolve(variantId)?.product;
const labelOf = (variantId: string) => resolve(variantId)?.label;

/** `trimmed`: the server took something out of the draft when it was sent, and it was not sent. */
type SaveState = "saved" | "saving" | "error" | "stale" | "trimmed";

/** No draft, a draft in hand, or one that waits for the designer. */
export type SketchMode = "view" | "edit" | "sent";

/** `active`: this is the screen they are on. Off it, the sketch hears no keys. */
export function ClientSketchView({ sketch, active = true, onMode }: { sketch: ClientSketch; active?: boolean; onMode?: (mode: SketchMode) => void }) {
  const eventId = sketch.event.id;
  const canEdit = sketch.event.role === "editor";
  // The rows the canvas resolves every placement against WHILE RENDERING (lib/catalog/storage.ts):
  // primed before the first child draws, in the initialiser, for the reason useCatalog gives.
  const [products] = useState(() => {
    primeCatalog(sketch.products);
    return sketch.products;
  });
  const tableTypes = useMemo(() => products.filter((p) => p.category === "tables" && !p.archived), [products]);
  // What the studio opened to them besides the tables.
  const open = useMemo(() => new Set(sketch.open), [sketch.open]);
  const openRows = useMemo(() => products.filter((p) => open.has(p.id)), [products, open]);
  /** …to place one at a time. A chair is chosen round a table, never set down by itself. */
  const placeable = useMemo(() => openRows.filter((p) => p.category !== "chairs"), [openRows]);
  /** …by category, for the words that say what they may change. */
  const openNames = useMemo(() => [...new Set(openRows.map((p) => CATEGORY_BY_ID[p.category]?.label).filter(Boolean))].join(", "), [openRows]);
  const plan = useMemo(() => eventPlan({ venueId: sketch.venueId ?? undefined, zoneIds: sketch.zoneIds }, sketch.geometry), [sketch]);

  const [proposal, setProposal] = useState<ProposalView | null>(sketch.proposal);
  const mode: SketchMode = !proposal ? "view" : proposal.status === "submitted" ? "sent" : "edit";
  useEffect(() => onMode?.(mode), [mode, onMode]);
  const [history, setHistory] = useState<History>(() => initHistory(sketch.proposal?.content ?? sketch.designer.content));
  const doc = history.present;
  const base = proposal?.base ?? sketch.designer.content;

  const [selected, setSelected] = useState<SelectionRef[]>([]);
  const [armed, setArmed] = useState<Product | null>(null);
  /** The shade of what is armed: an item's, picked with it. */
  const [armedShade, setArmedShade] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [showDelta, setShowDelta] = useState(true);
  const [panel, setPanel] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  /** The server was asked for a draft to edit and has not answered: the plan is covered and says so (EVE-223). */
  const [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  /** "מאיפה להתחיל?" is open. */
  const [choosing, setChoosing] = useState(false);

  // ── history ─────────────────────────────────────────────────────────────────────────────────
  // The studio's own writers (lib/studio/sketch-history.ts, EVE-194) over this history and its ONE
  // gesture flag. Ctrl+Z and its button used to be `setHistory(undo)` with the flag left open, so a
  // drag going on after it amended the step UNDER the one taken back; and a batch dispatched its first
  // action and amended the rest, so a first action that changed nothing folded the batch into the
  // edit before it. Every write goes through `edits` (check:studio-colour-writes).
  // A box held for the screen's life, not a `useRef`: `sketchEdits` is built during render and keeps
  // it, and a ref handed to a call during render is a `react-hooks/refs` lint error ("Passing a ref
  // to a function may read its value during render").
  const [gestureOpen] = useState(() => ({ current: false }));
  const edits = useMemo(() => sketchEdits({ update: setHistory, gesture: gestureOpen, tidy: noTidy }), [gestureOpen]);
  const { act, drag, batch, endDrag } = edits;
  /** Start over from a document — a new draft, a withdrawn one, the designer's sketch again. */
  const reset = useCallback(
    (content: DesignDocumentContent) => {
      edits.reset(initHistory(content));
      setSelected([]);
      setArmed(null);
    },
    [edits],
  );

  // ── autosave (edit only) ────────────────────────────────────────────────────────────────────
  const [save, setSave] = useState<SaveState>("saved");
  // What it would change at list price, as the server last worked it out. Null: the studio shows none.
  const [estimate, setEstimate] = useState(sketch.estimate);
  const persisted = useRef<DesignDocumentContent>(doc);
  const pending = useRef<DesignDocumentContent | null>(null);
  const inFlight = useRef(false);
  const revision = useRef(proposal?.revision ?? 0);
  /** The row moved on under this device (another phone saved, or the draft was sent): stop writing. */
  const stale = useRef(false);
  // One write in the air; whatever arrived meanwhile is sent when it lands — a loop rather than the
  // studio's self-call, so the newest document always goes last and nothing is sent twice.
  const flush = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      while (pending.current) {
        const next = pending.current;
        setSave("saving");
        let result: Awaited<ReturnType<typeof saveProposal>>;
        try {
          result = await saveProposal(eventId, next, revision.current);
        } catch {
          result = { error: "השינויים לא נשמרו - בדקו את החיבור" };
        }
        if ("error" in result) {
          // A refused write is not retried on a timer: a stale one needs a reload, and a failed one
          // goes again with the next edit (pending keeps the document).
          if (result.stale) stale.current = true;
          setSave(result.stale ? "stale" : "error");
          setMessage(result.error);
          return;
        }
        revision.current = result.revision;
        persisted.current = next;
        setEstimate(result.estimate);
        if (pending.current === next) {
          pending.current = null;
          setSave("saved");
        }
      }
    } finally {
      inFlight.current = false;
    }
  }, [eventId]);

  useEffect(() => {
    if (mode !== "edit" || doc === persisted.current || stale.current) return;
    pending.current = doc;
    setSave("saving");
    const t = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [doc, mode, flush]);

  useEffect(() => {
    if (save === "saved" || save === "trimmed") return; // a trimmed draft is saved, as the server kept it
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  // ── what changed ────────────────────────────────────────────────────────────────────────────
  const changes: DocChange[] = useMemo(() => (proposal ? diffDocuments(proposal.base, doc, { items: true }) : []), [proposal, doc]);
  const rows = useMemo(() => changeRows(changes, proposal?.base ?? sketch.designer.content), [changes, proposal, sketch.designer.content]);
  const marks = useMemo(() => (showDelta && proposal ? deltaMarks(changes, doc, { focused }) : []), [showDelta, proposal, changes, doc, focused]);
  const extraOverlay = useCallback((ctx: { mm: (px: number) => number }) => (marks.length ? <SketchDelta marks={marks} mm={ctx.mm} /> : null), [marks]);

  // What was said about the sketch, pinned to it (EVE-212). A viewer writes here too.
  const comments = useComments(eventId);
  const pins = useCallback((ctx: CanvasLayerContext) => <CommentPins comments={comments} doc={doc} ctx={ctx} />, [comments, doc]);

  // Everyone who sits — at the tables, on the banquettes, on the sofas (lib/design-document/seat-count.ts).
  // A reserve table is not for a guest (EVE-175): it and its places are out of both counts, said on
  // their own.
  // …and with a guest list, how many of THEM sit at each table: read off it, on the plan and in the bar.
  const people = useSeated(eventId, doc, seatLookups.benchOf);
  const drawn = useMemo(() => (people ? people.drawn(doc) : doc), [people, doc]);
  const count = seatCount(doc, seatLookups);
  const seats = count.total;
  const reserve = reserveLine(count);
  const tables = doc.tables.length - reserveLabels(doc).size;
  const twice = useMemo(() => duplicateNumbers(doc), [doc]);
  /** The tables standing in floor meant to stay free, as the studio is told (lib/studio/keep-out.ts). */
  const keptFree = useMemo(() => keepOutBreaches(meantAreas(arrangedStructure(plan.structure, doc), doc), doc), [plan.structure, doc]);

  // ── selection ───────────────────────────────────────────────────────────────────────────────
  /** May they take hold of this one? */
  const reach = useCallback((id: string) => {
    const p = doc.placements.find((x) => x.id === id);
    return !!p && isTheirs(p, rowOf, open);
  }, [doc.placements, open]);
  /** What of a press is theirs: whole blocks of tables, and open items. A cloth is its table's surface,
   *  changed from the table's bar and never picked by itself. */
  const theirs = useCallback(
    (refs: SelectionRef[]): SelectionRef[] => [
      ...expandToGroups(doc, refs.filter((r) => r.kind === "table").map((r) => ({ kind: "table" as const, id: r.id })))
        .filter((r) => r.kind === "table")
        .map((r) => ({ kind: "table" as const, id: r.id })),
      ...(proposal?.status === "draft" ? refs.filter((r) => r.kind === "placement" && reach(r.id) && resolve(doc.placements.find((p) => p.id === r.id)?.variantId ?? "")?.anchor !== "table") : []),
    ],
    [doc, proposal, reach],
  );
  const pick = useCallback(
    (ref: SelectionRef | null, additive: boolean) => {
      if (!ref) return setSelected([]);
      const refs = theirs([ref]);
      if (refs.length === 0) return;
      setSelected((cur) => {
        if (!additive) return refs;
        const has = refs.every((r) => cur.some((c) => c.id === r.id));
        return has ? cur.filter((c) => !refs.some((r) => r.id === c.id)) : [...cur, ...refs.filter((r) => !cur.some((c) => c.id === r.id))];
      });
    },
    [theirs],
  );
  const pickMany = useCallback((refs: SelectionRef[], additive: boolean) => {
    const t = theirs(refs);
    setSelected((cur) => (additive ? [...cur, ...t.filter((r) => !cur.some((c) => c.id === r.id))] : t));
  }, [theirs]);
  const selectedTables = useMemo(() => selected.filter((r) => r.kind === "table").map((r) => doc.tables.find((t) => t.id === r.id)).filter((t): t is DesignTable => !!t), [selected, doc]);
  const sole: DesignTable | null = selected.length === 1 && selectedTables.length === 1 ? selectedTables[0] : null;
  const item: Placement | null = selected.length === 1 && selected[0].kind === "placement" ? (doc.placements.find((p) => p.id === selected[0].id) ?? null) : null;
  const block = selectedTables.length > 1 && selectedTables.length === selected.length && selectedTables.every((t) => t.groupId && t.groupId === selectedTables[0].groupId) ? selectedTables[0].groupId! : null;

  // ── edits (edit mode only — every handler checks, so a viewer's drag moves nothing) ─────────
  // Nor after a send was refused ("trimmed"): this device saves nothing more until it is reloaded, so an
  // edit made meanwhile would be lost.
  const editing = mode === "edit" && save !== "trimmed";
  /** The ceiling item in hand: over which table it hangs is read when it is let go. */
  const carriedCeiling = useRef<Set<string>>(new Set());
  const moveItem = useCallback(
    (id: string, position: Point) => {
      if (!editing || !reach(id)) return;
      if (doc.placements.find((p) => p.id === id)?.layer === "ceiling") carriedCeiling.current.add(id);
      drag({ type: "movePlacement", id, position });
    },
    [editing, reach, doc.placements, drag],
  );
  const dropped = useCallback(() => {
    if (carriedCeiling.current.size) {
      const targets = hangTargetsOf(doc, arrangedStructure(plan.structure, doc));
      for (const id of carriedCeiling.current) {
        const p = doc.placements.find((x) => x.id === id);
        if (p) drag({ type: "setPlacementOver", id, over: tableUnderHang(doc, targets, hangPointOf(p)) ?? null });
      }
      carriedCeiling.current.clear();
    }
    endDrag();
  }, [doc, plan.structure, drag, endDrag]);
  const moveTable = useCallback((id: string, position: Point) => editing && drag({ type: "moveTable", id, position }), [editing, drag]);
  const moveMany = useCallback(
    (moves: { kind: SelectionRef["kind"]; id: string; position: Point }[]) => {
      const t = moves.filter((m) => m.kind === "table" || (m.kind === "placement" && reach(m.id)));
      if (editing && t.length) drag({ type: "moveMany", moves: t });
    },
    [editing, drag, reach],
  );
  const rotateMany = useCallback(
    (turns: { kind: SelectionRef["kind"]; id: string; position: Point; rotation: number }[]) => {
      const t = turns.filter((m) => m.kind === "table" || (m.kind === "placement" && reach(m.id)));
      if (editing && t.length) drag({ type: "rotateMany", turns: t });
    },
    [editing, drag, reach],
  );
  const resizeTable = useCallback(
    (id: string, sizeMm: { widthMm: number; depthMm: number }, position: Point) => {
      if (!editing) return;
      drag({ type: "resizeTable", id, sizeMm });
      drag({ type: "moveTable", id, position });
    },
    [editing, drag],
  );
  const edit = { doc, base, rowOf, open, newId: uid };
  /** Take a row up to place it: a table's type, or an open item in a shade. */
  const arm = (product: Product | null, variantId: string | null = null) => {
    setArmed(product);
    setArmedShade(variantId);
    setHint(null);
  };
  const place = (product: Product, variantId: string, at: Point) => {
    const table = product.layer === "floor" ? undefined : tableUnder(doc.tables, at);
    const r = placeItem(edit, { variantId, product }, at, table, positionHungAt);
    // Kept in hand: they missed the table, and try again.
    if (!r) return setHint(`${product.name} - צריך להניח על שולחן`);
    batch(r.actions);
    arm(null);
    if (r.id) setSelected([{ kind: "placement", id: r.id }]);
  };
  const placeArmed = (at: Point) => {
    if (!editing || !armed) return;
    if (armed.category !== "tables") return place(armed, armedShade ?? defaultVariantId(armed), at);
    const id = uid();
    act({ type: "addTable", table: { id, ...tableFields(armed), number: nextTableNumber(doc), position: at, rotation: 0 } as DesignTable });
    arm(null);
    setSelected([{ kind: "table", id }]);
  };
  const dropProduct = (productId: string, x: number, y: number) => {
    const product = placeable.find((p) => p.id === productId);
    if (editing && product) place(product, defaultVariantId(product), { x, y });
  };
  /** An item, or what its table wears, as another row or shade. */
  const swap = (p: Placement, to: Pick) =>
    batch(swapItem(edit, p, to, CATEGORY_BY_ID[to.product.category]?.sizing === "stretch", rowOf(p.variantId)?.id === to.product.id));
  const removeSelected = useCallback(() => {
    if (!editing || selected.length === 0) return;
    batch(selected.map((r) => (r.kind === "table" ? { type: "removeTable", id: r.id } : { type: "removePlacement", id: r.id }) as Action));
    setSelected([]);
  }, [editing, selected, batch]);
  /** "One more like this one" — the studio's own copy and paste, its dressing and what hangs over
   *  it included, one table's width (and a little) to the side. */
  const duplicate = useCallback(() => {
    if (!editing || !sole || sole.groupId) return;
    const clip = copySelection(doc, [{ kind: "table", id: sole.id }], (v) => resolve(v)?.anchor === "wall");
    const box = tableBox(sole);
    const pasted = pasteInto(clip, { dx: box.widthMm + 400, dy: 0, firstNumber: nextTableNumber(doc), newId: uid });
    batch([
      ...pasted.tables.map((table) => ({ type: "addTable", table: { ...table, groupId: undefined } }) as Action),
      ...pasted.placements.map((placement) => ({ type: "addPlacement", placement }) as Action),
    ]);
    if (pasted.tables[0]) setSelected([{ kind: "table", id: pasted.tables[0].id }]);
  }, [editing, sole, doc, batch]);
  const revert = useCallback(
    (keys: string[]) => {
      if (!proposal) return;
      // One at a time, each off the drawing the last one left: a table put back brings its things with it.
      const back = keys.reduce((d, key) => mergeChanges(d, d, proposal.base, { accept: [key], restore: true, items: true }).doc, doc);
      act({ type: "loadDocument", content: back });
    },
    [proposal, doc, act],
  );

  // Keys: the studio's, the few that apply here. Physical keys (isShortcut), so a Hebrew layout works.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget()) return;
      if (e.key === "Escape") {
        if (armed) {
          setArmed(null);
          setHint(null);
        }
        else setSelected([]);
        return;
      }
      if (!editing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && isShortcut(e, "z")) {
        e.preventDefault();
        if (e.shiftKey) edits.redo();
        else edits.undo();
      } else if (mod && isShortcut(e, "y")) {
        e.preventDefault();
        edits.redo();
      } else if (mod && isShortcut(e, "d")) {
        e.preventDefault();
        duplicate();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removeSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, armed, editing, duplicate, removeSelected, edits]);

  // ── the proposal's life ─────────────────────────────────────────────────────────────────────
  /** The drawing a pick opens on, made on the studio's sketch as it is now. Null: the sketch itself. */
  const startFrom = (pick: StartPick, content: DesignDocumentContent): DesignDocumentContent | null => {
    if (pick === "studio" || !sketch.start) return null;
    if (pick === "empty") return emptyHall(content, (p) => open.has(p.id));
    const { templates, guests, saved } = sketch.start;
    const layout = templates && startLayouts({ offer: templates, plan, base: content, products, guests, saved, newId: uid }).find((l) => l.key === pick.layout);
    return layout ? withStartLayout(content, layout, products, uid) : null;
  };
  // `begin` and `withdraw` both end in a draft to edit. Until the answer is here there is no draft to put a
  // drag in, so `preparing` keeps the pointer off the plan; an answer that never comes is said, not swallowed.
  const begin = async (pick: StartPick = "studio") => {
    setBusy(true);
    setPreparing(true);
    setMessage(null);
    try {
      const r = await startProposal(eventId);
      if ("error" in r) return setMessage(r.error);
      setProposal(r);
      revision.current = r.revision;
      persisted.current = r.content;
      reset(r.content);
      setSave("saved");
      setChoosing(false);
      // A draft the partner already has changes in is opened as it is. A start is one step, so it can be undone.
      if (changeRows(diffDocuments(r.base, r.content, { items: true }), r.base).length) return;
      const from = startFrom(pick, r.content);
      if (from) act({ type: "loadDocument", content: from });
    } catch {
      setMessage("לא הצלחנו לפתוח את הסקיצה לעריכה - בדקו את החיבור ונסו שוב");
    } finally {
      setPreparing(false);
      setBusy(false);
    }
  };
  const send = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await submitProposal(eventId, note, revision.current);
      if ("error" in r) {
        if (r.stale) {
          stale.current = true;
          setSave(r.trimmed ? "trimmed" : "stale");
        }
        return setMessage(r.error);
      }
      setProposal(r);
      revision.current = r.revision;
      setPanel(false);
      setSelected([]);
    } catch {
      setMessage("ההצעה לא נשלחה - בדקו את החיבור ונסו שוב");
    } finally {
      setBusy(false);
    }
  };
  const withdraw = async () => {
    setBusy(true);
    setPreparing(true);
    setMessage(null);
    try {
      const r = await withdrawProposal(eventId);
      if ("error" in r) return setMessage(r.error);
      setProposal(r);
      revision.current = r.revision;
      persisted.current = r.content;
      reset(r.content);
    } catch {
      setMessage("לא הצלחנו למשוך את ההצעה - בדקו את החיבור ונסו שוב");
    } finally {
      setPreparing(false);
      setBusy(false);
    }
  };
  const discard = async () => {
    setConfirmDiscard(false);
    setBusy(true);
    setMessage(null);
    try {
      await discardProposal(eventId);
      setProposal(null);
      setEstimate(null);
      pending.current = null;
      setSave("saved");
      reset(sketch.designer.content);
      persisted.current = sketch.designer.content;
    } catch {
      setMessage("השינויים לא נמחקו - בדקו את החיבור ונסו שוב");
    } finally {
      setBusy(false);
    }
  };

  const priceOf = (pick: Pick) => {
    const p = sketch.itemPrices[pick.variantId];
    return p ? formatUnitPrice(p.price, p.unit) : null;
  };
  const ready = save === "saved";
  const closed = new Set(proposal?.dropped.filter((c) => c.reason === "closed").map((c) => c.key)).size;
  const overridden = (proposal?.dropped.length ?? 0) - (proposal?.dropped.filter((c) => c.reason === "closed").length ?? 0);

  return (
    // One card, as the studio's: the plan, and its panel at the end side.
    <div className="flex flex-1 flex-col rounded-lg bg-surface shadow-card max-md:mb-10 lg:min-h-0 lg:flex-row lg:overflow-hidden">
      <div className="relative min-h-[52dvh] min-w-0 flex-1 overflow-hidden max-lg:rounded-t-lg lg:min-h-0">
        {/* Pinned to the card, not sized by it: below `lg` the card has only a min-height, which the plan's
            own `h-full` cannot measure, so the svg fell back to a strip 150px tall (EVE-216). */}
        <div className="absolute inset-0">
          <CanvasStage
            doc={drawn}
            plan={plan}
            selection={selected}
            layerVisible={ALL_PLANES_VISIBLE}
            spin="together"
            activeLayer={editing && placeable.length === 0 ? "tables" : null}
            reach={editing && placeable.length > 0 ? reach : undefined}
            focusZoneId={null}
            onSelect={pick}
            onSelectMany={pickMany}
            onMoveTable={moveTable}
            onMovePlacement={moveItem}
            onMoveFeature={NOOP}
            onMoveMany={moveMany}
            onRotateMany={rotateMany}
            onEndDrag={dropped}
            onResizePlacement={NOOP}
            onSpanPlacement={NOOP}
            onDropProduct={dropProduct}
            clearance={NO_CLEARANCE}
            showClearance={false}
            onToggleClearance={NOOP}
            onResizeTable={resizeTable}
            drawArea={false}
            onArea={NOOP}
            onCancelArea={NOOP}
            areaPreview={null}
            onPickFront={NOOP}
            armed={editing ? armed : null}
            onPlaceArmed={placeArmed}
            onDisarm={() => arm(null)}
            showTableNumbers
            extraOverlay={extraOverlay}
            pressOverlay={comments.on ? pins : undefined}
          />
        </div>

        {/* The tools, top start: undo/redo, the delta, adding a table. Under the canvas's own zoom bar on a
            phone, where the two do not fit side by side and "+" lay on top of it. */}
        <div className="absolute start-3 top-16 flex flex-wrap items-center gap-1.5 md:top-3">
          {editing && (
            <div className="flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5 shadow-lifted">
              <BarButton icon={Undo2} label="ביטול · Ctrl+Z" disabled={history.past.length === 0} onClick={edits.undo} />
              <BarButton icon={Redo2} label="חזרה · Ctrl+Y" disabled={history.future.length === 0} onClick={edits.redo} />
            </div>
          )}
          {proposal && (
            <button
              type="button"
              onClick={() => setShowDelta((on) => !on)}
              aria-pressed={showDelta}
              aria-label="סימון השינויים"
              className="flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-[13px] font-semibold text-ink-soft shadow-lifted hover:text-accent"
            >
              {showDelta ? <Eye className="h-4 w-4" strokeWidth={1.75} /> : <EyeOff className="h-4 w-4" strokeWidth={1.75} />}
              {/* On a phone the eye alone: the bar is over the plan, and every row of it hides some. */}
              <span className="hidden md:inline">{showDelta ? "מסמן את השינויים" : "השינויים מוסתרים"}</span>
            </button>
          )}
          <div className="rounded-md border border-border bg-surface p-0.5 shadow-lifted">
            <CommentsButton comments={comments} />
          </div>
          {editing && tableTypes.length > 0 && (
            // Downwards: this bar runs along the canvas's TOP edge, and Popover's default opens up (EVE-216).
            <div className="rounded-md border border-border bg-surface p-0.5 shadow-lifted">
              <Popover label="שולחן חדש" icon={Plus} value={armed?.category === "tables" ? armed.name : "שולחן"} side="bottom" panelClassName="w-72">
                {(close) => (
                  <TableTypeRows
                    label="איזה שולחן?"
                    types={tableTypes}
                    chosen={armed?.id}
                    onPick={(p) => {
                      arm(p);
                      close();
                    }}
                  />
                )}
              </Popover>
            </div>
          )}
          {editing && placeable.length > 0 && (
            // On a wide screen the same rows stand open beside the plan, to be dragged from too.
            <div className="rounded-md border border-border bg-surface p-0.5 shadow-lifted lg:hidden">
              <Popover label="פריט חדש" icon={Shapes} value={armed && armed.category !== "tables" ? armed.name : "פריט"} side="bottom" panelClassName="w-80">
                {(close) => (
                  <OpenRows
                    priceOf={priceOf}
                    products={placeable}
                    chosen={armedShade ?? undefined}
                    onPick={(pick) => {
                      arm(pick.product, pick.variantId);
                      close();
                    }}
                  />
                )}
              </Popover>
            </div>
          )}
        </div>

        {/* Over the plan and its tools: a drag made now has no draft to land in, so it cannot start. */}
        {preparing && (
          <div className="absolute inset-0 z-10 flex cursor-progress touch-none items-center justify-center bg-surface/60 p-3">
            <p role="status" className="flex items-center gap-2 rounded-pill bg-ink/85 px-4 py-2 text-[13px] text-canvas">
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
              מכינים את הסקיצה לעריכה…
            </p>
          </div>
        )}

        {armed && (
          <div className="pointer-events-none absolute inset-x-3 top-28 flex justify-center md:top-16">
            <p className="rounded-pill bg-ink/85 px-4 py-2 text-[13px] text-canvas">{hint ?? (armed.category === "tables" ? "לחצו על התוכנית כדי להניח את השולחן" : armed.layer === "table" ? `לחצו על שולחן כדי להניח: ${armed.name}` : `לחצו על התוכנית כדי להניח: ${armed.name}`)} · Esc לביטול</p>
          </div>
        )}

        {comments.on && <CommentsCard comments={comments} doc={doc} />}

        {/* The selection's bar, bottom centre — the studio's inspector bar, a client's verbs on it. */}
        {editing && item && !armed && (
          <div className="absolute inset-x-3 bottom-3 flex justify-center">
            <ItemBar
              priceOf={priceOf}
              item={item}
              where={(() => {
                const t = doc.tables.find((x) => x.id === (item.tableId ?? item.over));
                return t ? `${item.tableId ? "על" : "מעל"} ${tableLabel(doc, t)}` : undefined;
              })()}
              options={placeable.filter((p) => p.category === rowOf(item.variantId)?.category && resolve(defaultVariantId(p))?.anchor !== "table")}
              onSwap={(to) => swap(item, to)}
              onEvery={item.tableId && rowOf(item.variantId) ? () => batch(likeOnEvery(edit, item, rowOf(item.variantId)!)) : undefined}
              onRotate={item.tableId ? undefined : (rotation) => act({ type: "rotatePlacement", id: item.id, rotation })}
              onDelete={removeSelected}
              onClose={() => setSelected([])}
            />
          </div>
        )}
        {(sole || block) && (
          <div className="absolute inset-x-3 bottom-3 flex justify-center">
            <TableBar
              doc={doc}
              table={sole ?? selectedTables[0]}
              keptFree={keptFree.filter((b) => b.tableIds.includes((sole ?? selectedTables[0]).id)).map((b) => b.label)}
              listed={people ? (people.byUnit.get(sole?.id ?? "") ?? 0) : null}
              block={block}
              editing={editing}
              tableTypes={tableTypes}
              duplicateNumber={twice.has((sole ?? selectedTables[0]).number)}
              act={act}
              batch={batch}
              priceOf={priceOf}
              cloth={(() => {
                const t = sole ?? selectedTables[0];
                const worn = clothOf(doc, t.id, rowOf) ?? clothOf(base, t.id, rowOf);
                const options = placeable.filter((p) => resolve(defaultVariantId(p))?.anchor === "table");
                // The studio's own cloth, when it is not theirs to change, is nobody's to choose here.
                if (!options.length || (worn && !isTheirs(worn, rowOf, open))) return undefined;
                const tables = blockOf(doc, t);
                const now = clothOf(doc, t.id, rowOf);
                return {
                  options,
                  chosen: now?.variantId,
                  onPick: (to: Pick) => batch(layCloth(edit, tables, to)),
                  onEvery: now && (() => batch(likeOnEvery(edit, now, rowOf(now.variantId)!))),
                  onRemove: now && (() => batch(tables.flatMap((x) => clothOf(doc, x.id, rowOf) ?? []).map((p) => ({ type: "removePlacement", id: p.id }) as Action))),
                };
              })()}
              chairs={openRows.filter((p) => p.category === "chairs")}
              dressing={sole ? doc.placements.filter((p) => p.tableId === sole.id && reach(p.id) && resolve(p.variantId)?.anchor !== "table") : []}
              onItem={(id) => setSelected([{ kind: "placement", id }])}
              onDuplicate={duplicate}
              onDelete={removeSelected}
              onClose={() => setSelected([])}
            />
          </div>
        )}
      </div>

      {/* The side panel: where things stand, what changed, and sending it. Below the plan on a phone. */}
      <aside aria-label="ההצעה שלכם" className="flex w-full shrink-0 flex-col border-border scroll-slim max-lg:border-t lg:min-h-0 lg:w-[320px] lg:overflow-y-auto lg:border-s">
        <section className="border-b border-border-soft p-5 last:border-b-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-bold text-ink">{mode === "view" ? "הסקיצה של המעצב" : mode === "sent" ? "נשלח למעצב" : "ההצעה שלכם"}</h2>
            {mode === "edit" && <SaveLabel state={save} />}
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            {ltr(String(tables))} שולחנות · {ltr(String(seats))} מקומות
            {reserve && ` · ${reserve}`}
            {sketch.event.guests > 0 && (
              <>
                {" "}
                · {ltr(String(sketch.event.guests))} אורחים
                {seats < sketch.event.guests && <span className="font-semibold text-warn-ink"> · חסרים {ltr(String(sketch.event.guests - seats))} מקומות</span>}
              </>
            )}
          </p>

          {mode !== "view" && estimate && rows.length > 0 && (
            <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
              שינוי משוער: <strong className="nums font-bold text-ink">{ltr(`${estimate.change > 0 ? "+" : estimate.change < 0 ? "−" : ""}${formatPrice(Math.abs(estimate.change))}`)}</strong>
              <span className="text-muted"> (לפני הנחות, {estimate.vatIncluded ? "כולל מע״מ" : "לפני מע״מ"})</span>
              {estimate.partial && <span className="block text-muted">לא כולל פריטים שעוד אין להם מחיר.</span>}
            </p>
          )}

          {mode === "view" && canEdit && (
            <Button onClick={() => (sketch.start ? setChoosing(true) : void begin())} disabled={busy} className="mt-4 w-full">
              {preparing ? "מכינים…" : "הצעת שינויים בסקיצה"}
            </Button>
          )}
          {mode === "view" && canEdit && (
            <p className="mt-3 text-[13px] leading-relaxed text-muted">
              אפשר להזיז, להוסיף ולהסיר שולחנות{openNames && `, וגם לשנות ${openNames}`}. הסקיצה של המעצב לא משתנה עד שהוא מאשר.
            </p>
          )}
          {mode === "view" && !canEdit && <p className="mt-3 text-[13px] text-muted">אפשר לצפות בסקיצה ולהתקרב אליה. להצעת שינויים - בקשו מהמעצב הרשאת עריכה.</p>}

          {mode === "sent" && (
            <>
              <p className="mt-3 text-[13px] leading-relaxed text-ink-soft">
                {rows.length === 1 ? "השינוי ממתין" : `${rows.length} השינויים ממתינים`} לאישור המעצב. תקבלו התראה כשיענה.
              </p>
              {proposal?.note && <p className="mt-2 rounded-sm bg-inset px-3 py-2 text-[13px] text-ink-soft">{proposal.note}</p>}
              <Button variant="outline" size="sm" onClick={withdraw} disabled={busy} className="mt-3 w-full">
                {preparing ? "מכינים…" : "משיכת ההצעה להמשך עריכה"}
              </Button>
            </>
          )}

          {editing && (
            <>
              <p className="mt-3 text-[13px] leading-relaxed text-muted">
                גררו שולחן כדי להזיז אותו, ושתי אצבעות כדי להתקרב.{placeable.length > 0 && " לחצו על פריט כדי להחליף או להסיר אותו."} הסקיצה של המעצב לא משתנה עד שהוא מאשר.
              </p>
              {!panel ? (
                <Button onClick={() => setPanel(true)} disabled={changes.length === 0} className="mt-4 w-full">
                  <Send className="h-4 w-4" strokeWidth={1.75} />
                  שליחה למעצב
                </Button>
              ) : (
                <div className="mt-4 flex flex-col gap-2">
                  <label htmlFor="proposal-note" className="text-[13px] font-semibold text-ink">
                    הודעה למעצב (לא חובה)
                  </label>
                  <textarea
                    id="proposal-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    maxLength={2000}
                    placeholder="למשל: הזזנו את שולחן המשפחה קרוב לרחבה"
                    className="w-full resize-none rounded-md border border-border bg-canvas px-3 py-2 text-sm text-ink placeholder:text-quiet focus-visible:border-accent focus-visible:outline-none"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={send} disabled={busy || !ready} className="flex-1">
                      {ready ? "שליחה" : "שומר…"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setPanel(false)}>
                      ביטול
                    </Button>
                  </div>
                </div>
              )}
              <button type="button" onClick={() => setConfirmDiscard(true)} className="mt-3 text-[13px] font-semibold text-muted hover:text-alert-ink">
                חזרה לסקיצה של המעצב
              </button>
            </>
          )}
          {message && <p role="alert" className="mt-3 text-[13px] font-semibold text-alert-ink">{message}</p>}
          {(save === "stale" || save === "trimmed") && (
            <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="mt-2 w-full">
              טעינה מחדש
            </Button>
          )}
        </section>

        {closed > 0 && (
          <section className="mx-5 mt-4 rounded-md bg-warn-tint p-4">
            <h3 className="text-[13px] font-bold text-warn-ink">חלק מהפריטים כבר לא פתוחים לשינוי</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{closed === 1 ? "שינוי אחד שלכם" : `${closed} שינויים שלכם`} היו בפריטים שהסטודיו סגר מאז, ולכן לא נשמרו.</p>
          </section>
        )}
        {editing && placeable.length > 0 && (
          <section className="hidden border-b border-border-soft p-5 last:border-b-0 lg:block">
            <h3 className="text-sm font-bold text-ink">הקטלוג שנפתח לכם</h3>
            <p className="mt-1 mb-3 text-[13px] text-muted">לחצו על פריט ואז על התוכנית, או גררו אותו אליה.</p>
            <div className="scroll-slim -mx-2 max-h-96 overflow-y-auto px-2">
              <OpenRows products={placeable} chosen={armedShade ?? undefined} draggable priceOf={priceOf} onPick={(pick) => (armedShade === pick.variantId ? arm(null) : arm(pick.product, pick.variantId))} />
            </div>
          </section>
        )}
        {proposal && overridden > 0 && (
          <section className="mx-5 mt-4 rounded-md bg-warn-tint p-4">
            <h3 className="text-[13px] font-bold text-warn-ink">המעצב עדכן את הסקיצה בינתיים</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
              {overridden === 1 ? "שינוי אחד שלכם" : `${overridden} שינויים שלכם`} נגעו במה שהמעצב שינה מאז, ולכן לא נשמרו. אפשר לעשות אותם שוב.
            </p>
            {proposal.dropped
              .filter((c) => c.reason === "copy-changed")
              .map((c) => (
                <p key={c.key} className="mt-1 text-[13px] leading-relaxed text-ink-soft">
                  {c.number === undefined ? "שולחן חדש" : <>שולחן חדש {ltr(String(c.number))}</>} הוסר: השולחן שהועתק השתנה.
                </p>
              ))}
          </section>
        )}

        {proposal && changes.length > 0 && (
          <section className="border-b border-border-soft p-5 last:border-b-0">
            <h3 className="text-sm font-bold text-ink">מה שיניתם</h3>
            {/* Not before the last change is saved: the room is built from what the server holds. */}
            <Button
              size="sm"
              variant="outline"
              disabled={!ready}
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- loaded whole, both ways: a sketch the router kept would be older than what was saved (client-shell.tsx)
              onClick={() => window.location.assign(`/client/events/${eventId}/scene?mine=1`)}
              className="mt-2 w-full"
            >
              <Box className="h-4 w-4" strokeWidth={1.75} />
              ההצעה שלכם בתלת-ממד
            </Button>
            <ul className="mt-2 flex flex-col">
              {rows.map((row) => {
                const c = row.change;
                const w = describeRow(row, base, doc, labelOf);
                return (
                  <li
                    key={c.key}
                    onPointerEnter={() => setFocused(c.key)}
                    onPointerLeave={() => setFocused((f) => (f === c.key ? null : f))}
                    className="flex items-center gap-2.5 border-b border-border-soft py-2 last:border-b-0"
                  >
                    <span
                      className={
                        "h-2 w-2 shrink-0 rounded-full " + (w.tone === "add" ? "bg-success" : w.tone === "remove" ? "bg-alert" : "bg-accent")
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{w.title}</span>
                      <span className="block truncate text-xs text-muted">{w.detail}</span>
                    </span>
                    {editing && <BarButton icon={RotateCcw} label="ביטול השינוי" onClick={() => revert(row.keys)} />}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </aside>

      {choosing && sketch.start && (
        <StartChoice offer={sketch.start} plan={plan} base={sketch.designer.content} products={products} busy={busy} error={message} onPick={(pick) => void begin(pick)} onClose={() => setChoosing(false)} />
      )}

      <ConfirmDialog
        open={confirmDiscard}
        title="לחזור לסקיצה של המעצב?"
        body="השינויים שעשיתם יימחקו, והסקיצה תחזור להיות בדיוק כמו שהמעצב שלח."
        confirmLabel="מחיקת השינויים"
        onConfirm={() => void discard()}
        onClose={() => setConfirmDiscard(false)}
      />
    </div>
  );
}

function SaveLabel({ state }: { state: SaveState }) {
  const text = state === "saved" ? "נשמר" : state === "saving" ? "שומר…" : state === "stale" ? "נשמר ממכשיר אחר" : state === "trimmed" ? "לא נשלח" : "לא נשמר";
  const ink = state === "saved" ? "text-muted" : state === "saving" ? "text-muted" : "text-alert-ink";
  return <span className={`text-xs ${ink}`}>{text}</span>;
}

/** The studio's table types, one row each: what "שולחן חדש" places and what "סוג" swaps to. Rows in the
 *  panel, never a Select in it: the panel keeps itself inside the canvas and scrolls, while a Select's
 *  list hangs below the panel and is cut off by the canvas's bottom edge (EVE-216). */
function TableTypeRows({ label, types, chosen, onPick }: { label: string; types: Product[]; chosen?: string; onPick: (type: Product) => void }) {
  return (
    <PanelRow label={label} stack>
      <div className="flex flex-col gap-1">
        {types.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={chosen === p.id}
            onClick={() => onPick(p)}
            className={
              "flex items-center justify-between rounded-sm px-2.5 py-2 text-start text-sm transition-colors " +
              (chosen === p.id ? "bg-accent-wash text-accent" : "hover:bg-accent-tint")
            }
          >
            <span className="truncate">{p.name}</span>
            {Number(p.categoryFields?.seats) > 0 && <span className="text-xs text-muted">{ltr(String(p.categoryFields.seats))} מקומות</span>}
          </button>
        ))}
      </div>
    </PanelRow>
  );
}

/** One table — or one block — selected: what it is, and in edit mode what a client may change. */
function TableBar({
  doc,
  table,
  block,
  listed,
  editing,
  tableTypes,
  duplicateNumber,
  keptFree,
  act,
  batch,
  priceOf,
  cloth,
  chairs,
  dressing,
  onItem,
  onDuplicate,
  onDelete,
  onClose,
}: {
  doc: DesignDocumentContent;
  table: DesignTable;
  block: string | null;
  /** How many of the guest list sit at a lone table; null = no list, so the number is typed. */
  listed: number | null;
  editing: boolean;
  tableTypes: Product[];
  duplicateNumber: boolean;
  /** The areas meant to stay free of tables that it reaches into, by name. */
  keptFree: string[];
  act: (a: Action) => void;
  batch: (a: Action[]) => void;
  priceOf: (pick: Pick) => string | null;
  /** Its cloth, when cloths are open to them. */
  cloth?: { options: Product[]; chosen?: string; onPick: (to: Pick) => void; onEvery?: () => void; onRemove?: () => void };
  /** The open chairs. */
  chairs: Product[];
  /** The open items standing on it. On the plan a vase is a few pixels: here a finger can find it. */
  dressing: Placement[];
  onItem: (placementId: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const label = tableLabel(doc, table);
  const members = block ? doc.tables.filter((t) => t.groupId === block) : [table];
  const seats = members.reduce((n, t) => n + (t.seats ?? 0), 0);
  // The number the plan SHOWS (a block's, else its lowest numbered member's) — the title says the same.
  const number = tableNumber(doc, table);
  const facts = block ? `${members.length} שולחנות מחוברים · ${seats} מקומות` : `${table.type}${table.seats ? ` · ${table.seats} מקומות` : ""}`;
  if (!editing) {
    return <Bar icon={Table2} title={label} facts={facts} onClose={onClose}>{null}</Bar>;
  }
  return (
    <Bar icon={Table2} title={label} facts={facts} onClose={onClose}>
      {keptFree.length > 0 && <span className="text-xs font-semibold text-warn-ink">{keepOutWords(keptFree.join(", "))}</span>}
      {!block && <Rotation value={table.rotation} onChange={(deg) => act({ type: "rotateTable", id: table.id, rotation: deg })} />}
      {/* A table out of the numbering (a reserve table too, named R in the title) has no number to
          change — the one it keeps underneath is shown nowhere. */}
      {!isUnnumbered(doc, table) && (
        <Popover label="מספר" value={ltr(String(number))} tone={duplicateNumber ? "warn" : "default"}>
          <PanelRow label="מספר השולחן" htmlFor="client-table-number">
            <NumberField
              id="client-table-number"
              value={number}
              min={0}
              decimals={0}
              commitOnBlur
              className="w-20"
              onChange={(n) => act(block ? { type: "renumberGroup", groupId: block, number: n } : { type: "renumberTable", id: table.id, number: n })}
            />
          </PanelRow>
          {duplicateNumber && <p className="mt-2 text-caption text-warn-ink">יש עוד שולחן עם המספר הזה</p>}
        </Popover>
      )}
      {!block && (
        <Popover label="מקומות" value={ltr(`${listed ?? table.seated ?? 0}/${table.seats ?? 0}`)}>
          <PanelRow label="כמה מקומות סביב השולחן" htmlFor="client-table-seats">
            <NumberField id="client-table-seats" value={table.seats ?? 0} min={0} max={60} decimals={0} className="w-20" onChange={(n) => act({ type: "setTableSeats", id: table.id, seats: n })} />
          </PanelRow>
          {listed === null ? (
            <PanelRow label="כמה אורחים יושבים בו" htmlFor="client-table-seated">
              <NumberField id="client-table-seated" value={table.seated ?? 0} min={0} max={60} decimals={0} className="w-20" onChange={(n) => act({ type: "setTableSeated", id: table.id, seated: n })} />
            </PanelRow>
          ) : (
            <PanelRow label="כמה אורחים יושבים בו">
              <span className="nums text-sm text-ink">{listed}</span>
              <span className="text-xs text-muted">לפי ההושבה</span>
            </PanelRow>
          )}
        </Popover>
      )}
      {!block && tableTypes.length > 1 && (
        <Popover label="סוג" value={table.type} panelClassName="w-80">
          {(close) => (
            <TableTypeRows
              label="להחליף לשולחן אחר"
              types={tableTypes}
              chosen={tableTypes.find((p) => p.id === table.variantId || p.variants.some((v) => v.id === table.variantId))?.id}
              onPick={(p) => {
                act({ type: "retypeTable", id: table.id, table: tableFields(p) });
                close();
              }}
            />
          )}
        </Popover>
      )}
      {cloth && (
        <PickPopover priceOf={priceOf} label="מפה" icon={Tablecloth} value={cloth.chosen ? labelOf(cloth.chosen) : "בלי מפה"} options={cloth.options} chosen={cloth.chosen} onPick={cloth.onPick}>
          {(close) =>
            cloth.chosen && (
              <div className="mt-3 flex gap-2 border-t border-border-soft pt-3">
                <Button size="sm" variant="outline" onClick={() => { cloth.onEvery?.(); close(); }} className="flex-1">
                  לכל השולחנות כמו זה
                </Button>
                <Button size="sm" variant="outline" onClick={() => { cloth.onRemove?.(); close(); }}>
                  בלי מפה
                </Button>
              </div>
            )
          }
        </PickPopover>
      )}
      {dressing.length > 0 && (
        <Popover label="פריטים על השולחן" icon={Shapes} value={dressing.length === 1 ? labelOf(dressing[0].variantId) : `${dressing.length} פריטים`} panelClassName="w-64">
          {(close) => (
            <ul className="flex flex-col gap-0.5">
              {dressing.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onItem(p.id);
                    }}
                    className="w-full truncate rounded-sm px-2 py-2 text-start text-[13px] text-ink hover:bg-accent-tint"
                  >
                    {labelOf(p.variantId) ?? "פריט"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Popover>
      )}
      {chairs.length > 0 && (
        <PickPopover priceOf={priceOf} label="כיסאות" icon={Armchair} value={table.chairVariantId ? labelOf(table.chairVariantId) : undefined} options={chairs} chosen={table.chairVariantId} onPick={(to) => act({ type: "setTableChair", ids: members.map((t) => t.id), variantId: to.variantId })}>
          {(close) =>
            table.chairVariantId && (
              <Button size="sm" variant="outline" onClick={() => { batch([{ type: "setTableChair", ids: tablesLike(doc, table, rowOf).map((t) => t.id), variantId: table.chairVariantId! }]); close(); }} className="mt-3 w-full">
                לכל השולחנות כמו זה
              </Button>
            )
          }
        </PickPopover>
      )}
      <div className="ms-auto flex items-center gap-1">
        {!block && <BarButton icon={Plus} label="עוד שולחן כמו זה · Ctrl+D" onClick={onDuplicate} />}
        <BarButton icon={Trash2} label={block ? "הסרת השולחנות" : "הסרת השולחן · Delete"} tone="danger" onClick={onDelete} />
      </div>
    </Bar>
  );
}

/** The back link in the header — exported for the page. */
