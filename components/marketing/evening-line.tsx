import { DEFAULT_RUN } from "@/lib/hosting/types";

const minutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

/** The evening the app offers a new booking (DEFAULT_RUN, lib/hosting), on one line: a step is as wide as
 *  the time until the next one, so a quarter of an hour is seen to be short. From right to left, as it is
 *  read; on a phone it stands. The words alternate above and under the line, because two of the steps are
 *  closer to each other than their names are long. */
export function EveningLine() {
  const steps = DEFAULT_RUN.map((s, i) => ({ ...s, span: i + 1 < DEFAULT_RUN.length ? minutes(DEFAULT_RUN[i + 1].time) - minutes(s.time) : 45 }));
  return (
    <ol className="mt-[clamp(40px,5vw,96px)] flex flex-col px-(--gutter) lg:flex-row lg:pe-0">
      {steps.map((s, i) => (
        <li
          key={s.time}
          style={{ flexGrow: s.span, "--span": s.span } as React.CSSProperties}
          className="relative flex min-w-0 gap-5 border-s-[3px] border-(--word-line) ps-6 max-lg:min-h-[calc(var(--span)*1.35px)] max-lg:pb-6 lg:h-[clamp(240px,20vw,420px)] lg:basis-0 lg:border-s-0 lg:ps-0"
        >
          <span aria-hidden className="absolute inset-x-0 top-1/2 h-[3px] bg-(--word-line) max-lg:hidden" />
          <span aria-hidden className="absolute start-0 top-1/2 h-[17px] w-[17px] -translate-y-[7px] rounded-full bg-ink max-lg:-start-[10px] max-lg:top-[0.35em] max-lg:translate-y-0" />
          <div className={`flex gap-x-5 max-lg:items-baseline lg:absolute lg:start-0 lg:flex-col ${i % 2 ? "lg:top-[calc(50%+28px)]" : "lg:bottom-[calc(50%+24px)]"}`}>
            <time className="nums text-[clamp(1.75rem,1.2rem+1.5vw,3.5rem)] leading-none font-bold text-ink" dir="ltr">
              {s.time}
            </time>
            <span className="text-[clamp(1.0625rem,0.9rem+0.5vw,1.5rem)] whitespace-nowrap text-ink-soft lg:mt-2">{s.label}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
