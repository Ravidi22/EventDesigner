"use client";
// A picture's height ÷ its width, read in the browser before it is uploaded — what a rug's print
// (lib/studio/rug-print.ts) keeps its proportion by. 1 when the browser cannot read it.
export async function pictureAspect(file: File): Promise<number> {
  try {
    const bitmap = await createImageBitmap(file);
    const aspect = bitmap.width > 0 ? bitmap.height / bitmap.width : 1;
    bitmap.close();
    return Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  } catch {
    return 1;
  }
}
