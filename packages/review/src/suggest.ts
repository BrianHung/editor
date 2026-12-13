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
import { ReplaceStep } from "prosemirror-transform";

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
const suggestionIds = defineFacet<() => string, () => string>({ combine: (ids) => ids[0] ?? randomId, name: "suggestionIds" });

/** A transaction already rewritten as suggestions, or an accept or reject: prosemirror-suggest-changes marks it to skip. */
const isSkipped = (tr: Transaction) => "skip" in (tr.getMeta(suggestChangesKey) ?? {});

/**
 * Whether each step of `tr` replaces text inside one textblock with text, in no block suggested
 * itself (one to delete, say): typing, which prosemirror-suggest-changes always records.
 */
const typing = (tr: Transaction) =>
  tr.steps.every((step, i) => {
    const doc = tr.docs[i];
    if (!(step instanceof ReplaceStep) || !doc || step.slice.openStart || step.slice.openEnd) return false;
    const $from = doc.resolve(step.from);
    if (!$from.parent.isTextblock || !$from.sameParent(doc.resolve(step.to)) || !step.slice.content.content.every((node) => node.isInline)) return false;
    for (let d = $from.depth; d > 0; d--) if ($from.node(d).marks.some((mark) => isSuggestionKind(mark.type.name))) return false;
    return true;
  });

/** The document `command`, one of prosemirror-suggest-changes' accepts or rejects, makes of `state`. */
function settled(state: EditorState, command: Command): Node {
  let doc = state.doc;
  command(state, (tr) => void (doc = tr.doc));
  return doc;
}

/**
 * Whether `proposal`, an edit across blocks rewritten as suggestions, can be settled: applied, it
 * rejects to what `state` rejects to, and accepts leaving no suggestion. prosemirror-suggest-changes
 * throws on some such edits, applying them, rejecting or accepting, or records them so that
 * rejecting changes the text or accepting leaves marks.
 */
function reversible(state: EditorState, proposal: Transaction): boolean {
  try {
    const after = state.apply(proposal);
    return piecesIn(settled(after, applySuggestions), 0).length === 0 && settled(after, revertSuggestions).eq(settled(state, revertSuggestions));
  } catch {
    return false;
  }
}

/**
 * `tr` rewritten as suggestions, which no mode or filter rewrites again, or null when
 * prosemirror-suggest-changes can't record it: typing always can, and an edit across blocks when
 * it is `reversible`. Dropped, the edit isn't made, as the suggest mode lets no edit through as it is.
 */
function asProposal(tr: Transaction, state: EditorState): Transaction | null {
  let proposal: Transaction;
  try {
    proposal = asSuggestion(transformToSuggestionTransaction(tr, state, facetValue(state, suggestionIds)).setMeta(suggestChangesKey, { skip: true }));
  } catch {
    return null;
  }
  return typing(tr) || reversible(state, proposal) ? proposal : null;
}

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
 * Suggested edits on prosemirror-suggest-changes: in the `"suggest"` mode, or through
 * `proposeEdit`, an edit is recorded as `insertion`, `deletion` and `modification` marks to accept
 * or reject.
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

/** Run `command` with its edit recorded as a suggestion, in any mode; without `defineSuggestions`, it returns false. */
export const proposeEdit =
  (command: Command): Command =>
  (state, dispatch, view) => {
    if (!state.schema.marks.insertion) return false;
    return command(
      state,
      dispatch &&
        ((tr) => {
          const proposal = tr.docChanged ? asProposal(tr, state) : tr;
          if (proposal) dispatch(proposal);
        }),
      view,
    );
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
function piecesIn(doc: Node, from: number, to = doc.content.size): Piece[] {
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
// Their change is an edit, which only the `"edit"` mode lets through.
const editing = (state: EditorState) => modeOf(state) === "edit";

/** Accept a suggestion: its insertion stays, its deletion goes, its modification stays. One undoable step. */
export const acceptSuggestion =
  (id: string): Command =>
  (state, dispatch, view) => {
    const stored = storedId(state, id);
    return stored !== null && editing(state) && (!dispatch || applySuggestion(stored)(state, dispatch, view));
  };

/** Reject a suggestion: its insertion goes, its deletion stays, its modification is undone. */
export const rejectSuggestion =
  (id: string): Command =>
  (state, dispatch, view) => {
    const stored = storedId(state, id);
    return stored !== null && editing(state) && (!dispatch || revertSuggestion(stored)(state, dispatch, view));
  };

/** Accept every suggestion. */
export const acceptSuggestions: Command = (state, dispatch) =>
  suggestionsIn(state).length > 0 && editing(state) && (!dispatch || applySuggestions(state, dispatch));

/** Reject every suggestion. */
export const rejectSuggestions: Command = (state, dispatch) =>
  suggestionsIn(state).length > 0 && editing(state) && (!dispatch || revertSuggestions(state, dispatch));
