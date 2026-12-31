// The quote as a FILE — built in the browser, handed to the OS share sheet.
//
// ADR-9 said every PDF comes out of `window.print()`, and on a computer the crew's sheets still do. A
// quote is different: it is SENT, usually from a phone, usually into WhatsApp, and the print dialog
// hands back nothing that can be sent. So the quote's pages — the same A4 boxes the screen shows
// and the printer prints (./quote-document.tsx) — are photographed one by one (html-to-image) and
// bound into a PDF (pdf-lib), all on the device. No server renders anything, which was the whole
// point of ADR-9 (no Chromium in the monthly bill), so that decision stands; this is its amendment.
// The crew's sheets take the same path when they are shared, and always on an iPhone (EVE-222).
//
// What it costs, said once: the PDF's text is part of a picture — it cannot be selected or searched —
// and a five-page quote with photographs is a couple of megabytes. Vector PDF libraries were the
// alternative and every one of them gets Hebrew wrong: mixed Hebrew and numbers come out reversed.
//
// ⚠ Photographs must be readable by this page's scripts: a photo served from another origin (the R2
// bucket's public domain) needs a CORS rule allowing GET from the app's origin, or it is captured
// as an empty box. The local file driver is same-origin and needs nothing.

import { saveFile } from "@/lib/ui/save-file";
import { sameOriginUrl } from "@/lib/files/keys";
import { cutPages, type Block, type Heading } from "@/lib/outputs/cut-pages";

/** A4 in PDF points. */
const A4_PT: [number, number] = [595.28, 841.89];

/** Anything carrying this attribute is on the screen to edit the quote and never in the file. */
export const NO_CAPTURE = "data-no-capture";

const BLANK_PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/** On a sheet as tall as its content (packing list, setup sheet, a booklet's schedules): in a file it is
 *  cut into pages of `flow`'s height. */
export const FLOW_SHEET = "data-flow-sheet";

/** On the pages' parent while they are photographed: globals.css puts away there what paper does not show. */
const CAPTURING = "data-capturing";

const MM = 96 / 25.4;

/** Where an element stands in its sheet, in the sheet's own px (it may be drawn scaled). */
function placeIn(sheet: HTMLElement): (el: Element) => Block {
  const box = sheet.getBoundingClientRect();
  const scale = box.height / sheet.offsetHeight || 1;
  return (el) => {
    const r = el.getBoundingClientRect();
    return { top: (r.top - box.top) / scale, bottom: (r.bottom - box.top) / scale };
  };
}

/** The column headings of the sheet's tables, for the pages a table runs on to. */
function headingsOf(sheet: HTMLElement): Heading[] {
  const at = placeIn(sheet);
  return [...sheet.querySelectorAll("table")].flatMap((table) => (table.tHead ? [{ ...at(table.tHead), until: at(table).bottom }] : []));
}

/** What a cut must not go through, in the sheet's own px: a row, a
 *  line, whatever CSS keeps in one piece on paper, and a heading with the first row under it. */
function blocksOf(sheet: HTMLElement, capacity: number): Block[] {
  const at = placeIn(sheet);
  const walk = (el: Element): Block[] => {
    const block = at(el);
    if (block.bottom === block.top) return [];
    const whole = !el.children.length || el.matches("tr, li, p, header, footer, svg, img") || getComputedStyle(el).breakInside === "avoid";
    if (whole && (block.bottom - block.top <= capacity || !el.children.length)) return [block];
    if (!el.matches("section, table") || el.children.length < 2) return [...el.children].flatMap(walk);
    const head = at(el.children[0]);
    const [first, ...rest] = [...el.children].slice(1).flatMap(walk);
    if (!first) return [head];
    return [{ top: Math.min(head.top, first.top), bottom: Math.max(head.bottom, first.bottom) }, ...rest];
  };
  const all = [...sheet.children].flatMap(walk);
  // The foot of the sheet goes with what is above it: a page that holds nothing else is a wasted page.
  const [last, foot] = all.slice(-2);
  if (foot && sheet.lastElementChild?.matches("footer") && foot.bottom - last.top <= capacity) all.splice(-2, 2, { top: last.top, bottom: foot.bottom });
  return all;
}

/** How far a sheet a little taller than its page is drawn smaller to stay ONE page (the setup sheet is
 *  "עמוד אחד"), as a print engine shrinks a page that is a little too wide. */
