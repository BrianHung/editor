import {
  type Command,
  copyTransaction,
  type Extension,
  markSpecs,
  mode,
  modeOf,
  effectListener,
  plugin,
  union,
  blockMark,
  isDirectEdit,
  imeCompositionOf,
  rewrite,
  skipHistory,
  StateEffect,
} from "@editor-components/core";
import { isRemoteTransaction, isHistoryTransaction } from "@editor-components/core/binding";
import { deletion, insertion, suggestChanges, suggestChangesKey } from "@handlewithcare/prosemirror-suggest-changes";
import { type EditorState, type Transaction, Plugin, PluginKey, Selection } from "prosemirror-state";
import { storedId, suggestionsIn, suggestionsPlugin, first, KINDS, modificationSpec } from "./suggest/marks";
import { asProposal, blocksReplaced, type ReplacedBlocks, suggestionId, blocksReplacedReasons, settle } from "./suggest/record";
import { history } from "@editor-components/extensions/history";
import { Mapping, ReplaceStep, type Step } from "prosemirror-transform";
import { type Node, Slice } from "prosemirror-model";

// What an IME composes in the suggest mode: let through as typed, recorded by the transaction that
// ends the composition, as prosemirror-history joins a composition's transactions by its number.

/** Whether ProseMirror dispatched `tr` for text an IME is composing. */
const isComposed = (tr: Transaction) => imeCompositionOf(tr) !== null;

/** Marks the transaction that ends a composition the suggest mode let through as typed, which records it. */
const compositionEnd = StateEffect.define<true>({ name: "compositionEnd" });

/** Marks a composition's record, or an end with nothing left to record: the composition is over. */
const compositionRecorded = StateEffect.define<true>({ name: "compositionRecorded" });

/**
 * @internal Mark `tr`, an empty transaction, as the end of the composition the suggest mode let
 * through: it is recorded as a suggestion in its place, by `correctTransaction`. The plugin's
 * view dispatches one once the view stops composing. Returns `tr`.
 */
export const endComposition = (tr: Transaction): Transaction => StateEffect.add(tr, compositionEnd.of(true));

/**
 * `tr`, which an IME composed, let through as typed, on a transaction of its own (a rewrite leaves
 * the one given as it is). The composition is an undo step of its own, apart from the edits before
 * it and after it: its record takes back what it composed and maps over whatever a peer did
 * meanwhile, and only within one step does an undo map that back exactly.
 */
function composedAsTyped(tr: Transaction, state: EditorState): Transaction {
  const typed = copyTransaction(tr, state);
  return mode.allowDocChange(composingKey.getState(state) ? typed : history.isolate(typed));
}

/** A step made since a composition began: the document it applies to, and whether the IME made it. */
interface Made {
  step: Step;
  doc: Node;
  composed: boolean;
}

/** A composition the suggest mode let through: the steps since it began, and the view's number for it. */
interface Composing {
  steps: readonly Made[];
  composition: number;
}

const composingKey = new PluginKey<Composing | null>("suggestedComposition");

/**
 * The composed text, as a suggestion. Only the composed steps are taken back, last first and each
 * mapped past what came after it, as prosemirror-history undoes an event; what it didn't compose (a
 * peer's edit, a block id appended) stays where it is, so a binding that sends steps never sends it
 * again. The composed steps then go in again on that document, recorded as a suggestion against it.
 * A composed step whose text a peer deleted meanwhile has nothing to take back and stays deleted. Null
 * when one taken back can't go in again, which leaves the text as typed rather than lose it.
 */
function recordComposition(state: EditorState, { steps, composition }: Composing): Transaction | null {
  const n = steps.length;
  // From each step's document to the one now, then through what is taken back and what goes in again.
  const mapping = new Mapping(steps.map(({ step }) => step.getMap()));
  const tr = state.tr;
  const inverses = new Map<number, number>();
  for (const [i, { step, doc, composed }] of [...steps.entries()].reverse()) {
    if (!composed) continue;
    const inverse = step.invert(doc).map(mapping.slice(i + 1));
    // Nothing of it is left to take back where a peer deleted what it composed: that stays deleted.
    const taken = inverse?.apply(tr.doc).doc;
    if (!inverse || !taken || taken.eq(tr.doc)) continue;
    tr.step(inverse);
    mapping.appendMap(inverse.getMap(), i);
    inverses.set(i, mapping.maps.length - 1);
  }
  if (!inverses.size) return null;
  // What the composition is recorded against: this state with what it composed taken back, as the
  // app's own write, which nothing records again. A plugin appending to that would leave the record
  // apart from `tr`'s document, so it is left as typed.
  const back = state.tr;
  for (const step of tr.steps) back.step(step);
  const base = state.apply(mode.markBookkeeping(back));
  if (!base.doc.eq(tr.doc)) return null;
  const edit = base.tr;
  const final = steps.reduce((found, { composed }, i) => (composed ? i : found), -1);
  for (const [i, { step }] of steps.entries()) {
    const at = inverses.get(i);
    if (at === undefined) continue;
    // What the IME left in, where a peer has since deleted it, stays deleted: only what it replaced is.
    const again =
      i === final && step instanceof ReplaceStep && deletedSince(step, mapping.slice(i + 1, n)) ? new ReplaceStep(step.from, step.to, Slice.empty) : step;
    // From the document before it, through itself and its inverse (mirrors, so a range it replaced is recovered whole).
    const mapped = again.map(mapping.slice(i));
    if (!mapped || edit.maybeStep(mapped).failed) return null;
    mapping.appendMap(mapped.getMap(), at);
  }
  edit.setSelection(state.selection.map(edit.doc, mapping.slice(n)));
  const proposal = asProposal(edit, base);
  for (const step of proposal.steps) tr.step(step);
  StateEffect.add(tr.setSelection(Selection.fromJSON(tr.doc, proposal.selection.toJSON())), compositionRecorded.of(true));
  // In the composition's undo event: it is the IME's text, so it carries the view's `composition`
  // meta, which prosemirror-history joins to that composition's event, through a peer's edit since.
  // Refused, the record takes back what was composed, and undo has nothing of either to take back.
  if (proposal.docChanged) tr.setMeta("composition", composition);
  else skipHistory(tr);
  return mode.allowDocChange(tr.setMeta(suggestChangesKey, { skip: true }));
}

