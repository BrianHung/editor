// Recording an edit as suggestions.
import { Effect, Facet, facetValue, mode } from "@editor-components/core";
import { carryOver, copyMeta } from "@editor-components/core/binding";
import { changedRanges, keepsBlockMarks, logWarning, randomId } from "@editor-components/core/internal";

import { suggestChangesKey, transformToSuggestionTransaction } from "@handlewithcare/prosemirror-suggest-changes";
import type { Node, ResolvedPos } from "prosemirror-model";
import { EditorState, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceAroundStep, type Step } from "prosemirror-transform";
import { BREAK, isInStruck, isSuggestionKind, suggestionAttrsOf } from "./marks";
import { replacingBlocks } from "./replace-blocks";
import { changedChildren, padded, settle } from "./settle";
import { refusal, shaped, struckChanged } from "./shape";

/** How the editor's suggestions get their ids: the first `suggestions`'s. */
export const suggestionIds = Facet.define<() => string, () => string>({ combine: (ids) => ids[0] ?? randomId, name: "suggestionIds" });

/** What the library's exact record of an edit would have broken, each with its words for a log. */
export const blocksReplacedReasons = {
  "not-invertible": "a step history can't undo",
  "cursor-in-struck": "the cursor in a struck block",
  "cursor-moved": "the cursor in another block than the edit's",
  "struck-taken": "a struck block taken into its own suggestion",
  "settles-differently": "settling unlike the edit",
  threw: "the library threw",
} as const;

/** Why an edit was recorded as its blocks replaced, a code a log can switch on. */
export type BlocksReplacedReason = keyof typeof blocksReplacedReasons;

/** An edit recorded as its blocks replaced rather than as the library's exact record. */
export interface ReplacedBlocks {
  /** What the exact record would have broken, or that it threw. */
  reason: BlocksReplacedReason;
  /** The reason in words: "a step history can't undo". */
  message: string;
  /** What prosemirror-suggest-changes, or ProseMirror under it, threw, when `reason` is `"threw"`. */
  error?: Error | undefined;
}

/**
 * On the transaction that records an edit as its blocks replaced, heard once it is applied:
 * `onEffect(suggestions.blocksReplaced, (why) => log(why.reason))`.
 */
export const blocksReplaced = Effect.define<ReplacedBlocks>({ name: "blocksReplaced" });

/**
 * Whether history can invert `step`: prosemirror-suggest-changes makes some replace-around steps
 * whose gap lies outside their range, which apply but can't be undone.
 */
const invertible = (step: Step) => !(step instanceof ReplaceAroundStep) || (step.from <= step.gapFrom && step.gapFrom <= step.gapTo && step.gapTo <= step.to);

/**
 * Whether each block of `doc` whose type is suggested could be given its type back as it is. A code
 * block made a heading and then split holds a suggested break, a mark a code block can't hold, so
 * rejecting the heading alone couldn't be done.
 */
function typesGoBack(doc: Node): boolean {
  let back = true;
  doc.descendants((node) => {
    for (const mark of node.marks)
      if (mark.type.name === "modification" && suggestionAttrsOf(mark).type === "nodeType") {
        const previous = suggestionAttrsOf(mark).previousValue;
        back &&= typeof previous === "string" && !!doc.type.schema.nodes[previous]?.validContent(node.content);
      }
    return back;
  });
  return back;
}

/**
 * Whether `proposal`, prosemirror-suggest-changes' record of `tr`, settles as `tr` would: rejected,
 * the document is as rejecting gave before; accepted, as accepting `tr` made as it is. The library
 * records much exactly (typing, an inserted break, a join), but not all: it can't mark a code
 * block's text, and leaves some edits across blocks unrejectable. Compared over the top-level
 * blocks the edit changed and two on each side (rejecting a break joins it into the block before),
 * so the check costs the edit, not the document.
 */
function settlesAsMade(state: EditorState, tr: Transaction, proposal: Transaction): boolean {
  const before = state.doc;
  const ranges = [changedChildren(before, proposal.doc), changedChildren(before, tr.doc)].filter((range) => range !== null);
  if (!ranges.length) return true;
  const from = Math.max(0, Math.min(...ranges.map((range) => range.from)) - 2);
  const tail = Math.max(0, Math.min(...ranges.map((range) => range.tail)) - 2);
  const part = (doc: Node) => padded(doc, doc.content.content.slice(from, doc.childCount - tail)).doc;
  const settledPart = (doc: Node, accept: boolean) => settle(EditorState.create({ doc: part(doc) }), accept, null).doc;
  return (
    typesGoBack(part(proposal.doc)) &&
    settledPart(proposal.doc, false).eq(settledPart(before, false)) &&
    settledPart(proposal.doc, true).eq(settledPart(tr.doc, true))
  );
}

