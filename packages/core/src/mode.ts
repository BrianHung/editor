import { Plugin, type EditorState, type Transaction } from "prosemirror-state";
import { definePlugin } from "./builtins";
import { defineCompartment } from "./compartment";
import type { Extension } from "./extension";
import { addEffects, defineEffect, hasEffect } from "./effect";
import { defineFacet, facetValue } from "./facet";
import { isRemoteTransaction } from "./remote";

/**
 * What a person may do with the document, as a shared document's access levels:
 *
 * - `"edit"`: change it directly.
 * - `"suggest"`: change it, with each change recorded as a suggestion for someone to accept or
 *   reject. A package that records them (`defineSuggestions` in `@editor-components/review`)
 *   rewrites each local change in a dispatch filter and marks it `asSuggestion`; without one, the
 *   document doesn't change.
 * - `"comment"`: select text and comment on it. The document doesn't change.
 * - `"view"`: read, select and copy. The document doesn't change.
 */
export type EditorMode = "edit" | "suggest" | "comment" | "view";

/** Lets a local change through in any mode. */
const allowed = defineEffect<true>();
/** On a change rewritten as suggestions. */
const suggested = defineEffect<true>();

/** Whether `mode` lets the person change the document (directly or as suggestions). */
export const canEditIn = (mode: EditorMode): boolean => mode === "edit" || mode === "suggest";

/**
 * Whether the mode of `state` lets `tr` through. Every mode lets through another peer's edit and a
 * change marked with `allowDocChange`. `"edit"` lets through every change; `"suggest"`, anything
 * that leaves the document alone, a change marked `asSuggestion`, and what plugins append to those;
 * `"comment"` and `"view"`, anything that leaves the document and the marks for the next typed text
 * alone (a selection, a comment, a fold).
 */
export function isAllowedIn(state: EditorState, tr: Transaction): boolean {
  const mode = modeOf(state);
  if (mode === "edit" || isAllowedDocChange(tr) || isRemoteTransaction(tr, state)) return true;
  // ProseMirror's own meta on what a plugin appends.
  if (mode === "suggest") return !tr.docChanged || hasEffect(tr, suggested) || tr.getMeta("appendedTransaction") != null;
  return !tr.docChanged && !tr.storedMarksSet;
}

/**
 * Let `tr` change the document in any mode: a change the app makes on its own, not the person's
 * (loading a newer version, say, or an upload putting its file's address in). A suggest mode makes
 * it as it is rather than suggest it. Returns `tr`.
 */
export function allowDocChange(tr: Transaction): Transaction {
  return addEffects(tr, allowed.of(true));
}

/**
 * Whether `tr` is marked with `allowDocChange`: a change the app makes on its own, which every mode
 * lets through and a suggest mode records as it is, never as a suggestion.
 */
export const isAllowedDocChange = (tr: Transaction): boolean => hasEffect(tr, allowed);

/** Mark `tr` as an edit rewritten as suggestions, which the `"suggest"` mode lets through. Returns `tr`. */
export function asSuggestion(tr: Transaction): Transaction {
  return addEffects(tr, suggested.of(true));
}

/**
 * The one guard, and the view's props. A read-only mode refuses every local change to the document,
 * whatever dispatched it (a key, a paste, a drop, a menu, a command run from code), and lets another
 * peer's edit through, so the documents never part. The text isn't editable there, and says so to
 * assistive technology; it can still take focus, so its text can be selected and copied.
 */
const guard = new Plugin({
  filterTransaction: (tr, state) => isAllowedIn(state, tr),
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
  static: true,
  enables: definePlugin(guard),
  name: "mode",
});

/** Holds the mode, so `setMode` swaps it while the editor runs. */
const modeCompartment = defineCompartment("mode");

/**
 * The editor's mode (`"edit"` by default), switchable while it runs with `setMode`.
 *
 * ```ts
 * const state = createState(union(defineBasicExtension(), defineMode("view")));
 * view.updateState(setMode(view.state, "comment"));
 * ```
 *
 * `Editor.Root` takes it as its `mode` prop.
 */
export function defineMode(mode: EditorMode = "edit"): Extension<never, never> {
  return modeCompartment.of(modeFacet.of(mode));
}

/** `state` in another mode: the editor's own plugins keep their state. The state needs `defineMode` in its extension. */
export function setMode(state: EditorState, mode: EditorMode): EditorState {
  return modeCompartment.reconfigure(state, modeFacet.of(mode));
}

/** The mode of `state`: `"edit"` unless `defineMode` says otherwise. */
export function modeOf(state: EditorState): EditorMode {
  return facetValue(state, modeFacet);
}

/** Whether the person can change the document in `state`'s mode, directly or as suggestions. */
export const isEditable = (state: EditorState): boolean => canEditIn(modeOf(state));
