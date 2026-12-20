// How the AI tools compare a NAME a person wrote with one in the business's data (PR #91 review): one
// fold for every match, so a check that refuses a name and the lookup that later resolves one can
// never disagree ("פרחי  השרון" with two spaces, or "Flora" against "flora", is the same supplier).
// PURE — no database, no session — so check:mcp-tools tests it directly.

/** A name as the tools compare it: NFKC, lower case, every run of whitespace one space, trimmed. */
export const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/\s+/g, " ").trim();

/** The live supplier that already has this name (folded), other than `exceptId` — or undefined. */
export function supplierNameTaken<T extends { id: string; name: string }>(name: string, list: readonly T[], exceptId?: string): T | undefined {
  const want = fold(name);
  return list.find((s) => s.id !== exceptId && fold(s.name) === want);
}