/**
 * The steps since the composition began, after `tr`. A rebase by prosemirror-collab (its `rebased`
 * meta counts this peer's unconfirmed steps) starts by taking those back, last first, and ends by
 * making each again, mirroring the step that took it back; so the steps it took back go, and the
 * rest of it follows on, each step made again composed when the one it makes again was.
 */
function following(steps: readonly Made[], tr: Transaction): Made[] {
  const rebased = Number(tr.getMeta("rebased") ?? 0);
  const undone = Math.min(rebased, steps.length);
  const composed = (i: number) => {
    const back = tr.mapping.getMirror(i);
    return isComposed(tr) || (i >= rebased && back !== undefined && back < undone && !!steps[steps.length - 1 - back]?.composed);
  };
  const made = tr.steps.map((step, i) => ({ step, doc: tr.docs[i] ?? tr.doc, composed: composed(i) }));
  return [...steps.slice(0, steps.length - undone), ...made.slice(undone)];
}

/** Whether the content `step` put in is all gone after `since`. */
function deletedSince(step: ReplaceStep, since: Mapping): boolean {
  if (!step.slice.size) return false;
  return since.map(step.from, 1) >= since.map(step.from + step.slice.size, -1);
}

/** Holds what an IME composes in the suggest mode, and ends the composition once the view stops composing. */
const compositionPlugin = () =>
  new Plugin<Composing | null>({
    key: composingKey,
    state: {
      init: () => null,
      apply(tr, value, old) {
        if (StateEffect.valuesOf(tr, compositionRecorded).length) return null;
        const composition = imeCompositionOf(tr);
        if (!value) return composition !== null && tr.docChanged && modeOf(old) === "suggest" ? { steps: following([], tr), composition } : null;
        if (!tr.docChanged) return value;
        return { steps: following(value.steps, tr), composition: composition ?? value.composition };
      },
    },
    view: (view) => ({
      update() {
        if (view.composing || !composingKey.getState(view.state)) return;
        // Not in the update that ended it: ProseMirror is still drawing that one.
        queueMicrotask(() => {
          if (view.isDestroyed || view.composing || !composingKey.getState(view.state)) return;
          view.dispatch(endComposition(view.state.tr));
          // The composition's step ends with its record: the next edit starts one.
          view.dispatch(history.isolate(view.state.tr));
        });
      },
    }),
  });

export { type Suggestion, suggestionsIn } from "./suggest/marks";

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
   * `effectListener(suggestions.blocksReplaced, …)`.
   */
  onBlocksReplaced?: ((why: ReplacedBlocks) => void) | undefined;
}

/** A transaction already rewritten as suggestions, or an accept or reject: prosemirror-suggest-changes marks it to skip. */
const isSkipped = (tr: Transaction) => "skip" in (tr.getMeta(suggestChangesKey) ?? {});

/**
 * What the suggest mode records `tr` as: a local edit as suggestions, and the end of a composition
 * as what it composed. An undo or redo goes through as it is, taking back or putting again what was
 * suggested; so does an edit that can't be a suggestion (`markDirect`: an upload's address going in,
 * a move to another page).
 */
function suggest(tr: Transaction, state: EditorState): Transaction {
  const composing = composingKey.getState(state);
  if (composing && StateEffect.valuesOf(tr, compositionEnd).length)
    return recordComposition(state, composing) ?? StateEffect.add(state.tr, compositionRecorded.of(true));
  if (modeOf(state) !== "suggest" || !tr.docChanged || isRemoteTransaction(tr, state) || isHistoryTransaction(tr, state) || isSkipped(tr) || isDirectEdit(tr))
    return tr;
  // What an IME composes goes in as typed, so the composition isn't broken; it is recorded once it ends.
  return isComposed(tr) ? composedAsTyped(tr, state) : asProposal(tr, state);
}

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
    blockMark.of(KINDS),
    plugin.of(suggestChanges()),
    plugin.of(suggestionsPlugin()),
    plugin.of(compositionPlugin()),
    rewrite.of(suggest),
    generateId ? suggestionId.of(generateId) : union(),
    onBlocksReplaced ? effectListener(blocksReplaced, onBlocksReplaced) : union(),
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
 * `effectListener(suggestions.blocksReplaced, (why) => log(why.reason))`.
 */
suggestions.blocksReplaced = blocksReplaced;

/** What the library's exact record of an edit would have broken, each with its words for a log. */
suggestions.blocksReplacedReasons = blocksReplacedReasons;
