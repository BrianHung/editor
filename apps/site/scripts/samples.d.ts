// The names a docs sample takes as the reader's own: their editor's view, state and document. Anything
// else a sample uses, it imports from the packages or the registry, or defines.

declare const view: import("prosemirror-view").EditorView;
declare const state: import("prosemirror-state").EditorState;
declare function setState(state: import("prosemirror-state").EditorState): void;
declare const dispatch: (tr: import("prosemirror-state").Transaction) => void;
declare const doc: import("prosemirror-model").Node;
declare const extension: import("@editor-components/core").Extension;
declare const content: string;
declare const from: number;
declare const to: number;
declare const id: string;
