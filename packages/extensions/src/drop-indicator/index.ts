import {
  attributesOf,
  decorationAttributes,
  effectsIn,
  isDOMElement,
  plugin,
  setAttributes,
  skipHistory,
  StateEffect,
  ViewPlugin,
  type Extension,
} from "@editor-components/core";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { createDropIndicatorPlugin, type Line } from "prosemirror-drop-indicator";
import { dropCursor } from "prosemirror-dropcursor";
import { type EditorState, NodeSelection, Plugin, PluginKey, type PluginView, type Selection } from "prosemirror-state";
import { StepMap } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

/** What `slice` holds `depth` levels down its open sides: its blocks at its open depth. */
function contentAt(slice: Slice, depth: number): Fragment {
  let content = slice.content;
  for (let d = 0; d < depth; d++) content = content.firstChild?.content ?? Fragment.empty;
  return content;
}

/** Whether `slice` holds whole blocks, as a drag of the block handle or of a selected node does, rather than text. */
const wholeBlocks = (slice: Slice) => slice.openStart === slice.openEnd && contentAt(slice, slice.openStart).firstChild?.isBlock === true;

/**
 * Whether `node` starts with its line, its marker's or checkbox's text: a flat list's item, or a
 * node whose first child can only be a textblock (a nested list's item, a toggle heading).
 */
function startsWithLine(node: Node): boolean {
  if (node.type.spec.group?.split(" ").includes("flatList")) return true;
  const { contentMatch } = node.type;
  return contentMatch.edgeCount > 0 && Array.from({ length: contentMatch.edgeCount }, (_, i) => contentMatch.edge(i).type).every((type) => type.isTextblock);
}

/** Whether what `slice` holds at its open depth goes in right at `pos`, never before a line. */
function fitsAt(doc: Node, pos: number, slice: Slice): boolean {
  const $pos = doc.resolve(pos);
  if ($pos.index() === 0 && $pos.depth > 0 && startsWithLine($pos.parent)) return false;
  return $pos.parent.canReplace($pos.index(), $pos.index(), contentAt(slice, slice.openStart));
}

/**
 * What whole blocks, `slice`, open through the parents they were dragged out of, put right at `pos`
 * in `doc`: `slice` itself where the blocks fit there as they are (an item between items), or else
 * `slice` closed through as few of those parents as fit there whole (a numbered item above a
 * bulleted list stays numbered, as its own list). Null where none fits, or `slice` isn't whole
 * blocks. The drop line and the drop both read it.
 */
export function blockDrop(doc: Node, pos: number, slice: Slice): Slice | null {
  if (!wholeBlocks(slice)) return null;
  for (let open = slice.openStart; open >= 0; open--) {
    const wrapper = open < slice.openStart ? contentAt(slice, open).firstChild : null;
    // A parent cut down to the blocks may lack what it needs (an item's first paragraph); one that
    // isolates its content (a cell, a column) stays where it is.
    if (wrapper && (wrapper.type.spec.isolating || !wrapper.type.validContent(wrapper.content))) break;
    const candidate = open === slice.openStart ? slice : new Slice(slice.content, open, open);
    if (fitsAt(doc, pos, candidate)) return candidate;
  }
  return null;
}

/** What a drag of `view`'s own content moves: the node ProseMirror dragged by itself, or the selection. */
function draggedOf(view: EditorView): Selection {
  const { dragging } = view;
  return dragging && "node" in dragging && dragging.node instanceof NodeSelection ? dragging.node : view.state.selection;
}

/** Whether a drop at `pos` moves the blocks dragged in `view` onto themselves: inside them, or right before or after. */
function onItself(view: EditorView, pos: number): boolean {
  if (!view.dragging?.move) return false;
  const { from, to } = draggedOf(view);
  return pos >= from && pos <= to;
}

/** What the blocks dragged in `view` put at `pos`, or null: never inside themselves. */
function dropAt(view: EditorView, pos: number): Slice | null {
  const { dragging } = view;
  if (!dragging) return null;
  const { from, to } = draggedOf(view);
  if (pos > from && pos < to) return null;
  return blockDrop(view.state.doc, pos, dragging.slice);
}

