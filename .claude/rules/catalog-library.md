---
paths:
  - "lib/catalog/library*"
  - "lib/catalog/use-library.ts"
  - "app/(app)/catalog/editor/library-*"
  - "lib/db/isolation/cases/studio.ts"
---

# The library of saved shapes and finishes

**THE LIBRARY — saved shapes and finishes (2026-12-18, Plan 8).** Long form: `docs/decisions/catalog-shapes-and-editor.md`.
- Geometry, never a gallery key: a saved form is its points (fractions of the part's envelope), so it fits any part of its family.
- Offered only where `formFromLibrary` keeps geometry (the target's own cleaner); a part never offers what does nothing.
- Copied, never linked: a pick becomes the part's own drawing, "משלכם"; renaming or deleting an entry never changes an item.
- A strand brings its stones: fresh ids, `customId`s remapped, an identical stone reused, never past 24 ("אפשר עד 24 אבנים משלכם בפריט", nothing written).
- Files: owned URLs only, on save and on read (map files, then clean, then clean again); a delete never removes a file.
- Writes need `ROLE_CAPABILITIES.catalog` (they throw otherwise); reads are for every member.
- At most 400 per org, a name 60 characters, `data` 64 KB measured in UTF-8 bytes (`libraryDataBytes`, client and server alike).
- Not on the build sheet, the quote, the outputs or the client's 3D. A new library action needs its case in `lib/db/isolation/cases/studio.ts`.
