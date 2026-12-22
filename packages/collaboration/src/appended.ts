import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

const key = new PluginKey<boolean>("writeAppended");

/**
 * A binding draws what it brings in (another peer's change, or this editor's own undo) as a
 * transaction it doesn't write back, so what other plugins append to that transaction (a new
 * block's id, a table made whole) would stay in this editor, unseen by the replica and its peers
 * until the next edit here carried it along. This notes when a transaction the binding `drew` had
 * such an append, and once the binding has finished drawing, `write`s the document to the replica:
 * in a task of its own, as loro-prosemirror's undo ends in one.
 */
export function writeAppended(drew: (tr: Transaction) => boolean, write: (view: EditorView) => void) {
  return new Plugin<boolean>({
    key,
    state: {
      init: () => false,
      apply(tr, appended) {
        const root: Transaction | undefined = tr.getMeta("appendedTransaction");
        return root !== undefined && drew(root) && (appended || tr.docChanged);
      },
    },
    view: (view) => {
      const win = view.dom.ownerDocument.defaultView ?? globalThis;
      let timer: ReturnType<typeof win.setTimeout> | undefined;
      return {
        update(view) {
          if (!key.getState(view.state) || timer !== undefined) return;
          timer = win.setTimeout(() => {
            timer = undefined;
            write(view);
          });
        },
        destroy: () => win.clearTimeout(timer),
      };
    },
  });
}
