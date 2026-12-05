import { type EditorState, TextSelection } from "prosemirror-state";
import { type ComponentPropsWithoutRef, useEffect, useState } from "react";
import { useEditorContext } from "../context";
import { shallowEqual, useEditorState } from "../hooks";
import { rectOf, useFloatingAt } from "../floating";

export interface BubbleMenuProps extends ComponentPropsWithoutRef<"div"> {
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
 * A toolbar floating over the selected text, as Notion and Linear have one. It shows while text is
 * selected and the editor or the menu has focus, and hides while the pointer is still dragging out
 * the selection. Put `Toolbar` parts inside.
 */
export function BubbleMenu({ shouldShow = textSelected, style, children, ...props }: BubbleMenuProps) {
  const { view } = useEditorContext("BubbleMenu");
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

  const open = !!view && focused && !dragging && view.editable !== false && show;
  const floating = useFloatingAt(() => (view ? rectOf(view, from, to) : null), open, "top", `${from}-${to}`);
  if (!open) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a container; onBlur only tracks whether focus left it.
    <div
      {...props}
      ref={floating.ref}
      data-slot="bubble-menu"
      data-side={floating.side}
      style={{ ...floating.style, ...style }}
      onBlur={(e) => {
        if (!(e.relatedTarget instanceof Node && (e.currentTarget.contains(e.relatedTarget) || view?.dom.contains(e.relatedTarget)))) setFocused(false);
        props.onBlur?.(e);
      }}
    >
      {children}
    </div>
  );
}
