import type { Extension } from "@editor-components/core";
import { folding as foldingParts, isFolded, toggleFold, toggleFoldAt } from "../collapsible-list/fold";

/**
 * Folding: a toggle (a collapsible list item, a flat list's toggle, a collapsible heading) folds away
 * the blocks under its first line. Which are folded is this editor's own, in its state and never in
 * the document, so folding one never edits the page for others. Every toggle extension adds it; add it
 * alone only for toggles of your own schema.
 */
export function folding(): Extension {
  return foldingParts;
}

/** Whether the toggle at `pos` is folded. */
folding.isFolded = isFolded;

/** Fold or unfold the toggle whose summary holds the cursor: ⌘Enter, a named command. */
folding.toggle = toggleFold;

/** Fold or unfold the toggle at `pos`. */
folding.toggleAt = toggleFoldAt;
