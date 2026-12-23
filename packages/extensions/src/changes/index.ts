import type { Node } from "prosemirror-model";

/**
 * @internal The nodes `test` picks in `ranges` of `doc` (`changedRanges`) or just beside them, each once: the
 * nodes a change can have made, moved or touched, for a plugin that looks only at those.
 */
export function changedNodes(doc: Node, ranges: readonly { from: number; to: number }[], test: (node: Node) => boolean): { node: Node; pos: number }[] {
  const seen = new Set<number>();
  const found: { node: Node; pos: number }[] = [];
  for (const { from, to } of ranges)
    doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
      if (seen.has(pos) || !test(node)) return;
      seen.add(pos);
      found.push({ node, pos });
    });
  return found;
}
