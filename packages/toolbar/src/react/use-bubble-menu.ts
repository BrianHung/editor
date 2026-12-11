import { bubbleMenuOf, toolbarFocusRequested } from "@editor-components/toolbar";
import { type EditorState, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type KeyboardEvent as ReactKeyboardEvent, type RefCallback, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rangeAnchor, shallowEqual, useEditorState, useEditorView, useEffectListener, useMode, type VirtualAnchor } from "@editor-components/react";

/** Options for `useBubbleMenu`. */
export interface UseBubbleMenuOptions {
  /** Whether to show for this selection. By default: some text is selected, outside code. */
  shouldShow?: (state: EditorState) => boolean;
}

/** Whether an event's target is a node, by its type, as `instanceof` can't tell for one from another window. */
const isNode = (target: EventTarget | null): target is Node => !!target && "nodeType" in target;

const textSelected = (state: EditorState) => {
  const { selection } = state;
  if (selection.empty || !(selection instanceof TextSelection)) return false;
  if (selection.$from.parent.type.spec.code) return false;
  return state.doc.textBetween(selection.from, selection.to).trim().length > 0;
};

/** What `useBubbleMenu` returns. */
export interface UseBubbleMenu {
  open: boolean;
  /** The selection's box. */
  anchor: VirtualAnchor | null;
  /** Where the selection ends: a zero-width box at the end of its last line, for a menu that opens after the text rather than over it. */
  endAnchor: VirtualAnchor | null;
  /** Spread on the toolbar's popup. */
  popupProps: {
    "data-slot": "bubble-menu";
    ref: RefCallback<HTMLElement>;
    onFocus: () => void;
    onBlur: () => void;
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void;
  };
  /** Spread on any popup the toolbar opens in its own portal (a menu), so focus moving into it doesn't count as leaving. */
  partProps: { onFocus: () => void; onBlur: () => void };
}

/** The end of a range as an anchor: a zero-width box after its last character, on that character's line. */
const endOf = (view: EditorView, to: number): VirtualAnchor => ({
  getBoundingClientRect: () => {
    if (view.isDestroyed) return new DOMRect();
    try {
      const end = view.coordsAtPos(to, -1);
      return new DOMRect(end.right, end.top, 0, end.bottom - end.top);
    } catch {
      return new DOMRect();
    }
  },
  contextElement: view.dom,
});

/**
 * When a toolbar over the selected text should show, and where. It shows while text is selected
 * and the editor or the menu has focus, and hides while the pointer is still dragging out the
 * selection, and while `dismissBubbleMenu` has put it away. Needs `defineBubbleMenu`. It shows in the `"comment"` mode too, where a toolbar
 * offers only what doesn't edit (a comment), and never in `"view"`.
 *
 * Put the toolbar in a popover of your own, open while `open` and anchored to `anchor`, and spread
 * `popupProps` on it, so moving focus into it doesn't count as leaving. Spread `partProps` on any
 * popup the toolbar opens in its own portal.
 *
 * From the keyboard: `focusToolbar` (Alt+F10) moves focus to the toolbar's first button, and
 * Escape in the toolbar puts it back in the text, with the selection as it was.
 */
export function useBubbleMenu({ shouldShow = textSelected }: UseBubbleMenuOptions = {}): UseBubbleMenu {
  const view = useEditorView();
  const mode = useMode();
  const { show, from, to } = useEditorState((state) => {
    const menu = bubbleMenuOf(state);
    if (!menu) throw new Error("useBubbleMenu needs defineBubbleMenu() in the editor's extension.");
    return { show: shouldShow(state) && !menu.dismissed, from: state.selection.from, to: state.selection.to };
  }, shallowEqual);

  // Focus in the text, the toolbar or a part. Moving between them blurs one and focuses the next in
  // the same task, so a blur waits a moment for the focus that follows it.
  const [focused, setFocused] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onFocus = useCallback(() => {
    clearTimeout(leaving.current);
    setFocused(true);
  }, []);
  const onBlur = useCallback(() => {
    clearTimeout(leaving.current);
    leaving.current = setTimeout(() => setFocused(false));
  }, []);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    setFocused(view.hasFocus());
    dom.addEventListener("focus", onFocus);
    dom.addEventListener("blur", onBlur);
    return () => {
      dom.removeEventListener("focus", onFocus);
      dom.removeEventListener("blur", onBlur);
      clearTimeout(leaving.current);
    };
  }, [view, onFocus, onBlur]);

  // While the pointer drags out a selection, which the toolbar waits for the release of.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const down = () => setDragging(true);
    const up = () => setDragging(false);
    // The release can land anywhere in the editor's own document, which may be a frame's.
    const doc = dom.ownerDocument;
    dom.addEventListener("pointerdown", down);
    const ends = ["pointerup", "pointercancel", "dragend"] as const;
    for (const type of ends) doc.addEventListener(type, up);
    return () => {
      dom.removeEventListener("pointerdown", down);
      for (const type of ends) doc.removeEventListener(type, up);
    };
  }, [view]);

  // Into the toolbar when asked (`focusToolbar`); Escape back out.
  const element = useRef<HTMLElement | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    element.current = node;
  }, []);
  useEffectListener(toolbarFocusRequested, () => {
    element.current?.querySelector<HTMLElement>("button:not([aria-disabled=true]):not(:disabled)")?.focus();
  });
  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>) => {
      // Only from the toolbar itself: a popup it opened (a menu) closes on Escape first.
      if (e.key !== "Escape" || e.defaultPrevented || !(isNode(e.target) && e.currentTarget.contains(e.target))) return;
      e.preventDefault();
      view?.focus();
    },
    [view],
  );
  return {
    open: !!view && focused && !dragging && mode !== "view" && show,
    anchor: useMemo(() => (view ? rangeAnchor(view, { from, to }) : null), [view, from, to]),
    endAnchor: useMemo(() => (view ? endOf(view, to) : null), [view, to]),
    popupProps: { "data-slot": "bubble-menu", ref, onFocus, onBlur, onKeyDown },
    partProps: useMemo(() => ({ onFocus, onBlur }), [onFocus, onBlur]),
  };
}
