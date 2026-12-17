// Settling suggestions: accepting or rejecting them, in a document or in a part of one.
import { suggestChangesKey } from "@handlewithcare/prosemirror-suggest-changes";
import { Fragment, type Mark, type Node, type ResolvedPos } from "prosemirror-model";
import { EditorState, Selection, type Transaction } from "prosemirror-state";
import { BREAK, isBreak, isStruck, isSuggestionKind, suggestionAttrsOf, suggestionIdOf } from "./marks";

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
export function partOf(doc: Node, pos: number, backward: boolean): number | null {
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
export function changedChildren(a: Node, b: Node): { from: number; tail: number } | null {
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
export function padded(doc: Node, blocks: readonly Node[]): { doc: Node; offset: number } {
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
export function settled(
  doc: Node,
  from: number,
  to: number,
  accept: boolean,
  keepStruck = false,
): { content: Fragment; offset: (pos: number) => number } | null {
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
