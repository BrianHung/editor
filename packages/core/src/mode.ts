import { type Command, type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { Compartment, plugin } from "./extension";
import { Facet, type Extension } from "./facet";
import { isHistoryTransaction, isRemoteTransaction } from "./origin";
import { rewritten } from "./rewrite";
import { addEffects, effectValues, StateEffect, skipHistory } from "./transaction";

// What a transaction says to the mode's guard: let through, and not as a suggestion.

/** Lets a local change through in any mode. */
const allowed = StateEffect.define<true>({ name: "allowed" });

/**
 * Let `tr` through the mode's guard in every mode, `"comment"` and `"view"` too. It is still the
 * person's edit: the suggest mode records it as a suggestion unless it is also marked `markDirect`.
 * Returns `tr`.
 */
export function allowDocChange(tr: Transaction): Transaction {
  return addEffects(tr, allowed.of(true));
}

/** Whether `tr` is marked with `allowDocChange`. */
export const isAllowedDocChange = (tr: Transaction): boolean => effectValues(tr, allowed).length > 0;

/** Marks a change that goes in as it is, never as a suggestion. */
const direct = StateEffect.define<true>({ name: "direct" });

/**
 * Mark `tr` as an edit that can't be a suggestion: the suggest mode and `proposeEdit` let it in as
 * it is (a move to another page, whose rejected deletion would leave the blocks in both places).
 * It passes the mode's guard only with `allowDocChange` too. Returns `tr`.
 */
export function markDirect(tr: Transaction): Transaction {
  return addEffects(tr, direct.of(true));
}

/** @internal Whether `tr` is marked with `markDirect`. */
export const isDirectEdit = (tr: Transaction): boolean => effectValues(tr, direct).length > 0;

/**
 * Mark `tr` as the app's own bookkeeping (an upload's source going in, a link's title): every mode
 * lets it through (`allowDocChange`), none records it as a suggestion (`markDirect`), and no undo
 * takes it back (`skipHistory`). Returns `tr`.
 */
export const markBookkeeping = (tr: Transaction): Transaction => skipHistory(markDirect(allowDocChange(tr)));

/**
 * What a person may do with the document: `"edit"` it, `"suggest"` changes to it, `"comment"` on
 * it, or `"view"` it.
 */
export type EditorMode = "edit" | "suggest" | "comment" | "view";

/** Whether `mode` lets the person change the document (directly or as suggestions). */
export const canEditIn = (mode: EditorMode): boolean => mode === "edit" || mode === "suggest";

/**
 * @internal Whether the mode of `state` lets `tr` through as it is: every change in the edit mode;
 * in the suggest mode, a change recorded as suggestions (`suggestions` marks its record
 * `allowDocChange`) and none of the person's own as made; in the others, no change of the document
 * or its stored marks. Another peer's change and an undo or redo always pass: a history's command
 * refuses to run outside an editable mode, and a binding's undo has written the shared document
 * before it is applied, so refusing it then would only part the editor from it.
 */
export function allowsAsIs(state: EditorState, tr: Transaction): boolean {
  const mode = modeOf(state);
  if (mode === "edit" || isAllowedDocChange(tr) || isRemoteTransaction(tr, state) || isHistoryTransaction(tr, state)) return true;
  return mode === "suggest" ? !tr.docChanged : !tr.docChanged && !tr.storedMarksSet;
}

/**
 * Whether the mode of `state` lets `tr` through: as it is, or as the editor records it (`rewrite`:
 * the suggest mode's edit as suggestions), which a view applies in its place and `state.apply`
 * appends. Asked of every transaction, in `state.apply` as in a view: what a plugin appends is asked
 * too, so a plugin that appends to an edit the mode lets through marks its own `allowDocChange`
 * (block ids, a trailing paragraph).
 */
function allows(state: EditorState, tr: Transaction): boolean {
  if (allowsAsIs(state, tr)) return true;
  const recorded = rewritten(tr, state);
  return recorded !== tr && allowsAsIs(state, recorded);
}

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
  enables: plugin.of(guard),
  name: "mode",
});

/** Holds the mode, so `mode.set` reconfigures it while the editor runs. */
const modeCompartment = Compartment.define("mode");

export interface ModeOptions {
  /** What the person may do. Default `"edit"`. */
  mode?: EditorMode | undefined;
}

/** The editor's mode, `"edit"` by default, which `mode.set` switches while it runs. */
export function mode({ mode: editorMode = "edit" }: ModeOptions = {}): Extension {
  return modeCompartment.of(modeFacet.of(editorMode));
}

/** Switch to another mode, in a transaction that isn't an edit. Fails when the editor is in `mode`, or has no `mode`. */
const setMode =
  (mode: EditorMode): Command =>
  (state, dispatch) => {
    if (modeOf(state) === mode || !modeCompartment.get(state)) return false;
    dispatch?.(skipHistory(StateEffect.add(state.tr, modeCompartment.reconfigure(modeFacet.of(mode)))));
    return true;
  };

/** The mode of `state`: `"edit"` unless `mode` says otherwise. */
export function modeOf(state: EditorState): EditorMode {
  return modeFacet.get(state);
}

/** Whether the person can change the document in `state`'s mode, directly or as suggestions. */
export const isEditable = (state: EditorState): boolean => canEditIn(modeOf(state));

// What a transaction says to the mode's guard: `mode.allowDocChange(tr)`.
mode.allowDocChange = allowDocChange;
mode.markDirect = markDirect;
mode.markBookkeeping = markBookkeeping;
/** Whether the person can change the document in `state`'s mode, directly or as suggestions: `mode.isEditable(state)`. */
mode.isEditable = isEditable;
/** Switch to another mode: `mode.set("view")`. */
mode.set = setMode;
