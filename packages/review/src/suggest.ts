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
import { Fragment, type Mark, type Node } from "prosemirror-model";
import { type Command, EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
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
 * Whether each step of `tr` types: replaces text inside one textblock with text, in none suggested
 * for deletion. prosemirror-suggest-changes records typing so that rejecting it gives the text back
 * exactly. Other edits, a mark's included (which it records as the text replaced), it can't always
 * take back, and it throws on some.
 */
const typing = (tr: Transaction) =>
  tr.steps.every((step, i) => {
    const doc = tr.docs[i];
    if (!(step instanceof ReplaceStep) || !doc || step.slice.openStart || step.slice.openEnd) return false;
    if (!step.slice.content.content.every((node) => node.isInline)) return false;
    const $from = doc.resolve(step.from);
    if (!$from.parent.isTextblock || !$from.sameParent(doc.resolve(step.to))) return false;
    for (let d = $from.depth; d > 0; d--) if ($from.node(d).marks.some((mark) => mark.type.name === "deletion")) return false;
    return true;
  });

/**
 * `tr`, more than typing, recorded as blocks replaced: the blocks it changed, in the deepest
 * node holding them all, stay with a `deletion` mark, and what it made of them follows with an
 * `insertion` mark. Blocks already suggested for insertion go for real, and lend their id. So
 * rejecting gives back the blocks as they were, and accepting leaves what `tr` made.
 */
function replacingBlocks(tr: Transaction, generateId: () => string): Transaction {
  const { before, doc: after } = tr;
  const { insertion, deletion } = after.type.schema.marks;
  const start = before.content.findDiffStart(after.content);
  const diffEnd = before.content.findDiffEnd(after.content);
  if (start == null || !diffEnd || !insertion || !deletion) return tr;
  const end = Math.max(start, diffEnd.a);
  const delta = after.content.size - before.content.size;
  const $start = before.resolve(start);
  const $end = before.resolve(end);
  for (let depth = $start.sharedDepth(end); depth >= 0; depth--) {
    const parent = $start.node(depth);
    const role = parent.type.spec.tableRole;
    // A row's cells and a table's rows line up with the others: one more would break the table.
    if (parent.inlineContent || role === "table" || role === "row") continue;
    const from = depth < $start.depth ? $start.before(depth + 1) : start;
    const to = depth < $end.depth ? $end.after(depth + 1) : end;
    const old: Node[] = [];
    let id: unknown;
    before.slice(from, to).content.forEach((block) => {
      const inserted = insertion.isInSet(block.marks);
      if (inserted) id ??= inserted.attrs.id;
      else old.push(block);
    });
    id ??= generateId();
    const kept = Fragment.from(old.map((block) => (deletion.isInSet(block.marks) ? block : block.mark(deletion.create({ id }).addToSet(block.marks)))));
    const made = after.slice(from, to + delta).content;
    const content = kept.append(Fragment.from(made.content.map((block) => block.mark(insertion.create({ id }).addToSet(block.marks)))));
    if (!parent.canReplace($start.index(depth), before.resolve(to).index(depth), content)) continue;
    tr.insert(from, kept);
    made.forEach((_, offset) => void tr.addNodeMark(from + kept.size + offset, insertion.create({ id })));
    return tr;
  }
  return tr;
}

/** `tr`, recorded as suggestions, which no mode or filter rewrites again. */
function asProposal(tr: Transaction, state: EditorState): Transaction {
  const generateId = facetValue(state, suggestionIds);
  let proposal: Transaction | null = null;
  if (typing(tr)) {
    try {
      proposal = transformToSuggestionTransaction(tr, state, generateId);
    } catch {
      // Recorded as the block replaced, below.
    }
  }
  return asSuggestion((proposal ?? replacingBlocks(tr, generateId)).setMeta(suggestChangesKey, { skip: true }));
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

// Settling makes a change, which only the `"edit"` mode lets through, so the commands below make
// it only to dispatch.
const editing = (state: EditorState) => modeOf(state) === "edit";

/**
 * Settle the suggestion stored as `id`, or every one when it is null: accepted, its insertions
 * stay and its deletions go; rejected, the other way round. Whole blocks are settled here, since
 * prosemirror-suggest-changes takes a block out by the text around it, which throws at the
 * document's start; `inline`, its command, settles the rest.
 */
function settle(state: EditorState, accept: boolean, id: string | number | null, inline: Command): Transaction {
  const tr = state.tr;
  const { insertion, deletion } = state.schema.marks;
  const [drop, keep] = accept ? [deletion, insertion] : [insertion, deletion];
  const blocks: { pos: number; node: Node; mark: Mark }[] = [];
  state.doc.descendants((node, pos) => {
    if (node.isInline) return false;
    const mark = node.marks.find((mark) => (mark.type === drop || mark.type === keep) && (id === null || mark.attrs.id === id));
    if (mark) blocks.push({ pos, node, mark });
    return mark?.type !== drop;
  });
  for (const { pos, node, mark } of blocks.reverse()) {
    const { pos: at, deleted } = tr.mapping.mapResult(pos, 1);
    if (deleted) continue;
    if (mark.type === drop) tr.deleteRange(at, at + node.nodeSize);
    else tr.removeNodeMark(at, mark);
  }
  inline(EditorState.create({ doc: tr.doc }), (inner) => {
    for (const step of inner.steps) tr.step(step);
  });
  return tr.setMeta(suggestChangesKey, { skip: true });
}

/** Accept a suggestion: its insertion stays, its deletion goes, its modification stays. One undoable step. */
export const acceptSuggestion =
  (id: string): Command =>
  (state, dispatch) => {
    const stored = storedId(state, id);
    if (stored === null || !editing(state)) return false;
    dispatch?.(settle(state, true, stored, applySuggestion(stored)));
    return true;
  };

/** Reject a suggestion: its insertion goes, its deletion stays, its modification is undone. */
export const rejectSuggestion =
  (id: string): Command =>
  (state, dispatch) => {
    const stored = storedId(state, id);
    if (stored === null || !editing(state)) return false;
    dispatch?.(settle(state, false, stored, revertSuggestion(stored)));
    return true;
  };

/** Accept every suggestion. */
export const acceptSuggestions: Command = (state, dispatch) => {
  if (!suggestionsIn(state).length || !editing(state)) return false;
  dispatch?.(settle(state, true, null, applySuggestions));
  return true;
};

/** Reject every suggestion. */
export const rejectSuggestions: Command = (state, dispatch) => {
  if (!suggestionsIn(state).length || !editing(state)) return false;
  dispatch?.(settle(state, false, null, revertSuggestions));
  return true;
};