const SMALLEST = 0.85;

/** The largest canvas an iPhone gives, in pixels, with a little to spare. */
const CANVAS_PX = 16_000_000;

/** What Safari gets wrong in a photographed page, put right while it is taken: a box as wide as its own
 *  text comes out a hair narrower and a one-line heading breaks in two, and a rule thinner than a pixel
 *  is not drawn at all. Returns what puts it back. */
function steady(pages: HTMLElement[]): () => void {
  const was: [HTMLElement, string | null][] = [];
  const thin: [HTMLElement, string[]][] = [];
  const lines: HTMLElement[] = [];
  const range = document.createRange();
  for (const el of pages.flatMap((p) => [...p.querySelectorAll<HTMLElement>("*")])) {
    if (!(el instanceof HTMLElement)) continue;
    const css = getComputedStyle(el);
    // Asked for (its own style) or computed: at three pixels to one, 0.5px is computed as 0.333px or as 0.
    const thinner = (px: string) => parseFloat(px) > 0 && parseFloat(px) < 1;
    const sides = ["top", "right", "bottom", "left"].map((s) => `border-${s}-width`).filter((w) => thinner(el.style.getPropertyValue(w)) || thinner(css.getPropertyValue(w)));
    if (sides.length) thin.push([el, sides]);
    if ([...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) {
      range.selectNodeContents(el);
      const boxes = [...range.getClientRects()].filter((b) => b.width > 0);
      // One line: every piece of it overlaps the first.
      if (boxes.length && boxes.every((b) => b.top < boxes[0].bottom && b.bottom > boxes[0].top)) lines.push(el);
    }
  }
  for (const el of new Set([...thin.map(([e]) => e), ...lines])) was.push([el, el.getAttribute("style")]);
  for (const [el, sides] of thin) for (const w of sides) el.style.setProperty(w, "1px");
  for (const el of lines) el.style.whiteSpace = "nowrap";
  return () => {
    for (const [el, style] of was) {
      if (style === null) el.removeAttribute("style");
      else el.setAttribute("style", style);
    }
  };
}

/** A stand-in that names every font the pages use, for `getFontEmbedCSS` to read. It reads an element's own
 *  `fontFamily` before its computed one and never looks inside a drawing, so a face written as
 *  `var(--doc-…)` on a heading, or used only by a plan's labels, was left out of the file. */
function fontsOf(pages: HTMLElement[]): HTMLElement {
  const faces = new Set(pages.flatMap((p) => [p, ...p.querySelectorAll("*")]).map((el) => getComputedStyle(el).fontFamily));
  const names = document.createElement("div");
  for (const face of faces) names.appendChild(document.createElement("span")).style.fontFamily = face;
  names.style.fontFamily = "inherit";
  return names;
}

/** `trueSize`: each page takes its element's own size (a booklet mixes A3 and landscape sheets, all
 *  laid out in real mm — CSS px × 0.75 is points) instead of A4 portrait.
 *  `flow`: the paper a `FLOW_SHEET` is cut to.
 *  `photo`: a lighter photograph of each page, for a file with a size limit (an email's, EVE-64). */
export async function buildQuotePdf(pages: HTMLElement[], fileName: string, meta: { title: string; author?: string; trueSize?: boolean; flow?: { heightMm: number; marginMm: number }; photo?: { pixelRatio: number; quality: number } }): Promise<File> {
  // Loaded on demand: two libraries nobody needs until the moment they share.
  const [{ toCanvas, toJpeg, getFontEmbedCSS }, { PDFDocument }] = await Promise.all([import("html-to-image"), import("pdf-lib")]);
  const filter = (node: HTMLElement) => !(node instanceof Element && node.hasAttribute(NO_CAPTURE));
  // The fonts are embedded once and handed to every page — each call would otherwise re-read and
  // re-inline every @font-face in the document. Read off the pages' common parent, not the first
  // page: a document's faces differ page to page (a studio direction sets its numbers in Plex Mono,
  // its cover in another face), and html-to-image embeds only the faces the node it reads uses.
  const root = pages[0]?.parentElement ?? pages[0];
  const fontEmbedCSS = root ? await getFontEmbedCSS(meta.flow ? fontsOf(pages) : root) : undefined;

  const pdf = await PDFDocument.create();
  // Readers that honour it show this Hebrew title instead of the file name — the one name that
  // survives whatever the share path does to the file's own.
  pdf.setTitle(meta.title, { showInWindowTitleBar: true });
  if (meta.author) pdf.setAuthor(meta.author);
  pdf.setCreator("Eve");

  // Every photo on the page is captured by FETCHING its URL, which the bucket's public domain does
  // not allow a script to do (no CORS header) — each one came out as a blank box. Our own files are
  // pointed at this origin for the capture (the route proxies the bucket) and put back after.
  const swapped: { node: Element; attr: string; was: string }[] = [];
  for (const el of pages) {
    for (const node of el.querySelectorAll("img, image")) {
      const attr = node instanceof HTMLImageElement ? "src" : "href";
      const was = node.getAttribute(attr) ?? "";
      const same = sameOriginUrl(was);
      if (same !== was) {
        swapped.push({ node, attr, was });
        node.setAttribute(attr, same);
      }
    }
  }
  if (meta.flow) root?.setAttribute(CAPTURING, "");
  const release = meta.flow ? steady(pages) : undefined;
  try {
  for (const el of pages) {
    if (meta.flow && el.hasAttribute(FLOW_SHEET) && el.offsetHeight > meta.flow.heightMm * MM + 2) {
      const [w, h, margin] = [el.offsetWidth, meta.flow.heightMm * MM, meta.flow.marginMm * MM];
      const capacity = h - margin * 2;
      const total = el.offsetHeight - margin * 2;
      const inside = (x: Block): Block => ({ top: x.top - margin, bottom: x.bottom - margin });
      const scale = capacity / total >= SMALLEST ? capacity / total : 1;
      const cuts = scale < 1 ? [{ top: 0, bottom: total }] : cutPages(blocksOf(el, capacity).map(inside), total, capacity, headingsOf(el).map((x) => ({ ...inside(x), until: x.until - margin })));
      const heads = new Map<number, HTMLCanvasElement>();
      const add = async (photo: HTMLCanvasElement, tall: number) => {
        const image = await pdf.embedJpg(photo.toDataURL("image/jpeg", 0.88));
        const [pw, ph] = [w * scale * 0.75, tall * scale * 0.75];
        pdf.addPage([w * 0.75, h * 0.75]).drawImage(image, { x: (w * 0.75 - pw) / 2, y: (h - margin) * 0.75 - ph, width: pw, height: ph });
      };
      // One photograph for as many pages as a canvas holds: taking it is the slow part.
      for (let i = 0; i < cuts.length; ) {
        let j = i;
        while (j + 1 < cuts.length && (cuts[j + 1].bottom - cuts[i].top) * w * 4 <= CANVAS_PX) j++;
        const strip = await toCanvas(el, {
          pixelRatio: 2,
          backgroundColor: "#ffffff",
          width: w,
          height: Math.ceil(cuts[j].bottom - cuts[i].top),
          // The whole sheet, slid up under a window as tall as these pages' stretch of it.
          style: { boxShadow: "none", margin: "0", height: `${el.offsetHeight}px`, transform: `translateY(${-(margin + cuts[i].top)}px)` },
          filter,
          fontEmbedCSS,
          imagePlaceholder: BLANK_PIXEL,
          onImageErrorHandler: () => {},
        });
        // A stretch of the strip on white, under the headings it continues when it has any.
        const piece = (part: Block, over?: HTMLCanvasElement) => {
          const photo = document.createElement("canvas");
          const above = over?.height ?? 0;
          const tall = Math.ceil((part.bottom - part.top) * 2);
          photo.width = strip.width;
          photo.height = above + tall;
          const ctx = photo.getContext("2d");
          if (!ctx) throw new Error("no canvas");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, photo.width, photo.height);
          ctx.drawImage(strip, 0, Math.round((part.top - cuts[i].top) * 2), strip.width, tall, 0, above, strip.width, tall);
          if (over) ctx.drawImage(over, 0, 0);
          return photo;
        };
        for (const { head } of cuts)
          if (head && !heads.has(head.top) && head.top >= cuts[i].top && head.bottom <= cuts[j].bottom) heads.set(head.top, piece(head));
        for (const cut of cuts.slice(i, j + 1)) {
          const photo = piece(cut, cut.head && heads.get(cut.head.top));
          await add(photo, photo.height / 2);
          photo.width = 0; // an iPhone counts every live canvas against one limit
        }
        strip.width = 0;
        i = j + 1;
      }
      for (const head of heads.values()) head.width = 0;
      continue;
    }
    const options = {
      pixelRatio: 2,
      quality: 0.88,
      ...meta.photo,
      backgroundColor: "#ffffff",
      width: el.offsetWidth,
      height: el.offsetHeight,
      // The on-screen sheet floats with a shadow; the captured one is just the paper.
      style: { boxShadow: "none", margin: "0" },
      filter,
      fontEmbedCSS,
      // One photo that cannot be fetched (a supplier's URL with no CORS, a dead link) used to reject
      // the whole file with a bare image error event; it is a blank space instead.
      imagePlaceholder: BLANK_PIXEL,
      onImageErrorHandler: () => {},
    };
    let bytes: string | ArrayBuffer;
    if (meta.flow) {
      // A booklet is dozens of pages: each one's canvas is let go before the next is taken.
      const photo = await toCanvas(el, options);
      bytes = photo.toDataURL("image/jpeg", options.quality);
      photo.width = 0;
    } else bytes = await (await fetch(await toJpeg(el, options))).arrayBuffer();
    const image = await pdf.embedJpg(bytes);
    const [w, h]: [number, number] = meta.trueSize ? [el.offsetWidth * 0.75, el.offsetHeight * 0.75] : A4_PT;
    const page = pdf.addPage([w, h]);
    page.drawImage(image, { x: 0, y: 0, width: w, height: h });
  }
  } finally {
    release?.();
    root?.removeAttribute(CAPTURING);
    for (const { node, attr, was } of swapped) node.setAttribute(attr, was);
  }

  const out = await pdf.save();
  return new File([out as BlobPart], fileName, { type: "application/pdf" });
}

