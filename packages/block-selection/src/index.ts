import {
  addEffects,
  defineEffect,
  defineKeymap,
  definePlugin,
  deleteBackward,
  deleteForward,
  effectOf,
  enter,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { type BlockRange, blockRangeOf, deleteBlock } from "@editor-components/extensions/block-actions";
import type { Node, ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, Selection, type SelectionBookmark, TextSelection } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/** Whether two positions bound a run of whole sibling blocks. */
const bounds = ($anchor: ResolvedPos, $head: ResolvedPos) => $anchor.pos !== $head.pos && $anchor.sameParent($head) && !$anchor.parent.inlineContent;

/**
 * A run of whole sibling blocks, selected as blocks rather than as their text: what Escape, a drag
 * across the margin and Shift-click make. Copy, cut and Delete act on the blocks, the block
 * actions (⌘D, ⌘⇧↑, ⌘⇧↓) move them, and `data-block-selected` marks each one.
 *
 * Its anchor and head sit between blocks: before the first and after the last when it grew
 * downward, the other way round when it grew upward, so `anchorBlock` is where it started.
 */
export class BlockSelection extends Selection {
  constructor($anchor: ResolvedPos, $head: ResolvedPos) {
    super($anchor, $head);
  }

  /** Select from the block starting at `anchor` to the one starting at `head`, siblings both. */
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

  static fromJSON(doc: Node, json: { anchor: number; head: number }): BlockSelection {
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

/** The blocks a state has selected as blocks, as a `BlockRange`, or null. */
export function selectedBlocksOf(state: EditorState): BlockRange | null {
  return isBlockSelection(state.selection) ? blockRangeOf(state) : null;
}

/** Select the blocks from the one starting at `anchor` to the one starting at `head`. */
export const selectBlocks =
  (anchor: number, head = anchor): Command =>
  (state, dispatch) => {
    const $anchor = state.doc.resolve(anchor);
    const $head = state.doc.resolve(head);
    if (!state.doc.nodeAt(anchor)?.isBlock || !$anchor.sameParent($head)) return false;
    dispatch?.(state.tr.setSelection(BlockSelection.create(state.doc, anchor, head)));
    return true;
  };

/** Select the blocks the selection is in, as Escape does: a list item rather than its paragraph. */
export const selectBlockAtCursor = (): Command => (state, dispatch) => {
  if (isBlockSelection(state.selection)) return false;
  const range = blockRangeOf(state);
  if (!range) return false;
  dispatch?.(state.tr.setSelection(BlockSelection.fromRange(state.doc, range)));
  return true;
};

/** The start of the sibling of the block at `pos` in `dir`, or null at the edge of their container. */
function sibling(doc: Node, pos: number, dir: -1 | 1): number | null {
  const $pos = doc.resolve(pos);
  const index = $pos.index();
  if (dir < 0) return index > 0 ? pos - $pos.parent.child(index - 1).nodeSize : null;
  return index + 1 < $pos.parent.childCount ? pos + $pos.parent.child(index).nodeSize : null;
}

/**
 * The block beside the one at `pos` in `dir`, climbing out of containers at their edge: past the
 * first item of a list is the block before the list. Null at the edge of the page or of an isolating
 * node (a table cell).
 */
function beside(doc: Node, pos: number, dir: -1 | 1): number | null {
  for (let at = pos; ; ) {
    const next = sibling(doc, at, dir);
    if (next !== null) return next;
    const $at = doc.resolve(at);
    if ($at.depth === 0 || $at.parent.type.spec.isolating) return null;
    at = $at.before();
  }
}

/** The start of the ancestor of the block at `pos` that is a child of the node at `depth`. */
const ancestorAt = (doc: Node, pos: number, depth: number) => {
  const $pos = doc.resolve(pos);
  return $pos.depth === depth ? pos : $pos.before(depth + 1);
};

/**
 * Grow or shrink the selected blocks by one at their head, as Shift-↑ and Shift-↓ do. Past the edge
 * of a list it takes in the whole list and the block beside it.
 */
export const extendBlockSelection =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state;
    if (!isBlockSelection(selection)) return false;
    const head = beside(doc, selection.headBlock, dir);
    if (head !== null && dispatch) {
      // Both ends at the shallower of the two levels.
      const depth = Math.min(doc.resolve(head).depth, selection.$from.depth);
      const anchor = ancestorAt(doc, selection.anchorBlock, depth);
      const to = ancestorAt(doc, head, depth);
      // Shrinking back onto the anchor's level: the head steps toward the anchor.
      dispatch(state.tr.setSelection(BlockSelection.create(doc, anchor, to)).scrollIntoView());
    }
    return true;
  };

/** Select the one block above (-1) or below (1) the selected ones, as ↑ and ↓ do. */
export const moveBlockSelection =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state;
    if (!isBlockSelection(selection)) return false;
    const last = selection.to - (selection.$to.nodeBefore?.nodeSize ?? 0);
    const edge = dir < 0 ? selection.from : last;
    const pos = beside(doc, edge, dir) ?? edge;
    dispatch?.(state.tr.setSelection(BlockSelection.create(doc, pos)).scrollIntoView());
    return true;
  };

/**
 * Select every block on the page, the second ⌘A: once the block's text is all selected (or the block
 * is empty), or while blocks are.
 */
export const selectAllBlocks = (): Command => (state, dispatch) => {
  const { selection, doc } = state;
  const { $from, $to } = selection;
  const wholeText =
    selection instanceof TextSelection && $from.sameParent($to) && $from.parent.isTextblock && $from.pos === $from.start() && $to.pos === $to.end();
  if (!wholeText && !isBlockSelection(selection)) return false;
  if (doc.childCount === 0) return false;
  dispatch?.(state.tr.setSelection(new BlockSelection(doc.resolve(0), doc.resolve(doc.content.size))));
  return true;
};

/** Put the cursor at the end of the block the selection grew to, as Enter does. */
export const editBlockSelection = (): Command => (state, dispatch) => {
  const { selection } = state;
  if (!isBlockSelection(selection)) return false;
  const end = selection.headBlock + (state.doc.nodeAt(selection.headBlock)?.nodeSize ?? 0);
  dispatch?.(state.tr.setSelection(Selection.near(state.doc.resolve(end), -1)).scrollIntoView());
  return true;
};

/** Delete the selected blocks, putting the cursor in the block that takes their place. */
export const deleteBlockSelection = (): Command => (state, dispatch) => isBlockSelection(state.selection) && deleteBlock()(state, dispatch);

/**
 * Run `command` on the selected blocks and keep them selected after, for an action that selects
 * their text to act on it: Turn into, Color. Runs as it is when blocks aren't selected.
 */
export const keepBlockSelection =
  (command: Command): Command =>
  (state, dispatch, view) => {
    const before = state.selection;
    if (!isBlockSelection(before)) return command(state, dispatch, view);
    // The command runs on a state the view doesn't show, so it gets no view.
    const onText = state.apply(state.tr.setSelection(TextSelection.between(before.$from, before.$to)));
    if (!dispatch) return command(onText);
    const tr = state.tr;
    let ran = false;
    const ok = command(onText, (done) => {
      for (const step of done.steps) tr.step(step);
      ran = true;
    });
    if (!ok) return false;
    if (!ran) return true;
    const after = state.apply(tr);
    const from = tr.mapping.map(before.from, 1);
    const to = tr.mapping.map(before.to, -1);
    const range = from < to ? blockRangeOf(after, TextSelection.between(after.doc.resolve(from), after.doc.resolve(to))) : null;
    dispatch(range ? tr.setSelection(BlockSelection.fromRange(tr.doc, range)) : tr);
    return true;
  };

/** The plugin's state: while a margin drag runs, the selection from before it, kept mapped. */
const key = new PluginKey<SelectionBookmark | null>("block-selection");
/** Remember the selection from before a marquee drag (a bookmark), or forget it (null). */
const setBefore = defineEffect<SelectionBookmark | null>();

/** Options for `defineBlockSelection`. */
export interface BlockSelectionOptions {
  /**
   * Whether pressing in the margin beside or between blocks and dragging selects the blocks the box
   * crosses. Default true.
   */
  marquee?: boolean;
  /** How far beside the text a press still starts a box, in px. Default 120. */
  margin?: number;
  /**
   * Whether typing a character replaces the selected blocks with it. Default false: the key does
   * nothing, as in Notion, where Escape out of a menu selects the block and a stray key would
   * otherwise erase it.
   */
  typingReplaces?: boolean;
  /**
   * What a screen reader hears as blocks are selected, since the text's own selection is hidden:
   * "3 blocks selected" by default. False says nothing.
   */
  announce?: ((count: number) => string) | false;
}

const defaultAnnounce = (count: number) => (count === 1 ? "1 block selected" : `${count} blocks selected`);

/** A live region, out of sight, that says how many blocks are selected as the selection changes. */
function announcer(view: EditorView, say: (count: number) => string) {
  const doc = view.dom.ownerDocument;
  const region = doc.createElement("div");
  region.setAttribute("role", "status");
  region.setAttribute("data-slot", "block-selection-announcer");
  region.style.cssText = "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  doc.body.append(region);
  let count = 0;
  return {
    update(view: EditorView) {
      const { selection } = view.state;
      const next = isBlockSelection(selection) ? selection.$to.index() - selection.$from.index() : 0;
      if (next === count) return;
      count = next;
      region.textContent = next ? say(next) : "";
    },
    destroy: () => region.remove(),
  };
}

/** The start of the top-level block nearest a point's height, for a press beside the text. */
function nearestBlock(view: EditorView, y: number): number | null {
  let pos = 0;
  let best: number | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < view.state.doc.childCount; i++) {
    const node = view.state.doc.child(i);
    const dom = view.nodeDOM(pos);
    if (dom instanceof HTMLElement) {
      const rect = dom.getBoundingClientRect();
      const d = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
      if (d < distance) {
        distance = d;
        best = pos;
      }
    }
    pos += node.nodeSize;
  }
  return best;
}

