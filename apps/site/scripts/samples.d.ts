// The names a docs sample takes as the reader's own: their editor's view and state, their data and
// their app's functions. Anything the packages or the registry export is imported in the sample instead.

declare const view: import("prosemirror-view").EditorView;
declare const state: import("prosemirror-state").EditorState;
declare const dispatch: (tr: import("prosemirror-state").Transaction) => void;
declare const doc: import("prosemirror-model").Node;
declare const extension: import("@editor-components/core").Extension;
declare const content: string;
declare const from: number;
declare const to: number;
declare const id: string;

// The reader's data and app
declare const people: { id: string; name: string; avatar?: string }[];
declare const pages: { id: string; title: string; url: string }[];
declare const message: { id: string; text: string; author: string };
declare function save(data: unknown): void;
declare function post(text: string): Promise<void>;
declare function reply(text: string): Promise<void>;
declare function toast(text: string): void;
declare function openThread(...args: unknown[]): void;
declare function searchPages(query: string, signal: AbortSignal): Promise<unknown[]>;
declare function searchIssues(query: string, signal: AbortSignal): Promise<unknown[]>;
declare function getPage(id: string): Promise<unknown>;
declare function newId(): string;
declare const myStorage: { upload(file: File, signal?: AbortSignal): Promise<string> };
