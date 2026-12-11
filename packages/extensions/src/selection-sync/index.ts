import { Priority, definePlugin, withPriority } from "@editor-components/core";
import { Plugin, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * Read the browser's selection into the editor's state now. ProseMirror reads it on `selectionchange`,
 * which fires a moment after a click, so a key pressed right away would act where the cursor was
 * before. Exported for commands that run from outside the editor (a toolbar button) to call first.
 */
export function syncSelection(view: EditorView): void {
  if (!(view.state.selection instanceof TextSelection) || view.composing || !view.hasFocus()) return;
  // A shadow root has getSelection in Chromium, though the DOM types give it only to a document.
  const root: { activeElement: Element | null; getSelection?(): Selection | null } = view.root;
  const dom = root.getSelection?.();
  if (!dom?.anchorNode || !dom.focusNode || !view.dom.contains(dom.anchorNode) || !view.dom.contains(dom.focusNode)) return;
  let anchor: number;
  let head: number;
  try {
    anchor = view.posAtDOM(dom.anchorNode, dom.anchorOffset);
    head = view.posAtDOM(dom.focusNode, dom.focusOffset);
  } catch {
    return;
  }
  const { doc, selection } = view.state;
  if (anchor === selection.anchor && head === selection.head) return;
  const $anchor = doc.resolve(anchor);
  const $head = doc.resolve(head);
  if (!$anchor.parent.inlineContent || !$head.parent.inlineContent) return;
  view.dispatch(view.state.tr.setSelection(TextSelection.between($anchor, $head)));
}

/**
 * Input the moment after a click acts where you clicked. prosemirror-view's keydown flushes a DOM
 * selection it has heard of (`domObserver.forceFlush`, as of prosemirror-view 1.44), but not one
 * it hasn't: focus coming back from a menu (the block menu's Move up) leaves the browser's cursor
 * where the state's selection isn't, and the key would replace the text the state still has
 * selected (`block-menu.spec.ts`). Its `beforeinput`, which Android types through, flushes nothing.
 * So this reads the selection on both, before every other handler.
 */
export const defineSelectionSync = () =>
  withPriority(
    definePlugin(
      new Plugin({
        props: {
          handleDOMEvents: {
            keydown: (view) => (syncSelection(view), false),
            beforeinput: (view) => (syncSelection(view), false),
          },
        },
      }),
    ),
    Priority.highest,
  );
