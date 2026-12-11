import { definePlugin } from "@editor-components/core";
import type { Slice } from "prosemirror-model";
import { createDropIndicatorPlugin, type Line } from "prosemirror-drop-indicator";
import { dropCursor } from "prosemirror-dropcursor";
import { Plugin } from "prosemirror-state";
import { dropPoint } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";

/** Whether `slice` holds whole blocks, as a drag of the block handle or of a selected node does, rather than text. */
function wholeBlocks(slice: Slice): boolean {
  let node = slice.content.firstChild;
  for (let depth = 0; node && depth < slice.openStart; depth++) node = node.firstChild;
  return !!node?.isBlock;
}

/** Whether the blocks dragged in `view` can be dropped right at `pos`. */
function canDrop(view: EditorView, pos: number): boolean {
  const slice = view.dragging?.slice;
  return !!slice && wholeBlocks(slice) && dropPoint(view.state.doc, pos, slice) === pos;
}

/** Put `line` (in window coordinates) where `element` draws it, inside `parent`. */
function place(element: HTMLElement, parent: Element, { p1, p2 }: Line) {
  const box = parent.getBoundingClientRect();
  element.style.left = `${p1.x - box.left - parent.clientLeft + parent.scrollLeft}px`;
  element.style.top = `${p1.y - box.top - parent.clientTop + parent.scrollTop}px`;
  element.style.width = `${p2.x - p1.x}px`;
}

/**
 * Where a drag will drop. Whole blocks (dragged by the block handle, or a selected image) show a line
 * between blocks, from prosemirror-drop-indicator, which also places the drop: at any depth, and
 * only where the blocks fit. Text and files show ProseMirror's drop cursor instead. The line is a
 * `[data-slot="editor-drop-indicator"]` element and the drop cursor `.editor-drop-cursor`, both put
 * in the editor's offset parent and drawn by `@editor-components/react`'s content styles with the
 * `--editor-drop-indicator-*` tokens. A block dropped beside another is `@editor-components/columns`'
 * to show.
 */
export function defineDropIndicator() {
  // The plugins are shared by every editor made from the extension, and prosemirror-drop-indicator's
  // keeps the view it last saw in its closure: each view gets one of its own, and a line of its own.
  const indicators = new WeakMap<EditorView, Plugin>();
  const lines = new WeakMap<EditorView, HTMLElement>();
  const hide = (view: EditorView) => {
    lines.get(view)?.remove();
    lines.delete(view);
  };
  const indicatorOf = (view: EditorView) => {
    let indicator = indicators.get(view);
    if (!indicator)
      indicators.set(
        view,
        (indicator = createDropIndicatorPlugin({
          onDrag: ({ view, pos }) => canDrop(view, pos),
          onShow: ({ view, line: at }) => {
            const parent = view.dom.offsetParent ?? view.dom.ownerDocument.body;
            let line = lines.get(view);
            if (line?.parentNode !== parent) {
              hide(view);
              line = parent.appendChild(view.dom.ownerDocument.createElement("div"));
              line.setAttribute("data-slot", "editor-drop-indicator");
              lines.set(view, line);
            }
            place(line, parent, at);
          },
          onHide: () => hide(view),
        })),
      );
    return indicator;
  };
  return definePlugin([
    new Plugin({
      view(view) {
        const shown = indicatorOf(view).spec.view?.(view);
        return {
          update: (view, prev) => shown?.update?.(view, prev),
          destroy() {
            shown?.destroy?.();
            hide(view);
            indicators.delete(view);
          },
        };
      },
      props: {
        handleDrop(view, event, slice, moved) {
          const indicator = indicatorOf(view);
          return indicator.props.handleDrop?.call(indicator, view, event, slice, moved) ?? false;
        },
      },
    }),
    dropCursor({ color: false, width: 2, class: "editor-drop-cursor" }),
  ]);
}
