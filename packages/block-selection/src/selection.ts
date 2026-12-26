import type { Node, ResolvedPos } from "prosemirror-model";
import { Selection, type SelectionBookmark, PluginKey, type EditorState } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";
import { announcement, StateEffect, phrase, editorError, type Reader } from "@editor-components/core";
import type { BlockRange } from "@editor-components/extensions/block-actions";

/** Whether two positions bound a run of whole blocks: between blocks, apart. */
const bounds = ($anchor: ResolvedPos, $head: ResolvedPos) => $anchor.pos !== $head.pos && !$anchor.parent.inlineContent && !$head.parent.inlineContent;

/**
 * A selection of whole blocks, its anchor and head between blocks, made by `create` or, from
 * positions that may be anywhere, `between`. Its blocks are siblings, except where Shift-↑ grew it
 * up into the end of the block above (an open toggle's last lines): it starts at that level then,
 * and takes the blocks from there to its end in reading order. Its JSON is `{ type: "block", anchor, head }`.
 */
export class BlockSelection extends Selection {
  /**
   * Where the block Shift-↑ and Shift-↓ grow from starts, which may be inside the selected blocks:
   * a nested item's, once growing took in the item around it. The anchor's block by default.
   */
  readonly origin: number;

  constructor($anchor: ResolvedPos, $head: ResolvedPos, origin?: number) {
    if (!bounds($anchor, $head))
      throw editorError(
        "block-selection/not-sibling-blocks",
        `A block selection needs two positions between sibling blocks, not ${$anchor.pos} and ${$head.pos}`,
        { kind: RangeError },
      );
    super($anchor, $head);
    this.origin = origin ?? this.anchorBlock;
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

  /**
   * The blocks from the one `$anchor` is in to the one `$head` is in, siblings in their nearest
   * shared parent that holds blocks: two positions in one paragraph select it, in two list items
   * the items. Like `TextSelection.between`, it takes positions anywhere and makes them valid, keeping
   * the direction; it is null only when nothing lies between them (one position between blocks).
   */
  static between($anchor: ResolvedPos, $head: ResolvedPos): BlockSelection | null {
    let depth = $anchor.sharedDepth($head.pos);
    while (depth > 0 && $anchor.node(depth).inlineContent) depth--;
    const forward = $head.pos >= $anchor.pos;
    const [$first, $last] = forward ? [$anchor, $head] : [$head, $anchor];
    const from = $first.depth > depth ? $first.before(depth + 1) : $first.pos;
    const to = $last.depth > depth ? $last.after(depth + 1) : $last.pos;
    if (from >= to) return null;
    const doc = $anchor.doc;
    return forward ? new BlockSelection(doc.resolve(from), doc.resolve(to)) : new BlockSelection(doc.resolve(to), doc.resolve(from));
  }

  /** The blocks of a `BlockRange` (from `blockActions.rangeOf`), selected. */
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

  /** The selected blocks and where each starts, in reading order: each the outermost wholly inside it. */
  get blocks(): { node: Node; pos: number }[] {
    const { from, to } = this;
    const blocks: { node: Node; pos: number }[] = [];
    this.$from.doc.nodesBetween(from, to, (node, pos) => {
      if (pos < from || pos + node.nodeSize > to) return true;
      blocks.push({ node, pos });
      return false;
    });
    return blocks;
  }

  map(doc: Node, mapping: Mappable): Selection {
    // Blocks inserted at either edge stay outside; with none left, the cursor goes back toward the anchor.
    return new BlockBookmark(this.anchor, this.head, this.origin).map(mapping).resolve(doc, this.anchor < this.head ? -1 : 1);
  }

  eq(other: Selection): boolean {
    return other instanceof BlockSelection && other.anchor === this.anchor && other.head === this.head && other.origin === this.origin;
  }

  toJSON() {
    const json: { type: string; anchor: number; head: number; origin?: number | undefined } = { type: "block", anchor: this.anchor, head: this.head };
    if (this.origin !== this.anchorBlock) json.origin = this.origin;
    return json;
  }

  static fromJSON(doc: Node, json: { anchor?: unknown; head?: unknown; origin?: unknown }): BlockSelection {
    if (typeof json.anchor !== "number" || typeof json.head !== "number")
      throw editorError("block-selection/invalid-json", "Invalid input for BlockSelection.fromJSON", { kind: RangeError });
    return new BlockSelection(doc.resolve(json.anchor), doc.resolve(json.head), blockStart(doc, json.origin));
  }

  getBookmark(): SelectionBookmark {
    return new BlockBookmark(this.anchor, this.head, this.origin);
  }
}

/** `pos` when a block starts there, for an origin; otherwise none, and the anchor's block stands in. */
const blockStart = (doc: Node, pos: unknown) => (typeof pos === "number" && pos >= 0 && pos < doc.content.size && doc.nodeAt(pos)?.isBlock ? pos : undefined);

// The browser's selection is hidden; `data-block-selected` draws it.
BlockSelection.prototype.visible = false;

Selection.jsonID("block", BlockSelection);

class BlockBookmark implements SelectionBookmark {
  constructor(
    readonly anchor: number,
    readonly head: number,
    readonly origin: number,
  ) {}
  /** Blocks inserted at either edge stay outside. */
  map(mapping: Mappable) {
    const down = this.anchor < this.head;
    return new BlockBookmark(mapping.map(this.anchor, down ? 1 : -1), mapping.map(this.head, down ? -1 : 1), mapping.map(this.origin, 1));
  }
  resolve(doc: Node, bias: -1 | 1 = 1): Selection {
    const $anchor = doc.resolve(this.anchor);
    const $head = doc.resolve(this.head);
    if (!bounds($anchor, $head)) return Selection.near($head, bias);
    // An origin no longer inside the blocks is dropped: the anchor's block stands in for it.
    const inside = this.origin >= Math.min(this.anchor, this.head) && this.origin < Math.max(this.anchor, this.head);
    return new BlockSelection($anchor, $head, inside ? blockStart(doc, this.origin) : undefined);
  }
}

/** Whether `selection` is a `BlockSelection`. */
export const isBlockSelection = (selection: Selection): selection is BlockSelection => selection instanceof BlockSelection;

/** The plugin's state: while a margin drag runs, the selection from before it, kept mapped. */
export const key = new PluginKey<SelectionBookmark | null>("block-selection");

/** Remember the selection from before a marquee drag (a bookmark), or forget it (null). */
export const setBefore = StateEffect.define<SelectionBookmark | null>({ name: "setBefore", map: (bookmark, mapping) => bookmark?.map(mapping) ?? null });

const said = (state: EditorState, count: number) => (count === 1 ? phrase(state, "1 block selected") : phrase(state, "$1 blocks selected", count));

const blocksIn = (selection: Selection) => (isBlockSelection(selection) ? selection.blocks.length : 0);

/**
 * How many blocks are selected, said when it changes (`announcement`), in the editor's words, and
 * cleared once no block is.
 */
export const announceCount = announcement.of((before, after) => {
  const count = blocksIn(after.selection);
  return count !== blocksIn(before.selection) ? (count ? said(after, count) : "") : null;
});

/** The blocks selected as blocks: their range, and how many there are. */
export interface SelectedBlocks extends BlockRange {
  count: number;
}

/**
 * The blocks selected as blocks, or null while the selection is text: for a count ("3 blocks"), or a
 * toolbar that acts on blocks. They are the selection's own, as its decorations and announcements
 * count them: both items of a list are two blocks, not the list. A reader whose value is the same
 * while the range is, so `useEditorState(selectedBlocksOf)` re-renders only when they change.
 */
export const selectedBlocksOf: Reader<SelectedBlocks | null> = Object.assign(
  ({ selection }: EditorState): SelectedBlocks | null => {
    if (!isBlockSelection(selection)) return null;
    const { from, to, $from, $to } = selection;
    // Grown up into the block above, it spans their shared parent's children from that block on.
    const depth = $from.sharedDepth(to);
    return { from, to, parent: $from.node(depth), startIndex: $from.index(depth), endIndex: $to.indexAfter(depth), count: selection.blocks.length };
  },
  { equal: (a: SelectedBlocks | null, b: SelectedBlocks | null) => a?.from === b?.from && a?.to === b?.to && a?.parent === b?.parent },
);
