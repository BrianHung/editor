import { type Command, type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { dispatchFilter, plugins } from "./config";
import { Compartment } from "./config";
import { Facet, type Extension, facetValue, Prec, union } from "./facet";
import { Effect, isUndoRedo, skipHistory } from "./transaction";
import { allowDocChange, bookkeeping, directEdit, isAllowedDocChange, isRemoteTransaction } from "./transaction";

/**
 * What a person may do with the document: `"edit"` it, `"suggest"` changes to it, `"comment"` on
 * it, or `"view"` it.
 */
export type EditorMode = "edit" | "suggest" | "comment" | "view";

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
  if (mode === "edit" || mode === "suggest" || isAllowedDocChange(tr) || isRemoteTransaction(tr, state) || isUndoRedo(tr, state)) return true;
  return !tr.docChanged && !tr.storedMarksSet;
}

/**
 * In the suggest mode, a local edit dispatched as it was made, which no filter recorded as
 * suggestions (`suggestions` marks its record `allowDocChange`): refused. Last of the dispatch
 * filters, so it judges what the others made of the edit.
 */
const unrecorded = (tr: Transaction, state: EditorState): Transaction | null =>
  modeOf(state) === "suggest" && tr.docChanged && !isAllowedDocChange(tr) && !isRemoteTransaction(tr, state) && !isUndoRedo(tr, state) ? null : tr;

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
const modeFacet = Facet.define<EditorMode, EditorMode>({
  combine: (modes) => modes[0] ?? "edit",
  enables: union(plugins.of(guard), Prec.lowest(dispatchFilter.of(unrecorded))),
  name: "mode",
});

/** Holds the mode, so `setMode` reconfigures it while the editor runs. */
const modeCompartment = Compartment.define("mode");

export interface ModeOptions {
  /** What the person may do. Default `"edit"`. */
  mode?: EditorMode | undefined;
}

/** The editor's mode, `"edit"` by default, which `setMode` switches while it runs. */
export function mode({ mode: editorMode = "edit" }: ModeOptions = {}): Extension {
  return modeCompartment.of(modeFacet.of(editorMode));
}

/** Switch to another mode, in a transaction that isn't an edit. Fails when the editor is in `mode`, or has no `mode`. */
export const setMode =
  (mode: EditorMode): Command =>
  (state, dispatch) => {
    if (modeOf(state) === mode || !modeCompartment.get(state)) return false;
    dispatch?.(skipHistory(Effect.add(state.tr, modeCompartment.reconfigure(modeFacet.of(mode)))));
    return true;
  };

/** The mode of `state`: `"edit"` unless `mode` says otherwise. */
export function modeOf(state: EditorState): EditorMode {
  return facetValue(state, modeFacet);
}

/** Whether the person can change the document in `state`'s mode, directly or as suggestions. */
export const isEditable = (state: EditorState): boolean => canEditIn(modeOf(state));

// What a transaction says to the mode's guard: `mode.allowDocChange(tr)`.
mode.allowDocChange = allowDocChange;
mode.directEdit = directEdit;
mode.bookkeeping = bookkeeping;
/** Whether the person can change the document in `state`'s mode, directly or as suggestions: `mode.isEditable(state)`. */
mode.isEditable = isEditable;
