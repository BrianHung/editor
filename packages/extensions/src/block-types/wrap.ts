import type { Node, NodeRange, NodeType } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { canJoin, findWrapping } from "prosemirror-transform";
import { holdsItems, setItemsListType } from "../utils/list";
import { sharedAttrs } from "../utils/schema";
import { hasTitle } from "../utils/titled";
import { leave } from "./leave";
import { type Span, selected } from "./selected";

/** A run of one list's items: the list, by its position, and the items' span in it, `start` to `end`. */
interface ListRun {
  pos: number;
  list: Node;
  start: number;
  end: number;
}

/**
 * The runs of items the ranges select, when `type` is a list of items and every range is an item of
 * a list that can hold them as one of `type`: a bulleted list numbered, or a toggle list bulleted.
 * Null when any isn't, as a toggle heading's title or a flat list's item isn't.
 */
export function listRuns(ranges: readonly NodeRange[], type: NodeType): ListRun[] | null {
  if (type.contentMatch.defaultType !== type.schema.nodes.list_item) return null;
  const runs: ListRun[] = [];
  for (const { $from, depth } of ranges) {
    if (depth < 2 || !holdsItems($from.node(depth - 1))) return null;
    const pos = $from.before(depth - 1);
    const start = $from.before(depth);
    const end = $from.after(depth);
    const last = runs.at(-1);
    if (last?.pos === pos && last.end === start) last.end = end;
    else runs.push({ pos, list: $from.node(depth - 1), start, end });
  }
  const fits = ({ pos, list, start, end }: ListRun) => list.type !== type && type.validContent(list.content.cut(start - pos - 1, end - pos - 1));
  return runs.every(fits) ? runs : null;
}

/**
 * Make each run's items a list of `type` where they are: the list split around them, and the piece
 * holding them given the type, as `toggleList` changes a whole list's. The items, their children and
 * their block ids stay as they were. The last run first, so the positions before it hold.
 */
export function changeLists(tr: Transaction, runs: readonly ListRun[], type: NodeType) {
  for (const run of [...runs].reverse()) setItemsListType(tr, run, type, sharedAttrs(run.list, type));
}

/**
 * Join each two `type` nodes side by side from `from` to `to`, as a list or a quote that blocks went
 * into joins the one beside them. A titled one (a toggle heading) isn't joined: the second's title
 * would become the first's child.
 */
export function joinAdjacent(tr: Transaction, type: NodeType, from: number, to: number) {
  const joins: number[] = [];
  tr.doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (node.type !== type) return true;
    if (hasTitle(node)) return false;
    if (index > 0 && pos > from && parent?.child(index - 1).type === type && canJoin(tr.doc, pos)) joins.push(pos);
    return false;
  });
  for (const pos of joins.reverse()) tr.join(pos);
}

/**
 * Wrap each run's blocks in `type`, in `tr`, where they are once they have left their wrappers: each
 * stretch of siblings on its own, so no block outside the run is taken in, and none is lifted out of
 * a wrapper made for an earlier one, as running `toggleWrap` again would. The last first, so the
 * positions before it hold. False when a stretch can't be wrapped.
 */
export function wrapRuns(tr: Transaction, runs: readonly Span[], type: NodeType): boolean {
  for (const run of [...runs].reverse()) {
    const { ranges, loose } = selected(tr.doc, run.from, run.to, type.name);
    const stretches = [...ranges, ...loose].sort((a, b) => ("start" in b ? b.start : b.from) - ("start" in a ? a.start : a.from));
    for (const stretch of stretches) {
      const { from, to } = "start" in stretch ? leave(tr, stretch, type.name) : stretch;
      const range = tr.doc.resolve(from).blockRange(tr.doc.resolve(to));
      const wrapping = range && findWrapping(range, type);
      if (!wrapping) return false;
      tr.wrap(range, wrapping);
    }
  }
  return true;
}
