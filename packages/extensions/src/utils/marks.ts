import type { Mark, MarkType, Node, ResolvedPos } from "prosemirror-model";

/** Whether text with `marks` can take `type` too: none of them (inline code) excludes it. */
export const marksAllow = (marks: readonly Mark[], type: MarkType) => marks.every((mark) => mark.type === type || !mark.type.excludes(type));

/** Whether some text from `from` to `to` can carry `type`: its block allows it and no mark on it excludes it. */
export function canMark(doc: Node, from: number, to: number, type: MarkType): boolean {
  let can = false;
  doc.nodesBetween(from, to, (node, _pos, parent) => {
    if (can) return false;
    if (node.isInline && parent?.type.allowsMarkType(type)) can = marksAllow(node.marks, type);
    return true;
  });
  return can;
}

/** Whether what is typed at `$cursor` can carry `type`, given the marks it would have. */
export const canMarkAt = ($cursor: ResolvedPos, marks: readonly Mark[], type: MarkType) =>
  $cursor.parent.inlineContent && $cursor.parent.type.allowsMarkType(type) && marksAllow(marks, type);
