import type { EditorState, Transaction } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";

/** A transaction's meta, by key: prosemirror-state keeps it private, with no way to list it. */
const metaOf = (tr: Transaction): Readonly<Record<string, unknown>> => (tr as unknown as { meta: Record<string, unknown> }).meta;

/**
 * `tr`, made from a document the editor has moved past, as a transaction on `state`: its steps
 * mapped over the transactions applied since (`applied`, oldest first, ending at `state`), as
 * prosemirror-collab's `rebaseSteps` maps a peer's unconfirmed steps over the ones confirmed before
 * them. A step whose place is gone (its text deleted meanwhile) is left out. The selection it set,
 * its stored marks, time, scroll and meta go with it. Null when `applied` doesn't reach back to its
 * document.
 */
export function rebase(tr: Transaction, applied: readonly Transaction[], state: EditorState): Transaction | null {
  const start = applied.findIndex((t) => t.before === tr.before);
  if (start < 0) return null;
  const { steps } = tr;
  // From `tr`'s document back to the one it was made from, then on to `state`'s.
  const mapping = new Mapping();
  for (const step of [...steps].reverse()) mapping.appendMap(step.getMap().invert());
  for (const t of applied.slice(start)) mapping.appendMapping(t.mapping);
  const next = state.tr;
  steps.forEach((step, i) => {
    // The step's own inverse is at `inverse`; what follows it is the way to `next.doc`.
    const inverse = steps.length - 1 - i;
    const mapped = step.map(mapping.slice(inverse + 1));
    // A step that applies mirrors its inverse, so the steps after it map through the pair as through nothing.
    if (mapped && !next.maybeStep(mapped).failed) mapping.appendMap(mapped.getMap(), inverse);
  });
  if (tr.selectionSet) next.setSelection(tr.selection.map(next.doc, mapping));
  if (tr.storedMarksSet) next.setStoredMarks(tr.storedMarks);
  if (tr.scrolledIntoView) next.scrollIntoView();
  next.setTime(tr.time);
  for (const [key, value] of Object.entries(metaOf(tr))) next.setMeta(key, value);
  return next;
}
