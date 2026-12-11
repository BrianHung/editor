import { type Node, Slice } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { ReplaceAroundStep } from "prosemirror-transform";
import { columnListDepth } from "./commands";
import { columnWidthOf } from "./schema";

/** What a row needs: unwrapping (one column, or inside a column), its widths filled in, or nothing. */
function repairOf(doc: Node, row: Node, pos: number): "unwrap" | "widths" | null {
  if (row.childCount < 2 || columnListDepth(doc.resolve(pos))) return "unwrap";
  const widths = row.content.content.map(columnWidthOf);
  if (widths.every((w) => w === null)) return null;
  const sum = widths.reduce<number>((a, w) => a + (w ?? 0), 0);
  return widths.includes(null) || Math.abs(sum - 1) > 1e-3 ? "widths" : null;
}

/** Shares summing to 1: each column's `width`, the rest of the row split among those with none. */
function filledWidths(row: Node): number[] {
  const widths = row.content.content.map(columnWidthOf);
  const given = widths.reduce<number>((a, w) => a + (w ?? 0), 0);
  const missing = widths.filter((w) => w === null).length;
  const share = missing && given < 1 ? (1 - given) / missing : 1 / widths.length;
  const raw = widths.map((w) => w ?? share);
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => Math.round((w / sum) * 1e4) / 1e4);
}

/**
 * The transaction that repairs the rows in `ranges` (or the whole document, for `null`): a row of
 * one column gives way to its blocks, a row in a column is flattened into it, and widths are filled
 * in to sum to 1. Null when every row is whole, so two peers running it agree.
 */
export function repairRows(state: EditorState, ranges: readonly { from: number; to: number }[] | null): Transaction | null {
  const type = state.schema.nodes.column_list;
  if (!type) return null;
  const { doc } = state;
  const unwrap = new Set<number>();
  const widths = new Set<number>();
  const visit = (node: Node, pos: number) => {
    if (node.type !== type) return !node.isTextblock;
    const repair = repairOf(doc, node, pos);
    if (repair === "unwrap") unwrap.add(pos);
    else if (repair === "widths") widths.add(pos);
    return true;
  };
  if (!ranges) doc.descendants(visit);
  else
    for (const { from, to } of ranges) {
      const a = Math.max(0, Math.min(from, doc.content.size));
      doc.nodesBetween(a, Math.min(doc.content.size, Math.max(to, a + 1)), visit);
    }
  if (!unwrap.size && !widths.size) return null;

  const tr = state.tr;
  for (const pos of widths) {
    const row = doc.nodeAt(pos);
    if (!row) continue;
    const shares = filledWidths(row);
    let at = pos + 1;
    row.forEach((column, _, i) => {
      if (column.attrs.width !== shares[i]) tr.setNodeAttribute(at, "width", shares[i]);
      at += column.nodeSize;
    });
  }
  // Inner rows first, so the outer ones' positions still hold.
  for (const pos of [...unwrap].sort((a, b) => b - a)) {
    const row = tr.doc.nodeAt(pos);
    if (row?.type !== type) continue;
    if (row.childCount === 1) {
      // Lift the column's blocks out of row and column, the cursor staying in them.
      const end = pos + row.nodeSize;
      tr.step(new ReplaceAroundStep(pos, end, pos + 2, end - 2, Slice.empty, 0, true));
    } else {
      const blocks: Node[] = [];
      row.forEach((column) => {
        column.forEach((block) => {
          blocks.push(block);
        });
      });
      tr.replaceWith(pos, pos + row.nodeSize, blocks);
    }
  }
  return tr.docChanged ? tr : null;
}

/** Whether `from`–`to` in `doc` touches a row or a column. */
export function touchesRow(doc: Node, from: number, to: number): boolean {
  let found = false;
  doc.nodesBetween(Math.max(0, from), Math.min(doc.content.size, Math.max(to, from + 1)), (node) => {
    if (found || node.isTextblock) return false;
    if (node.type.name === "column_list" || node.type.name === "column") found = true;
    return !found;
  });
  return found;
}
