import Image from "next/image";

/** A real screen of the app, taken by day and by night (public/landing, docs/decisions/first-run.md says
 *  how). Both are in the page and the theme shows one; a lazy picture that is not displayed is never
 *  fetched. The figures in it are an invented event, and the caption says so. */
export function Shot({
  name,
  alt,
  caption,
  width,
  height,
  sizes = "(min-width: 1152px) 1104px, 100vw",
  className = "",
}: {
  name: string;
  alt: string;
  caption?: string;
  width: number;
  height: number;
  sizes?: string;
  className?: string;
}) {
  const picture = { alt, width, height, sizes };
  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-lg card">
        <Image {...picture} alt={alt} src={`/landing/${name}-day.webp`} className="theme-light-only block h-auto w-full" />
        <Image {...picture} alt={alt} src={`/landing/${name}-night.webp`} className="theme-dark-only block h-auto w-full" />
      </div>
      {caption && <figcaption className="mt-3 text-caption text-muted">{caption}</figcaption>}
    </figure>
  );
}