/**
 * Drop the blocks dragged in `view`, `dragged`, at `pos` as `slice`, from `dropAt`: in, then, for a
 * move, out of where they were, as one change, with the selection they were dragged with on where
 * they land.
 */
function dropBlocks(view: EditorView, pos: number, dragged: Slice, slice: Slice, move: boolean) {
  const selection = draggedOf(view);
  const tr = view.state.tr.insert(pos, contentAt(slice, slice.openStart));
  // Closed through some of their parents, the blocks are that much deeper.
  let start = pos + dragged.openStart - slice.openStart;
  if (move) {
    const steps = tr.steps.length;
    selection.map(tr.doc, tr.mapping).replace(tr);
    start = tr.mapping.slice(steps).map(start);
  }
  tr.setSelection(selection.map(tr.doc, StepMap.offset(start - selection.from)));
  view.focus();
  view.dispatch(tr.setMeta("uiEvent", "drop"));
}

/** How far in from the block a drop nests in its line starts. */
const NEST_INDENT = 32;

/**
 * The position of the block a drop at `pos` nests in: a block that holds others and takes a
 * paragraph (a list item, a quote, a toggle), not a list, which holds only items, nor a cell or a
 * column, which isolates what it holds. Null at the top, or among a list's items.
 */
export function nestAt(doc: Node, pos: number): number | null {
  const $pos = doc.resolve(pos);
  let target: number | null = null;
  for (let d = 1; d <= $pos.depth; d++) {
    const node = $pos.node(d);
    if (node.type.spec.isolating) target = null;
    else if (node.type.contentMatch.defaultType?.isTextblock) target = $pos.before(d);
  }
  return target;
}

/** Put `line` (in window coordinates) where `element` draws it, inside `parent`, `indent` in from its start. */
function place(element: HTMLElement, parent: Element, { p1, p2 }: Line, indent: number) {
  const box = parent.getBoundingClientRect();
  element.style.left = `${p1.x + indent - box.left - parent.clientLeft + parent.scrollLeft}px`;
  element.style.top = `${p1.y - box.top - parent.clientTop + parent.scrollTop}px`;
  element.style.width = `${Math.max(0, p2.x - p1.x - indent)}px`;
}

/**
 * An editor's own prosemirror-drop-indicator, which keeps the view it last saw in its closure, the
 * line it shows, and where that line is, which is where the blocks drop.
 */
class DropIndicator implements PluginView {
  private readonly shown: PluginView | undefined;
  private line: HTMLElement | null = null;
  private target: { pos: number; doc: Node } | null = null;
  /** Whether the dragged blocks are held over themselves, where a drop leaves them be. */
  private itself = false;
  private view: EditorView | null = null;

  constructor(view: EditorView) {
    const plugin = createDropIndicatorPlugin({
      // Over the blocks themselves the drop is theirs, and shows nothing, rather than the nearest line elsewhere.
      onDrag: ({ view, pos }) => onItself(view, pos) || dropAt(view, pos) != null,
      onShow: ({ view, pos, line }) => this.show(view, pos, line),
      onHide: () => this.hide(),
    });
    this.shown = plugin.spec.view?.(view);
  }

  update(view: EditorView, prev: EditorState) {
    this.shown?.update?.(view, prev);
  }

  destroy() {
    this.shown?.destroy?.();
    this.hide();
  }

  /**
   * Drop the dragged blocks where the line is. False with no line, as for text and files, or a line
   * drawn on another document; true, doing nothing, for blocks held over themselves.
   */
  drop(view: EditorView, move: boolean): boolean {
    if (this.itself) return true;
    const { target } = this;
    const dragged = view.dragging?.slice;
    const slice = target && dragged && target.doc === view.state.doc ? dropAt(view, target.pos) : null;
    if (!target || !dragged || !slice) return false;
    dropBlocks(view, target.pos, dragged, slice, move);
    return true;
  }

