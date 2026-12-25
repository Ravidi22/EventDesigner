import type { CSSProperties, ReactNode } from "react";
import type { OrgKind } from "@/lib/auth/kinds";

// The sheet beside /welcome (DESIGN.md §6): one drawing that ANSWERS. The same hall is read three
// ways, by what the business is — a venue owner's plan (walls, doors, columns, areas, and pencil
// circles where tables may stand), a designer's (the same room dressed), a supplier's (the pieces
// leave the hall and line up on a catalog page). The name is lettered into the title block as it is
// typed, the light comes on in the last step — the sun through the windows on paper, strings of bulbs
// in the dark — and when the business opens, so do the hall's doors.
//
// Pure SVG and CSS (`ws-*`, app/globals.css). Every piece is ONE element in all three readings: only
// its transform and its inks change, so the answer is seen as the same furniture moving, not as a
// second picture. Colours are tokens, so the sheet turns with the theme; what differs by theme is
// `.theme-light-only` / `.theme-dark-only`, right in the first paint. Decorative: aria-hidden, the
// form beside it says everything.

type Pt = readonly [number, number];
type Look = "round180" | "round150" | "square" | "knights" | "sofa" | "bar" | "chuppah" | "tree" | "chandelier";

/** Where each piece stands in the hall, and its place on the catalog page (0–8, reading order; a piece
 *  without one is a second of its kind, and leaves). */
const PIECES: { look: Look; at: Pt; shelf?: number }[] = [
  { look: "round180", at: [138, 160], shelf: 0 },
  { look: "round150", at: [138, 257], shelf: 1 },
  { look: "round180", at: [138, 354] },
  { look: "square", at: [138, 454], shelf: 2 },
  { look: "round180", at: [582, 160] },
  { look: "round150", at: [582, 257] },
  { look: "round180", at: [582, 354] },
  { look: "square", at: [582, 454] },
  { look: "knights", at: [233, 215], shelf: 3 },
  { look: "knights", at: [233, 335] },
  { look: "knights", at: [487, 215] },
  { look: "knights", at: [487, 335] },
  { look: "sofa", at: [233, 468], shelf: 4 },
  { look: "bar", at: [487, 474], shelf: 5 },
  { look: "chuppah", at: [360, 84], shelf: 6 },
  { look: "tree", at: [306, 500], shelf: 7 },
  { look: "tree", at: [414, 500] },
  { look: "chandelier", at: [360, 278], shelf: 8 },
];

const HALL = { x: 80, y: 40, w: 560, h: 500 };
const CELL = { w: HALL.w / 3, h: HALL.h / 3 };
/** The catalog page reads from the right, like the rest of it. */
const shelfAt = (i: number): Pt => [HALL.x + HALL.w - CELL.w * ((i % 3) + 0.5), HALL.y + CELL.h * (Math.floor(i / 3) + 0.5) - 8];

const n = (v: number) => +v.toFixed(2);
const ring = (count: number, r: number, turn = 0): Pt[] =>
  Array.from({ length: count }, (_, k) => {
    const a = (k / count) * Math.PI * 2 + turn;
    return [n(r * Math.cos(a)), n(r * Math.sin(a))] as const;
  });

