import { rangeAnchor, type VirtualAnchor } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import type { Change } from "@editor-components/review";

function elementOf(view: EditorView, id: string): Element | null {
  for (const el of view.dom.querySelectorAll("[data-review-id]")) if (el.getAttribute("data-review-id") === id) return el;
  return null;
}

/**
 * Where a change is on screen, for a popover or a margin note: a suggestion's text, or a reviewed
 * block's element (its block, or the widget showing what was removed). Measured each time it is
 * asked, so it follows edits and scrolling.
 *
 * ```tsx
 * const current = useEditorState(review.currentChangeOf);
 * const anchor = useMemo(() => (view && current ? changeAnchor(view, current) : null), [view, current]);
 * ```
 */
export function changeAnchor(view: EditorView, change: Change): VirtualAnchor {
  const range = rangeAnchor(view, change);
  if (change.source === "suggestion") return range;
  return {
    getBoundingClientRect: () => elementOf(view, change.id)?.getBoundingClientRect() ?? range.getBoundingClientRect(),
    contextElement: view.dom,
  };
}
