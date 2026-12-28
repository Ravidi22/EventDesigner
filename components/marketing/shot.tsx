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
  phone = "object-center",
  className = "",
}: {
  name: string;
  alt: string;
  caption?: string;
  width: number;
  height: number;
  sizes?: string;
  /** The part a phone keeps: there a whole screen is too small to read, so it is cropped square. */
  phone?: "object-center" | "object-right-top";
  className?: string;
}) {
  // A square cut of a wide picture is as tall as the phone is wide, so it is fetched about 1.6 times wider.
  const picture = { width, height, sizes: `(max-width: 639px) 160vw, ${sizes}` };
  const box = `block h-auto w-full max-sm:aspect-square max-sm:object-cover ${phone}`;
  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-lg card">
        <Image {...picture} alt={alt} src={`/landing/${name}-day.webp`} className={`theme-light-only ${box}`} />
        <Image {...picture} alt={alt} src={`/landing/${name}-night.webp`} className={`theme-dark-only ${box}`} />
      </div>
      {caption && <figcaption className="mt-3 text-caption text-muted">{caption}</figcaption>}
    </figure>
  );
}
