import { plugin, ViewPlugin, type Extension } from "@editor-components/core";
import { type Node, Slice } from "prosemirror-model";
import { createDropIndicatorPlugin, type Line } from "prosemirror-drop-indicator";
import { dropCursor } from "prosemirror-dropcursor";
import { type EditorState, Plugin, type PluginView } from "prosemirror-state";
import { dropPoint } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";

/** Whether `slice` holds whole blocks, as a drag of the block handle or of a selected node does, rather than text. */
function wholeBlocks(slice: Slice): boolean {
  let node = slice.content.firstChild;
  for (let depth = 0; node && depth < slice.openStart; depth++) node = node.firstChild;
  return !!node?.isBlock;
}

/**
 * Whether whole blocks, `slice`, can be dropped right at `pos` in `doc`: as they are, into a parent
 * like theirs (an item between items), or with the wrapper they were dragged out of, closed, where
 * that fits (a numbered item above a bulleted list stays numbered, as its own list).
 */
export function dropsAt(doc: Node, pos: number, slice: Slice): boolean {
  if (!wholeBlocks(slice)) return false;
  if (dropPoint(doc, pos, slice) === pos) return true;
  return slice.openStart > 0 && dropPoint(doc, pos, new Slice(slice.content, 0, 0)) === pos;
}

/** Whether the blocks dragged in `view` can be dropped right at `pos`. */
function canDrop(view: EditorView, pos: number): boolean {
  const slice = view.dragging?.slice;
  return !!slice && dropsAt(view.state.doc, pos, slice);
}

/** Put `line` (in window coordinates) where `element` draws it, inside `parent`. */
function place(element: HTMLElement, parent: Element, { p1, p2 }: Line) {
  const box = parent.getBoundingClientRect();
  element.style.left = `${p1.x - box.left - parent.clientLeft + parent.scrollLeft}px`;
  element.style.top = `${p1.y - box.top - parent.clientTop + parent.scrollTop}px`;
  element.style.width = `${p2.x - p1.x}px`;
}

/**
 * An editor's own prosemirror-drop-indicator, which keeps the view it last saw in its closure, and
 * the line it shows.
 */
class DropIndicator implements PluginView {
  readonly plugin: Plugin;
  private readonly shown: PluginView | undefined;
  private line: HTMLElement | null = null;

  constructor(view: EditorView) {
    this.plugin = createDropIndicatorPlugin({
      onDrag: ({ view, pos }) => canDrop(view, pos),
      onShow: ({ view, line }) => this.show(view, line),
      onHide: () => this.hide(),
    });
    this.shown = this.plugin.spec.view?.(view);
  }

  update(view: EditorView, prev: EditorState) {
    this.shown?.update?.(view, prev);
  }

  destroy() {
    this.shown?.destroy?.();
    this.hide();
  }

  private show(view: EditorView, at: Line) {
    const parent = view.dom.offsetParent ?? view.dom.ownerDocument.body;
    if (this.line?.parentNode !== parent) {
      this.hide();
      this.line = parent.appendChild(view.dom.ownerDocument.createElement("div"));
      this.line.setAttribute("data-slot", "editor-drop-indicator");
    }
    place(this.line, parent, at);
  }

  private hide() {
    this.line?.remove();
    this.line = null;
  }
}

const indicators = ViewPlugin.define((view) => new DropIndicator(view), { name: "indicators" });

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Where a drag will drop: a line between blocks for whole blocks, from prosemirror-drop-indicator,
 * and ProseMirror's drop cursor for text and files.
 */
export function dropIndicator(): Extension {
  return (made ??= plugin.of([
    new Plugin({
      view: indicators.view,
      props: {
        handleDrop(view, event, slice, moved) {
          const indicator = indicators.get(view)?.plugin;
          return indicator?.props.handleDrop?.call(indicator, view, event, slice, moved) ?? false;
        },
      },
    }),
    // A class, the one hook prosemirror-dropcursor gives its element: no data-slot can be put on it.
    dropCursor({ color: false, width: 2, class: "editor-drop-cursor" }),
  ]));
}
