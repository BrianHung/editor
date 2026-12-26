import { editorError, isDOMElement, type Popup } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { useEditorEventListener } from "@handlewithcare/react-prosemirror";
import { type FocusEvent, useCallback, useMemo, useRef } from "react";
import { elementAnchor, type VirtualAnchor } from "./anchor";
import { useEditorState, useEditorView } from "./hooks";
import type { CloseOptions } from "./keep-focus";

/** What `usePopup` gives: whether the popup is open, at what, where to place it, and how to close it. */
export interface UsePopup<T> {
  /** The popup is open. */
  open: boolean;
  /** What it is open at, its node's position among it, or null while it is closed. */
  target: T | null;
  /** The node it opened at (or the part of it the popup names), to position a popover against. */
  anchor: VirtualAnchor | null;
  /** Close it. The text gets its focus back unless `focus` is false (a click went elsewhere). */
  close: (options?: CloseOptions) => void;
  /**
   * Spread on the popup's element to close it when focus leaves both it and the text (Tab out, a
   * click on another control), but not when the window itself loses focus. A popup that closes
   * some other way (its own outside press) needn't.
   */
  popupProps: { ref: (element: HTMLElement | null) => void; onBlur: (event: FocusEvent<HTMLElement>) => void };
  /** Spread on any popup it opens in a portal of its own (a select's list), so focus moving into it isn't leaving. */
  partProps: { "data-popup-part": ""; onBlur: (event: FocusEvent<HTMLElement>) => void };
}

/**
 * A popup a feature opens at a node, from the plugin state that holds it: `usePopup(codeBlock.languageMenu)`,
 * `usePopup(dateMentions.picker)`, `usePopup(math.editor)`, `usePopup(mediaBlock.picker("image"))`.
 * It has no content of its own: draw one while `open`, against `anchor`, from `target` and the
 * feature's commands, which take `target.pos`. Throws when the feature's extension is missing.
 */
export function usePopup<T extends { readonly pos: number }>(popup: Popup<T>): UsePopup<T> {
  const view = useEditorView();
  const has = useEditorState(useCallback((state: EditorState) => popup.requires?.has(state) ?? true, [popup]));
  if (!has) throw editorError("react/popup-missing-extension", `usePopup needs ${popup.requires?.extension} in the editor's extension.`);
  const target = useEditorState(popup.open);
  const pos = target?.pos ?? null;
  const element = useRef<HTMLElement | null>(null);

  const close = useCallback(
    ({ focus = true }: CloseOptions = {}) => {
      if (!view || view.isDestroyed || !popup.close(view.state, view.dispatch)) return;
      if (focus) view.focus();
    },
    [view, popup],
  );

  // Focus is somewhere new: close unless it is in the text or the popup. Read once the move is
  // over, as `relatedTarget` is null for a move into a portal in some browsers; and kept when the
  // window lost focus (another app, another tab), which leaves the document's `hasFocus()` false.
  const focusMoved = useCallback(() => {
    setTimeout(() => {
      if (!view || view.isDestroyed || !element.current) return;
      const { ownerDocument } = view.dom;
      if (!ownerDocument.hasFocus()) return;
      const at = ownerDocument.activeElement;
      if (at && (view.dom.contains(at) || element.current.contains(at) || at.closest("[data-popup-part]"))) return;
      close({ focus: false });
    });
  }, [view, close]);
  useEditorEventListener("focusout", () => void (pos !== null && focusMoved()));

  const selector = popup.anchor;
  const anchor = useMemo(() => {
    if (!view || pos === null) return null;
    return elementAnchor(() => {
      const dom = view.isDestroyed ? null : view.nodeDOM(pos);
      if (!isDOMElement(dom)) return null;
      return (selector && dom.querySelector(selector)) || dom;
    }, view.dom);
  }, [view, pos, selector]);

  const ref = useCallback((el: HTMLElement | null) => {
    element.current = el;
  }, []);
  const popupProps = useMemo(() => ({ ref, onBlur: focusMoved }), [ref, focusMoved]);
  const partProps = useMemo(() => ({ "data-popup-part": "" as const, onBlur: focusMoved }), [focusMoved]);
  return { open: target !== null, target, anchor, close, popupProps, partProps };
}
