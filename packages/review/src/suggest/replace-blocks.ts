import { carryOver, copyMeta } from "@editor-components/core/binding";
import { Fragment, type Node } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { isStruck, suggestionIdOf } from "./marks";
import { partOf, settled } from "./settle";

/**
 * `tr` recorded as blocks replaced, where prosemirror-suggest-changes can't record it exactly: the
 * blocks it changed, in the deepest node holding them all, stay with a `deletion` mark, and what it
 * made of them follows with an `insertion` mark. Blocks already suggested for insertion go for
 * real, and lend their id; blocks already struck stay. So rejecting gives back the blocks as they
 * were, and accepting leaves what `tr` made. The record is made over `state`'s document, the old
 * blocks left where they are, so positions in them (a comment's ends) stay in them.
 */
export function replacingBlocks(tr: Transaction, state: EditorState, generateId: () => string): Transaction {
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
