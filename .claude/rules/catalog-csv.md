---
paths:
  - "lib/catalog/csv*"
  - "lib/csv-cell.ts"
  - "lib/account/export-csv*"
  - "app/(app)/catalog/first-catalog.tsx"
  - "app/(app)/catalog/catalog-screen.tsx"
---

# Sheets in and out (CSV)

Why: docs/decisions/catalog.md under the same title. Checks: `check:csv`, `check:export-csv`.

- **A catalog can start from a file (2026-12-29, EVE-44).**
  - A picked file is read only through `readCsvFile` (size, .xlsx, empty, columns, line count, UTF-8 or windows-1255), then `parseCsvImport`; every refusal is a sentence, never a throw.
  - `IMPORT_MAX_ROWS` / `IMPORT_MAX_BYTES` keep the request under Next's 1 MB server action: raise neither without `check:csv`'s biggest-file case. `writeNewProducts` holds the row limit too.
  - "נוספו N" is said only when `importMany` answers true.
  - `csvTemplate` is generated, never a file in public/. A supplier's has no stock column (a supplier's catalog keeps no count, EVE-192).
  - A sheet that holds anybody's words writes its cells through `csvField` / `defused` (lib/csv-cell.ts); the import undoes it with `undefused`.
  - Crew gets no picker, no template and no import (`canEdit`); the server's refusal is `catalogActor()`.