/** `node`'s text if it is its block's own, not struck. */
const ownText = (node: Node) => (node.text && !node.marks.some((mark) => mark.type.name === "deletion") ? node.text : "");

/** The text of the block `$pos` is in, and how much of it is before `$pos`, struck text and breaks' marks left out. */
function placeIn($pos: ResolvedPos): { text: string; at: number } {
  let [text, at] = ["", 0];
  $pos.parent.forEach((node, offset) => {
    const own = ownText(node);
    if (offset < $pos.parentOffset) at = text.length + own.slice(0, $pos.parentOffset - offset).replaceAll(BREAK, "").length;
    text += own.replaceAll(BREAK, "");
  });
  return { text, at };
}

/**
 * `proposal` with its cursor where `tr`'s is, in the same block. The library maps the selection
 * back to before the edit and on through its record, which puts it after what was deleted.
 */
function placing(proposal: Transaction, tr: Transaction): Transaction {
  const [want, $head] = [placeIn(tr.selection.$head).at, proposal.selection.$head];
  if (!tr.selection.empty || placeIn($head).at === want) return proposal;
  let [pos, seen] = [$head.start(), 0];
  $head.parent.forEach((node, offset) => {
    const own = ownText(node);
    for (let i = 0; i < own.length && seen < want; i++) {
      if (own[i] !== BREAK) seen++;
      pos = $head.start() + offset + i + 1;
    }
  });
  return proposal.setSelection(TextSelection.create(proposal.doc, pos));
}

/**
 * prosemirror-suggest-changes' record of `tr`. The library records a mark as its range replaced, and
 * takes each later step past the records before it itself, which goes wrong in a block suggested
 * as inserted: each record takes in the one before, doubling the document with every block a mark
 * crosses. Marks over ranges apart are independent, so a transaction only of marks is recorded a
 * range at a time, over the record so far; the steps on one range (a mark taken off, another put
 * on) are recorded together.
 */
function recording(tr: Transaction, state: EditorState, generateId: () => string): Transaction {
  const steps = tr.steps.filter((step) => step instanceof AddMarkStep || step instanceof RemoveMarkStep);
  if (steps.length < tr.steps.length) return transformToSuggestionTransaction(tr, state, generateId);
  const record = state.tr;
  for (const range of rangesOf(steps)) {
    const at = EditorState.create({ doc: record.doc });
    const marking = at.tr;
    for (const step of range) {
      const mapped = step.map(record.mapping);
      if (mapped) marking.step(mapped);
    }
    for (const recorded of transformToSuggestionTransaction(marking, at, generateId).steps) record.step(recorded);
  }
  return carryOver(tr, record, tr.selection.map(record.doc, record.mapping));
}

/** `steps` in runs over ranges apart, each run's steps in their order. */
function rangesOf(steps: readonly (AddMarkStep | RemoveMarkStep)[]): (AddMarkStep | RemoveMarkStep)[][] {
  const ranges: { from: number; to: number; steps: (AddMarkStep | RemoveMarkStep)[] }[] = [];
  for (const step of steps) {
    const meets = ranges.filter((range) => range.from <= step.to && step.from <= range.to);
    const merged = {
      from: Math.min(step.from, ...meets.map((range) => range.from)),
      to: Math.max(step.to, ...meets.map((range) => range.to)),
      steps: [...meets.flatMap((range) => range.steps), step],
    };
    ranges.splice(0, ranges.length, ...ranges.filter((range) => !meets.includes(range)), merged);
  }
  return ranges.map((range) => steps.filter((step) => range.steps.includes(step)));
}

/**
 * `edit`, recorded as suggestions, which no mode or filter rewrites again. It goes through four
 * stages, each with what it guarantees the next:
 *
 * 1. Shaped (`shaped`): the edit as it acts on this document. A struck block is no longer the
 *    document's: marks go around it, text a join un-struck goes, a range typed over closes up.
 * 2. Refused (`refusal`): an edit into a struck block (typing in it, a join, a range ending in it)
 *    has nothing there to act on, and recorded it would bring the struck text back on accepting,
 *    so it changes nothing and selects the block to show why; a retyping that would strand one is
 *    left out, as the edit mode leaves out a type a block's place can't hold.
 * 3. Recorded: prosemirror-suggest-changes' record where it is exact (`inexactness` names each way
 *    it can fail to be), else the blocks the edit changed recorded as replaced (`replacingBlocks`),
 *    which is exact by construction. Either way rejecting gives back the document before the edit,
 *    and accepting gives what accepting the edit as made would.
 * 4. Finished (`finished`): no step that changes nothing, and marked as a record. A record that
 *    marks blocks, where the replica keeps no marks on them (`keepsBlockMarks`), is refused.
 */
