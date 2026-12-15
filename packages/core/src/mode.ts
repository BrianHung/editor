import { Plugin, type EditorState, type Transaction } from "prosemirror-state";
import { definePlugin } from "./builtins";
import { defineCompartment } from "./compartment";
import type { Extension } from "./extension";
import { addEffects, defineEffect, effectsIn, hasEffect, setEffects } from "./effect";
import { defineFacet, facetValue } from "./facet";
import { isRemoteTransaction } from "./remote";

/**
 * What a person may do with the document: `"edit"` it, `"suggest"` changes to it, `"comment"` on
 * it, or `"view"` it.
 */
export type EditorMode = "edit" | "suggest" | "comment" | "view";

/** Lets a local change through in any mode. */
const allowed = defineEffect<true>();
/** On a change rewritten as suggestions. */
const suggested = defineEffect<true>();

/** Whether `mode` lets the person change the document (directly or as suggestions). */
export const canEditIn = (mode: EditorMode): boolean => mode === "edit" || mode === "suggest";

/** Whether the mode of `state` lets `tr` through. */
function allows(state: EditorState, tr: Transaction): boolean {
  const mode = modeOf(state);
  if (mode === "edit" || isAllowedDocChange(tr) || isRemoteTransaction(tr, state)) return true;
  // ProseMirror's own meta on what a plugin appends.
  if (mode === "suggest") return !tr.docChanged || hasEffect(tr, suggested) || tr.getMeta("appendedTransaction") != null;
  return !tr.docChanged && !tr.storedMarksSet;
}

/** Mark `tr` as the app's own change, which every mode lets through as it is. Returns `tr`. */
export function allowDocChange(tr: Transaction): Transaction {
  return addEffects(tr, allowed.of(true));
}

/** Whether `tr` is marked with `allowDocChange`. */
export const isAllowedDocChange = (tr: Transaction): boolean => hasEffect(tr, allowed);

/**
 * `tr` applied to `state` past the mode's guard, and left as it was: a step on the way to the
 * transaction a command dispatches, which the mode judges whole (the suggest mode rewrites it).
 */
export function applyPastMode(state: EditorState, tr: Transaction): ReturnType<EditorState["applyTransaction"]> {
  if (isAllowedDocChange(tr)) return state.applyTransaction(tr);
  const effects = effectsIn(tr);
  const applied = state.applyTransaction(allowDocChange(tr));
  setEffects(tr, effects);
  return applied;
}

/** Mark `tr` as an edit rewritten as suggestions, which the `"suggest"` mode lets through. Returns `tr`. */
export function asSuggestion(tr: Transaction): Transaction {
  return addEffects(tr, suggested.of(true));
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
const modeFacet = defineFacet<EditorMode, EditorMode>({
  combine: (modes) => modes[0] ?? "edit",
  enables: definePlugin(guard),
  name: "mode",
});

/** Holds the mode, so `setMode` swaps it while the editor runs. */
const modeCompartment = defineCompartment("mode");

export interface ModeOptions {
  /** What the person may do. Default `"edit"`. */
  mode?: EditorMode;
}

/** The editor's mode, `"edit"` by default, which `setMode` switches while it runs. */
export function defineMode({ mode = "edit" }: ModeOptions = {}): Extension<never, never> {
  return modeCompartment.of(modeFacet.of(mode));
}

/** `state` in another mode, its plugins keeping their state. */
export function setMode(state: EditorState, mode: EditorMode): EditorState {
  return modeCompartment.reconfigure(state, modeFacet.of(mode));
}

/** The mode of `state`: `"edit"` unless `defineMode` says otherwise. */
export function modeOf(state: EditorState): EditorMode {
  return facetValue(state, modeFacet);
}

/** Whether the person can change the document in `state`'s mode, directly or as suggestions. */
export const isEditable = (state: EditorState): boolean => canEditIn(modeOf(state));
