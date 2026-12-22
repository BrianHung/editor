import { type Command, dispatchFilter, type Extension, markSpecs, mode, modeOf, onEffect, plugins, union } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { blockMarks, isDirectEdit, isUndoRedo } from "@editor-components/core/internal";

import { deletion, insertion, suggestChanges, suggestChangesKey } from "@handlewithcare/prosemirror-suggest-changes";
import type { EditorState, Transaction } from "prosemirror-state";
import { compositionPlugin, composedAsTyped, isComposed } from "./suggest/composition";
import { storedId, suggestionsIn, suggestionsPlugin } from "./suggest/find";
import { first, KINDS, modificationSpec } from "./suggest/marks";
import { asProposal, blocksReplaced, type ReplacedBlocks, suggestionIds, blocksReplacedReasons } from "./suggest/record";
import { settle } from "./suggest/settle";

export { type Suggestion, suggestionsIn } from "./suggest/find";

/** Options for `suggestions`. */
export interface SuggestionsOptions {
  /**
   * An id for a new suggestion. By default a random one, so two people suggesting at once never
   * share one; typing next to a suggestion of your own extends it, with its id.
   */
  generateId?: (() => string) | undefined;
  /**
   * Told when an edit recorded as the blocks it changed replaced, rather than as
   * prosemirror-suggest-changes' exact record, is applied: why, and the error the library threw, if
   * it did. For a log: rejecting gives back the document before the edit either way. The same as
   * `onEffect(suggestions.blocksReplaced, …)`.
   */
  onBlocksReplaced?: ((why: ReplacedBlocks) => void) | undefined;
}

/** A transaction already rewritten as suggestions, or an accept or reject: prosemirror-suggest-changes marks it to skip. */
const isSkipped = (tr: Transaction) => "skip" in (tr.getMeta(suggestChangesKey) ?? {});

/**
 * What the suggest mode dispatches in place of `tr`: a local edit rewritten as suggestions. An undo
 * or redo goes through as it is, taking back or putting again what was suggested; so does an edit
 * that can't be a suggestion (`directEdit`: an upload's address going in, a move to another page).
 */
const suggest = (tr: Transaction, state: EditorState) => {
  if (modeOf(state) !== "suggest" || !tr.docChanged || isRemoteTransaction(tr, state) || isSkipped(tr) || isDirectEdit(tr)) return tr;
  // What an IME composes goes in as typed, so the composition isn't broken; it is recorded once it ends.
  if (isComposed(tr)) return composedAsTyped(tr, state);
  return isUndoRedo(tr, state) ? mode.allowDocChange(tr) : asProposal(tr, state);
};

// One object for every call, so adding the feature twice adds one spec.
const suggestionSpecs = { insertion: first(insertion), deletion: first(deletion), modification: modificationSpec };

/**
 * Suggested edits on prosemirror-suggest-changes: in the `"suggest"` mode, or through
 * `suggestions.propose`, an edit is recorded as `insertion`, `deletion` and `modification` marks to accept
 * or reject.
 */
export function suggestions({ generateId, onBlocksReplaced }: SuggestionsOptions = {}): Extension {
  return union(
    markSpecs.of(suggestionSpecs),
    blockMarks.of(KINDS),
    plugins.of(suggestChanges()),
    plugins.of(suggestionsPlugin()),
    plugins.of(compositionPlugin()),
    dispatchFilter.of(suggest),
    generateId ? suggestionIds.of(generateId) : union(),
    onBlocksReplaced ? onEffect(blocksReplaced, onBlocksReplaced) : union(),
  );
}

/**
 * Run `command` with its edit recorded as a suggestion, in any mode, `"view"` too: a mode limits
 * what the reader types, not what the app proposes, and a suggestion changes nothing until it is
 * accepted. An edit the command marks `directEdit` goes through as it is, as the suggest mode
 * lets it. Without `suggestions`, it returns false.
 */
const proposeEdit =
  (command: Command): Command =>
  (state, dispatch, view) => {
    if (!state.schema.marks.insertion) return false;
    return command(state, dispatch && ((tr) => dispatch(tr.docChanged && !isDirectEdit(tr) ? asProposal(tr, state) : tr)), view);
  };

// Settling makes a change, which only the `"edit"` mode lets through, so the commands below make
// it only to dispatch.
const editing = (state: EditorState) => modeOf(state) === "edit";

/**
 * A command settling the suggestion with `id`, or every one when it is null; false where there is
 * none, or outside the `"edit"` mode. Settling takes every mark of a suggestion off, so it changes
 * the document whenever there is one, and a dry run needn't build the transaction to answer.
 */
const settling =
  (accept: boolean, id: string | null): Command =>
  (state, dispatch) => {
    const stored = id === null ? null : storedId(state, id);
    if (!editing(state) || (id === null ? !suggestionsIn(state).length : stored === null)) return false;
    if (!dispatch) return true;
    const tr = settle(state, accept, stored);
    if (!tr.docChanged) return false;
    dispatch(tr);
    return true;
  };

/** Accept a suggestion: its insertion stays, its deletion goes, its modification stays. One undoable step. */
export const acceptSuggestion = (id: string): Command => settling(true, id);

/** Reject a suggestion: its insertion goes, its deletion stays, its modification is undone. */
export const rejectSuggestion = (id: string): Command => settling(false, id);

/** Accept every suggestion. */
export const acceptSuggestions: Command = settling(true, null);

/** Reject every suggestion. */
export const rejectSuggestions: Command = settling(false, null);

/**
 * Run `command` with its edit recorded as a suggestion, in any mode, `"view"` too: a mode limits
 * what the reader types, not what the app proposes, and a suggestion changes nothing until it is
 * accepted. An edit the command marks `directEdit` goes through as it is, as the suggest mode
 * lets it. Without `suggestions`, it returns false.
 */
suggestions.propose = proposeEdit;

/**
 * On the transaction that records an edit as its blocks replaced, heard once it is applied:
 * `onEffect(suggestions.blocksReplaced, (why) => log(why.reason))`.
 */
suggestions.blocksReplaced = blocksReplaced;

/** What the library's exact record of an edit would have broken, each with its words for a log. */
suggestions.blocksReplacedReasons = blocksReplacedReasons;
