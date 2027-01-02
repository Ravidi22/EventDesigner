"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Banknote, Building2, Check, Download, Eye, EyeOff, ListPlus, Mail, PencilRuler, Printer, Share2, TriangleAlert, Type, UtensilsCrossed } from "lucide-react";
import { BackToStudio } from "./back-to-studio";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { EventPlan } from "@/lib/events/plan";
import type { EventSummary } from "@/lib/events/types";
import { numberedUnits, reserveLabels } from "@/lib/design-document/groups";
import { quoteSections } from "@/lib/outputs/quote-sections";
import type { ZoneSheet } from "@/lib/outputs/zone-sheets";
import { measureContext, placeSettingQuote, priceLookup } from "@/lib/outputs/lookup";
import { quotedSettings } from "@/lib/design-document/setting-count";
import { recordExport } from "@/lib/outputs/actions";
import {
  DEFAULT_CLOSING,
  DEFAULT_LAYOUT,
  ARRANGES,
  PRICE_MODES,
  extrasSection,
  includesMoved,
  layoutSignature,
  quoteFigures,
  quoteTitle,
  resolveSections,
  writtenIncludes,
  type PriceMode,
  type QuoteArrange,
  type QuoteLayout,
  type ResolvedSection,
} from "@/lib/quotes/layout";
import { fetchIssuedQuote, fetchQuoteDraft, fetchQuoteMail, issueQuote, saveQuoteDraft, type IssuedQuote } from "@/lib/quotes/actions";
import type { QuoteMailOptions } from "@/lib/quotes/email";
import { eventPhotosOf, pagePhotoOf, photoPoolOf, quotePalette, relatedPhotos, sectionPhotos, type PickablePhoto } from "@/lib/quotes/pictures";
import { fetchClientAccess, saveClientAccess } from "@/lib/client-portal/access-actions";
import { fetchEventClients } from "@/lib/events/client-actions";
import { DraftQueue } from "@/lib/quotes/draft-queue";
import { fetchSettings } from "@/lib/settings/actions";
import type { BusinessSettings } from "@/lib/settings/types";
import { fetchEventIssuer } from "@/lib/billing/entity-actions";
import { withIssuer } from "@/lib/billing/entities";
import type { IssuerLetterhead } from "@/lib/billing/types";
import { patchEvent } from "@/lib/events/actions";
import { fetchFolder, fetchImages } from "@/lib/gallery/actions";
import type { GalleryImage } from "@/lib/gallery/types";
import { fetchVenues } from "@/lib/venues/actions";
import { loadProducts } from "@/lib/catalog/storage";
import { chairOf, defaultChair } from "@/lib/catalog/chairs";
import { seatLookups } from "@/lib/studio/catalog-resolver";
import { reserveLine, seatCount } from "@/lib/design-document/seat-count";
import { formatPrice } from "@/lib/catalog/format";
import { panelGroup as G, type PanelGroup } from "@/components/end-panel";
import { GroupLine } from "@/components/doc-shell";
import { NumberField } from "@/components/number-field";
import { TextField } from "@/components/text-field";
import { Segmented } from "@/components/segmented";
import { SwitchRow } from "@/components/toggle";
import { VenueAccessNotice } from "@/components/venue-access-notice";
import { QuoteDocument, type QuotePalette, type QuotePhoto } from "./quote-document";
import { QuotePhotoPicker } from "./quote-photo-picker";
import { QuoteExtras } from "./quote-extras";
import { QuoteEmailDialog } from "./quote-email-dialog";
import { mailQuote, type MailMemory } from "./quote-email-send";
import { QuoteStudioDetails, missingDetails } from "./quote-studio-details";
import { quoteSketches } from "./quote-sketches";
import { saveFile } from "@/lib/ui/save-file";
import { buildQuotePdf, quoteFileName, shareFile } from "./quote-pdf";
import type { DocParts } from "./doc-parts";
import { useViewOnly } from "@/components/view-only";

// F-7.1–F-7.4: the quote — the CONTROLS and the state. The document a client receives is
// ./quote-document.tsx (A4 pages), its sections are derived from the drawing by
// lib/outputs/quote-sections.ts, and what the designer decides about it (price mode, the agreed
// price, extras, gifts, titles, notes, photographs, order, palette sentence, greeting, sketch) is a
// QuoteLayout (lib/quotes/layout.ts), autosaved as a draft and copied into the issued record when
// the quote goes out.
//
// TWO MODES, because the client is usually sitting beside the designer looking at this screen. The
// CLIENT VIEW (the default) is the pages and the share button — nothing the client should not read:
// no price-list sum, no discount arithmetic, no "unpriced item" warnings, no tools. "עריכת ההצעה"
// opens the designer's panel and the tools in the page margins.
//
// ONE ACTION SENDS IT: "שיתוף PDF" issues the quote when it has not been issued or has changed since
// (sealing the drawing it was made from), builds the PDF in the browser (./quote-pdf.ts) and opens
// the device's share sheet. "שליחה במייל" beside it does the same and mails the file to the client
// (./quote-email-dialog.tsx, EVE-64). A draft never leaves the studio: every way out issues first.

const SAVE_DELAY_MS = 700;
/** Said when the draft changed elsewhere (an AI app, another device) and the screen took it (EVE-154). */
const RELOADED = "טיוטת ההצעה עודכנה ממקום אחר - נטענה מחדש";
/** …and when that stopped "שיתוף PDF" / download / print: nothing was issued (PR #104 review and QA). */
const STOPPED = `${RELOADED}. בדקו אותה ולחצו שוב`;