const seats = (at: readonly Pt[], r = 4.4) => at.map(([x, y]) => <circle key={`${x},${y}`} className="ws-chair" cx={x} cy={y} r={r} />);
/** A flower: a heart and five petals round it. */
const bloom = (x: number, y: number, s = 1): ReactNode => (
  <g key={`${x},${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
    <g className="ws-bloom">
      {ring(5, 4.6).map(([px, py]) => (
        <circle key={`${px},${py}`} cx={px} cy={py} r={2.6} fill="var(--color-accent-line)" />
      ))}
      <circle r={3.4} fill="var(--color-accent)" />
    </g>
  </g>
);

const LOOKS: Record<Look, ReactNode> = {
  round180: (
    <>
      {seats(ring(10, 32))}
      <circle className="ws-top" r={23} />
      {bloom(0, 0)}
    </>
  ),
  round150: (
    <>
      {seats(ring(8, 28))}
      <circle className="ws-top" r={19} />
      {bloom(0, 0, 0.85)}
    </>
  ),
  square: (
    <>
      {seats([-10, 10].flatMap((d): Pt[] => [[d, -29], [d, 29], [-29, d], [29, d]]))}
      <rect className="ws-top" x={-20} y={-20} width={40} height={40} rx={1.5} />
      {bloom(0, 0)}
    </>
  ),
  knights: (
    <>
      {seats([-36, -18, 0, 18, 36].flatMap((y): Pt[] => [[-20, y], [20, y]]))}
      <rect className="ws-top" x={-11.5} y={-46} width={23} height={92} rx={1.5} />
      {[-28, 0, 28].map((y) => bloom(0, y, 0.75))}
    </>
  ),
  sofa: (
    <>
      <rect className="ws-top" x={-34} y={-18} width={68} height={30} rx={7} />
      <path className="ws-line" d="M-27,12 V-9 H27 V12 M0,-9 V12" />
      <circle className="ws-top" cx={0} cy={27} r={8} />
    </>
  ),
  bar: (
    <>
      {seats([-32, -11, 11, 32].map((x): Pt => [x, -19]), 3.8)}
      <rect className="ws-top" x={-44} y={-10} width={88} height={20} rx={10} />
      <path className="ws-line" d="M-34,0 H34" />
    </>
  ),
  chuppah: (
    <>
      <rect className="ws-top" x={-22} y={-22} width={44} height={44} />
      <path className="ws-line" d="M-22,-22 L22,22 M22,-22 L-22,22" />
      {[-22, 22].flatMap((x) => [-22, 22].map((y) => bloom(x, y, 0.95)))}
    </>
  ),
  tree: (
    <>
      <circle className="ws-top" r={17} />
      <path className="ws-line" d={ring(9, 15).map(([x, y]) => `M0,0 L${x},${y}`).join(" ")} />
      <circle className="ws-chair" r={2.6} />
    </>
  ),
  chandelier: (
    <>
      <circle className="ws-ring" r={34} />
      <circle className="ws-ring" r={20} />
      {ring(12, 34).map(([x, y]) => (
        <circle key={`${x},${y}`} className="ws-flame" cx={x} cy={y} r={3} />
      ))}
      {ring(6, 20, 0.26).map(([x, y]) => (
        <circle key={`${x},${y}`} className="ws-flame" cx={x} cy={y} r={2.6} />
      ))}
    </>
  ),
};

/** A line of the drawing that is drawn on once, as the sheet arrives. */
const drawn = (delayMs: number) => ({ pathLength: 1, className: "ws-draw", style: { animationDelay: `${delayMs}ms` } });

const AREAS: { at: Pt; word: string }[] = [
  { at: [360, 88], word: "במה" },
  { at: [360, 283], word: "רחבה" },
  { at: [360, 470], word: "כניסה" },
];

/** The sun through the three windows of the right-hand wall, laid across the floor. */
const SUN = [130, 250, 370].map((y) => `M638,${y} V${y + 62} L250,${y + 150} V${y + 88} Z`);
const STRINGS = [138, 232, 356, 480];

function Plan({ kind, slice }: { kind: OrgKind; slice: boolean }) {
  const { x, y, w, h } = HALL;
  const right = x + w;
  const bottom = y + h;
  // The sheet and the band are both in the page (CSS shows one), so each names its own gradients.
  const id = slice ? "ws-band" : "ws-sheet";
  return (
    <svg
      viewBox={slice ? "60 24 600 330" : "24 16 672 588"}
      preserveAspectRatio={slice ? "xMidYMin slice" : "xMidYMid meet"}
      direction="ltr"
      className="block h-full w-full"
    >
      <defs>
        <clipPath id={`${id}-room`}>
          <rect x={x} y={y} width={w} height={h} />
        </clipPath>
        <linearGradient id={`${id}-sun`} gradientUnits="userSpaceOnUse" x1={right} y1={0} x2={250} y2={0}>
          <stop offset={0} stopColor="var(--color-gold)" stopOpacity={0.42} />
          <stop offset={1} stopColor="var(--color-gold)" stopOpacity={0} />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset={0} stopColor="var(--color-gold)" stopOpacity={0.26} />
          <stop offset={1} stopColor="var(--color-gold)" stopOpacity={0} />
        </radialGradient>
      </defs>

      <rect x={x} y={y} width={w} height={h} fill="var(--color-canvas)" />

      {/* What only a hall has: the stage, the floor, the columns, the windows, the doors. */}
      <g className="ws-hall">
        <rect x={262} y={52} width={196} height={64} fill="var(--color-tray)" stroke="var(--color-ink)" strokeWidth={1.2} {...drawn(500)} />
        <rect x={292} y={210} width={136} height={136} className="ws-floor" />
        <rect x={292} y={210} width={136} height={136} fill="none" stroke="var(--color-ink)" strokeWidth={1.2} {...drawn(650)} />
        {[186, 534].flatMap((cx) => [124, 404].map((cy) => <rect key={`${cx}-${cy}`} className="ws-column" x={cx - 5} y={cy - 5} width={10} height={10} />))}
      </g>

      {/* The light on the floor: the sun through the windows by day, the glow of the strings by night. */}
      <g className="ws-light" clipPath={`url(#${id}-room)`}>
        <g className="theme-light-only" fill={`url(#${id}-sun)`}>
          {SUN.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        <ellipse className="theme-dark-only" cx={360} cy={290} rx={330} ry={290} fill={`url(#${id}-glow)`} />
      </g>

      <g fill="none" stroke="var(--color-ink)">
        <path className="ws-wall" d={`M${x},${bottom} V${y} H${right} V${bottom}`} />
        <path strokeWidth={1.6} d={`M322,${bottom} H${x} V${y} H${right} V${bottom} H398`} {...drawn(0)} />
      </g>
      <g className="ws-hall">
        <path className="ws-wall" d={`M${x},${bottom} H322 M398,${bottom} H${right}`} fill="none" stroke="var(--color-ink)" />
        {[130, 250, 370].map((wy) => (
          <g key={wy}>
            <rect x={right - 4} y={wy} width={8} height={62} fill="var(--color-canvas)" stroke="var(--color-ink)" strokeWidth={1} />
            <path d={`M${right},${wy} v62`} stroke="var(--color-ink)" strokeWidth={0.8} />
          </g>
        ))}
        {/* The doors: shut across the opening until the business opens, then swung in on their hinges. */}
        <path d={`M322,${bottom - 38} A38,38 0 0 1 360,${bottom} M398,${bottom - 38} A38,38 0 0 0 360,${bottom}`} fill="none" stroke="var(--color-faint)" strokeWidth={0.9} strokeDasharray="3 3" />
        <path className="ws-door" style={{ transformOrigin: `322px ${bottom}px` }} d={`M322,${bottom} h37`} />
        <path className="ws-door ws-door-far" style={{ transformOrigin: `398px ${bottom}px` }} d={`M398,${bottom} h-37`} />
      </g>
      {/* On the catalog page there are no doors: the frame closes. */}
      <g className="ws-page" fill="none" stroke="var(--color-border)" strokeWidth={1}>
        <path stroke="var(--color-ink)" strokeWidth={1.6} d={`M316,${bottom} H404`} />
        <path d={`M${x + CELL.w},${y} v${h} M${x + CELL.w * 2},${y} v${h} M${x},${y + CELL.h} h${w} M${x},${y + CELL.h * 2} h${w}`} />
      </g>

      {/* The dimensions. */}
      <g className="ws-dims" stroke="var(--color-faint)" strokeWidth={0.9} fill="var(--color-muted)">
        <path d={`M${x},572 H${right} M${x},565 v14 M${right},565 v14 M52,${y} V${bottom} M45,${y} h14 M45,${bottom} h14`} />
        <g stroke="none" fontSize={11} letterSpacing={2} textAnchor="middle" style={{ fontFamily: "var(--font-label)" }}>
          <text x={360} y={592}>
            24.00 M
          </text>
          <text transform="translate(40 290) rotate(-90)">21.50 M</text>
        </g>
      </g>

      {/* The pieces — the same eighteen in every reading. */}
      {PIECES.map((p, i) => {
        const shelved = kind === "supplier" && p.shelf !== undefined;
        const [px, py] = shelved ? shelfAt(p.shelf!) : p.at;
        return (
          <g key={i} className="ws-in" style={{ animationDelay: `${500 + i * 35}ms` }}>
            <g
              className={`ws-piece ${p.shelf === undefined ? "ws-second" : ""}`}
              style={{ transform: `translate(${n(px)}px, ${n(py)}px) scale(${shelved ? 1.3 : 1})`, "--i": i } as CSSProperties}
            >
              {LOOKS[p.look]}
            </g>
          </g>
        );
      })}

      {/* A hall owner's areas, named on the plan. */}
      <g className="ws-areas" direction="rtl" textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--color-ink)" style={{ fontFamily: "var(--font-sans)" }}>
        {AREAS.map((a) => (
          <text key={a.word} x={a.at[0]} y={a.at[1]}>
            {a.word}
          </text>
        ))}
      </g>

      {/* The catalog page's item numbers. */}
      <g className="ws-page" fontSize={11} letterSpacing={2} fill="var(--color-muted)" textAnchor="middle" style={{ fontFamily: "var(--font-label)" }}>
        {Array.from({ length: 9 }, (_, i) => (
          <text key={i} x={n(shelfAt(i)[0])} y={n(HALL.y + CELL.h * (Math.floor(i / 3) + 1) - 12)}>
            {String(i + 1).padStart(3, "0")}
          </text>
        ))}
      </g>

      {/* The evening's strings of light, over everything. */}
      <g className="theme-dark-only">
        <g className="ws-light ws-strings">
          {STRINGS.map((sy) => (
            <g key={sy}>
              <path d={`M${x},${sy} Q360,${sy + 34} ${right},${sy}`} fill="none" stroke="var(--color-faint)" strokeWidth={0.8} />
              {Array.from({ length: 13 }, (_, k) => {
                const u = (k + 1) / 14;
                const [bx, by] = [n(x + w * u), n(sy + 68 * u * (1 - u))];
                return (
                  <g key={k} className="ws-bulb" style={{ transitionDelay: `${k * 28}ms` }}>
                    <circle cx={bx} cy={by} r={8} fill="var(--color-gold)" opacity={0.16} />
                    <circle cx={bx} cy={by} r={2.6} fill="var(--color-gold)" />
                  </g>
                );
              })}
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}

const KIND_WORD: Record<OrgKind, string> = { studio: "עיצוב אירועים", supplier: "ספק ציוד", venue: "אולם או מתחם" };
const FIG: Record<OrgKind, string> = { venue: "FIG. 01 — HALL PLAN", studio: "FIG. 02 — DRESSED PLAN", supplier: "FIG. 03 — CATALOG SHEET" };

export interface SheetState {
  kind: OrgKind;
  /** The business's name so far; empty = the line is still blank. */
  name: string;
  /** Today, as the server's calendar reads it: "25.12.2026". */
  date: string;
  /** The light is on (the last step, and after it). */
  lit: boolean;
  /** The business has just opened: the doors swing. */
  open?: boolean;
  /** What stands in the title block's state cell: "גיליון חדש", "ממתין לאישור", "פתוח". */
  status: string;
}

/** The sheet as the account screens' drawing (AuthShell `art`). */
export function WelcomeSheet({ kind, name, date, lit, open = false, status }: SheetState) {
  const typed = name.trim();
  return (
    <div aria-hidden data-kind={kind} data-lit={lit || undefined} data-open={open || undefined} className="ws flex h-full flex-col gap-3.5">
      <div className="flex min-h-0 flex-1 flex-col rounded-md bg-tray p-[clamp(16px,2.4vw,36px)]">
        <div className="flex min-h-0 flex-1 flex-col border-[1.5px] border-ink bg-surface">
          <div className="min-h-0 flex-1 p-4">
            <Plan kind={kind} slice={false} />
          </div>
          {/* The title block, as on any drawing: whose it is, what it is, and when. */}
          <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_repeat(3,auto)] border-t-[1.5px] border-ink">
            <div className="min-w-0 px-5 py-3.5">
              <Caption>{kind === "venue" ? "שם המקום" : "שם העסק"}</Caption>
              <SheetName name={typed} />
            </div>
            <Cell label="סוג">{KIND_WORD[kind]}</Cell>
            <Cell label="תאריך">
              <span className="font-mono text-[15px] font-medium" dir="ltr">
                {date}
              </span>
            </Cell>
            <Cell label="מצב">
              <span className="inline-flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full transition-colors duration-300 ${open ? "bg-accent" : "bg-control-line"}`} />
                {status}
              </span>
            </Cell>
          </div>
        </div>
      </div>
      <div dir="ltr" className="fig flex justify-between">
        <span>{FIG[kind]}</span>
        <span>1:100</span>
      </div>
    </div>
  );
}

/** The same sheet on a phone: a band of the drawing over the name, above the question. */
export function WelcomeBand({ kind, name, lit, open = false }: Pick<SheetState, "kind" | "name" | "lit" | "open">) {
  return (
    <div aria-hidden data-kind={kind} data-lit={lit || undefined} data-open={open || undefined} className="ws border-[1.5px] border-ink bg-surface">
      <div className="h-[clamp(84px,15dvh,190px)] overflow-hidden px-2 pt-2">
        <Plan kind={kind} slice />
      </div>
      <div className="flex items-center justify-between gap-3 border-t-[1.5px] border-ink px-3 py-1.5">
        <span className="min-w-0 truncate text-[15px] font-extrabold text-ink">
          {name.trim() ? (
            <>
              {name.trim()}
              <span className="text-accent">.</span>
            </>
          ) : (
            <span className="inline-block w-24 border-b border-dashed border-control-line-hover align-middle" />
          )}
        </span>
        <span className="shrink-0 text-[13px] text-muted">{KIND_WORD[kind]}</span>
      </div>
    </div>
  );
}

const Caption = ({ children }: { children: ReactNode }) => <span className="block text-[13px] leading-snug text-muted">{children}</span>;

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col justify-between border-s border-border px-4 py-3.5">
      <Caption>{label}</Caption>
      <span className="text-[15px] font-bold whitespace-nowrap text-ink">{children}</span>
    </div>
  );
}

/** The name, lettered as it is typed, closed by the wordmark's own plum dot. A blank line until then. */
function SheetName({ name }: { name: string }) {
  if (!name) return <span className="mt-1 flex h-[42px] items-end pb-2"><span className="w-full max-w-[260px] border-b-[1.5px] border-dashed border-control-line-hover" /></span>;
  return (
    <span className={`mt-1 block h-[42px] truncate font-extrabold leading-[42px] text-ink ${name.length > 20 ? "text-h2" : "text-h1"}`} style={{ lineHeight: "42px" }}>
      {name}
      <span className="text-accent">.</span>
    </span>
  );
}
