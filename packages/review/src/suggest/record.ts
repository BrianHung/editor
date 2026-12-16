// Recording an edit as suggestions.
import { addEffects, allowDocChange, defineEffect, defineFacet, facetValue, randomId } from "@editor-components/core";
import { carryOver, copyMeta } from "@editor-components/core/binding";
import { suggestChangesKey, transformToSuggestionTransaction } from "@handlewithcare/prosemirror-suggest-changes";
import { Fragment, type Node, type ResolvedPos } from "prosemirror-model";
import { EditorState, NodeSelection, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceAroundStep, ReplaceStep, type Step } from "prosemirror-transform";
import { BREAK, isInStruck, isStruck, suggestionAttrsOf, suggestionIdOf } from "./marks";
import { changedChildren, padded, partOf, settle, settled } from "./settle";

/** How the editor's suggestions get their ids: the first `defineSuggestions`'s. */
export const suggestionIds = defineFacet<() => string, () => string>({ combine: (ids) => ids[0] ?? randomId, name: "suggestionIds" });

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
 * `onEffect(blocksReplaced, (why) => log(why.reason))`.
 */
export const blocksReplaced = defineEffect<ReplacedBlocks>();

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

/** Whether `step` gives one block another type in place, as `setBlockType` does. */
const isRetyping = (step: Step) =>
  step instanceof ReplaceAroundStep && step.gapFrom === step.from + 1 && step.gapTo === step.to - 1 && step.slice.size === 2 && step.insert === 1;

/**
 * Whether `tr` leaves a struck block's parent unable to do without it, where it could before, so
 * that accepting would keep an empty block in its place: a list item's paragraph after it turned
 * into a heading, which the item can't start with.
 */
function strandsStruck(tr: Transaction): boolean {
  const { before, doc } = tr;
  const start = before.content.findDiffStart(doc.content);
  const end = before.content.findDiffEnd(doc.content);
  if (start == null || !end) return false;
  const stranded = (node: Node, from: number, to: number) => {
    let found = false;
    node.nodesBetween(from, to, (parent) => {
      if (found || parent.isTextblock || isStruck(parent)) return false;
      const kept: Node[] = [];
      parent.forEach((child) => void (isStruck(child) || kept.push(child)));
      found = kept.length > 0 && kept.length < parent.childCount && !parent.type.validContent(Fragment.from(kept));
      return !found;
    });
    return found;
  };
  return stranded(doc, start, Math.max(start, end.b)) && !stranded(before, start, Math.max(start, end.a));
}

/** The outermost blocks suggested for deletion that `tr` changes, and where they are in `tr.before`. */
function struckChanged(tr: Transaction): { pos: number; node: Node }[] {
  const { before, doc } = tr;
  const start = before.content.findDiffStart(doc.content);
  const end = before.content.findDiffEnd(doc.content);
  const found: { pos: number; node: Node }[] = [];
  if (start == null || !end) return found;
  before.nodesBetween(start, Math.max(start, end.a), (node, pos) => {
    if (node.isInline) return false;
    if (!isStruck(node)) return true;
    if (!doc.nodeAt(tr.mapping.map(pos, 1))?.eq(node)) found.push({ pos, node });
    return false;
  });
  return found;
}

/**
 * `tr` with a cursor after what it put in place of the selection, where it left that range selected.
 * `insertText` collapses the selection only when the range it replaces closes up, and text with a
 * suggestion in it can't join a code block, so here it often doesn't: the next key would type over
 * the one before.
 */
function typedOver(tr: Transaction, state: EditorState): Transaction {
  const { from, to, empty } = state.selection;
  const [step] = tr.steps;
  if (empty || tr.selection.empty || tr.selectionSet || !(step instanceof ReplaceStep) || step.from !== from || step.to !== to) return tr;
  return tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(to)), -1));
}