/** The draft's autosave (lib/quotes/draft-queue.ts): one save in the air at a time, each at the
 *  revision the draft on screen was read at. ONE per tab, at module level, so the last save of a quote
 *  screen that has gone (a switch to the placement map and back, the meeting's steps) is in the same
 *  line as the next screen's read of the draft. */
const drafts = new DraftQueue<QuoteLayout>({ save: saveQuoteDraft, delayMs: SAVE_DELAY_MS });

export function Quote({
  doc,
  meeting = false,
  event,
  plan,
  zonePlans,
  documentVersion,
  client,
  owner = false,
  onStatus,
  children,
}: {
  doc: DesignDocumentContent;
  meeting?: boolean;
  event: EventSummary | null;
  plan: EventPlan;
  /** The drawing split by zone (lib/outputs/zone-sheets.ts) — sections and sketch pages both. */
  zonePlans: ZoneSheet[];
  /** The version the drawing is on now — F-7.4 compares it with the issued quote's. */
  documentVersion: number | null;
  /** The client view (the screen's "תצוגת לקוח"): the pages alone, no tools in their margins. */
  client: boolean;
  /** The signed-in person is the business's owner: "פרטי הסטודיו" below edits the settings row, which
   *  is the owner's alone (saveSettings, EVE-162). Anyone else reads it there, inert. */
  owner?: boolean;
  /** Where the quote stands, for the rail's line — kept by the screen while another document is open. */
  onStatus?: (s: { meta: string; warn: boolean }) => void;
  /** The screen's shell, handed this document's parts (./doc-parts.ts). */
  children: (parts: DocParts) => ReactNode;
}) {
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  // Who the quote is issued by when it is NOT the studio's own details (EVE-136): the legal entity the
  // event's venue is billed under. Laid over the letterhead for PRINTING only — `settings` stays the
  // studio's own, because "פרטי הסטודיו" below edits and saves exactly that row.
  // A LETTERHEAD (no bank account — the quote prints none, and crew may open it): fetchEventIssuer.
  const [issuer, setIssuer] = useState<IssuerLetterhead>();
  const printed = useMemo(() => (settings ? withIssuer(settings, issuer?.entityId ? issuer : undefined) : null), [settings, issuer]);
  const [issued, setIssued] = useState<IssuedQuote | null>(null);
  // The same, for a press that issues and goes on: its own render still holds the one before.
  const issuedNow = useRef<IssuedQuote | null>(null);
  const [layout, setLayout] = useState<QuoteLayout>(DEFAULT_LAYOUT);
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [liked, setLiked] = useState<string[]>([]);
  const [venueName, setVenueName] = useState<string>();
  const editing = !client;
  // Seeded from the workspace, then moved by issuing (which seals this version) — render-time
  // derivation, React's pattern for state that follows a prop.
  const [currentVersion, setCurrentVersion] = useState(documentVersion);
  const [versionFrom, setVersionFrom] = useState(documentVersion);
  if (documentVersion !== versionFrom) {
    setVersionFrom(documentVersion);
    setCurrentVersion(documentVersion);
  }

  useEffect(() => {
    let live = true;
    void fetchSettings().then((s) => live && setSettings(s));
    // Photographs illustrate; they are never the substance. An unreachable gallery still quotes.
    void fetchImages()
      .then((loaded) => live && setImages(loaded))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const eventId = event?.id;
  // Which event's draft the screen shows, once its read has landed. Until then the layout on screen
  // is the defaults or another event's, so an edit made on it is not saved: at the revision just
  // read it would land, and write that layout over the event's draft.
  const loadedFor = useRef<string | null>(null);
  // Whether the client reads the issued quote in their portal (EVE-212): sending one shows it there too.
  // "hidden": clients share the event and the studio shows them no quote, which nothing else here says.
  const [portal, setPortal] = useState<"shown" | "hidden" | null>(null);
  const [showing, setShowing] = useState<"idle" | "saving" | "failed">("idle");
  const showInPortal = async () => {
    if (!eventId) return;
    setShowing("saving");
    try {
      // What is saved now and not what this screen read: the rest of it may have been changed since.
      const { access } = await fetchClientAccess(eventId);
      const saved = access.prices === "off" ? await saveClientAccess(eventId, { ...access, prices: "quote" }) : { access };
      if ("error" in saved) return setShowing("failed");
      if (loadedFor.current === eventId) setPortal("shown");
      setShowing("idle");
    } catch {
      setShowing("failed");
    }
  };
  // Mailing it from here (EVE-64): null until read, and where mail is off the button is not drawn.
  const [mail, setMail] = useState<QuoteMailOptions | null>(null);
  const [mailing, setMailing] = useState(false);
  const viewOnly = useViewOnly();
  // The same, for drawing (PR #104 QA): until the draft is on screen the panel is locked, the page
  // margins have no tools and share / download / print wait, because what they would act on is
  // not the event's draft. Reset in render when the event changes (React's pattern for state that
  // follows a prop), so another event's "loaded" never carries over.
  const [loadedEvent, setLoadedEvent] = useState<string | null>(null);
  const [loadingEvent, setLoadingEvent] = useState(eventId);
  if (eventId !== loadingEvent) {
    setLoadingEvent(eventId);
    setLoadedEvent(null);
  }
  const loaded = !eventId || loadedEvent === eventId;
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    loadedFor.current = null;
    void (async () => {
      // The draft is read in line behind every save already asked for (PR #104 review), so it is
      // never older than this screen's own last write, nor read at a revision that write moves on.
      const [q, draft, folder, by, seen, post] = await Promise.all([
        fetchIssuedQuote(eventId),
        drafts.read(eventId, () => fetchQuoteDraft(eventId)),
        fetchFolder(eventId).catch(() => []),
        // An unreadable issuer still quotes — under the studio's own letterhead, as before.
        fetchEventIssuer(eventId).catch(() => undefined),
        Promise.all([fetchClientAccess(eventId), fetchEventClients(eventId)])
          .then(([v, clients]) => (v.access.prices !== "off" ? ("shown" as const) : clients.length ? ("hidden" as const) : null))
          .catch(() => null),
        fetchQuoteMail(eventId).catch(() => null),
      ]);
      if (!live) return;
      setIssued(q);
      issuedNow.current = q;
      setMail(post);
      setPortal(seen);
      setShowing("idle");
      setIssuer(by);
      setLiked(folder);
      setLayout(draft?.layout ?? q?.layout ?? DEFAULT_LAYOUT);
      loadedFor.current = eventId;
      setLoadedEvent(eventId);
    })();
    return () => {
      live = false;
    };
  }, [eventId]);

  const venueId = event?.venueId;
  useEffect(() => {
    if (!venueId) return;
    let live = true;
    void fetchVenues()
      .then((vs) => live && setVenueName(vs.find((v) => v.id === venueId)?.name))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [venueId]);

  // ── The draft autosaves, debounced; a pending write is flushed on the way out ────────────────
  // Every save names the revision the draft on screen was read at (EVE-154). When something else
  // wrote the draft meanwhile (an AI app's update_quote_draft, another device) the save is refused
  // rather than written over it: the screen takes the draft as it now stands and says so, and the
  // edit waiting behind the refused save (made on the old draft) is dropped. See `drafts` above.
  useEffect(
    () => () => {
      void drafts.flush();
    },
    [],
  );
  const update = (patch: Partial<QuoteLayout> | ((l: QuoteLayout) => Partial<QuoteLayout>)) => {
    // Nothing is edited before the event's draft is on screen: the panel is locked then, and this
    // is the belt to its braces (an edit on the defaults would be replaced when the draft lands).
    if (eventId && loadedFor.current !== eventId) return;
    // An Eve operator's read-only view (EVE-41): the queue keeps a refused write silently, so it is
    // never handed one; the toast says the change was not saved.
    const held = viewOnly.active;
    if (held) viewOnly.refused();
    setLayout((prev) => {
      const next = { ...prev, ...(typeof patch === "function" ? patch(prev) : patch) };
      if (eventId && !held) drafts.edit(eventId, next);
      return next;
    });
  };

  // ── What the drawing says ────────────────────────────────────────────────────────────────────
  const zones = useMemo(
    () => zonePlans.flatMap((z) => (z.zone ? [{ id: z.zone.zone.id, name: z.zone.zone.name, doc: z.doc }] : [])),
    [zonePlans],
  );
  const raw = useMemo(() => {
    const fallback = defaultChair();
    return quoteSections(doc, {
      lookup: priceLookup,
      ctx: measureContext(plan.structure, doc),
      zones,
      chairOf: (t) => chairOf(t, fallback),
      // This quote's switch over the studio's (Settings → הצעת מחיר). The studio's is on while loading —
      // the default — so a studio that never touched it does not watch its lines arrive late.
      ...placeSettingQuote(doc, layout.sets, settings?.quotePlaceSettings !== false),
    });
  }, [doc, plan.structure, zones, layout.sets, settings?.quotePlaceSettings]);
  const setsQuoted = quotedSettings(doc, layout.sets, settings?.quotePlaceSettings !== false);
  const hasSettings = useMemo(() => doc.tables.some((t) => !!t.setting?.pieces.length), [doc.tables]);
  const extras = useMemo(() => extrasSection(layout), [layout]);
  const allRaw = useMemo(() => (extras ? [...raw, extras] : raw), [raw, extras]);
  const sections = useMemo(() => resolveSections(allRaw, layout), [allRaw, layout]);
  const allKeys = useMemo(() => new Set(allRaw.flatMap((s) => s.lines.map((l) => l.key))), [allRaw]);
  const hiddenCount = layout.hidden.filter((k) => allKeys.has(k)).length;
  const figures = quoteFigures(sections, layout, {
    vatRate: settings?.vatRate ?? 0.18,
    vatIncluded: settings?.pricesIncludeVat ?? true,
    hidden: hiddenCount,
  });
  // Everyone who sits — at the tables, on the banquettes, on the sofas (lib/design-document/seat-count.ts).
  // A reserve table (EVE-175) is neither one of the tables nor one of the places: it is its own line.
  const seating = useMemo(() => {
    const c = seatCount(doc, seatLookups);
    return { tables: numberedUnits(doc).filter((u) => !u.reserve).length, seats: c.total, reserve: reserveLine(c) };
  }, [doc]);

  // ── The sketch: one drawing per zone with something in it ─────────────────────────────────────
  // A reserve table's name over the whole event, as the studio shows it — a zone's drawing holding
  // one of two still says R2 (EVE-175).
  const reserveOf = useMemo(() => reserveLabels(doc), [doc]);
  const sketches = useMemo(() => quoteSketches(zonePlans, plan, reserveOf), [zonePlans, plan, reserveOf]);

  // ── Photographs ─────────────────────────────────────────────────────────────────────────────
  const products = loadProducts();
  const photoPool = useMemo(() => photoPoolOf(images, products), [images, products]);
  const likedSet = useMemo(() => new Set(liked), [liked]);
  const relatedOf = (s: ResolvedSection): PickablePhoto[] => relatedPhotos(s, photoPool, likedSet);
  const photosOf = (s: ResolvedSection): QuotePhoto[] => sectionPhotos(s, layout, photoPool, likedSet);
  const eventPhotos = useMemo(() => eventPhotosOf(raw, photoPool, liked), [raw, liked, photoPool]);
  const pagePhoto = (key: string): QuotePhoto | null => pagePhotoOf(key, layout, photoPool, eventPhotos);
  // The event's shades, or, when none were picked, the drawing's own.
  const palette: QuotePalette = useMemo(() => quotePalette(products, event?.shades, doc), [products, event?.shades, doc]);

  // ── Issued, changed since, or never sent ─────────────────────────────────────────────────────
  const layoutKey = layoutSignature(layout);
  const drawingChanged = !!issued && currentVersion !== null && currentVersion !== issued.documentVersion;
  const layoutChanged = !!issued && (!issued.layout || layoutSignature(issued.layout) !== layoutKey || includesMoved(allRaw, layout, issued.layout) || Math.abs(issued.total - figures.total) > 0.005);
  const needsIssue = !issued || drawingChanged || layoutChanged;
  const reference = event && issued && !needsIssue ? `${event.id.slice(0, 6).toUpperCase()}-${issued.documentVersion}` : null;

  /** Issue what the screen shows. False when it stopped instead, with nothing issued:
   *  · the event's draft is not on screen yet, so this press holds the defaults (PR #104 QA);
   *  · the last edit's save was refused and the draft reloaded (PR #104 review);
   *  · the draft changed since this screen last read or saved it, with nothing typed here (an AI
   *    app, another tab): the server refuses the issue, and the screen takes the draft (PR #104 QA).
   *  The designer looks at the reloaded draft and presses again. */
  const issue = async (): Promise<boolean> => {
    if (!event) return false;
    if (loadedFor.current !== event.id) {
      setNotice({ tone: "warn", text: "ההצעה עוד נטענת - נסו שוב בעוד רגע", button: "עוד נטענת - נסו שוב" });
      return false;
    }
    const stopped = () => setNotice({ tone: "warn", text: STOPPED, reloaded: true, button: "עודכנה - בדקו ולחצו שוב" });
    if ((await drafts.flush()).has(event.id)) {
      stopped();
      return false;
    }
    // The revision this layout was saved or read at, taken NOW: issuing writes the layout as the
    // draft at it, so anything written since refuses the issue instead of being issued over.
    const since = drafts.revisionOf(event.id) ?? "";
    const result = await drafts.writeAt(event.id, since, (at) => issueQuote(event.id, { layout: { ...layout, sentIncludes: writtenIncludes(allRaw, layout) }, total: figures.total, discount: figures.discount }, at));
    if (result.conflict) {
      stopped();
      return false;
    }
    const record = result.issued;
    setIssued(record);
    issuedNow.current = record;
    // Issuing SEALED the drawing at this version, so the two agree by definition — until the next
    // edit in the studio opens the next version.
    setCurrentVersion(record.documentVersion);
    // F-1.9: the stamp that moves the event to "נשלחה הצעה" on every list in the app.
    void patchEvent(event.id, { quoteSentAt: record.issuedAt });
    return true;
  };

  // ── The file ───────────────────────────────────────────────────────────────────────────────────
  const pagesRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<null | "issue" | "pdf" | "mail" | "print">(null);
  const [ready, setReady] = useState<{ doc: DesignDocumentContent; key: string; file: File } | null>(null);
  const readyFile = ready && ready.doc === doc && ready.key === layoutKey && !needsIssue ? ready.file : null;
  // `reloaded`: a word about a draft that changed elsewhere, cleared by the next save that lands.
  // `button`: what a phone's share button says of it, the only part of the foot in sight there.
  // `kept`: only while the file it speaks of is still the page's.
  const [notice, setNotice] = useState<{ tone: "ok" | "warn"; text: string; reloaded?: true; button?: string; kept?: true } | null>(null);
  // A save refused because the draft changed elsewhere (EVE-154): the draft as it now stands, and a
  // word. The next save of this event that lands takes the word away (PR #104 QA).
  useEffect(() => {
    drafts.listen({
      moved: (id, draft) => {
        if (id !== eventId) return;
        setLayout(draft);
        setNotice({ tone: "warn", text: RELOADED, reloaded: true });
      },
      saved: (id) => {
        if (id === eventId) setNotice((n) => (n?.reloaded ? null : n));
      },
    });
    return () => drafts.listen(undefined);
  });

  /** Wait until the pages show what was just issued: the reference, re-measured, fonts in. */
  const settle = async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
    await document.fonts?.ready;
    await frame();
    await frame();
    await new Promise((r) => setTimeout(r, 150));
    await frame();
  };

  const photograph = async (photo?: { pixelRatio: number; quality: number }): Promise<File> => {
    await settle();
    const pages = [...(pagesRef.current?.querySelectorAll<HTMLElement>("[data-quote-page]") ?? [])];
    return buildQuotePdf(pages, quoteFileName(event?.clientName, event?.date), { title: quoteTitle(event?.eventType), author: printed?.businessName, photo });
  };

  /** The PDF, or null when issuing stopped on a reloaded draft (its notice says so). */
  const makeFile = async (): Promise<File | null> => {
    if (needsIssue) {
      setBusy("issue");
      if (!(await issue())) return null;
    }
    setBusy("pdf");
    const file = await photograph();
    setReady({ doc, key: layoutKey, file });
    if (event) void recordExport(event.id, "quote").catch(() => {});
    return file;
  };

  const run = async (way: "share" | "download", deliver: (file: File) => Promise<void>) => {
    if (busy || !event) return;
    setNotice(null);
    try {
      const file = readyFile ?? (await makeFile());
      setBusy(null);
      if (file) await deliver(file);
    } catch (e) {
      console.error("quote PDF failed", e);
      // Said out loud rather than swallowed: a designer who believes a quote went out, and a
      // client who never received one, is the worst outcome this screen has.
      setNotice({ tone: "warn", text: "הפקת ה-PDF נכשלה - נסו שוב", button: way === "share" ? "נכשל - נסו שוב" : undefined });
    } finally {
      setBusy(null);
    }
  };

  const share = () =>
    run("share", async (file) => {
      const outcome = await shareFile(file, [quoteTitle(event?.eventType), event?.clientName?.trim()].filter(Boolean).join(" - "));
      if (outcome === "shared") setNotice({ tone: "ok", text: "ההצעה שותפה" });
      else if (outcome === "downloaded") setNotice({ tone: "ok", text: "הדפדפן לא תומך בשיתוף קבצים - ה-PDF הורד" });
      else if (outcome === "blocked") setNotice({ tone: "warn", text: "ה-PDF מוכן - לחצו שוב על שיתוף", button: "לחצו שוב לשיתוף", kept: true });
    });
  const download = () =>
    run("download", async (file) => {
      const outcome = await saveFile(file);
      if (outcome === "saved") setNotice({ tone: "ok", text: "ה-PDF הורד" });
      else if (outcome === "blocked") setNotice({ tone: "warn", text: "ה-PDF מוכן - לחצו שוב על הורדה" });
    });
  /** The same file by email. Answers what went wrong, for the window that asked; null closes it (sent, or
   *  stopped on a reloaded draft, which the foot says). */
  const mailMemory = useRef<MailMemory>({ attempt: null, light: null });
  const sendMail = async (to: string, note: string): Promise<string | null> => {
    if (busy || !event) return "עוד רגע - נסו שוב";
    setNotice(null);
    const file =
      readyFile ??
      (await makeFile().catch((e) => {
        console.error("quote PDF failed", e);
        return undefined;
      }));
    const made = issuedNow.current;
    if (file === undefined) {
      setBusy(null);
      return "הפקת ה-PDF נכשלה - נסו שוב";
    }
    if (!file || !made) {
      setBusy(null);
      return null;
    }
    const result = await mailQuote({ file, eventId: event.id, to, note, issuedAt: made.issuedAt }, mailMemory.current, photograph, setBusy);
    setBusy(null);
    if ("error" in result) return result.error;
    setIssued((now) => (now && now.issuedAt === made.issuedAt ? { ...now, emailed: result.emailed } : now));
    setNotice({ tone: "ok", text: `ההצעה נשלחה אל ${to}` });
    return null;
  };
  const print = async () => {
    if (busy || !event) return;
    // As run() does: a press starts clean, so a stop notice from the last one does not outlive it.
    setNotice(null);
    try {
      if (needsIssue) {
        setBusy("issue");
        if (!(await issue())) return;
      }
      setBusy("print");
      await settle();
      void recordExport(event.id, "quote").catch(() => {});
      window.print();
    } catch {
      setNotice({ tone: "warn", text: "ההפקה נכשלה - נסו שוב" });
    } finally {
      setBusy(null);
    }
  };

  // ── Edits from the page margin ───────────────────────────────────────────────────────────────
  const setMapEntry = <T,>(map: Record<string, T>, key: string, value: T | undefined): Record<string, T> => {
    const next = { ...map };
    if (value === undefined) delete next[key];
    else next[key] = value;
    return next;
  };
  const edit = {
    photoPanel: (s: ResolvedSection) => (
      <QuotePhotoPicker
        chosen={photosOf(s)}
        isDefault={!layout.photos[s.key]}
        related={relatedOf(s)}
        liked={liked.map((id) => photoPool.byId.get(id)).filter((p): p is PickablePhoto => !!p)}
        all={photoPool.gallery}
        onChange={(ids) => update((l) => ({ photos: setMapEntry(l.photos, s.key, ids) }))}
      />
    ),
    pagePhotoPanel: (key: string) => {
      const p = pagePhoto(key);
      return (
        <QuotePhotoPicker
          chosen={p ? [p] : []}
          isDefault={!layout.photos[key]}
          related={eventPhotos}
          liked={liked.map((id) => photoPool.byId.get(id)).filter((x): x is PickablePhoto => !!x)}
          all={photoPool.gallery}
          max={1}
          onChange={(ids) => update((l) => ({ photos: setMapEntry(l.photos, key, ids) }))}
        />
      );
    },
    onTitle: (key: string, title: string) => {
      const def = sections.find((s) => s.key === key)?.defaultTitle;
      update((l) => ({ titles: setMapEntry(l.titles, key, title.trim() && title !== def ? title : undefined) }));
    },
    onNote: (key: string, note: string) => update((l) => ({ notes: setMapEntry(l.notes, key, note.trim() ? note : undefined) })),
    onMove: (key: string, dir: -1 | 1) => {
      const keys = sections.map((s) => s.key);
      const i = keys.indexOf(key);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= keys.length) return;
      [keys[i], keys[j]] = [keys[j], keys[i]];
      // The other arrangement keeps the order it was given.
      update((l) => ({ order: [...keys, ...l.order.filter((k) => !keys.includes(k))] }));
    },
    onHide: (keys: string[]) => update((l) => ({ hidden: [...l.hidden, ...keys] })),
    onGift: (keys: string[], gift: boolean) => update((l) => ({ gifts: gift ? [...l.gifts, ...keys] : l.gifts.filter((k) => !keys.includes(k)) })),
    onIncludes: (item: string, text: string | undefined) => update((l) => ({ includes: setMapEntry(l.includes, item, text) })),
  };

  // ── The parts the screen's shell draws (2026-11-11, the "Outputs and 3D Drawers" board): the pages
  // on the light table, the controls as end-panel groups, share / download / print at the foot ──
  const issuedOn = issued ? new Date(issued.issuedAt).toLocaleDateString("he-IL") : "";
  const status = statusOf(!!issued, drawingChanged, layoutChanged, issuedOn);
  const working = busy === "issue" ? "מפיק את ההצעה…" : busy === "pdf" ? "מכין PDF…" : busy === "mail" ? "שולח את המייל…" : busy === "print" ? "מכין להדפסה…" : null;
  // A quote opened from a couple's inquiry holds typed lines and no drawing yet (lib/inquiries): it is one.
  const empty = allRaw.length === 0;
  const off = !event || !!busy || empty || !loaded;
  const foot: DocParts["foot"] = {
    info: working ?? (loaded ? null : "טוען את ההצעה…") ?? notice?.text ?? status.short,
    warn: !working && loaded && (notice ? notice.tone === "warn" : status.warn),
    side: currentVersion !== null ? `גרסה ${currentVersion}` : undefined,
    action: { label: working ?? "שיתוף PDF", say: working ?? (notice?.kept && !readyFile ? undefined : notice?.button), icon: Share2, onClick: share, disabled: off, title: "מפיק את ההצעה, חותם את גרסת העיצוב ופותח את חלון השיתוף" },
    extras: [
      { label: "הורדת PDF", icon: Download, onClick: download, disabled: off },
      { label: "הדפסה", icon: Printer, onClick: print, disabled: off },
    ],
    second: mail?.enabled ? { label: "שליחה במייל", icon: Mail, onClick: () => setMailing(true), disabled: off, title: "מפיק את ההצעה ושולח אותה ללקוח כקובץ PDF" } : undefined,
  };

  // The rail's line under "הצעת מחיר" — kept by the screen while another document is open.
  const railKey = `${status.rail}|${status.warn}`;
  useEffect(() => {
    onStatus?.({ meta: status.rail, warn: status.warn });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [railKey]);

  if (empty) {
    // eslint-disable-next-line react-hooks/refs -- the parts carry event handlers (share, print), called on a press, never while rendering
    return children({
      pages: (
        <div className="bg-canvas px-10 py-20 text-center shadow-lifted" style={{ width: "210mm" }}>
          <p className="text-sm text-ink-soft">עדיין אין פריטים בעיצוב.</p>
          <BackToStudio meeting={meeting} className="mt-3 inline-block text-sm" />
        </div>
      ),
      groups: [],
      foot,
    });
  }

  const missing = missingDetails(settings);
  // A couple's pick that was drawn since: in the drawing's lines and in the typed ones, so charged twice.
  const drawn = new Set(raw.flatMap((s) => s.lines.map((l) => l.productId)));
  const twice = new Set(layout.extras.filter((e) => e.productId && drawn.has(e.productId)).map((e) => e.id));
  // …and one whose catalog row has no price: it stands at 0 until one is typed.
  const bare = layout.extras.filter((e) => e.productId && !e.price).length;
  const todo: { text: string; href?: string; link: string }[] = [
    ...(twice.size > 0 ? [{ text: twice.size === 1 ? "פריט אחד גם בשרטוט וגם בתוספות, ומחויב פעמיים" : `${twice.size} פריטים גם בשרטוט וגם בתוספות, ומחויבים פעמיים`, link: "" }] : []),
    ...(bare > 0 ? [{ text: bare === 1 ? "פריט אחד בתוספות בלי מחיר" : `${bare} פריטים בתוספות בלי מחיר`, link: "" }] : []),
    ...(!event?.eventType ? [{ text: "סוג האירוע לא צוין", href: event && !meeting ? `/dashboard?event=${event.id}` : undefined, link: "לפרטי האירוע" }] : []),
    ...(figures.unpriced > 0 ? [{ text: `${figures.unpriced} פריטים ללא מחיר (או מחיר חלקי)`, href: meeting ? undefined : "/catalog", link: "לקטלוג" }] : []),
    ...(settings && !settings.quoteTerms ? [{ text: "לא הוגדרו תנאי הצעה", href: meeting ? undefined : "/settings#quote", link: "להגדרות ↗" }] : []),
  ];
  const byCategory = layout.arrange === "categories";
  const priceModes = PRICE_MODES.map((m) => [m.id, m.id === "sections" && byCategory ? "לפי קטגוריה" : m.label] as const);
  const priceLabel = priceModes.find(([id]) => id === layout.priceMode)?.[1] ?? "";
  const extrasSum = layout.extras.reduce((n, e) => n + (e.price || 0), 0);
  const texts = [layout.concept.trim() && "קונספט", layout.paletteNote.trim() && "פלטה", layout.closing.trim() ? "ברכה אישית" : "ברכת ברירת מחדל"].filter(Boolean).join(" · ");

  // The draft's own controls: locked (a disabled fieldset) until the draft is on screen, and while a
  // press is issuing and building the PDF, so what is issued is what the pages show (PR #104 QA).
  const locked = !loaded || !!busy;
  const draftControls = (node: ReactNode) => (
    <fieldset disabled={locked} aria-busy={!loaded} className="m-0 min-w-0 border-0 p-0">
      {node}
    </fieldset>
  );

  const groups: PanelGroup[] = [
    ...(todo.length
      ? [
          G(
            "missing",
            TriangleAlert,
            "חסר בהצעה",
            todo.length === 1 ? "דבר אחד" : `${todo.length} דברים`,
            <div className="flex flex-col gap-2">
              {todo.map((t) => (
                <GroupLine key={t.text} action={t.href ? <Link href={t.href} className="inline-flex min-h-6 items-center hover:text-accent-hover">{t.link}</Link> : undefined}>
                  <span className="nums">{t.text}</span>
                </GroupLine>
              ))}
            </div>,
            true,
          ),
        ]
      : []),
    G(
      "price",
      Banknote,
      "מחירים",
      <span className="nums">{`${priceLabel} · ${formatPrice(figures.total)}`}</span>,
      draftControls(
        <div className="flex flex-col gap-3.5">
          {/* By category is chosen to show each item with its price, so it opens that way; the price mode
              stays the designer's to change after. */}
          <Segmented<QuoteArrange>
            label="סידור הפריטים"
            value={layout.arrange}
            options={ARRANGES.map((a) => [a.id, a.label] as const)}
            onChange={(arrange) => arrange !== layout.arrange && update(arrange === "categories" ? { arrange, priceMode: "itemized" } : { arrange })}
          />
          <Segmented<PriceMode> label="הצגת מחירים ללקוח" value={layout.priceMode} options={priceModes} onChange={(priceMode) => update({ priceMode })} />
          <div>
            <NumberField
              label="מחיר סופי ללקוח"
              min={0}
              decimals={0}
              hideZero
              value={layout.finalPrice ?? 0}
              placeholder={figures.catalogSum.toLocaleString("he-IL")}
              onChange={(v) => update({ finalPrice: v > 0 ? v : null })}
              commitOnBlur
            />
            <p className="nums mt-1 text-caption text-muted">
              לפי מחירון: {formatPrice(figures.catalogSum)}
              {settings && (settings.pricesIncludeVat ? " · כולל מע״מ" : " · לפני מע״מ")}
              {layout.finalPrice !== null && (
                <button type="button" onClick={() => update({ finalPrice: null })} className="ms-2 text-accent hover:underline">
                  חזרה למחירון
                </button>
              )}
            </p>
          </div>
          <SwitchRow
            checked={layout.priceMode !== "total" || layout.showDiscount}
            onChange={(showDiscount) => update({ showDiscount })}
            disabled={layout.priceMode !== "total" || figures.discount <= 0}
            label="הצגת ההנחה ללקוח"
            hint={
              layout.priceMode !== "total"
                ? "כשמוצגים מחירים, ההפרש מהמחירון מודפס תמיד - כדי שהסכומים יסתכמו."
                : figures.discount > 0
                  ? `הנחה של ${formatPrice(figures.discount)} מהמחירון.`
                  : "אין הנחה - המחיר הסופי שווה למחירון או גבוה ממנו."
            }
          />
        </div>,
      ),
    ),
    ...(hasSettings
      ? [
          G(
            "table-sets",
            UtensilsCrossed,
            "כלי שולחן",
            setsQuoted === "sets" || setsQuoted === "both" ? "מוצגים" : "מפיות בלבד",
            draftControls(
              <SwitchRow
                checked={setsQuoted === "sets" || setsQuoted === "both"}
                onChange={(sets) => update({ sets })}
                label="שאר כלי השולחן בהצעה"
                hint="המפיות מופיעות תמיד בשורה משלהן, עם הצבע. כבוי - שאר הכלים לא מופיעים ולא נספרים במחיר."
              />,
            ),
          ),
        ]
      : []),
    G(
      "sketch",
      PencilRuler,
      "סקיצה",
      sketches.length === 0 ? "אין מה לשרטט" : layout.sketch ? (sketches.length > 1 ? `מוצגת · ${sketches.length} אזורים` : "מוצגת") : "לא מוצגת",
      draftControls(
        <SwitchRow
          checked={layout.sketch}
          onChange={(sketch) => update({ sketch })}
          disabled={sketches.length === 0}
          label="סקיצה של האולם"
          hint={sketches.length ? "תוכנית ההצבה מתוך העיצוב - שולחנות, במה ובר, בלי מידות ובלי מחירים." : "אין עדיין מה לשרטט."}
        />,
      ),
    ),
    G(
      "text",
      Type,
      "טקסטים",
      texts,
      draftControls(
        <div className="flex flex-col gap-3">
          <TextField
            label="הקונספט"
            multiline
            rows={4}
            value={layout.concept}
            onChange={(concept) => update({ concept })}
            placeholder="למשל: ערב רך בגווני שמנת וורוד עתיק, עם ירוק מרווה שמחבר בין האולם לגן…"
          />
          <TextField
            label="חומרים ופלטה - שורה אחת"
            multiline
            rows={2}
            value={layout.paletteNote}
            onChange={(paletteNote) => update({ paletteNote })}
            placeholder="למשל: כל הפרחים בגווני שמנת-לבן עם נגיעות ירוק עדין"
          />
          <TextField label="ברכת סיום" multiline rows={2} value={layout.closing} onChange={(closing) => update({ closing })} placeholder={DEFAULT_CLOSING} />
          <p className="text-xs leading-relaxed text-muted">
            גווני האירוע וסוג האירוע נקבעים בפרטי האירוע{(event?.shades?.length ?? 0) === 0 && " - כרגע הפלטה נלקחת מהפריטים שבעיצוב"}.
          </p>
        </div>,
      ),
    ),
    G(
      "extras",
      ListPlus,
      "תוספות",
      layout.extras.length ? <span className="nums">{`${layout.extras.length} ${layout.extras.length === 1 ? "שורה" : "שורות"} · ${formatPrice(extrasSum)}`}</span> : "אין",
      draftControls(<QuoteExtras extras={layout.extras} twice={twice} onChange={(extras) => update({ extras })} />),
    ),
    ...(hiddenCount > 0
      ? [
          G(
            "hidden",
            EyeOff,
            "שורות מוסתרות",
            <span className="nums">{hiddenCount}</span>,
            draftControls(
              <GroupLine
                action={
                  <button type="button" onClick={() => update({ hidden: [] })} className="inline-flex items-center gap-1.5 hover:text-accent-hover">
                    <Eye className="h-3.5 w-3.5" strokeWidth={2} />
                    החזרת הכול
                  </button>
                }
              >
                <span className="nums">{hiddenCount === 1 ? "שורה אחת מוסתרת מהלקוח" : `${hiddenCount} שורות מוסתרות מהלקוח`}</span>
              </GroupLine>,
            ),
          ),
        ]
      : []),
    ...(settings
      ? [
          G(
            "studio",
            Building2,
            "פרטי הסטודיו",
            missing.length ? `חסרים ${missing.length}` : "מלאים",
            <>
              {issuer?.entityId && (
                <p className="mb-3 text-xs leading-relaxed text-ink-soft">
                  ההצעה מופקת בשם <strong className="font-semibold text-ink">{issuer.name}</strong>, הישות שנבחרה למתחם. השם, המספר והכתובת שלה מחליפים את פרטי העסק בכותרת.
                </p>
              )}
              <QuoteStudioDetails settings={settings} onChange={setSettings} readOnly={!owner} />
            </>,
            missing.length > 0,
          ),
        ]
      : []),
  ];

  const lastMail = issued?.emailed.at(-1);
  // eslint-disable-next-line react-hooks/refs -- as above: handlers, not reads
  return children({
    pages: (
      <>
        {editing && plan.access === "denied" && (
          <div className="no-print" style={{ width: "210mm" }}>
            <VenueAccessNotice tone="measure" />
          </div>
        )}
        <QuoteDocument
          pagesRef={pagesRef}
          settings={printed}
          event={event}
          venueName={venueName}
          layout={layout}
          sections={sections}
          figures={figures}
          photosOf={photosOf}
          pagePhoto={pagePhoto}
          palette={palette}
          seating={seating}
          sketches={sketches}
          reference={reference}
          issuedAt={reference ? (issued?.issuedAt ?? null) : null}
          edit={editing && loaded ? edit : undefined}
        />
        {mailing && mail && <QuoteEmailDialog addresses={mail.addresses} replyTo={mail.replyTo} studioName={settings?.businessName ?? ""} busy={working} onSend={sendMail} onClose={() => setMailing(false)} />}
      </>
    ),
    lead: (
      <p className={"flex items-start gap-1.5 px-4 pb-3 text-[13px] leading-snug " + (status.warn ? "text-warn-ink" : "text-muted")}>
        {status.warn ? <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} /> : issued ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={2.5} /> : null}
        <span>
          {status.long}
          {lastMail && (
            <span className="block break-words text-muted">
              נשלחה במייל אל <bdi dir="ltr">{lastMail.to}</bdi> · <span className="nums">{new Date(lastMail.at).toLocaleDateString("he-IL")}</span>
            </span>
          )}
          {portal === "shown" && <span className="block text-muted">הלקוחות רואים בפורטל את ההצעה האחרונה שנשלחה.</span>}
          {portal === "hidden" && (
            <span className="mt-1 block text-ink-soft">
              הלקוחות לא רואים את ההצעה באזור שלהם, ולכן לא יכולים לאשר אותה שם.{" "}
              <button type="button" disabled={showing === "saving"} onClick={() => void showInPortal()} className="font-bold text-accent hover:text-accent-hover disabled:opacity-50">
                {showing === "saving" ? "פותח…" : "להציג להם"}
              </button>
              {showing === "failed" && (
                <span role="alert" className="block font-semibold text-alert-ink">
                  ההצעה לא נפתחה להם. אפשר לנסות שוב.
                </span>
              )}
            </span>
          )}
        </span>
      </p>
    ),
    after: <p className="border-t border-border-soft px-4 py-3 text-xs leading-relaxed text-muted">כותרות, הערות, תמונות וסדר - בכלים שמעל כל {byCategory ? "קטגוריה" : "אזור"} בעמוד. מתנה או הסתרה - ב״…״ שליד כל שורה, ומה הפריט כולל - בעיפרון שליד השם.</p>,
    groups,
    foot,
    defaultOpen: ["missing", "price"],
  });
}

/** Where the quote stands, in three lengths: the panel's line, the foot's, the rail's. */
export function statusOf(issued: boolean, drawingChanged: boolean, layoutChanged: boolean, on: string): { long: string; short: string; rail: string; warn: boolean } {
  if (!issued) return { long: "טיוטה - טרם נשלחה ללקוח.", short: "טיוטה · טרם נשלחה", rail: "טיוטה · טרם נשלחה", warn: false };
  if (drawingChanged) return { long: `העיצוב השתנה מאז ההצעה ששלחת (${on})`, short: "העיצוב השתנה מאז ההצעה", rail: "העיצוב השתנה מאז", warn: true };
  if (layoutChanged) return { long: `יש שינויים בהצעה שטרם נשלחו (נשלחה ${on})`, short: "טיוטה · שינויים שטרם נשלחו", rail: "שינויים שטרם נשלחו", warn: true };
  return { long: `נשלחה ${on} · תואמת לעיצוב הנוכחי`, short: `נשלחה ${on} · תואמת לעיצוב`, rail: `נשלחה ${on}`, warn: false };
}

