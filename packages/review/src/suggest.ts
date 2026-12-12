import {
  asSuggestion,
  changedMapping,
  changedRanges,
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
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";

/** 12 random hex characters, from `getRandomValues`, which works on plain-http pages too. */
const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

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
    definePlugin(suggestionsPlugin()),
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

/**
 * A node carrying a suggestion's mark: its range, and the id as the mark stores it (a number for
 * ids made by default elsewhere, else the string).
 */
interface Piece {
  id: string;
  stored: string | number;
  kind: SuggestionKind;
  from: number;
  to: number;
}

/** The suggestions in a document: each node carrying a suggestion's mark, and the suggestions they make up. */
interface Found {
  pieces: readonly Piece[];
  suggestions: readonly Suggestion[];
}

/** The pieces of the nodes in `from`–`to` of `doc`, and of those around it. */
function piecesIn(doc: Node, from: number, to: number): Piece[] {
  const out: Piece[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    for (const mark of node.marks) {
      const kind = mark.type.name;
      if (isSuggestionKind(kind)) out.push({ id: String(mark.attrs.id), stored: mark.attrs.id, kind, from: pos, to: pos + node.nodeSize });
    }
  });
  return out;
}

/** The suggestions the pieces make up, each covering all its pieces end to end, in document order. */
function suggestionsOf(pieces: readonly Piece[]): Suggestion[] {
  const found = new Map<string, Suggestion>();
  for (const { id, kind, from, to } of pieces) {
    const seen = found.get(id);
    if (seen) {
      seen.from = Math.min(seen.from, from);
      seen.to = Math.max(seen.to, to);
    } else found.set(id, { id, kind, from, to });
  }
  return [...found.values()].sort((a, b) => a.from - b.from);
}

const found = (pieces: Piece[]): Found => ({ pieces: pieces.sort((a, b) => a.from - b.from), suggestions: suggestionsOf(pieces) });

/**
 * The suggestions after an edit: the pieces outside the top-level blocks it wrote are mapped, and
 * those blocks looked at again, so typing costs the blocks it touched, not the document.
 */
function refind(prev: Found, tr: Transaction): Found {
  const { doc } = tr;
  const blocks = changedRanges([tr]).map(({ from, to }) => {
    const $from = doc.resolve(from);
    const $to = doc.resolve(to);
    return { from: $from.posAtIndex($from.index(0), 0), to: $to.posAtIndex($to.indexAfter(0), 0) };
  });
  if (!blocks.length) return prev;
  const mapping = changedMapping(tr);
  const inBlocks = (p: { from: number; to: number }) => blocks.some((b) => p.from < b.to && p.to > b.from);
  const pieces = prev.pieces.map((p) => ({ ...p, from: mapping.map(p.from, 1), to: mapping.map(p.to, -1) })).filter((p) => p.from < p.to && !inBlocks(p));
  for (const block of blocks) if (block.from < block.to) pieces.push(...piecesIn(doc, block.from, block.to));
  // Blocks that overlap find the same nodes twice.
  const unique = new Map(pieces.map((p) => [`${p.from}:${p.to}:${p.kind}:${p.id}`, p]));
  return found([...unique.values()]);
}

const key = new PluginKey<Found>("suggestions");

/** Keeps the suggestions in the document, found again only where an edit wrote. */
const suggestionsPlugin = () =>
  new Plugin<Found>({
    key,
    state: {
      init: (_, { doc }) => found(piecesIn(doc, 0, doc.content.size)),
      apply: (tr, prev) => (tr.docChanged ? refind(prev, tr) : prev),
    },
  });

/** The suggestions in the document, in document order. */
export function suggestionsIn(state: EditorState): readonly Suggestion[] {
  return key.getState(state)?.suggestions ?? [];
}

/** The suggestion's id as its marks store it (a number for ids made by default elsewhere, else the string), or null when none has it. */
const storedId = (state: EditorState, id: string): string | number | null => key.getState(state)?.pieces.find((p) => p.id === id)?.stored ?? null;

// prosemirror-suggest-changes' commands make their change to answer, so they run only to dispatch.

/** Accept a suggestion: its insertion stays, its deletion goes, its modification stays. One undoable step. */
export const acceptSuggestion =
  (id: string): Command =>
  (state, dispatch, view) => {
    const stored = storedId(state, id);
    return stored !== null && (!dispatch || applySuggestion(stored)(state, dispatch, view));
  };

/** Reject a suggestion: its insertion goes, its deletion stays, its modification is undone. */
export const rejectSuggestion =
  (id: string): Command =>
  (state, dispatch, view) => {
    const stored = storedId(state, id);
    return stored !== null && (!dispatch || revertSuggestion(stored)(state, dispatch, view));
  };

/** Accept every suggestion. */
export const acceptSuggestions: Command = (state, dispatch) => suggestionsIn(state).length > 0 && (!dispatch || applySuggestions(state, dispatch));

/** Reject every suggestion. */
export const rejectSuggestions: Command = (state, dispatch) => suggestionsIn(state).length > 0 && (!dispatch || revertSuggestions(state, dispatch));