/** The first and last top-level blocks a box crosses. */
function blocksInBox(view: EditorView, box: { left: number; right: number; top: number; bottom: number }): [number, number] | null {
  let pos = 0;
  let first: number | null = null;
  let last: number | null = null;
  for (let i = 0; i < view.state.doc.childCount; i++) {
    const dom = view.nodeDOM(pos);
    if (dom instanceof HTMLElement) {
      const rect = dom.getBoundingClientRect();
      if (rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right) {
        first ??= pos;
        last = pos;
      }
    }
    pos += view.state.doc.child(i).nodeSize;
  }
  return first === null || last === null ? null : [first, last];
}

/** The nearest ancestor of `element` that scrolls vertically, or null for the page itself. */
function scroller(element: HTMLElement): HTMLElement | null {
  for (let at = element.parentElement; at && at !== at.ownerDocument.documentElement; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

/** How near the top or bottom of the visible page a box's corner starts scrolling it, in px, and its fastest step per frame. */
const EDGE = 40;
const SPEED = 20;

/**
 * Drag a box from the margin to select the blocks it crosses; a click there puts the cursor in the
 * nearest block. Held near the top or bottom of the visible page, the box scrolls it, faster the
 * nearer the edge, and keeps its start where it was on the page.
 */
function marquee(view: EditorView, margin: number) {
  const doc = view.dom.ownerDocument;
  const win = doc.defaultView ?? window;
  // Where the press was, in the scroller's content: client coordinates plus its scroll when pressed.
  let start: { x: number; y: number } | null = null;
  let pointer = { x: 0, y: 0 };
  let band: HTMLElement | null = null;
  let scroll: HTMLElement | null = null;
  let frame = 0;

  const scrollTop = () => (scroll ? scroll.scrollTop : win.scrollY);
  const scrollLeft = () => (scroll ? scroll.scrollLeft : win.scrollX);
  /** The visible part of the scroller, in client coordinates. */
  const viewport = () => {
    const rect = scroll?.getBoundingClientRect();
    return { top: Math.max(rect?.top ?? 0, 0), bottom: Math.min(rect?.bottom ?? win.innerHeight, win.innerHeight) };
  };

  const startsBox = (e: MouseEvent) => {
    if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || !view.editable) return false;
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return false;
    // The text's own padding, or the page around it: an element that holds the editor. A control, a
    // menu or the block handle beside the text doesn't hold it, so a press there never starts a box.
    if (target !== view.dom && !target.contains(view.dom)) return false;
    const rect = view.dom.getBoundingClientRect();
    return e.clientX >= rect.left - margin && e.clientX <= rect.right + margin && e.clientY >= rect.top && e.clientY <= rect.bottom;
  };

  /** Draw the box from the press to the pointer, and select the blocks it crosses. */
  const update = () => {
    if (!start || !band || view.isDestroyed) return;
    const x = start.x - scrollLeft();
    const y = start.y - scrollTop();
    const box = {
      left: Math.min(x, pointer.x),
      right: Math.max(x, pointer.x),
      top: Math.min(y, pointer.y),
      bottom: Math.max(y, pointer.y),
    };
    Object.assign(band.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` });
    // A box that only spans the margin's width still selects the blocks beside it.
    const rect = view.dom.getBoundingClientRect();
    const crossed = blocksInBox(view, { ...box, left: Math.min(box.left, rect.right - 1), right: Math.max(box.right, rect.left + 1) });
    // Crossing none, the selection from before the drag, mapped through any edit since (a collaborator's).
    const next = crossed ? BlockSelection.create(view.state.doc, crossed[0], crossed[1]) : key.getState(view.state)?.resolve(view.state.doc);
    if (next && !next.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(next));
  };

  /** Each frame the pointer is held near an edge: scroll toward it, and grow the box with the page. */
  const tick = () => {
    frame = 0;
    if (!start || !band || view.isDestroyed) return;
    const { top, bottom } = viewport();
    const step =
      pointer.y < top + EDGE
        ? -Math.ceil(((top + EDGE - pointer.y) / EDGE) * SPEED)
        : pointer.y > bottom - EDGE
          ? Math.ceil(((pointer.y - bottom + EDGE) / EDGE) * SPEED)
          : 0;
    if (!step) return;
    const was = scrollTop();
    if (scroll) scroll.scrollTop += Math.max(-SPEED, Math.min(SPEED, step));
    else win.scrollBy(0, Math.max(-SPEED, Math.min(SPEED, step)));
    if (scrollTop() === was) return;
    update();
    frame = win.requestAnimationFrame(tick);
  };

  const move = (e: MouseEvent) => {
    if (!start || view.isDestroyed) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!band) {
      if (Math.hypot(e.clientX - (start.x - scrollLeft()), e.clientY - (start.y - scrollTop())) < 4) return;
      band = doc.createElement("div");
      band.setAttribute("data-slot", "block-selection-band");
      band.style.cssText =
        "position:fixed;pointer-events:none;z-index:40;background:var(--editor-block-selection-band,rgb(35 131 226 / 0.1));border-radius:var(--editor-block-selection-band-radius,0)";
      (view.dom.parentElement ?? doc.body).append(band);
      view.dispatch(addEffects(view.state.tr, setBefore.of(view.state.selection.getBookmark())));
    }
    update();
    if (!frame) frame = win.requestAnimationFrame(tick);
  };

  /** End the drag; `forget` the selection from before it, unless the editor is going. */
  const stop = (forget = true) => {
    doc.removeEventListener("mousemove", move);
    doc.removeEventListener("mouseup", up);
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    if (band && forget && !view.isDestroyed) view.dispatch(addEffects(view.state.tr, setBefore.of(null)));
    band?.remove();
    band = null;
    start = null;
  };

  const up = (e: MouseEvent) => {
    if (!start || view.isDestroyed) return stop();
    if (!band) {
      // A click: the editor's own click handlers first (a click below the last block starts one
      // there), as ProseMirror would have run them; otherwise the cursor goes to the end of the
      // nearest block, as a click past a line's end does.
      const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
      const handled = !!at && !!view.someProp("handleClick", (f) => f(view, at.pos, e));
      const pos = handled ? null : nearestBlock(view, e.clientY);
      if (pos !== null) {
        const end = pos + (view.state.doc.nodeAt(pos)?.nodeSize ?? 0);
        view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(end), -1)));
      }
    }
    stop();
    view.focus();
  };

  const down = (e: MouseEvent) => {
    if (!startsBox(e)) return;
    e.preventDefault();
    scroll = scroller(view.dom);
    start = { x: e.clientX + scrollLeft(), y: e.clientY + scrollTop() };
    pointer = { x: e.clientX, y: e.clientY };
    doc.addEventListener("mousemove", move);
    doc.addEventListener("mouseup", up);
  };

  doc.addEventListener("mousedown", down, true);
  return {
    destroy() {
      doc.removeEventListener("mousedown", down, true);
      stop(false);
    },
  };
}

/** Shift-click on a block while blocks are selected selects up to it. */
function shiftClick(view: EditorView, event: MouseEvent): boolean {
  const { selection } = view.state;
  if (!event.shiftKey || !isBlockSelection(selection)) return false;
  const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (!hit) return false;
  const depth = selection.$from.depth;
  const $pos = view.state.doc.resolve(hit.inside >= 0 ? hit.inside : hit.pos);
  // The block at the selection's level the click is in, or the nearest one when it's beside them.
  let head: number;
  if ($pos.depth > depth && $pos.start(depth) === selection.$from.start(depth)) head = $pos.before(depth + 1);
  else if ($pos.depth === depth && $pos.start(depth) === selection.$from.start(depth) && $pos.nodeAfter) head = $pos.pos;
  else return false;
  event.preventDefault();
  view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, selection.anchorBlock, head)));
  return true;
}

/**
 * Blocks selected as blocks (`BlockSelection`), and the ways to select them:
 *
 * - Escape selects the block with the cursor; Enter goes back to its text.
 * - Shift-↑ and Shift-↓ grow and shrink the selection, ↑ and ↓ select the block above or below, and
 *   Shift-click selects up to a block.
 * - ⌘A, once the block's text is all selected, selects every block.
 * - Pressing in the margin and dragging selects the blocks the box crosses (`marquee`), scrolling
 *   the page while it is held near the top or bottom.
 *
 * Delete and Backspace delete the blocks, typing does nothing (`typingReplaces` makes it replace
 * them), copy and cut take them whole, and `defineBlockActions`' keys move and duplicate them. Each
 * selected block gets `data-block-selected`, which `content.css` shades with
 * `--editor-block-selection`, and a live region says how many are selected (`announce`).
 */
export function defineBlockSelection({ marquee: box = true, margin = 120, typingReplaces = false, announce = defaultAnnounce }: BlockSelectionOptions = {}) {
  return union(
    definePlugin(
      new Plugin<SelectionBookmark | null>({
        key,
        state: {
          init: () => null,
          apply: (tr, before) => {
            const set = effectOf(tr, setBefore);
            return set !== undefined ? set : before && tr.docChanged ? before.map(tr.mapping) : before;
          },
        },
        props: {
          decorations(state) {
            const { selection } = state;
            if (!isBlockSelection(selection)) return null;
            return DecorationSet.create(
              state.doc,
              selection.blocks.map(({ node, pos }) => Decoration.node(pos, pos + node.nodeSize, { "data-block-selected": "" })),
            );
          },
          handleDOMEvents: { mousedown: shiftClick },
          // A key typed over selected blocks is handled by doing nothing, so it can't erase them.
          handleTextInput: (view) => !typingReplaces && isBlockSelection(view.state.selection),
        },
        view(view) {
          const drag = box ? marquee(view, margin) : null;
          const status = announce ? announcer(view, announce) : null;
          return {
            update: (view) => status?.update(view),
            destroy() {
              drag?.destroy();
              status?.destroy();
            },
          };
        },
      }),
    ),
    withPriority(
      defineKeymap({
        ArrowUp: moveBlockSelection(-1),
        ArrowDown: moveBlockSelection(1),
        "Shift-ArrowUp": extendBlockSelection(-1),
        "Shift-ArrowDown": extendBlockSelection(1),
      }),
      Priority.high,
    ),
    withPriority(
      union(enter.handler(editBlockSelection()), deleteBackward.handler(deleteBlockSelection()), deleteForward.handler(deleteBlockSelection())),
      Priority.high,
    ),
    defineKeymap({ "Mod-a": selectAllBlocks() }),
    // Last, so an open menu, find or an equation takes Escape first.
    withPriority(defineKeymap({ Escape: selectBlockAtCursor() }), Priority.low),
  );
}
