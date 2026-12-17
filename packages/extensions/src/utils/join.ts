import type { Transaction } from "prosemirror-state";

/**
 * Move the textblock at `pos` to the end of the textblock ending at `end`, which is before it: made
 * that block's type first (`setBlockType`), as a block turned into one is, so a code block's
 * newlines become the schema's line breaks and what can't go there is dropped.
 */
export function joinTextblockTo(tr: Transaction, end: number, pos: number): Transaction {
  const type = tr.doc.resolve(end).parent.type;
  if (tr.doc.nodeAt(pos)?.type !== type) tr.setBlockType(pos + 1, pos + 1, type);
  const block = tr.doc.nodeAt(pos);
  if (!block) return tr;
  // The block moved on by the content put in before it.
  const at = pos + block.content.size;
  return tr.insert(end, block.content).deleteRange(at, at + block.nodeSize);
}
