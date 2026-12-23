import type { EditorState } from "prosemirror-state";

/*
 * What both the plugin's state (./state) and the list it builds (./list) go by, so neither imports
 * the other for it: where a source is, and where completions are asked.
 */

export const INACTIVE = 0;
export const PENDING = 1;
export const RESULT = 2;

/** The cursor, or null for a selection that isn't empty: completions are asked at a cursor only. */
export const cursor = (state: EditorState) => (state.selection.empty ? state.selection.head : null);
