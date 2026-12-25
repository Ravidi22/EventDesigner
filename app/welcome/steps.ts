// The order of /welcome's questions, and which one an address shows (`npm run check:welcome`).

export const STEPS = ["business", "name", "light"] as const;
export type Step = (typeof STEPS)[number];

/** The step `?step=` shows. Never one whose earlier answers are missing: a reload keeps the address and
 *  loses what was typed, and a business must not be opened from a step nobody walked to. */
export function stepShown(asked: string | null, have: { started: boolean; named: boolean }): Step {
  const step = STEPS.find((s) => s === asked) ?? "business";
  if (!have.started) return "business";
  if (step === "light" && !have.named) return "name";
  return step;
}
