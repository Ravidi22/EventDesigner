import type { Product } from "@/lib/catalog/types";
import { AppearancePreview } from "./appearance-preview";
import { CompositionDrawing } from "@/components/composition-drawing";
import { SetDrawing } from "@/components/set-drawing";
import { FadeImg } from "@/components/fade-img";

// The product photo is the card hero. Until the designer uploads one, the card shows the item AS THE
// PLAN DRAWS IT — the table with its chairs, the stage in its decks' timber, the candelabrum with its
// candles, in its own shade — on a tile with the plan's own dotted ground. That is a truer picture of
// the row than the category glyph it replaced (every table in the catalog wore the same table icon),
// and it is the picture the designer will meet on the sketch.
//
// PAPER IN BOTH THEMES (`.paper`, app/globals.css): the drawing is the plan's, and the plan stays
// paper in the dark — its fills and inks are tuned for a light sheet, and on the dark tokens a table
// was a white blob on black. A photo sits on the same paper, so a cut-out on a transparent ground
// reads as it was shot.
export function ProductImage({ product, className = "" }: { product: Product; className?: string }) {
  if (product.imageUrl) {
    // Loads as its card nears the screen and fades in over the inset tile (spec 2026-11-29 §4.5). A
    // photo that will not load (gone from the bucket, a stale URL) gives way to the drawing.
    return (
      <span className={`plan-ground block h-full w-full bg-inset ${className}`}>
        <FadeImg
          src={product.imageUrl}
          alt={product.name}
          className="h-full w-full object-cover"
          fallback={<DrawnProduct product={product} />}
        />
      </span>
    );
  }
  return <DrawnProduct product={product} className={className} />;
}

function DrawnProduct({ product, className = "" }: { product: Product; className?: string }) {
  return (
    <div
      className={`plan-ground flex h-full w-full items-center justify-center bg-inset p-[8%] ${className}`}
      style={{
        backgroundImage: "radial-gradient(var(--color-border) 1px, transparent 1px)",
        backgroundSize: "10px 10px",
      }}
      aria-hidden="true"
    >
      {/* A composite is drawn as its parts standing together — its own box is only their outline. */}
      {product.composition ? (
        <CompositionDrawing composition={product.composition} className="h-full w-full" />
      ) : product.category === "place-settings" && product.appearance?.setting?.pieces.length ? (
        // A set (EVE-147) is drawn as one of its places, laid — its own box is only a cover's size.
        <SetDrawing setting={product.appearance.setting} className="h-full w-full" />
      ) : (
        <AppearancePreview product={product} className="h-full w-full" />
      )}
    </div>
  );
}
