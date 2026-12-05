import { type EditorState, TextSelection } from "prosemirror-state";
import { type FocusEvent as ReactFocusEvent, useCallback, useEffect, useState } from "react";
import { rangeAnchor, type VirtualAnchor } from "../anchor";
import { useEditorContext } from "../context";
import { shallowEqual, useEditorState } from "../hooks";

export interface UseBubbleMenuOptions {
  /** Whether to show for this selection. By default: some text is selected, outside code. */
  shouldShow?: (state: EditorState) => boolean;
}

const textSelected = (state: EditorState) => {
  const { selection } = state;
  if (selection.empty || !(selection instanceof TextSelection)) return false;
  if (selection.$from.parent.type.spec.code) return false;
  return state.doc.textBetween(selection.from, selection.to).trim().length > 0;
};

/**
 * When a toolbar over the selected text should show, and where. It shows while text is selected
 * and the editor or the menu has focus, and hides while the pointer is still dragging out the
 * selection.
 *
 * Put the toolbar in a popover of your own, open while `open` and anchored to `anchor`, and spread
 * `menuProps` on it, so moving focus into it doesn't count as leaving.
 */
export function useBubbleMenu({ shouldShow = textSelected }: UseBubbleMenuOptions = {}): {
  open: boolean;
  /** The selection's box. */
  anchor: () => VirtualAnchor | null;
  menuProps: { "data-slot": "bubble-menu"; onBlur: (e: ReactFocusEvent<HTMLElement>) => void };
} {
  const { view } = useEditorContext("useBubbleMenu");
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
      if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest("[data-slot=bubble-menu]"))) setFocused(false);
    };
    setFocused(dom.contains(document.activeElement));
    dom.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    dom.addEventListener("focus", focus);
    dom.addEventListener("blur", blur);
    return () => {
      dom.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      dom.removeEventListener("focus", focus);
      dom.removeEventListener("blur", blur);
    };
  }, [view]);

  const onBlur = useCallback(
    (e: ReactFocusEvent<HTMLElement>) => {
      const to = e.relatedTarget;
      if (!(to instanceof Node && (e.currentTarget.contains(to) || view?.dom.contains(to)))) setFocused(false);
    },
    [view],
  );
  return {
    open: !!view && focused && !dragging && view.editable !== false && show,
    anchor: useCallback(() => (view ? rangeAnchor(view, from, to) : null), [view, from, to]),
    menuProps: { "data-slot": "bubble-menu", onBlur },
  };
}
