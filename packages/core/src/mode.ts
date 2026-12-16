import { type Command, type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { definePlugin } from "./builtins";
import { defineCompartment } from "./compartment";
import { type Extension, Priority, union, withPriority } from "./extension";
import { addEffects, defineEffect, effectValues } from "./effect";
import { defineFacet, facets, facetValue } from "./facet";
import { isHistoryTransaction, isRemoteTransaction } from "./remote";

/**
 * What a person may do with the document: `"edit"` it, `"suggest"` changes to it, `"comment"` on
 * it, or `"view"` it.
 */
export type EditorMode = "edit" | "suggest" | "comment" | "view";

/** Lets a local change through in any mode. */
const allowed = defineEffect<true>();

/** Whether `mode` lets the person change the document (directly or as suggestions). */
export const canEditIn = (mode: EditorMode): boolean => mode === "edit" || mode === "suggest";

/**
 * Whether the mode of `state` lets `tr` through. The suggest mode lets every change through here:
 * ProseMirror asks the filters about what a plugin appends before it marks it appended, so this
 * can't tell a block id given to a suggested block from a keystroke. It refuses the person's edits
 * at dispatch instead (`unrecorded`), before plugins append to them. An undo or redo always passes:
 * a history's command refuses to run outside an editable mode, and a binding's undo has written the
 * shared document before it is dispatched, so refusing it then would only part the editor from it.
 */
function allows(state: EditorState, tr: Transaction): boolean {
  const mode = modeOf(state);
  if (mode === "edit" || mode === "suggest" || isAllowedDocChange(tr) || isRemoteTransaction(tr, state) || isHistoryTransaction(tr, state)) return true;
  return !tr.docChanged && !tr.storedMarksSet;
}

/**
 * In the suggest mode, a local edit dispatched as it was made, which no filter recorded as
 * suggestions (`defineSuggestions` marks its record `allowDocChange`): refused. Last of the dispatch
 * filters, so it judges what the others made of the edit.
 */
const unrecorded = (tr: Transaction, state: EditorState): Transaction | null =>
  modeOf(state) === "suggest" && tr.docChanged && !isAllowedDocChange(tr) && !isRemoteTransaction(tr, state) && !isHistoryTransaction(tr, state) ? null : tr;

/** Mark `tr` as the app's own change, which every mode lets through as it is. Returns `tr`. */
export function allowDocChange(tr: Transaction): Transaction {
  return addEffects(tr, allowed.of(true));
}

/** Whether `tr` is marked with `allowDocChange`. */
export const isAllowedDocChange = (tr: Transaction): boolean => effectValues(tr, allowed).length > 0;

/** The filter that keeps each mode's changes, and the view's editable and ARIA attributes. */
const guard = new Plugin({
  filterTransaction: (tr, state) => allows(state, tr),
  props: {
    editable: (state) => canEditIn(modeOf(state)),
    attributes: (state): Record<string, string> => {
      const mode = modeOf(state);
      return canEditIn(mode) ? { "data-mode": mode } : { "data-mode": mode, "aria-readonly": "true", tabindex: "0" };
    },
  },
});

/** The mode; the first by priority wins, and with none it is `"edit"`. */
const modeFacet = defineFacet<EditorMode, EditorMode>({
  combine: (modes) => modes[0] ?? "edit",
  enables: union(definePlugin(guard), withPriority(facets.dispatchFilters.of(unrecorded), Priority.lowest)),
  name: "mode",
});

/** Holds the mode, so `setMode` swaps it while the editor runs. */
const modeCompartment = defineCompartment("mode");

export interface ModeOptions {
  /** What the person may do. Default `"edit"`. */
  mode?: EditorMode | undefined;
}

/** The editor's mode, `"edit"` by default, which `setMode` switches while it runs. */
export function defineMode({ mode = "edit" }: ModeOptions = {}): Extension<never, never> {
  return modeCompartment.of(modeFacet.of(mode));
}

/** Switch to another mode, in a transaction that isn't an edit. Fails when the editor is in `mode`, or has no `defineMode`. */
export const setMode =
  (mode: EditorMode): Command =>
  (state, dispatch) =>
    modeOf(state) !== mode && modeCompartment.swap(modeFacet.of(mode))(state, dispatch);

/** The mode of `state`: `"edit"` unless `defineMode` says otherwise. */
export function modeOf(state: EditorState): EditorMode {
  return facetValue(state, modeFacet);
}

/** Whether the person can change the document in `state`'s mode, directly or as suggestions. */
export const isEditable = (state: EditorState): boolean => canEditIn(modeOf(state));
