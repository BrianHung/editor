import type { EditorState } from "prosemirror-state";
import type { StepMap } from "prosemirror-transform";
import type { CompletionResult, CompletionOption } from "./types";

/*
 * Where each source is, and the open list: what the plugin's state (`./state`) and the list it
 * builds (`./list`) both read.
 */

export const INACTIVE = 0;
export const PENDING = 1;
export const RESULT = 2;

/** One request for completions from one source: a new one each time the source is to be asked again. */
export type Request = { readonly explicit: boolean };

/** Where one source is: asked nothing, waiting on an answer, or answered. */
export interface Active {
  state: typeof INACTIVE | typeof PENDING | typeof RESULT;
  explicit: boolean;
  /** Its answer; while pending, the last one, still shown until the new one comes. */
  result: CompletionResult | null;
  /** While pending, the request the plugin view asks the source for; an answer to any other is stale. */
  request: Request | null;
  /** While pending, the changes since the request was made, to map its answer to this document. */
  maps: readonly StepMap[];
}

/** The open list: what `autocompleteOf` returns. */
export interface AutocompleteState {
  options: readonly CompletionOption[];
  /** The highlighted option's index, or -1. `options.length` is the close option, where the list has one. */
  highlighted: number;
  /** Whether a source is still answering; the options shown are its last answer. */
  pending: boolean;
  /** The start of the replaced range (the trigger), for the list to line up with; null until a source answers. */
  from: number | null;
  queryFrom: number | null;
  placeholder: string | undefined;
  /** Whether the list ends with an option that closes it; its index is `options.length`. */
  closeOption: boolean;
  /** @internal How long the query was when options last matched it, for `keepEmpty` given as a number. */
  matched: number;
  /** The option whose submenu this is, or null for the list itself. */
  parent: CompletionOption | null;
  /** The index of each open submenu's option in the list it opened from, outermost first: empty for the list itself. */
  path: readonly number[];
}

/** The cursor, or null for a selection that isn't empty: completions are asked at a cursor only. */
export const cursor = (state: EditorState) => (state.selection.empty ? state.selection.head : null);
