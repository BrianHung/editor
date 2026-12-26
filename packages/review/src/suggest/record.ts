import { StateEffect, Facet, mode, changedRanges, copyTransaction, logWarning, randomId } from "@editor-components/core";
import { carryOver, copyMeta, keepsBlockMarks } from "@editor-components/core/binding";
import { suggestChangesKey, transformToSuggestionTransaction } from "@handlewithcare/prosemirror-suggest-changes";
import { type Node, type ResolvedPos, Fragment, type Mark } from "prosemirror-model";
import { EditorState, Selection, TextSelection, type Transaction, NodeSelection } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceAroundStep, type Step, ReplaceStep } from "prosemirror-transform";
import { BREAK, isInStruck, isSuggestionKind, suggestionAttrsOf, isStruck, suggestionIdOf, isBreak } from "./marks";

// Settling suggestions: accepting or rejecting them, in a document or in a part of one.

/**
 * Settle the suggestion stored as `id`, or every one when it is null: accepted, its insertions
 * and modifications stay and its deletions go; rejected, its insertions go, its deletions stay and
 * its modifications are undone; with `keepStruck`, struck blocks stay as they are.
 * prosemirror-suggest-changes' own commands settle every modification in the document with any
 * one suggestion, and take text out with a space beside it, so this settles each node itself.
 */
export function settle(state: EditorState, accept: boolean, id: string | number | null, keepStruck = false): Transaction {
  const tr = state.tr;
  const { insertion, deletion, modification } = state.schema.marks;
  const [drop, keep] = accept ? [deletion, insertion] : [insertion, deletion];
  const ours = (mark: Mark) => id === null || suggestionAttrsOf(mark).id === id;
  const edits: { pos: number; edit: (at: number) => unknown }[] = [];
  const breaks: { pos: number; mark: Mark }[] = [];
  const markups: ({ pos: number } & ReturnType<typeof unmodified>)[] = [];
  const struckBreaks = new Set<unknown>();
  const inKept = ($pos: ResolvedPos) => {
    for (let depth = $pos.depth; depth > 0; depth--) if ($pos.node(depth).marks.some((mark) => mark.type === keep && ours(mark))) return true;
    return false;
  };
  state.doc.descendants((node, pos) => {
    if (keepStruck && isStruck(node)) {
      node.descendants((child) => {
        if (child.text?.includes(BREAK)) for (const mark of child.marks) struckBreaks.add(suggestionAttrsOf(mark).id);
      });
      return false;
    }
    const mark = node.marks.find((mark) => (mark.type === drop || mark.type === keep) && ours(mark));
    const end = (at: number) => at + node.nodeSize;
    if (node.marks.some((mark) => mark.type === modification && ours(mark))) {
      markups.push({ pos, ...unmodified(node, ours, !accept) });
    }
    if (node.isInline) {
      // A break to drop joins its block to the next; one to keep goes, its blocks staying parted.
      // The other half of a break begun in a struck block stays, as that block does, its suggestion still.
      if (!mark || (node.text?.includes(BREAK) && struckBreaks.has(suggestionAttrsOf(mark).id))) return false;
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
 * changed) may decide what the siblings can be, and only when they suggest anything. Null when
 * settling doesn't leave them siblings: a break at their edge, settled, joins one into a block beside.
 */
function settled(doc: Node, from: number, to: number, accept: boolean, keepStruck = false): { content: Fragment; offset: (pos: number) => number } | null {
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
  if (b < a || !$a.sameParent(tr.doc.resolve(b))) return null;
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

/** `selection` in `doc`, each position moved by `place`: a text selection as one, a node's where it can be, else near. */
function placed(selection: Selection, doc: Node, place: (pos: number) => number): Selection {
  if (selection instanceof TextSelection) return TextSelection.between(doc.resolve(place(selection.anchor)), doc.resolve(place(selection.head)));
  const $pos = doc.resolve(place(selection.from));
  const node = selection instanceof NodeSelection ? $pos.nodeAfter : null;
  return node && NodeSelection.isSelectable(node) ? NodeSelection.create(doc, $pos.pos) : Selection.near($pos);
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

/** The edit as it acts on `state`'s document, whose struck blocks are no longer its own. */
const shaped = (edit: Transaction, state: EditorState) => markingAroundStruck(droppingUnstruck(typedOver(edit, state)), state);

/** What to dispatch instead of `tr` where it can't be recorded, or null where it can. */
function refusal(tr: Transaction, state: EditorState): Transaction | null {
  const into = struckChanged(tr).find(({ pos, node }) => tr.mapping.map(pos, 1) < tr.mapping.map(pos + node.nodeSize, -1));
  if (into) return state.tr.setSelection(NodeSelection.create(state.doc, into.pos)).scrollIntoView();
  if (tr.steps.every(isRetyping) && strandsStruck(tr)) return state.tr;
  if (wrapsStruck(tr)) return state.tr;
  return null;
}

/**
 * Whether `tr` wraps a block suggested for deletion (Tab nesting a line under it): settled either
 * way, the wrapper would lose that block or keep it in a shape nobody made, so nothing changes.
 */
function wrapsStruck(tr: Transaction): boolean {
  return tr.steps.some((step, i) => {
    if (!(step instanceof ReplaceAroundStep) || step.from !== step.gapFrom || step.to !== step.gapTo || !step.slice.size) return false;
    let found = false;
    tr.docs[i]?.nodesBetween(step.gapFrom, step.gapTo, (node) => {
      found ||= isStruck(node);
      return !found && !node.isTextblock;
    });
    return found;
  });
}

// Recording an edit as suggestions.

/** How the editor's suggestions get their ids: `suggestions({ generateId })`. Two different ones conflict, which throws. */
export const suggestionId = Facet.define<() => string, () => string>({
  combine: (ids) =>
    Facet.combineConfig<{ generate: () => string }>(
      ids.map((generate) => ({ generate })),
      { generate: randomId },
    ).generate,
  name: "suggestionId",
});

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
 * `effectListener(suggestions.blocksReplaced, (why) => log(why.reason))`.
 */
export const blocksReplaced = StateEffect.define<ReplacedBlocks>({ name: "blocksReplaced" });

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
  // Shaped on a copy: a rewrite leaves the edit it is given as it is.
  const tr = shaped(copyTransaction(edit, state), state);
  const refused = refusal(tr, state);
  if (refused) return refused;
  const record = recorded(tr, state);
  return marksBlocks(record) && !keepsBlockMarks.get(state) ? unkept(state) : record;
}

/** The library's record of `tr` where it is exact, else its blocks recorded as replaced. */
function recorded(tr: Transaction, state: EditorState): Transaction {
  const generateId = suggestionId.get(state);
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
  return StateEffect.add(finished(replacingBlocks(tr, state, generateId), state), blocksReplaced.of(why));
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
