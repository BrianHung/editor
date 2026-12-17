import type { Node, ResolvedPos } from "prosemirror-model";

/** The block whose first line `$pos` is in (a list item, a to-do, a toggle): the textblock's parent when it is that parent's first child, else null. */
export const blockOfFirstLine = ($pos: ResolvedPos): Node | null => ($pos.depth >= 2 && $pos.index(-1) === 0 ? $pos.node(-1) : null);
