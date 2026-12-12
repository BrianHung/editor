import { extendWith } from "@editor-components/core";
import { type Node, NodeRange } from "prosemirror-model";
import { type Command, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";

/**
 * Whether a wrapper's first block is its title, with what follows as its children: a list item
 * (a paragraph, then anything), a flat list's item (in prosemirror-flat-list's `flatList` group) or
 * a toggle heading. A quote or callout takes any block first.
 */
export function titled(wrapper: Node) {
  if (wrapper.type.isInGroup("flatList")) return true;
  const start = wrapper.type.contentMatch;
  const after = wrapper.firstChild && start.matchType(wrapper.firstChild.type);
  if (!after) return false;
  for (let i = 0; i < after.edgeCount; i++) if (!start.matchType(after.edge(i).type)) return true;
  return false;
}

/** Options for `turnInto`. */
export interface TurnIntoOptions {
  /**
   * The wrapper the command makes, by node name (`bullet_list`, `blockquote`, `toggle_heading`): a
   * block already in one stays in it, so the command can toggle it or change its level.
   */
  into?: string;
  /**
   * Whether the block's children go with it into what the command makes, as a list or quote takes
   * them in. Without it they follow the block, one level out.
   */
  children?: boolean;
}

/** The blocks to lift out of a wrapper: where they start and end, in the document. */
interface Span {
  from: number;
  to: number;
  /** Where the selected textblocks it lifts start. */
  blocks: number[];
}

/**
 * What to lift for the selection, outermost first. A textblock that is a list item's or toggle
 * heading's title brings the whole item, so its children follow it out; one in a quote or callout
 * comes out alone, with the selected blocks next to it. A block further down an item is its child
 * and stays. Tables and columns are isolating, so their cells keep their blocks.
 */
function spansOf(doc: Node, selection: Selection, into?: string, only?: number[]): Span[] {
  const found: Span[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos, parent, index) => {
    if (!node.isTextblock) return true;
    if (only && !only.includes(pos)) return false;
    if (!parent || parent === doc || parent.type.spec.isolating) return false;
    const $pos = doc.resolve(pos);
    if (into && (parent.type.name === into || $pos.node(-1).type.name === into)) return false;
    const item = titled(parent);
    if (item && index !== 0) return false;
    const span = item ? { from: $pos.start(), to: $pos.end(), blocks: [pos] } : { from: pos, to: pos + node.nodeSize, blocks: [pos] };
    // Inside an item already lifted: one of its children.
    if (found.some((f) => span.from >= f.from && span.to <= f.to)) return false;
    const last = found.at(-1);
    // The next block in the same quote joins the run lifted with it.
    if (!item && last && last.to === span.from && doc.resolve(last.from).parent === parent) {
      last.to = span.to;
      last.blocks.push(pos);
    } else found.push(span);
    return false;
  });
  return found;
}

/** Whether a span's blocks can leave their wrapper. */
function canLift(doc: Node, { from, to }: Span): boolean {
  const $start = doc.resolve(from);
  return liftTarget(new NodeRange($start, doc.resolve(to), $start.depth)) != null;
}

/**
 * Lift each span's blocks out of their wrapper (and an item out of its list), the last first so
 * earlier positions hold. Returns where the lifted blocks end, in the transaction's document, or
 * null when one can't move.
 */
function liftSpans(tr: Transaction, spans: Span[]): number[] | null {
  const ends: { end: number; step: number }[] = [];
  for (const { from, to } of [...spans].reverse()) {
    const $start = tr.doc.resolve(from);
    const range = new NodeRange($start, tr.doc.resolve(to), $start.depth);
    const target = liftTarget(range);
    if (target == null) return null;
    const step = tr.steps.length;
    tr.lift(range, target);
    ends.push({ end: tr.mapping.slice(step).map(to, -1), step: tr.steps.length });
  }
  return ends.map(({ end, step }) => tr.mapping.slice(step).map(end, -1));
}

/**
 * Make `command` work from any block, as "Turn into" does: a block whose text is in a list item, a
 * quote, a callout or a toggle heading leaves it first, then `command` makes it the new kind, in one
 * undoable step. The block's children follow it one level out, or go inside with `children`; the
 * items around it stay in their list. A dry run (`command(state)`) says whether it can run.
 *
 * `turnInto(setHeading({ level: 1 }))` makes a bulleted item a top-level heading;
 * `turnInto(toggleOrderedList, { into: "ordered_list", children: true })` makes it a numbered item
 * with its nested items still under it.
 */
export const turnInto =
  (command: Command, { into, children = false }: TurnIntoOptions = {}): Command =>
  (state, dispatch, view) => {
    // A block that already is the kind (a quote's paragraph, turned into Text) only leaves its
    // wrapper, so one that can leave it can be turned; one in none is up to the command.
    if (!dispatch) {
      const spans = spansOf(state.doc, state.selection, into);
      return spans.length ? spans.every((span) => canLift(state.doc, span)) : command(state, undefined, view);
    }
    const original = state.selection.getBookmark();
    // Out of the wrappers first, then the command on the state that leaves, with what plugins
    // append to it (a normalizer), as the command will see it.
    const tr = state.tr;
    const moved = leave(tr, into, children);
    if (moved === null) return false;
    let left = state;
    if (moved) {
      const applied = state.applyTransaction(tr);
      for (const t of applied.transactions.slice(1)) extendWith(tr, t, state);
      left = applied.state;
    }
    const made: Transaction[] = [];
    if (!command(left, (t) => made.push(t), view) && !moved) return false;
    for (const t of made) extendWith(tr, t, state);
    // Back to where the selection was, once the command has wrapped the wider one.
    if (moved && children) tr.setSelection(original.map(tr.mapping).resolve(tr.doc));
    dispatch(tr);
    return true;
  };

/**
 * Lift the selection's blocks out of the wrappers they are in, in `tr`, a wrapper's first block
 * being a wrapper too (a quote first in a callout) out of each in turn: whether any moved, or null
 * when one can't. Later passes follow only the blocks already lifted, so the children that came out
 * with them stay. With `children`, the selection takes in the children too, so the command wraps
 * them along with the block.
 */
function leave(tr: Transaction, into: string | undefined, children: boolean): boolean | null {
  let moved = false;
  const ends: { end: number; step: number }[] = [];
  let only: number[] | undefined;
  for (let pass = 0; pass < 8; pass++) {
    const spans = spansOf(tr.doc, tr.selection, into, only);
    if (!spans.length) break;
    const step = tr.steps.length;
    const lifted = liftSpans(tr, spans);
    if (!lifted) return null;
    moved = true;
    for (const end of lifted) ends.push({ end, step: tr.steps.length });
    const mapping = tr.mapping.slice(step);
    only = spans.flatMap((span) => span.blocks.map((pos) => mapping.map(pos, 1)));
  }
  if (children && ends.length) {
    const end = Math.max(...ends.map(({ end, step }) => tr.mapping.slice(step).map(end, -1)));
    const { from, to } = tr.selection;
    tr.setSelection(TextSelection.between(tr.doc.resolve(from), tr.doc.resolve(Math.max(to, end))));
  }
  return moved;
}