/** "הצעת מחיר - בר ונועה - 20-08-26.pdf" — readable in a WhatsApp chat, safe on every filesystem.
 *
 *  Letters, digits, spaces and hyphens only. What else a name can carry is what share paths mangle:
 *  the invisible direction marks a pasted name brings with it, ״ and ׳ (and the ASCII quotes typed
 *  in their place), niqqud, decomposed letters, and the filesystem's reserved characters. Dots stay
 *  out of the date, so the only dot in the name is the one before "pdf". */
export function quoteFileName(client: string | undefined, isoDate: string | undefined, title = "הצעת מחיר"): string {
  const date = isoDate ? isoDate.split("-").reverse().map((p, i) => (i === 2 ? p.slice(2) : p)).join("-") : "";
  const name = [title, client && cleanName(client), date].filter(Boolean).join(" - ");
  return `${name}.pdf`;
}

/** The name a SHARED file travels under. WhatsApp on Windows reads the share sheet's file name as
 *  Latin-1, so a Hebrew one arrives as "×_×¦×¢×ª …" — there it is ASCII, and the PDF's own Hebrew
 *  title (set in `buildQuotePdf`) is what the reader shows. Phones get the Hebrew name. */
function shareName(file: File): string {
  if (typeof navigator === "undefined" || !/Windows/.test(navigator.userAgent)) return file.name;
  const ascii = file.name
    .replace(/[^\x20-\x7E]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s-]+|[\s-]+(?=\.pdf$)/g, "")
    .trim();
  return ascii.length > 4 ? ascii : "Eve.pdf";
}

function cleanName(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[֑-ׇ]/g, "") // niqqud and cantillation
    .replace(/[​-‏‪-‮⁦-⁩﻿]/g, "") // direction marks, zero-width
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type ShareOutcome = "shared" | "downloaded" | "cancelled" | "blocked";

/**
 * Hand the file to the OS share sheet (WhatsApp, mail…), or download it where files cannot be
 * shared (Firefox on a desktop, older browsers).
 *
 * "blocked" is the browser refusing because the click that asked for it was too long ago — building
 * the PDF takes seconds, and Safari wants a share to follow a tap almost at once. The file is ready
 * by then, so the caller offers a second tap that shares instantly.
 */
export async function shareFile(file: File, title: string): Promise<ShareOutcome> {
  const named = shareName(file) === file.name ? file : new File([file], shareName(file), { type: file.type });
  if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [named] })) {
    try {
      // `title` only — a `text` goes out as a SECOND message in WhatsApp, before the file.
      await navigator.share({ files: [named], title });
      return "shared";
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return "cancelled";
      if (name === "NotAllowedError") return "blocked";
      throw e;
    }
  }
  await saveFile(file);
  return "downloaded";
}
