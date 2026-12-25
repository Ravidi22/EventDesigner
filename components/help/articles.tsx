import Link from "next/link";
import { ChevronDown, ChevronLeft } from "lucide-react";
import { ARTICLES, labelled, type Article, type HelpKind } from "@/lib/help/articles";

// The articles of one kind of account, each a native <details>: it opens without a script, and the
// browser's own "find in page" opens the one it finds a word in. The first stands open, so the page shows
// what an article is.
export function HelpArticles({ kind }: { kind: HelpKind }) {
  return (
    <section aria-labelledby="help-articles" className="rounded-md bg-surface shadow-floating">
      <h2 id="help-articles" className="px-5 pt-4 pb-3 text-base font-bold text-ink">
        איך עושים
      </h2>
      <ArticleList kind={kind} />
    </section>
  );
}

/** The articles alone, for a card or a settings panel that has its own heading. `inset` is the side
 *  padding of whatever holds them. */
export function ArticleList({ kind, inset = "px-5" }: { kind: HelpKind; inset?: "px-5" | "px-6" }) {
  return (
    <>
      {ARTICLES[kind].map((a, i) => (
        <details key={a.id} open={i === 0} className="group border-t border-border-soft">
          <summary className={"flex cursor-pointer list-none items-center gap-3 " + inset + " py-3.5 text-[15px] font-semibold text-ink transition-colors hover:bg-accent-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden"}>
            <span className="flex-1">{a.title}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" strokeWidth={2} aria-hidden />
          </summary>
          <Body article={a} inset={inset} />
        </details>
      ))}
    </>
  );
}

function Body({ article: a, inset }: { article: Article; inset: string }) {
  return (
    <div className={"max-w-[68ch] pb-5 text-sm leading-relaxed text-ink-soft " + inset}>
      {a.steps && (
        <ol className="list-decimal space-y-2 ps-5 marker:font-semibold marker:text-accent">
          {a.steps.map((s) => (
            <li key={s} className="ps-1">
              <Labelled text={s} />
            </li>
          ))}
        </ol>
      )}
      {a.body?.map((p) => (
        <p key={p} className="mt-2 first:mt-0">
          <Labelled text={p} />
        </p>
      ))}
      {a.link && (
        <Link href={a.link.href} className="mt-3 inline-flex items-center gap-1 font-semibold text-accent transition-colors hover:text-accent-hover">
          {a.link.label}
          <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
        </Link>
      )}
    </div>
  );
}

function Labelled({ text }: { text: string }) {
  return labelled(text).map((part, i) =>
    part.label ? (
      <strong key={i} className="font-semibold text-ink">
        {part.text}
      </strong>
    ) : (
      part.text
    ),
  );
}
