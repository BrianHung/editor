// The names a docs sample takes as the reader's own: their editor's view and state, their data and
// their app's functions. Anything the packages or the registry export is imported in the sample instead.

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

// The reader's data and app
declare const people: import("@/components/ui/mention-menu").Mentionable[];
declare const pages: { id: string; title: string; url: string }[];
declare const message: { id: string; text: string; author: string };
declare function save(data: unknown): void;
declare function post(message: unknown): Promise<void>;
declare function reply(message: unknown): Promise<void>;
declare function toast(text: string): void;
declare function addThread(...args: unknown[]): void;
declare function openThread(...args: unknown[]): void;
declare function searchPages(query: string, signal: AbortSignal): Promise<import("@/components/ui/mention-menu").Mentionable[]>;
declare function searchIssues(query: string, signal: AbortSignal): Promise<import("@/components/ui/mention-menu").Mentionable[]>;
declare function getPage(id: string): Promise<{ id: string; title: string; content: string }>;
declare function newId(): string;
declare function editLast(): void;
declare const replying: boolean;
declare function stopReply(): void;
declare const myStorage: {
  put(file: File, options?: { onProgress?: (progress: { loaded: number; total: number }) => void; signal?: AbortSignal }): Promise<string>;
};
declare function Thread(props: { id: string }): import("react").ReactElement;