  private show(view: EditorView, pos: number, at: Line) {
    if (onItself(view, pos)) {
      this.hide();
      this.itself = true;
      return;
    }
    this.itself = false;
    this.target = { pos, doc: view.state.doc };
    const nest = nestAt(view.state.doc, pos);
    this.mark(view, nest);
    const parent = view.dom.offsetParent ?? view.dom.ownerDocument.body;
    if (this.line?.parentNode !== parent) {
      this.line?.remove();
      this.line = parent.appendChild(view.dom.ownerDocument.createElement("div"));
      this.line.setAttribute("data-slot", "editor-drop-indicator");
      this.line.style.pointerEvents = "none";
      setAttributes(this.line, attributesOf(view.state, "editor-drop-indicator", view.state.doc));
    }
    // Nested, the line starts a step in from the block it nests in, however deep that is, rather
    // than where that block's own padding puts its content.
    const into = nest === null ? null : view.nodeDOM(nest);
    const line = isDOMElement(into) ? { p1: { x: into.getBoundingClientRect().left, y: at.p1.y }, p2: at.p2 } : at;
    place(this.line, parent, line, isDOMElement(into) ? NEST_INDENT : 0);
  }

  private hide() {
    this.target = null;
    this.itself = false;
    this.line?.remove();
    this.line = null;
    if (this.view && !this.view.isDestroyed) this.mark(this.view, null);
  }

  /** Mark the block the drop nests in (`data-drop-target`), for a look to tint. */
  private mark(view: EditorView, pos: number | null) {
    this.view = view;
    if ((nestKey.getState(view.state) ?? null) === pos) return;
    view.dispatch(skipHistory(StateEffect.add(view.state.tr, setNest.of(pos))));
  }
}

const nestKey = new PluginKey<number | null>("dropNest");
const setNest = StateEffect.define<number | null>({ name: "setNest" });

/** The block a drop nests in, drawn with `data-drop-target` while the line is shown. */
const nestTarget = new Plugin<number | null>({
  key: nestKey,
  state: {
    init: () => null,
    apply: (tr, value) => {
      for (const effect of effectsIn(tr)) if (effect.is(setNest)) return effect.value;
      // A drop, or any edit under the drag, ends what it marked: the next move marks it again.
      return tr.docChanged ? null : value;
    },
  },
  props: {
    decorations: (state) => {
      const pos = nestKey.getState(state);
      const node = pos == null ? null : state.doc.nodeAt(pos);
      return pos == null || !node ? null : DecorationSet.create(state.doc, [Decoration.node(pos, pos + node.nodeSize, { "data-drop-target": "" })]);
    },
  },
});

const indicators = ViewPlugin.define((view) => new DropIndicator(view), { name: "indicators" });

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * ProseMirror's drop cursor, its class from `decorationAttributes`' `"drop-cursor"` entry: a class is
 * the one hook prosemirror-dropcursor gives its element, which no attribute can be put on.
 */
const dropCursorPlugin = plugin.compute([decorationAttributes], (ctx) =>
  dropCursor({ color: false, width: 2, class: ctx.facet(decorationAttributes)["drop-cursor"]?.class ?? "" }),
);

/**
 * Where a drag will drop: a line between blocks for whole blocks, from prosemirror-drop-indicator,
 * where `blockDrop` puts them, and ProseMirror's drop cursor for text and files, styled by the
 * `"drop-cursor"` entry of `decorationAttributes`.
 */
export function dropIndicator(): Extension {
  return (made ??= [
    plugin.of([
      nestTarget,
      new Plugin({
        view: indicators.view,
        props: {
          // From the blocks as dragged, which the line was decided for, not the `slice` given here,
          // which `transformPasted` has reshaped as for a paste.
          handleDrop: (view, _event, _slice, moved) => indicators.get(view)?.drop(view, moved) ?? false,
        },
      }),
    ]),
    dropCursorPlugin,
  ]);
}
