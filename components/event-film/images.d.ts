// What an imported picture is. Next writes this same line into next-env.d.ts, but that file is not committed,
// so a fresh checkout (CI's typecheck, which runs before any build) would not know a .webp from a typo.
/// <reference types="next/image-types/global" />
