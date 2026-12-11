import {
  asSuggestion,
  defineFacet,
  defineMarks,
  definePlugin,
  type Extension,
  facets,
  facetValue,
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
  suggestChanges,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import { isHistoryTransaction } from "prosemirror-history";
import type { Mark } from "prosemirror-model";
import type { Command, EditorState, Transaction } from "prosemirror-state";

const KINDS = ["insertion", "deletion", "modification"] as const;

/** What a suggestion's mark does: puts content in, takes it out, or changes a node's attributes or marks. */
type SuggestionKind = (typeof KINDS)[number];

/** Whether a mark's name is a suggestion's. */
const isSuggestionKind = (name: string): name is SuggestionKind => KINDS.some((kind) => kind === name);

/** A suggestion in the document: its id, what its mark does, and the range it covers (all its pieces, end to end). */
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

/** How the editor's suggestions get their ids: the first `defineSuggestions`'s. */
const suggestionIds = defineFacet<() => string, () => string>({ combine: (ids) => ids[0] ?? randomId, static: true, name: "suggestionIds" });

/** A transaction already rewritten as suggestions, or an accept or reject: prosemirror-suggest-changes marks it to skip. */
const isSkipped = (tr: Transaction) => "skip" in (tr.getMeta(suggestChangesKey) ?? {});

/** `tr` rewritten as suggestions, which no mode or filter rewrites again. */
const asProposal = (tr: Transaction, state: EditorState) =>
  asSuggestion(transformToSuggestionTransaction(tr, state, facetValue(state, suggestionIds)).setMeta(suggestChangesKey, { skip: true }));

/**
 * What the suggest mode dispatches in place of `tr`: a local edit rewritten as suggestions. An undo
 * or redo goes through as it is, taking back or putting again what was suggested; so does a change
 * the app makes on its own (`allowDocChange`: an upload's address going in), which isn't the person's.
 */
const suggest = (tr: Transaction, state: EditorState) => {
  if (modeOf(state) !== "suggest" || !tr.docChanged || isRemoteTransaction(tr, state) || isSkipped(tr) || isAllowedDocChange(tr)) return tr;
  return isHistoryTransaction(tr) ? asSuggestion(tr) : asProposal(tr, state);
};

/**
 * Suggested edits, on [prosemirror-suggest-changes](https://github.com/handlewithcarecollective/prosemirror-suggest-changes):
 * in the `"suggest"` mode (`defineMode`, or `Editor.Root`'s `mode`), what the person types, deletes
 * or formats is recorded in the document as a suggestion rather than made, and `proposeEdit(command)`
 * records a command's edit so in any mode. Inserted content gets an `insertion` mark (`<ins>`),
 * deleted content stays with a `deletion` mark (`<del>`), and a changed attribute or mark a
 * `modification` mark; a whole block inserted or deleted carries the mark itself. Each is a
 * `Change` of `source: "suggestion"` (`changesOf`), which someone in the `"edit"` mode accepts or
 * rejects (`acceptChange`, `rejectChange`).
 *
 * The marks are stored in the document, so every peer sees the suggestions, and another peer's
 * edits arrive as they were made. Undo takes a suggestion back.
 */
export function defineSuggestions({ generateId }: SuggestionsOptions = {}): Extension {
  return union(
    defineMarks({ insertion, deletion, modification }),
    facets.blockMarks.of(KINDS),
    definePlugin(suggestChanges()),
    facets.dispatchFilters.of(suggest),
    generateId ? suggestionIds.of(generateId) : union(),
  );
}

/**
 * Run `command` with its edit recorded as a suggestion, in any mode: an agent's or an inline
 * prompt's edit, proposed for someone to accept or reject. Needs `defineSuggestions`; without it,
 * it does nothing and returns false.
 *
 * ```ts
 * proposeEdit(setHeading({ level: 2 }))(view.state, view.dispatch);
 * ```
 */
export const proposeEdit =
  (command: Command): Command =>
  (state, dispatch, view) => {
    if (!state.schema.marks.insertion) return false;
    return command(state, dispatch && ((tr) => dispatch(tr.docChanged ? asProposal(tr, state) : tr)), view);
  };

/** The suggestions in the document, in document order. */
export function suggestionsIn(state: EditorState): Suggestion[] {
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
export const applyOne =
  (id: string): Command =>
  (state, dispatch, view) =>
    applySuggestion(idIn(state, id))(state, dispatch, view);

/** Drop a suggestion: its insertion goes, its deletion stays, its modification is undone. */
export const revertOne =
  (id: string): Command =>
  (state, dispatch, view) =>
    revertSuggestion(idIn(state, id))(state, dispatch, view);

/** Make every suggestion. */
export const applyAll: Command = (state, dispatch) => suggestionsIn(state).length > 0 && applySuggestions(state, dispatch);

/** Drop every suggestion. */
export const revertAll: Command = (state, dispatch) => suggestionsIn(state).length > 0 && revertSuggestions(state, dispatch);
