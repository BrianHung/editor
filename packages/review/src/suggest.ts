import {
  allowDocChange,
  attrsReader,
  changedMapping,
  changedRanges,
  defineFacet,
  defineMarks,
  definePlugin,
  type Extension,
  facets,
  facetValue,
  isAllowedDocChange,
  isHistoryTransaction,
  isRemoteTransaction,
  modeOf,
  randomId,
  union,
} from "@editor-components/core";
import {
  deletion,
  insertion,
  modification,
  suggestChanges,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import { Fragment, type Mark, type MarkSpec, type Node, type ResolvedPos } from "prosemirror-model";
import { type Command, EditorState, NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { AddMarkStep, Mapping, RemoveMarkStep, ReplaceAroundStep, ReplaceStep, type Step } from "prosemirror-transform";
import { copyMeta } from "@editor-components/core/binding";

const KINDS = ["insertion", "deletion", "modification"] as const;

/** What a suggestion's mark does: puts content in, takes it out, or changes a node's attributes or marks. */
type SuggestionKind = (typeof KINDS)[number];

/** Whether a mark's name is a suggestion's. */
const isSuggestionKind = (name: string): name is SuggestionKind => KINDS.some((kind) => kind === name);

/**
 * A suggestion in the document: its id, what it does, and the range it covers (all its pieces, end
 * to end). It puts content in, takes it out, replaces it, or only formats it: a mark or an attribute
 * changed, or the same text taken out and put back otherwise marked or in other blocks.
 */
export interface Suggestion {
  id: string;
  kind: "insert" | "delete" | "replace" | "format";
  from: number;
  to: number;
}

/** Options for `defineSuggestions`. */
export interface SuggestionsOptions {
  /**
   * An id for a new suggestion. By default a random one, so two people suggesting at once never
   * share one; typing next to a suggestion of your own extends it, with its id.
   */
  generateId?: (() => string) | undefined;
}

/** How the editor's suggestions get their ids: the first `defineSuggestions`'s. */
const suggestionIds = defineFacet<() => string, () => string>({ combine: (ids) => ids[0] ?? randomId, name: "suggestionIds" });

/** A transaction already rewritten as suggestions, or an accept or reject: prosemirror-suggest-changes marks it to skip. */
const isSkipped = (tr: Transaction) => "skip" in (tr.getMeta(suggestChangesKey) ?? {});

/**
 * Whether history can invert `step`: prosemirror-suggest-changes makes some replace-around steps
 * whose gap lies outside their range, which apply but can't be undone.
 */
const invertible = (step: Step) => !(step instanceof ReplaceAroundStep) || (step.from <= step.gapFrom && step.gapFrom <= step.gapTo && step.gapTo <= step.to);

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
  const settled = (doc: Node, accept: boolean) => settle(EditorState.create({ doc: part(doc) }), accept, null).doc;
  return typesGoBack(part(proposal.doc)) && settled(proposal.doc, false).eq(settled(before, false)) && settled(proposal.doc, true).eq(settled(tr.doc, true));
}

/** The attributes of prosemirror-suggest-changes' marks, as its schema declares them. */
const suggestionAttrsOf = attrsReader({
  // Its `suggestionIdValidate`, which it doesn't export.
  id: { validate: "number|string" },
  type: { default: "", validate: "string" },
  attrName: { default: null, validate: "string|null" },
  previousValue: { default: null },
  newValue: { default: null },
});

/**
 * Whether each block of `doc` whose type is suggested could be given its type back as it is. A code
 * block made a heading and then split holds a suggested break, a mark a code block can't hold, so
 * rejecting the heading alone couldn't be done.
 */
/** A suggestion mark's id, or undefined without a mark. */
const suggestionIdOf = (mark: Mark | undefined): string | number | undefined => mark && suggestionAttrsOf(mark).id;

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

/** The top-level children of `a` that `b` changes: how many come before them, and after. Null when it changes none. */
function changedChildren(a: Node, b: Node): { from: number; tail: number } | null {
  const start = a.content.findDiffStart(b.content);
  const end = a.content.findDiffEnd(b.content);
  if (start == null || !end) return null;
  const $end = a.resolve(Math.max(start, end.a));
  return { from: a.resolve(start).index(0), tail: a.childCount - ($end.depth ? $end.indexAfter(0) : $end.index(0)) };
}

/**
 * `blocks` as a document of their own, between two empty blocks, so settling it can drop every one
 * of them without ProseMirror filling the emptied document; with what the document must hold before
 * them (a page's title) when they don't start with it. The offset of the first block too.
 */
function padded(doc: Node, blocks: readonly Node[]): { doc: Node; offset: number } {
  const content = Fragment.from(blocks);
  const start = doc.type.contentMatch;
  const head = start.fillBefore(content) ?? Fragment.empty;
  const first = start.matchFragment(head);
  const edge = first?.defaultType?.createAndFill();
  const before = edge && first?.matchType(edge.type)?.matchFragment(content) ? head.addToEnd(edge) : head;
  const end = start.matchFragment(before.append(content));
  const last = end?.defaultType?.createAndFill();
  const after = last ? Fragment.from(last) : Fragment.empty;
  const fill = end?.matchFragment(after)?.fillBefore(Fragment.empty, true) ?? Fragment.empty;
  return { doc: doc.copy(before.append(content).append(after).append(fill)), offset: before.size };
}

/**
 * The siblings from `from` to `to` in `doc` as accepting, or rejecting, every suggestion would give
 * them (but struck blocks, with `keepStruck`), and where a position among them goes in those.
 * Settled with the top-level blocks holding them, as a suggestion on one of those (a list's type
 * changed) may decide what the siblings can be, and only when they suggest anything.
 */
function settled(doc: Node, from: number, to: number, accept: boolean, keepStruck = false): { content: Fragment; offset: (pos: number) => number } {
  let suggests = false;
  doc.nodesBetween(from, to, (node) => !(suggests ||= node.marks.some((mark) => isSuggestionKind(mark.type.name))));
  const $from = doc.resolve(from);
  if (!suggests) return { content: $from.parent.content.cut($from.parentOffset, to - $from.start()), offset: (pos) => pos - from };
  const [first, last] = [$from.index(0), doc.resolve(to).indexAfter(0)];
  const blocks = doc.content.content.slice(first, Math.max(first + 1, last));
  const part = padded(doc, blocks);
  const shift = part.offset - $from.posAtIndex(first, 0);
  const tr = settle(EditorState.create({ doc: part.doc }), accept, null, keepStruck);
  const [a, b] = [tr.mapping.map(from + shift, 1), tr.mapping.map(to + shift, -1)];
  const $a = tr.doc.resolve(a);
  return { content: $a.parent.content.cut($a.parentOffset, b - $a.start()), offset: (pos) => tr.mapping.map(pos + shift) - a };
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
    const kept = Fragment.from(settled(before, from, to, false, true).content.content.map(struck));
    const { content: made, offset } = settled(after, from, to + delta, true);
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
    const { selection } = tr;
    if (selection instanceof TextSelection)
      out.setSelection(TextSelection.between(out.doc.resolve(place(selection.anchor)), out.doc.resolve(place(selection.head))));
    else {
      const $pos = out.doc.resolve(place(selection.from));
      const node = selection instanceof NodeSelection ? $pos.nodeAfter : null;
      out.setSelection(node && NodeSelection.isSelectable(node) ? NodeSelection.create(out.doc, $pos.pos) : Selection.near($pos));
    }
    if (tr.storedMarksSet) out.setStoredMarks(tr.storedMarks);
    return tr.scrolledIntoView ? out.scrollIntoView() : out;
  }
  return tr;
}

