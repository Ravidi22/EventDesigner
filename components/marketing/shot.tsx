import Image from "next/image";

/** A real screen or sheet of the app (public/landing; docs/decisions/first-run.md says how they are taken). A
 *  screen is taken by day and by night: both are in the page and the theme shows one, and a lazy picture that
 *  is not displayed is never fetched. A printed document is ivory in both, so it has one (`night={false}`).
 *  `className` sizes the figure; give it an aspect and the picture fills it, cropped at `position`. */
export function Shot({
  name,
  alt,
  width,
  height,
  sizes,
  night = true,
  position = "object-center",
  first = false,
  className = "",
}: {
  name: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  night?: boolean;
  position?: "object-center" | "object-top" | "object-right-top" | "object-bottom";
  /** The picture a page opens on. Only for one with a single face: of a day/night pair the browser would fetch both. */
  first?: boolean;
  className?: string;
}) {
  // A tall cut of a wide picture is shown larger than its box, so a phone fetches about twice the width.
  const picture = { width, height, sizes: className.includes("max-md:aspect") ? `(max-width: 767px) 200vw, ${sizes}` : sizes };
  const box = `block h-full w-full object-cover ${position}`;
  return (
    <div className={className}>
      <Image {...picture} preload={first && !night} alt={alt} src={`/landing/${name}${night ? "-day" : ""}.webp`} className={night ? `theme-light-only ${box}` : box} />
      {night && <Image {...picture} alt={alt} src={`/landing/${name}-night.webp`} className={`theme-dark-only ${box}`} />}
    </div>
  );
}

/** What a full-width picture shows, on the page's gutter: the data in it is an example, and this says so. */
export function Caption({ children }: { children: string }) {
  return <p className="px-(--gutter) pt-3 text-[clamp(0.8125rem,0.75vw,1.0625rem)] text-muted">{children}</p>;
}
