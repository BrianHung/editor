import { defineKeymap, Priority, withPriority } from "@editor-components/core";
import { type EditorState, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefCallback,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { rangeAnchor, shallowEqual, useEditorState, useEditorView, useExtension, type VirtualAnchor } from "@editor-components/react";

/** Options for `useBubbleMenu`. */
export interface UseBubbleMenuOptions {
  /** Whether to show for this selection. By default: some text is selected, outside code. */
  shouldShow?: (state: EditorState) => boolean;
  /** The keys that move focus from the text into the toolbar, as ProseMirror names them. Default `Alt-F10`, as in most editors. */
  focusKey?: string;
}

/**
 * Marks an element as part of the bubble menu, so focus moving into it doesn't count as leaving:
 * the toolbar, and any popup it opens in a portal of its own (a "Turn into" menu).
 */
export const BUBBLE_MENU_PART = "data-bubble-menu";
const inBubble = (target: EventTarget | null) => target instanceof Element && !!target.closest(`[${BUBBLE_MENU_PART}]`);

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
    [BUBBLE_MENU_PART]: "";
    ref: RefCallback<HTMLElement>;
    onBlur: (e: ReactFocusEvent<HTMLElement>) => void;
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void;
  };
  /** Spread on any popup the toolbar opens in its own portal. */
  partProps: { [BUBBLE_MENU_PART]: "" };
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
 * selection.
 *
 * Put the toolbar in a popover of your own, open while `open` and anchored to `anchor`, and spread
 * `popupProps` on it, so moving focus into it doesn't count as leaving. Spread `partProps` on any
 * popup the toolbar opens in its own portal.
 *
 * From the keyboard: Alt+F10 (`focusKey`) in the text moves focus to the toolbar's first button, and
 * Escape in the toolbar puts it back in the text, with the selection as it was.
 */
export function useBubbleMenu({ shouldShow = textSelected, focusKey = "Alt-F10" }: UseBubbleMenuOptions = {}): UseBubbleMenu {
  const view = useEditorView();
  const { show, from, to } = useEditorState((state) => ({ show: shouldShow(state), from: state.selection.from, to: state.selection.to }), shallowEqual);
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const dom = view?.dom;
    if (!dom) return;
    const down = () => setDragging(true);
    const up = () => setDragging(false);
    const focus = () => setFocused(true);
    const blur = (e: FocusEvent) => {
      if (!inBubble(e.relatedTarget)) setFocused(false);
    };
    const doc = dom.ownerDocument;
    setFocused(view.hasFocus());
    dom.addEventListener("pointerdown", down);
    // A press that turns into dragging the text ends in pointercancel and dragend, never pointerup.
    for (const type of ["pointerup", "pointercancel", "dragend"]) doc.addEventListener(type, up);
    dom.addEventListener("focus", focus);
    dom.addEventListener("blur", blur);
    return () => {
      dom.removeEventListener("pointerdown", down);
      for (const type of ["pointerup", "pointercancel", "dragend"]) doc.removeEventListener(type, up);
      dom.removeEventListener("focus", focus);
      dom.removeEventListener("blur", blur);
    };
  }, [view]);

  const onBlur = useCallback(
    (e: ReactFocusEvent<HTMLElement>) => {
      const to = e.relatedTarget;
      if (!(to instanceof Node && (e.currentTarget.contains(to) || view?.dom.contains(to) || inBubble(to)))) setFocused(false);
    },
    [view],
  );

  // Into the toolbar from the text; Escape back out.
  const element = useRef<HTMLElement | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    element.current = node;
  }, []);
  useExtension(
    useMemo(
      () =>
        withPriority(
          defineKeymap({
            [focusKey]: () => {
              const first = element.current?.querySelector<HTMLElement>("button:not([aria-disabled=true]):not(:disabled)");
              first?.focus();
              return !!first;
            },
          }),
          Priority.high,
        ),
      [focusKey],
    ),
  );
  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>) => {
      // Only from the toolbar itself: a popup it opened (a menu) closes on Escape first.
      if (e.key !== "Escape" || e.defaultPrevented || !(e.target instanceof Node && e.currentTarget.contains(e.target))) return;
      e.preventDefault();
      view?.focus();
    },
    [view],
  );
  return {
    open: !!view && focused && !dragging && view.editable !== false && show,
    anchor: useMemo(() => (view ? rangeAnchor(view, { from, to }) : null), [view, from, to]),
    endAnchor: useMemo(() => (view ? endOf(view, to) : null), [view, to]),
    popupProps: { "data-slot": "bubble-menu", [BUBBLE_MENU_PART]: "", ref, onBlur, onKeyDown },
    partProps: { [BUBBLE_MENU_PART]: "" },
  };
}