/**
 * `tr` with the text it took a deletion mark off taken out. A join into a block that can't mark its
 * text (a code block) clears the marks the block doesn't allow, and struck text would come back as
 * the block's own.
 */
function droppingUnstruck(tr: Transaction): Transaction {
  const cleared = tr.steps.flatMap((step, i) =>
    step instanceof RemoveMarkStep && step.mark.type.name === "deletion" ? [{ from: step.from, to: step.to, after: tr.mapping.slice(i + 1) }] : [],
  );
  const start = tr.steps.length;
  for (const { from, to, after } of cleared) {
    const since = tr.mapping.slice(start);
    const [a, b] = [since.map(after.map(from, 1), 1), since.map(after.map(to, -1), -1)];
    if (a < b) tr.delete(a, b);
  }
  return tr;
}

/**
 * `tr` with its marks kept off struck blocks, where it only adds and removes marks: a mark over a
 * range holding one formats the rest, as a range deleted over one leaves it.
 */
function markingAroundStruck(tr: Transaction, state: EditorState): Transaction {
  const steps = tr.steps.filter((step) => step instanceof AddMarkStep || step instanceof RemoveMarkStep);
  if (steps.length < tr.steps.length) return tr;
  const around = state.tr;
  const apply = (step: AddMarkStep | RemoveMarkStep, from: number, to: number) => {
    if (from < to) around.step(step instanceof AddMarkStep ? new AddMarkStep(from, to, step.mark) : new RemoveMarkStep(from, to, step.mark));
  };
  for (const step of steps) {
    let from = step.from;
    around.doc.nodesBetween(step.from, step.to, (node, pos) => {
      if (!isStruck(node)) return !node.isInline;
      apply(step, from, pos);
      from = Math.max(from, pos + node.nodeSize);
      return false;
    });
    apply(step, from, step.to);
  }
  // Marks only inside struck blocks are an edit into them, refused as any other.
  if (!around.docChanged || around.doc.eq(tr.doc)) return tr;
  return around.setSelection(tr.selection.map(around.doc, around.mapping));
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
 * `tr` recorded as blocks replaced, where prosemirror-suggest-changes can't record it exactly: the
 * blocks it changed, in the deepest node holding them all, stay with a `deletion` mark, and what it
 * made of them follows with an `insertion` mark. Blocks already suggested for insertion go for
 * real, and lend their id; blocks already struck stay. So rejecting gives back the blocks as they
 * were, and accepting leaves what `tr` made. The record is made over `state`'s document, the old
 * blocks left where they are, so positions in them (a comment's ends) stay in them.
 */
function replacingBlocks(tr: Transaction, state: EditorState, generateId: () => string): Transaction {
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
    let from = depth < $start.depth ? $start.before(depth + 1) : start;
    let to = depth < $end.depth ? $end.after(depth + 1) : end;
    // A break the library recorded marks both blocks it parts: they settle together, so go together,
    // with what was suggested between them since.
    for (let at = partOf(before, from, true); at !== null; at = partOf(before, from, true)) from = at;
    for (let at = partOf(before, to, false); at !== null; at = partOf(before, to, false)) to = at;
    const $made = after.resolve(from);
    // The edit may have moved blocks across this depth (a lift): then the blocks it made aren't siblings here.
    if ($made.depth !== depth || !$made.sameParent(after.resolve(to + delta))) continue;
    let id: unknown;
    before.slice(from, to).content.forEach((block) => void (id ??= suggestionIdOf(insertion.isInSet(block.marks))));
    id ??= generateId();
    const struck = (block: Node) => (isStruck(block) ? block : block.mark(deletion.create({ id }).addToSet(block.marks)));
    // The old blocks as rejecting would give them, and the new as accepting would: suggestions in
    // them (a type changed, a break inserted) are theirs no longer, and the mark of the whole
    // couldn't hold them beside it. A block already struck stays as it is, its own suggestion.
    const rejected = settled(before, from, to, false, true);
    const accepted = settled(after, from, to + delta, true);
    if (!rejected || !accepted) continue;
    const kept = Fragment.from(rejected.content.content.map(struck));
    const { content: made, offset } = accepted;
    const content = kept.append(Fragment.from(made.content.map((block) => block.mark(insertion.create({ id }).addToSet(block.marks)))));
    if (!parent.canReplace(before.resolve(from).index(depth), before.resolve(to).index(depth), content)) continue;
    const old = before.slice(from, to).content;
    // With the edit's meta (a paste's `uiEvent`, `addToHistory`), as prosemirror-suggest-changes carries it to its record.
    const out = copyMeta(tr, state.tr).insert(to, content.cut(kept.size));
    // Only marked, the old blocks keep every position in them; settled differently, they are replaced.
    if (Fragment.from(old.content.map(struck)).eq(kept))
      old.forEach((block, pos) => void (isStruck(block) || out.addNodeMark(from + pos, deletion.create({ id }))));
    else out.replaceWith(from, to, kept);
    // Where `tr`'s selection goes: what is before the blocks stays, what is in or after them follows the record.
    const madeAt = from + kept.size;
    const place = (pos: number) => (pos < from ? pos : pos <= to + delta ? madeAt + offset(pos) : pos - delta + kept.size + made.size - (to - from));
    return carryOver(tr, out, placed(tr.selection, out.doc, place));
  }
  return tr;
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
 * 4. Finished (`finished`): no step that changes nothing, and marked as a record.
 */
export function asProposal(edit: Transaction, state: EditorState): Transaction {
  const tr = shaped(edit, state);
  const refused = refusal(tr, state);
  if (refused) return refused;
  const generateId = facetValue(state, suggestionIds);
  const library = libraryRecord(tr, state, generateId);
  if (library instanceof Error) return replaced(tr, state, generateId, "threw", library);
  const reason = inexactness(library, tr, state);
  return reason ? replaced(tr, state, generateId, reason) : finished(placing(library, tr), state);
}

/** `tr` recorded as the blocks it changed replaced, carrying why (`blocksReplaced`). */
function replaced(tr: Transaction, state: EditorState, generateId: () => string, reason: BlocksReplacedReason, error?: Error): Transaction {
  const why: ReplacedBlocks = { reason, message: blocksReplacedReasons[reason], ...(error && { error }) };
  return addEffects(finished(replacingBlocks(tr, state, generateId), state), blocksReplaced.of(why));
}

/** `selection` in `doc`, each position moved by `place`: a text selection as one, a node's where it can be, else near. */
function placed(selection: Selection, doc: Node, place: (pos: number) => number): Selection {
  if (selection instanceof TextSelection) return TextSelection.between(doc.resolve(place(selection.anchor)), doc.resolve(place(selection.head)));
  const $pos = doc.resolve(place(selection.from));
  const node = selection instanceof NodeSelection ? $pos.nodeAfter : null;
  return node && NodeSelection.isSelectable(node) ? NodeSelection.create(doc, $pos.pos) : Selection.near($pos);
}

/** The edit as it acts on `state`'s document, whose struck blocks are no longer its own. */
const shaped = (edit: Transaction, state: EditorState) => markingAroundStruck(droppingUnstruck(typedOver(edit, state)), state);

/** What to dispatch instead of `tr` where it can't be recorded, or null where it can. */
function refusal(tr: Transaction, state: EditorState): Transaction | null {
  const into = struckChanged(tr).find(({ pos, node }) => tr.mapping.map(pos, 1) < tr.mapping.map(pos + node.nodeSize, -1));
  if (into) return state.tr.setSelection(NodeSelection.create(state.doc, into.pos)).scrollIntoView();
  if (tr.steps.every(isRetyping) && strandsStruck(tr)) return state.tr;
  return null;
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
  return allowDocChange(out.setMeta(suggestChangesKey, { skip: true }));
}