/** Whether `node` is a block suggested for deletion. */
const isStruck = (node: Node) => !node.isInline && node.marks.some((mark) => mark.type.name === "deletion");

/** Whether `$pos` is inside a block suggested for deletion. */
function isInStruck($pos: ResolvedPos): boolean {
  for (let depth = $pos.depth; depth > 0; depth--) if (isStruck($pos.node(depth))) return true;
  return false;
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
  record.setSelection(tr.selection.map(record.doc, record.mapping));
  if (tr.storedMarksSet) record.setStoredMarks(tr.storedMarks);
  return tr.scrolledIntoView ? record.scrollIntoView() : record;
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
 * `tr`, recorded as suggestions, which no mode or filter rewrites again. A struck block is no longer
 * the document's: a range over all of it leaves it as it is, its own suggestion still, and records
 * the rest. An edit into one (typing in it, a join, a range ending in it) has nothing there to act
 * on, and recorded it would bring the struck text back on accepting; it is refused, the block
 * selected to show why.
 */
function asProposal(edit: Transaction, state: EditorState): Transaction {
  const tr = markingAroundStruck(droppingUnstruck(typedOver(edit, state)), state);
  const struck = struckChanged(tr);
  const into = struck.find(({ pos, node }) => tr.mapping.map(pos, 1) < tr.mapping.map(pos + node.nodeSize, -1));
  if (into) return state.tr.setSelection(NodeSelection.create(state.doc, into.pos)).scrollIntoView();
  // Left out, as the edit mode leaves out a type a block's place can't hold.
  if (tr.steps.every(isRetyping) && strandsStruck(tr)) return state.tr;
  const generateId = facetValue(state, suggestionIds);
  let proposal: Transaction | null = null;
  try {
    proposal = recording(tr, state, generateId);
  } catch {
    // Recorded as the blocks replaced, below.
  }
  // The library's record is kept where history can undo it, its cursor is in the block the edit's
  // is (where in it is set after) and not in a block it struck out (where typing on is refused), it
  // leaves the struck blocks deleted whole as they were rather than taking them into its own
  // suggestion, and it settles as the edit was made.
  const exact = (proposal: Transaction) =>
    proposal.steps.every(invertible) &&
    !isInStruck(proposal.selection.$head) &&
    placeIn(proposal.selection.$head).text === placeIn(tr.selection.$head).text &&
    struck.every(({ pos, node }) => proposal.doc.nodeAt(proposal.mapping.map(pos, 1))?.eq(node)) &&
    settlesAsMade(state, tr, proposal);
  const recorded = proposal && exact(proposal) ? placing(proposal, tr) : replacingBlocks(tr, state, generateId);
  return allowDocChange(recorded.setMeta(suggestChangesKey, { skip: true }));
}

/**
 * What the suggest mode dispatches in place of `tr`: a local edit rewritten as suggestions. An undo
 * or redo goes through as it is, taking back or putting again what was suggested; so does a change
 * the app makes on its own (`allowDocChange`: an upload's address going in), which isn't the person's.
 */
const suggest = (tr: Transaction, state: EditorState) => {
  if (modeOf(state) !== "suggest" || !tr.docChanged || isRemoteTransaction(tr, state) || isSkipped(tr) || isAllowedDocChange(tr)) return tr;
  // What an IME composes goes in as typed, so the composition isn't broken; it is recorded once it ends.
  return isHistoryTransaction(tr, state) || isComposed(tr) ? allowDocChange(tr) : asProposal(tr, state);
};

/** Whether ProseMirror dispatched `tr` for text an IME is composing. */
const isComposed = (tr: Transaction) => tr.getMeta("composition") != null;

/** A composition the suggest mode let through: the transactions since it began. */
interface Composing {
  trs: readonly Transaction[];
}

const composingKey = new PluginKey<Composing | null>("suggestedComposition");

/**
 * The composed text, as a suggestion. Only the composed steps are taken back, last first and each
 * mapped past what came after it, as prosemirror-history undoes an event; what it didn't compose (a
 * peer's edit, a block id appended) stays where it is, so a binding that sends steps never sends it
 * again. The composed steps then go in again on that document, recorded as a suggestion against it.
 * A composed step whose text a peer deleted meanwhile maps to nothing and stays deleted. Null when
 * one taken back can't go in again, which leaves the text as typed rather than lose it.
 */
function recordComposition(state: EditorState, { trs }: Composing): Transaction | null {
  const steps = trs.flatMap((tr) => tr.steps.map((step, i) => ({ step, doc: tr.docs[i] ?? tr.doc, composed: isComposed(tr) })));
  const n = steps.length;
  // From each step's document to the one now, then through what is taken back and what goes in again.
  const mapping = new Mapping(steps.map(({ step }) => step.getMap()));
  const tr = state.tr;
  const inverses = new Map<number, number>();
  for (const [i, { step, doc, composed }] of [...steps.entries()].reverse()) {
    if (!composed) continue;
    const inverse = step.invert(doc).map(mapping.slice(i + 1));
    if (!inverse || tr.maybeStep(inverse).failed) continue;
    mapping.appendMap(inverse.getMap(), i);
    inverses.set(i, mapping.maps.length - 1);
  }
  if (!inverses.size) return null;
  const base = EditorState.create({ doc: tr.doc, selection: state.selection.map(tr.doc, mapping.slice(n)), plugins: state.plugins });
  const edit = base.tr;
  for (const [i, { step }] of steps.entries()) {
    const at = inverses.get(i);
    if (at === undefined) continue;
    const mapped = step.map(mapping.slice(i + 1));
    if (!mapped || edit.maybeStep(mapped).failed) return null;
    mapping.appendMap(mapped.getMap(), at);
  }
  edit.setSelection(state.selection.map(edit.doc, mapping.slice(n)));
  const proposal = asProposal(edit, base);
  for (const step of proposal.steps) tr.step(step);
  tr.setSelection(Selection.fromJSON(tr.doc, proposal.selection.toJSON())).setMeta(composingKey, null);
  // One undo event with the composition, though a peer's edit came after it.
  const composed = trs.filter(isComposed);
  tr.setMeta("appendedTransaction", composed[composed.length - 1]);
  return allowDocChange(tr.setMeta(suggestChangesKey, { skip: true }));
}

/** Holds what an IME composes in the suggest mode, and records it as a suggestion once the composition ends. */
const compositionPlugin = () =>
  new Plugin<Composing | null>({
    key: composingKey,
    state: {
      init: () => null,
      apply(tr, value, old) {
        if (tr.getMeta(composingKey) === null) return null;
        if (value) return tr.docChanged ? { trs: [...value.trs, tr] } : value;
        return isComposed(tr) && tr.docChanged && modeOf(old) === "suggest" ? { trs: [tr] } : null;
      },
    },
    view: (view) => ({
      update() {
        if (view.composing || !composingKey.getState(view.state)) return;
        // Not in the update that ended it: ProseMirror is still drawing that one.
        queueMicrotask(() => {
          const value = composingKey.getState(view.state);
          if (view.isDestroyed || view.composing || !value) return;
          view.dispatch(recordComposition(view.state, value) ?? view.state.tr.setMeta(composingKey, null));
        });
      },
    }),
  });

/** `spec` read before other marks' rules for its tags: a suggestion's `<del>` is not a strikethrough's. */
const first = ({ parseDOM, ...spec }: MarkSpec): MarkSpec => (parseDOM ? { ...spec, parseDOM: parseDOM.map((rule) => ({ priority: 60, ...rule })) } : spec);

/** A JSON value from the DOM, or null when it isn't one. */
function jsonOf(text: string | undefined): unknown {
  try {
    return text === undefined ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * prosemirror-suggest-changes' modification, with every attribute written to the DOM and read
 * back: the library writes the values as JSON but reads them as text, and leaves `attrName` out, so
 * a suggested Turn into or attribute in saved HTML couldn't be rejected.
 */
const modificationSpec: MarkSpec = {
  ...modification,
  toDOM: (mark, inline) => {
    const { id, type, attrName, previousValue, newValue } = suggestionAttrsOf(mark);
    return [
      inline ? "span" : "div",
      {
        "data-type": "modification",
        "data-id": JSON.stringify(id),
        "data-mod-type": type,
        "data-mod-attr": attrName ?? undefined,
        "data-mod-prev-val": JSON.stringify(previousValue),
        "data-mod-new-val": JSON.stringify(newValue),
      },
      0,
    ];
  },
  parseDOM: ["span", "div"].map((tag) => ({
    tag: `${tag}[data-type=modification]`,
    priority: 60,
    getAttrs: (dom: HTMLElement) =>
      dom.dataset.id
        ? {
            id: jsonOf(dom.dataset.id),
            type: dom.dataset.modType,
            attrName: dom.dataset.modAttr ?? null,
            previousValue: jsonOf(dom.dataset.modPrevVal),
            newValue: jsonOf(dom.dataset.modNewVal),
          }
        : false,
  })),
};

/**
 * Suggested edits on prosemirror-suggest-changes: in the `"suggest"` mode, or through
 * `proposeEdit`, an edit is recorded as `insertion`, `deletion` and `modification` marks to accept
 * or reject.
 */
export function defineSuggestions({ generateId }: SuggestionsOptions = {}): Extension<never, "insertion" | "deletion" | "modification"> {
  return union(
    defineMarks({ insertion: first(insertion), deletion: first(deletion), modification: modificationSpec }),
    facets.blockMarks.of(KINDS),
    definePlugin(suggestChanges()),
    definePlugin(suggestionsPlugin()),
    definePlugin(compositionPlugin()),
    facets.dispatchFilters.of(suggest),
    generateId ? suggestionIds.of(generateId) : union(),
  );
}

/**
 * Run `command` with its edit recorded as a suggestion, in any mode, `"view"` too: a mode limits
 * what the reader types, not what the app proposes, and a suggestion changes nothing until it is
 * accepted. Without `defineSuggestions`, it returns false.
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
  text: string;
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
      if (isSuggestionKind(kind))
        out.push({
          id: String(suggestionAttrsOf(mark).id),
          stored: suggestionAttrsOf(mark).id,
          kind,
          from: pos,
          to: pos + node.nodeSize,
          text: node.textContent,
        });
    }
  });
  return out;
}

/** The suggestions the pieces make up, each covering all its pieces end to end, in document order. */
function suggestionsOf(pieces: readonly Piece[]): Suggestion[] {
  const found = new Map<string, { id: string; from: number; to: number; text: Record<SuggestionKind, string | null> }>();
  for (const { id, kind, from, to, text } of pieces) {
    const seen = found.get(id) ?? { id, from, to, text: { insertion: null, deletion: null, modification: null } };
    seen.from = Math.min(seen.from, from);
    seen.to = Math.max(seen.to, to);
    seen.text[kind] = (seen.text[kind] ?? "") + text;
    found.set(id, seen);
  }
  return [...found.values()]
    .map(({ id, from, to, text: { insertion, deletion } }): Suggestion => {
      const kind =
        insertion === null ? (deletion === null ? "format" : "delete") : deletion === null ? "insert" : insertion === deletion ? "format" : "replace";
      return { id, kind, from, to };
    })
    .sort((a, b) => a.from - b.from);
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

/** What prosemirror-suggest-changes marks an inserted or deleted break between blocks with. */
const BREAK = "\u200B";

/** The suggestion a break's mark at the start (or end) of `block` belongs to, if it has one there. */
function breakAt(block: Node | null, start: boolean): unknown {
  let node = block;
  while (node && !node.isText) node = start ? node.firstChild : node.lastChild;
  const text = node?.text ?? "";
  if (!node || text[start ? 0 : text.length - 1] !== BREAK) return undefined;
  return suggestionIdOf(node.marks.find((mark) => isSuggestionKind(mark.type.name)));
}

/**
 * Where the other half of a break begins (or ends) among the siblings before (or after) `pos`, when
 * the block after (or before) `pos` is one half: the two settle together, so a range holding one
 * takes in the other.
 */
function partOf(doc: Node, pos: number, backward: boolean): number | null {
  const $pos = doc.resolve(pos);
  const id = breakAt(backward ? $pos.nodeAfter : $pos.nodeBefore, backward);
  if (id === undefined) return null;
  const { parent } = $pos;
  let at = pos;
  for (let i = backward ? $pos.index() - 1 : $pos.indexAfter(); i >= 0 && i < parent.childCount; i += backward ? -1 : 1) {
    const child = parent.child(i);
    at += backward ? -child.nodeSize : child.nodeSize;
    if (breakAt(child, !backward) === id) return at;
  }
  return null;
}

/** Whether `node` is text only marking breaks. */
const isBreak = (node: Node) => !!node.text && [...node.text].every((char) => char === BREAK);

/**
 * Where the run of `mark` from `pos` ends, going on into the next textblock where it starts with the
 * same mark: the two halves of a break.
 */
function markEnd(doc: Node, pos: number, mark: Mark): number {
  for (;;) {
    const $pos = doc.resolve(pos);
    const after = $pos.nodeAfter;
    if (after) {
      if (!mark.isInSet(after.marks)) return pos;
      pos += after.nodeSize;
      continue;
    }
    const next = $pos.depth ? Selection.findFrom(doc.resolve($pos.after()), 1, true) : null;
    if (!next || !mark.isInSet(next.$from.nodeAfter?.marks ?? [])) return pos;
    // Only the tokens closing this textblock and opening the next lie between: nothing is skipped.
    const shared = $pos.sharedDepth(next.from);
    if (next.from - pos !== $pos.depth - shared + next.$from.depth - shared) return pos;
    pos = next.from;
  }
}

/** `node`'s type, attributes and marks with the modifications `ours` picks taken off, and undone when `undo`. */
function unmodified(node: Node, ours: (mark: Mark) => boolean, undo: boolean) {
  const { schema } = node.type;
  let { type, marks } = node;
  const attrs: Record<string, unknown> = { ...node.attrs };
  for (const mark of node.marks) {
    if (mark.type !== schema.marks.modification || !ours(mark)) continue;
    marks = mark.removeFromSet(marks);
    if (!undo) continue;
    const { type: what, attrName, previousValue, newValue } = suggestionAttrsOf(mark);
    if (what === "nodeType" && typeof previousValue === "string") type = schema.nodes[previousValue] ?? type;
    // An attribute the node's earlier type didn't have is stored as null: its default then.
    else if (what === "attr" && attrName !== null) attrs[attrName] = previousValue ?? undefined;
    else if (what === "mark") {
      if (newValue) marks = schema.markFromJSON(newValue).removeFromSet(marks);
      if (previousValue) marks = schema.markFromJSON(previousValue).addToSet(marks);
    }
  }
  return { type, attrs, marks };
}

/**
 * Settle the suggestion stored as `id`, or every one when it is null: accepted, its insertions
 * and modifications stay and its deletions go; rejected, its insertions go, its deletions stay and
 * its modifications are undone; with `keepStruck`, struck blocks stay as they are.
 * prosemirror-suggest-changes' own commands settle every modification in the document with any
 * one suggestion, and take text out with a space beside it, so this settles each node itself.
 */
function settle(state: EditorState, accept: boolean, id: string | number | null, keepStruck = false): Transaction {
  const tr = state.tr;
  const { insertion, deletion, modification } = state.schema.marks;
  const [drop, keep] = accept ? [deletion, insertion] : [insertion, deletion];
  const ours = (mark: Mark) => id === null || suggestionAttrsOf(mark).id === id;
  const edits: { pos: number; edit: (at: number) => unknown }[] = [];
  const breaks: { pos: number; mark: Mark }[] = [];
  const markups: ({ pos: number } & ReturnType<typeof unmodified>)[] = [];
  const inKept = ($pos: ResolvedPos) => {
    for (let depth = $pos.depth; depth > 0; depth--) if ($pos.node(depth).marks.some((mark) => mark.type === keep && ours(mark))) return true;
    return false;
  };
  state.doc.descendants((node, pos) => {
    if (keepStruck && isStruck(node)) return false;
    const mark = node.marks.find((mark) => (mark.type === drop || mark.type === keep) && ours(mark));
    const end = (at: number) => at + node.nodeSize;
    if (node.marks.some((mark) => mark.type === modification && ours(mark))) {
      markups.push({ pos, ...unmodified(node, ours, !accept) });
    }
    if (node.isInline) {
      // A break to drop joins its block to the next; one to keep goes, its blocks staying parted.
      if (!mark) return false;
      if (mark.type === drop && node.text?.includes(BREAK)) breaks.push({ pos, mark });
      else if (mark.type === drop || isBreak(node)) edits.push({ pos, edit: (at) => tr.delete(at, end(at)) });
      else edits.push({ pos, edit: (at) => tr.removeMark(at, end(at), mark) });
      return false;
    }
    if (mark?.type === drop) {
      edits.push({ pos, edit: (at) => tr.deleteRange(at, end(at)) });
      return false;
    }
    if (mark) edits.push({ pos, edit: (at) => tr.removeNodeMark(at, mark) });
    // A break joined into a block that can't mark its text (a code block) is left there unmarked,
    // the suggestion of the block it went into, or of none.
    if (node.isTextblock && keep && !node.type.allowsMarkType(keep) && (id === null || mark || inKept(state.doc.resolve(pos))))
      node.forEach((child, offset) => {
        for (let i = child.text?.indexOf(BREAK) ?? -1; i >= 0; i = child.text?.indexOf(BREAK, i + 1) ?? -1)
          edits.push({ pos: pos + 1 + offset + i, edit: (at) => tr.delete(at, at + 1) });
      });
    return true;
  });
  const mapped = (pos: number) => {
    const { pos: at, deleted } = tr.mapping.mapResult(pos, 1);
    return deleted ? null : at;
  };
  for (const { pos, edit } of edits.reverse()) {
    const at = mapped(pos);
    if (at !== null) edit(at);
  }
  // In document order, so a break's first half joins through its second, the block before
  // keeping its type and marks as a join does.
  for (const { pos, mark } of breaks) {
    const at = mapped(pos);
    if (at !== null) tr.delete(at, markEnd(tr.doc, at, mark));
  }
  // Last, once each block holds what it will: a type that can't take that back, as a code block
  // can't take another suggestion's marks, stays suggested.
  for (const { pos, type, attrs, marks } of markups.reverse()) {
    const at = mapped(pos);
    if (at === null) continue;
    const $at = tr.doc.resolve(at);
    const node = $at.nodeAfter;
    if (node && $at.parent.canReplaceWith($at.index(), $at.index() + 1, type) && type.validContent(node.content)) tr.setNodeMarkup(at, type, attrs, marks);
  }
  return tr.setMeta(suggestChangesKey, { skip: true });
}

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
