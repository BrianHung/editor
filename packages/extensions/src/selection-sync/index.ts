import { plugins, Prec, type Extension } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";

import { Plugin, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * Read the browser's selection into the editor's state now. ProseMirror reads it on `selectionchange`,
 * which fires a moment after a click, so a key pressed right away would act where the cursor was
 * before.
 */
function syncSelection(view: EditorView): void {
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
    // posAtDOM throws on a node the view is drawing but hasn't mapped yet (a node view's own DOM): leave the selection.
    return;
  }
  const { doc, selection } = view.state;
  if (anchor === selection.anchor && head === selection.head) return;
  const $anchor = doc.resolve(anchor);
  const $head = doc.resolve(head);
  if (!$anchor.parent.inlineContent || !$head.parent.inlineContent) return;
  view.dispatch(skipHistory(view.state.tr.setSelection(TextSelection.between($anchor, $head))));
}

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Input the moment after a click acts where you clicked. A key needs nothing: prosemirror-view's
 * keydown flushes the DOM selection first (`domObserver.forceFlush`, as of prosemirror-view 1.44).
 * Its `beforeinput` doesn't, and Android's keyboard types through `beforeinput` with no telling
 * keydown, so this reads the selection there, before every other handler.
 */
export const selectionSync = (): Extension =>
  (made ??= Prec.highest(
    plugins.of(
      new Plugin({
        props: {
          handleDOMEvents: {
            beforeinput: (view) => (syncSelection(view), false),
          },
        },
      }),
    ),
  ));
