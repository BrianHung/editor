import {
  asSuggestion,
  defineMarks,
  definePlugin,
  type Extension,
  facets,
  isAllowedDocChange,
  isRemoteTransaction,
  modeOf,
  union,
} from "@editor-components/core";
import {
  applySuggestion,
  applySuggestions,
  deletion,
  insertion,
  modification,
  revertSuggestion,
  revertSuggestions,
  selectSuggestion as selectOne,
  suggestChanges,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import { isHistoryTransaction } from "prosemirror-history";
import type { Mark } from "prosemirror-model";
import type { Command, EditorState, Transaction } from "prosemirror-state";

const KINDS = ["insertion", "deletion", "modification"] as const;

/** What a suggestion does: puts content in, takes it out, or changes a node's attributes or marks. */
export type SuggestionKind = (typeof KINDS)[number];

/** Whether a mark's name is a suggestion's. */
const isSuggestionKind = (name: string): name is SuggestionKind => KINDS.some((kind) => kind === name);

/** A suggestion in the document: its id, what it does, and the range it covers (all its pieces, end to end). */
export interface Suggestion {
  id: string;
  kind: SuggestionKind;
  from: number;
  to: number;
}

/** Options for `defineSuggestions`. */
export interface SuggestionsOptions {
  /**
   * An id for a new suggestion. By default a random one, so two people suggesting at once never
   * share one; typing next to a suggestion of your own extends it, with its id.
   */
  generateId?: () => string;
}

const randomId = () => Math.random().toString(36).slice(2, 10);

/** An accept or reject, which the suggest mode refuses: prosemirror-suggest-changes marks it to skip. */
const isReview = (tr: Transaction) => "skip" in (tr.getMeta(suggestChangesKey) ?? {});

/**
 * What the suggest mode dispatches in place of `tr`: a local edit rewritten as suggestions. An undo
 * or redo goes through as it is, taking back or putting again what was suggested; so does a change
 * the app makes on its own (`allowDocChange`: an upload's address going in), which isn't the person's.
 */
const suggest = (generateId: () => string) => (tr: Transaction, state: EditorState) => {
  if (modeOf(state) !== "suggest" || !tr.docChanged || isRemoteTransaction(tr, state) || isReview(tr) || isAllowedDocChange(tr)) return tr;
  return asSuggestion(isHistoryTransaction(tr) ? tr : transformToSuggestionTransaction(tr, state, generateId));
};

/**
 * Suggested edits, on [prosemirror-suggest-changes](https://github.com/handlewithcarecollective/prosemirror-suggest-changes):
 * in the `"suggest"` mode (`defineMode`, or `Editor.Root`'s `mode`), what the person types, deletes
 * or formats is recorded in the document as a suggestion rather than made. Inserted content gets an
 * `insertion` mark (`<ins>`), deleted content stays with a `deletion` mark (`<del>`), and a changed
 * attribute or mark a `modification` mark; a whole block inserted or deleted carries the mark
 * itself. Someone in the `"edit"` mode accepts or rejects them (`acceptSuggestion`,
 * `rejectSuggestion`, and the `All` forms); `suggestionsOf(state)` lists them.
 *
 * The marks are stored in the document, so every peer sees the suggestions, and another peer's
 * edits arrive as they were made. Undo takes a suggestion back.
 */
export function defineSuggestions({ generateId = randomId }: SuggestionsOptions = {}): Extension {
  return union(
    defineMarks({ insertion, deletion, modification }),
    facets.blockMarks.of(KINDS),
    definePlugin(suggestChanges()),
    facets.dispatchFilters.of(suggest(generateId)),
  );
}

/** The suggestions in the document, in document order. */
export function suggestionsOf(state: EditorState): Suggestion[] {
  const found = new Map<string, Suggestion>();
  const note = (marks: readonly Mark[], from: number, to: number) => {
    for (const mark of marks) {
      const kind = mark.type.name;
      if (!isSuggestionKind(kind)) continue;
      const id = String(mark.attrs.id);
      const seen = found.get(id);
      if (seen) {
        seen.from = Math.min(seen.from, from);
        seen.to = Math.max(seen.to, to);
      } else found.set(id, { id, kind, from, to });
    }
  };
  state.doc.descendants((node, pos) => {
    note(node.marks, pos, pos + node.nodeSize);
  });
  return [...found.values()].sort((a, b) => a.from - b.from);
}

/** The suggestion's id as its marks store it: a number for ids made by default elsewhere, else the string. */
const idIn = (state: EditorState, id: string): string | number => {
  let stored: string | number = id;
  state.doc.descendants((node) => {
    for (const mark of node.marks) if (isSuggestionKind(mark.type.name) && String(mark.attrs.id) === id) stored = mark.attrs.id;
    return stored === id;
  });
  return stored;
};

/** Make a suggestion: its insertion stays, its deletion goes, its modification stays. One undoable step. */
export const acceptSuggestion =
  (id: string): Command =>
  (state, dispatch, view) =>
    applySuggestion(idIn(state, id))(state, dispatch, view);

/** Drop a suggestion: its insertion goes, its deletion stays, its modification is undone. */
export const rejectSuggestion =
  (id: string): Command =>
  (state, dispatch, view) =>
    revertSuggestion(idIn(state, id))(state, dispatch, view);

/** Make every suggestion. */
export const acceptAllSuggestions = (): Command => (state, dispatch) => applySuggestions(state, dispatch);

/** Drop every suggestion. */
export const rejectAllSuggestions = (): Command => (state, dispatch) => revertSuggestions(state, dispatch);

/** Select a suggestion's content. */
export const selectSuggestion =
  (id: string): Command =>
  (state, dispatch, view) =>
    selectOne(idIn(state, id))(state, dispatch, view);