export function asProposal(edit: Transaction, state: EditorState): Transaction {
  const tr = shaped(edit, state);
  const refused = refusal(tr, state);
  if (refused) return refused;
  const record = recorded(tr, state);
  return marksBlocks(record) && !facetValue(state, keepsBlockMarks) ? unkept(state) : record;
}

/** The library's record of `tr` where it is exact, else its blocks recorded as replaced. */
function recorded(tr: Transaction, state: EditorState): Transaction {
  const generateId = facetValue(state, suggestionIds);
  const library = libraryRecord(tr, state, generateId);
  if (library instanceof Error) return replaced(tr, state, generateId, "threw", library);
  const reason = inexactness(library, tr, state);
  return reason ? replaced(tr, state, generateId, reason) : finished(placing(library, tr), state);
}

/** Whether `record` leaves a block it changed marked as a suggestion. */
function marksBlocks(record: Transaction): boolean {
  let marked = false;
  for (const { from, to } of changedRanges([record]))
    record.doc.nodesBetween(from, to, (node) => {
      marked ||= !node.isInline && node.marks.some((mark) => isSuggestionKind(mark.type.name));
      return !marked;
    });
  return marked;
}

/** In place of a record the replica couldn't hold: nothing, with a warning saying why. */
function unkept(state: EditorState): Transaction {
  logWarning(
    "review/block-marks-not-kept",
    "This edit can't be suggested: the collaboration binding doesn't keep marks on blocks, where it would be recorded. Type within a block, or switch to editing.",
  );
  return state.tr;
}

/** `tr` recorded as the blocks it changed replaced, carrying why (`suggestions.blocksReplaced`). */
function replaced(tr: Transaction, state: EditorState, generateId: () => string, reason: BlocksReplacedReason, error?: Error): Transaction {
  const why: ReplacedBlocks = { reason, message: blocksReplacedReasons[reason], ...(error && { error }) };
  return Effect.add(finished(replacingBlocks(tr, state, generateId), state), blocksReplaced.of(why));
}

/**
 * prosemirror-suggest-changes' record of `tr`, or the error it threw: it throws where it can't
 * follow a step (a replace-around whose node it can't find), and ProseMirror where its record
 * makes a structure the schema refuses. Either is the blocks recorded as replaced instead.
 */
function libraryRecord(tr: Transaction, state: EditorState, generateId: () => string): Transaction | Error {
  try {
    return recording(tr, state, generateId);
  } catch (error) {
    if (error instanceof Error) return error;
    throw error;
  }
}

/**
 * What an exact record holds, each named: the first `record` breaks, or null. The library records
 * much exactly (typing, an inserted break, a join), but not all: it can't mark a code block's text,
 * makes some steps history can't invert, and leaves some edits across blocks unrejectable.
 */
function inexactness(record: Transaction, edit: Transaction, state: EditorState): BlocksReplacedReason | null {
  const { $head } = record.selection;
  if (!record.steps.every(invertible)) return "not-invertible";
  // Where in the block is set after (`placing`); typing on in a struck block would be refused.
  if (isInStruck($head)) return "cursor-in-struck";
  if (placeIn($head).text !== placeIn(edit.selection.$head).text) return "cursor-moved";
  if (!struckChanged(edit).every(({ pos, node }) => record.doc.nodeAt(record.mapping.map(pos, 1))?.eq(node))) return "struck-taken";
  if (!settlesAsMade(state, edit, record)) return "settles-differently";
  return null;
}

/**
 * `record` as dispatched: marked as a record, which no filter rewrites again, and without the steps
 * that change nothing (the library marks empty ranges), which a peer's rebase maps to nothing,
 * taking history's record of where the undo event starts with them.
 */
function finished(record: Transaction, state: EditorState): Transaction {
  const empty = (step: Step) => (step instanceof AddMarkStep || step instanceof RemoveMarkStep) && step.from >= step.to;
  let out = record;
  if (record.steps.some(empty)) {
    out = copyMeta(record, state.tr);
    for (const step of record.steps) if (!empty(step)) out.step(step);
    carryOver(record, out, Selection.fromJSON(out.doc, record.selection.toJSON()));
  }
  return mode.allowDocChange(out.setMeta(suggestChangesKey, { skip: true }));
}
