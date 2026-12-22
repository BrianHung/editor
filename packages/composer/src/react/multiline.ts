import { textOf } from "@editor-components/core/serialize";
import { useEditorState, useIsomorphicLayoutEffect } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";

/**
 * The text has a line break, a second block or a block other than a paragraph (code, a quote), which
 * takes a row of its own as in the apps, or has wrapped: it is taller than one line. Measured
 * from the element, not with `coordsAtPos`, which flushes the DOM observer, and so would read a key
 * the browser has typed in the middle of React's commit.
 */
function spansLines(view: EditorView): boolean {
  const { doc } = view.state;
  if (textOf(doc, "\n").includes("\n") || doc.firstChild?.type !== doc.type.contentMatch.defaultType) return true;
  const style = view.dom.ownerDocument.defaultView?.getComputedStyle(view.dom);
  if (!style) return false;
  const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
  const text = view.dom.scrollHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
  // Half a line over: a chip a little taller than the text doesn't count.
  return text > line * 1.5;
}

/** One empty paragraph: the box as it starts, and as sending leaves it. */
const emptied = (doc: Node) => doc.childCount === 1 && doc.firstChild?.type === doc.type.contentMatch.defaultType && doc.firstChild.content.size === 0;

/**
 * Whether the text runs past one line. It stays so until the box is emptied: a layout that gives
 * multiline text more room (a row of its own) would otherwise unwrap it and flip back.
 */
export function useMultiline(view: EditorView | null): boolean {
  const doc = useEditorState((state) => state.doc);
  const [multiline, setMultiline] = useState(false);
  // Before paint, so the layout it picks is the first one drawn.
  useIsomorphicLayoutEffect(() => {
    if (!view) return;
    const measure = () => setMultiline((was) => !emptied(doc) && (was || spansLines(view)));
    measure();
    const win = view.dom.ownerDocument.defaultView;
    if (!win?.ResizeObserver) return;
    // A narrower box can wrap what fitted.
    const observer = new win.ResizeObserver(measure);
    observer.observe(view.dom);
    return () => observer.disconnect();
  }, [view, doc]);
  return multiline;
}
