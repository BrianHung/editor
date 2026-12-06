import { Priority, definePlugin, withPriority } from "@editor-components/core";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** Options for `defineClickBelow`. */
export interface ClickBelowOptions {
  /** The block a click below the last one starts. Default `paragraph`. */
  node?: string;
}

const key = new PluginKey("click-below");

/** Whether a click at `y` is below the document's last block. */
function isBelowLastBlock(view: EditorView, y: number) {
  const { doc } = view.state;
  const block = doc.lastChild && view.nodeDOM(doc.content.size - doc.lastChild.nodeSize);
  return block instanceof HTMLElement && y > block.getBoundingClientRect().bottom;
}

/**
 * A click in the space below the last block puts the cursor in an empty text block at the end: the
 * last block, when it is one, or a new one after it. So there is always somewhere to keep writing
 * after a toggle heading, a table or a code block, without keeping an empty paragraph at the end
 * of every document (that is `defineTrailingNode`).
 */
export function defineClickBelow({ node = "paragraph" }: ClickBelowOptions = {}) {
  // Before the gap cursor's own click, which would put a gap cursor after a last table or code block.
  return withPriority(
    definePlugin(
      ({ schema }) =>
        new Plugin({
          key,
          props: {
            handleClick(view, _pos, event) {
              const type = schema.nodes[node];
              const { doc } = view.state;
              const last = doc.lastChild;
              if (!type || !last || !view.editable || event.button !== 0 || !isBelowLastBlock(view, event.clientY)) return false;
              const end = doc.content.size;
              if (last.type === type && last.content.size === 0) {
                view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, end - 1)).scrollIntoView());
                return true;
              }
              if (!doc.canReplaceWith(doc.childCount, doc.childCount, type)) return false;
              const tr = view.state.tr.insert(end, type.create());
              view.dispatch(tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView());
              return true;
            },
          },
        }),
    ),
    Priority.high,
  );
}
