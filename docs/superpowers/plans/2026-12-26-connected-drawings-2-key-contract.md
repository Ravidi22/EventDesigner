# Connected drawings 2: one key contract for every drawing tool (EVE-156), implementation plan

**Goal:** every point-by-point drawing tool in spec §7.1 answers the keys of the §6 table the same way. Backspace removes the last point, and so does Ctrl+Z while the drawing is open. Digits open the length box, Enter lays the point and Tab moves to the angle, on /halls too. The /halls trace finishes on a double-click and refuses a self-crossing close. Escape drops the typed digits first, then the drawing in progress, then the tool. A click within 16 px of the first point closes an area, everywhere.

**Spec:** [docs/superpowers/specs/2026-11-20-connected-drawings-design.md](../specs/2026-11-20-connected-drawings-design.md) §6 (the table), §7.1 (the audit), §10 step 2. EVE-155 (join points) is on master. Not here: add or remove a point on a side (§5.1, step 1), the close along any border and grow (EVE-157), staying joined (EVE-158).

## Global constraints

- Worktree `.claude/worktrees/eve-156`, branch `feat/2026-12-26-eve-156-key-contract` from `origin/master`.
- The decision is pure and checked: `lib/studio/draw-keys.ts` (`drawKey`, `entryKey`, `CLOSE_PX`), `check:draw-keys`.
- No state per pointer move. Every gesture through `startPointerGesture` (nothing new is dragged). A key a field or a dialog over the plan owns stays theirs (`isTypingTarget`, `keyIsDialogs`).
- No migration, no server action. Hebrew copy without em-dashes, no gendered address. LF, no prettier.

## The table, tool by tool (what changes)

| # | Tool (§7.1) | Backspace / Ctrl+Z | Typed box | Close / finish | Escape |
| --- | --- | --- | --- | --- | --- |
| 1 | /halls walls | the run's last click is undone and the run goes on from the corner before; at the run's first corner it ends | reachable (PlanCanvas's box keyed on `drawAnchor`, not on its own outline) | a double-click ends the run (§6 "End an open line") | the run, then the walls tool (back to select) |
| 2 | /halls trace | the last point goes | reachable | double-click finishes; `closeRefusal` (3 distinct points, no crossing) refuses with its hint, for Enter and the click on the first point too | the points (the trace stays armed), then the trace tool |
| 3 | /halls "עריכת הקווים" | n/a (editing, not drawing) | n/a | n/a | unchanged |
| 4, 6 | rod / LED / canopy (RodDrawPane) | Ctrl+Z added | Tab gives the angle | unchanged (16 px already) | digits, then the posts, then the tool |
| 5 | studio stage area tool | Ctrl+Z added | Tab gives the angle while a length or angle is typed; otherwise Tab stays EVE-66's flip | 16 px (was 10) | digits, then the corners, then the tool |
| 6 | sail / swag | Ctrl+Z added | none (a tie is where it is tied, unchanged) | unchanged | as 4 |
| 7, 8 | shape editor תוכנית / חזית | Backspace bound (`removeLastVertex`), Ctrl+Z through PlanCanvas | the box's Escape and Enter no longer fall through to PlanCanvas's own (they cancelled the drawing / closed the outline) | unchanged (16 px) | digits, then the points (the drawing stays on), then the tool (the modal's cascade) |
| 9 | tape | n/a | n/a | n/a | unchanged |

## Decisions (engineering, taken here)

- **K1. The box speaks the canvas's unit.** /halls lengths are metres by the repo rule, so its box is in metres; the studio, rods and the catalog stay centimetres. The spec's "cm box" is the studio's and the catalog's.
- **K2. A wall run's Backspace is an undo of that click.** Each click of the run records the plan it left. Backspace or Ctrl+Z calls the history's undo only if the plan is still exactly that one (nothing else changed since), and steps the run back to the corner before. If something else changed (a room named in between), the run steps back without undoing, so nothing unrelated is undone.
- **K3. Ctrl+Z while a drawing is open is caught in the capture phase** by the tool, and the hosts' history listeners skip a key already handled (`defaultPrevented`). Redo keys stay the host's.
- **K4. Ctrl+Z with digits typed drops the digits** (the last thing done), then points.
- **K5. The trace's refusal uses the shape editor's words** (`closeRefusal`), so one message says why everywhere.
- **K6. Tab in the stage tool:** while a length or an angle is typed, Tab moves between the two fields; with nothing typed, Tab is EVE-66's flip when a close is offered, else the page's.
- **K7. The typed angle** is the canvas's existing convention (`wallAngleDeg` / `endpointFromLengthAngle`), as PlanCanvas's box already reads it. An angle without a length takes the pointer's distance.

## Tasks

1. `lib/studio/draw-keys.ts` + `check:draw-keys`: failing check first (the table, the entry reducer, `CLOSE_PX`), then the module.
2. PlanCanvas: `onRemoveLastVertex`, box keyed on `drawAnchor`, Escape and Enter honour `defaultPrevented`, Escape asks `drawKey`, `onAddVertex(p, clicks)`; use-history and use-outline-editor skip a handled key.
3. /halls: the trace (pop, double-click, refusal, Escape order) and the walls run (K2, double-click ends, Escape order).
4. Shape editor: Backspace bound, Escape clears points first (`clearDrawing`).
5. Stage tool and RodDrawPane: Ctrl+Z, Tab angle, Escape order, 16 px.
6. Typecheck, lint, `npm run checks`, a headless look, docs (`docs/decisions/plan-canvas.md` entry + one rule line), PR.
