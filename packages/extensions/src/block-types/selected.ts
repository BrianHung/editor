import { type Node, NodeRange, type NodeType, type ResolvedPos } from "prosemirror-model";
import { holdsItems } from "../utils/list";
import { hasTitle } from "../utils/titled";

/** A span of text positions, from the start of one textblock to the end of another. */
export interface Span {
  from: number;
  to: number;
}

/** What a selection holds, for `turnInto`. */
export interface Selected {
  /** The blocks to lift out of their wrappers. */
  ranges: NodeRange[];
  /** The selected blocks in no wrapper (the document's own, or a column's), from before each to after it. */
  loose: Span[];
  /** The selected blocks not in an `into` already, a span for each run of them. */
  runs: Span[];
  /** The selected blocks in one already, a span for each. */
  held: Span[];
  /** Whether the selected blocks are in more than one box (`boxOf`): more than one column. */
  split: boolean;
}

/**
 * The node `$pos` is in that blocks can't leave: the nearest isolating one (a column), or the
 * document. Blocks in different ones are never wrapped together.
 */
function boxOf($pos: ResolvedPos): Node {
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.spec.isolating) return $pos.node(d);
  return $pos.node(0);
}

/** Whether `type` is a plain wrapper, toggled with `toggleWrap`: neither a list nor titled. */
export function isWrap(type: NodeType): boolean {
  const sample = type.createAndFill();
  return !!sample && !holdsItems(sample) && !titledType(type);
}

/** Whether `type` is titled (a toggle heading, a flat list's item), where the command changes a level or a kind rather than toggling. */
export function titledType(type: NodeType): boolean {
  const sample = type.createAndFill();
  return !!sample && hasTitle(sample);
}

/**
 * Whether `$pos` is in an `into` node already, as the command that makes one reads it. A wrapper
 * toggled with `toggleWrap` (a quote, a callout) counts at any depth, as `toggleWrap` lifts out of
 * the nearest one however far up. A list or a titled node (a toggle heading) counts up through the
 * items `$pos` is the title of, but not past an item it is a child of, where it is a level of its
 * own, nor out of its box (`boxOf`), as the list commands read the nearest list. `wrap` says which
 * `into` is (`isWrap`).
 */
function inside($pos: ResolvedPos, into: NodeType, wrap: boolean): boolean {
  for (let d = $pos.depth; d > 0; d--) {
    const node = $pos.node(d);
    if (node.type === into) return true;
    if (!wrap && (node.type.spec.isolating || (hasTitle(node) && $pos.index(d) !== 0))) return false;
  }
  return false;
}

/**
 * The blocks to lift for the selection: a textblock that is a list item's or toggle heading's title
 * brings the whole item, so its children follow it out; one in a quote or callout comes out alone,
 * with the selected blocks next to it. A block further down an item is its child and stays, and so
 * does one in an `into` node already (`inside`). Columns are isolating, so they keep their blocks,
 * and a run of blocks ends at a column's edge.
 */
export function selected(doc: Node, from: number, to: number, into?: string): Selected {
  const ranges: NodeRange[] = [];
  const runs: Span[] = [];
  const loose: Span[] = [];
  const held: Span[] = [];
  // The box (`boxOf`) of the run being added to, or null when the last block ended it.
  let runBox: Node | null = null;
  let firstBox: Node | null = null;
  let split = false;
  const type = into ? doc.type.schema.nodes[into] : undefined;
  const wrap = !!type && isWrap(type);
  doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (!node.isTextblock || !parent) return true;
    const $pos = doc.resolve(pos);
    const box = boxOf($pos);
    firstBox ??= box;
    if (box !== firstBox) split = true;
    const item = hasTitle(parent);
    if (type && inside($pos, type, wrap)) {
      // A later block of an item is its child, which its title's kind or level covers.
      if (!item || index === 0) held.push({ from: pos + 1, to: pos + node.nodeSize - 1 });
      runBox = null;
      return false;
    }
    if (item && index !== 0) return false;
    const run = runs.at(-1);
    if (runBox === box && run) run.to = pos + node.nodeSize - 1;
    else runs.push({ from: pos + 1, to: pos + node.nodeSize - 1 });
    runBox = box;
    if (parent === doc || parent.type.spec.isolating) {
      loose.push({ from: pos, to: pos + node.nodeSize });
      return false;
    }
    const [start, end] = item ? [$pos.start(), $pos.end()] : [pos, pos + node.nodeSize];
    const last = ranges.at(-1);
    // Inside an item already lifted: one of its children.
    if (last && start < last.end) return false;
    // The next block in the same quote joins the blocks lifted with it.
    if (!item && last?.end === start && last.parent === parent) ranges[ranges.length - 1] = new NodeRange(last.$from, doc.resolve(end), last.depth);
    else ranges.push(new NodeRange(doc.resolve(start), doc.resolve(end), $pos.depth));
    return false;
  });
  return { ranges, loose, runs, held, split };
}
