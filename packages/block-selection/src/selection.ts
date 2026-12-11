import type { Node, ResolvedPos } from "prosemirror-model";
import { Selection, type SelectionBookmark } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";

/** Whether two positions bound a run of whole sibling blocks: between blocks, in one parent, apart. */
const bounds = ($anchor: ResolvedPos, $head: ResolvedPos) => $anchor.pos !== $head.pos && $anchor.sameParent($head) && !$anchor.parent.inlineContent;

/**
 * A run of whole sibling blocks, selected as blocks rather than as their text: what Escape, a drag
 * across the margin and Shift-click make. Copy, cut and Delete act on the blocks, the block
 * actions (⌘D, ⌘⇧↑, ⌘⇧↓) move them, and `data-block-selected` marks each one.
 *
 * Its anchor and head sit between blocks: before the first and after the last when it grew
 * downward, the other way round when it grew upward, so `anchorBlock` is where it started. Made
 * from anything else, it throws a `RangeError`.
 *
 * ```ts
 * view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, from, to)));
 * ```
 *
 * In JSON it is `{ type: "block", anchor, head }`, which `Selection.fromJSON` reads back.
 */
export class BlockSelection extends Selection {
  constructor($anchor: ResolvedPos, $head: ResolvedPos) {
    if (!bounds($anchor, $head)) throw new RangeError(`A block selection needs two positions between sibling blocks, not ${$anchor.pos} and ${$head.pos}`);
    super($anchor, $head);
  }

  /**
   * Select from the block starting at `anchor` to the one starting at `head`, siblings both: the
   * blocks' own positions, as `NodeSelection.create` takes one.
   */
  static create(doc: Node, anchor: number, head = anchor): BlockSelection {
    const $anchor = doc.resolve(anchor);
    const $head = doc.resolve(head);
    const size = (pos: number) => doc.nodeAt(pos)?.nodeSize ?? 0;
    return head >= anchor ? new BlockSelection($anchor, doc.resolve(head + size(head))) : new BlockSelection(doc.resolve(anchor + size(anchor)), $head);
  }

  /** The blocks of a `BlockRange` (from `blockRangeOf`), selected. */
  static fromRange(doc: Node, range: { from: number; to: number }): BlockSelection {
    return new BlockSelection(doc.resolve(range.from), doc.resolve(range.to));
  }

  /** Where the block it started from starts. */
  get anchorBlock(): number {
    return this.anchor < this.head ? this.anchor : this.anchor - (this.$anchor.nodeBefore?.nodeSize ?? 0);
  }

  /** Where the block it grew to starts. */
  get headBlock(): number {
    return this.head > this.anchor ? this.head - (this.$head.nodeBefore?.nodeSize ?? 0) : this.head;
  }

  /** The selected blocks and where each starts. */
  get blocks(): { node: Node; pos: number }[] {
    const parent = this.$from.parent;
    const blocks: { node: Node; pos: number }[] = [];
    let pos = this.from;
    for (let i = this.$from.index(); i < this.$to.index(); i++) {
      const node = parent.child(i);
      blocks.push({ node, pos });
      pos += node.nodeSize;
    }
    return blocks;
  }

  map(doc: Node, mapping: Mappable): Selection {
    const down = this.anchor < this.head;
    // Blocks inserted at either edge stay outside.
    const $anchor = doc.resolve(mapping.map(this.anchor, down ? 1 : -1));
    const $head = doc.resolve(mapping.map(this.head, down ? -1 : 1));
    return bounds($anchor, $head) ? new BlockSelection($anchor, $head) : Selection.near($head, down ? -1 : 1);
  }

  eq(other: Selection): boolean {
    return other instanceof BlockSelection && other.anchor === this.anchor && other.head === this.head;
  }

  toJSON() {
    return { type: "block", anchor: this.anchor, head: this.head };
  }

  static fromJSON(doc: Node, json: { anchor?: unknown; head?: unknown }): BlockSelection {
    if (typeof json.anchor !== "number" || typeof json.head !== "number") throw new RangeError("Invalid input for BlockSelection.fromJSON");
    return new BlockSelection(doc.resolve(json.anchor), doc.resolve(json.head));
  }

  getBookmark(): SelectionBookmark {
    return new BlockBookmark(this.anchor, this.head);
  }
}

// The browser's selection is hidden; `data-block-selected` draws it.
BlockSelection.prototype.visible = false;

try {
  Selection.jsonID("block", BlockSelection);
} catch {
  // Registered by another copy of this module (a bundle with two, a hot reload): theirs serves.
}

class BlockBookmark implements SelectionBookmark {
  constructor(
    readonly anchor: number,
    readonly head: number,
  ) {}
  map(mapping: Mappable) {
    return new BlockBookmark(mapping.map(this.anchor), mapping.map(this.head));
  }
  resolve(doc: Node): Selection {
    const $anchor = doc.resolve(this.anchor);
    const $head = doc.resolve(this.head);
    return bounds($anchor, $head) ? new BlockSelection($anchor, $head) : Selection.near($head);
  }
}

/** Whether `selection` is a `BlockSelection`. */
export const isBlockSelection = (selection: Selection): selection is BlockSelection => selection instanceof BlockSelection;
