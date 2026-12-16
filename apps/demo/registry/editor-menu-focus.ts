"use client";

import type { Menu } from "@base-ui/react/menu";
import { useEditorView } from "@editor-components/react";
import { useMemo, useRef, useState } from "react";

/**
 * A menu filtered as you type in its search field: Base UI's `Menu.FilterProvider` around the root,
 * `Menu.Input` in the popup and the rows in `Menu.List`. Spread `provider` on the provider, `root` on
 * `EditorMenu` or `EditorSubmenu` and `popup` on `EditorMenuContent`; `query` is what was typed. The
 * field keeps focus while the arrows move the highlight, so no row has focus to take the keys' look:
 * the popup's `data-keys` gives it to the highlighted row while the keys, not the pointer, moved it.
 */
export function useMenuFilter() {
  const [query, setQuery] = useState("");
  const [keys, setKeys] = useState(false);
  const [arrowed, setArrowed] = useState(false);
  return {
    query,
    provider: { value: query, onValueChange: setQuery, autoHighlight: true },
    root: {
      onItemHighlighted: (_: HTMLElement | undefined, { reason }: Menu.Root.HighlightEventDetails) => {
        setKeys(reason !== "pointer");
        setArrowed(reason === "keyboard");
      },
    },
    popup: { "data-keys": keys || undefined, "data-arrowed": arrowed || undefined },
  };
}

/** Whether an event came from the keys: a key, or the click a key makes on a button, which has no detail. */
const fromKeys = (event: Event) => event instanceof KeyboardEvent || (event.type === "click" && event instanceof MouseEvent && event.detail === 0);

/**
 * Where focus goes as an editor's menu opens and closes: spread `onOpenChange` on `EditorMenu` and
 * pass `initialFocus` and `finalFocus` to `EditorMenuContent`. A menu the pointer opened by resting
 * on its button leaves focus where it is, in the text or a field, until the pointer moves into it.
 * After a pick, a press of its button, or Escape in a menu the pointer opened, focus goes back to
 * the text, where ProseMirror puts the selection back. Escape in a menu the keys opened goes back to
 * its button, as in WAI-ARIA's menu button pattern, unless `escapeTo` is `"text"`. A press outside
 * that focused something else leaves focus there.
 */
export function useMenuFocus({ escapeTo = "button" }: { escapeTo?: "button" | "text" | undefined } = {}) {
  const view = useEditorView();
  const last = useRef({ byKeys: false, byHover: false, closed: "" });
  return useMemo(
    () => ({
      onOpenChange(open: boolean, { reason, event }: Menu.Root.ChangeEventDetails) {
        if (open) last.current = { byKeys: fromKeys(event), byHover: reason === "trigger-hover", closed: "" };
        else last.current.closed = reason;
      },
      initialFocus: () => !last.current.byHover,
      finalFocus(): HTMLElement | boolean {
        const { byKeys, byHover, closed } = last.current;
        // A menu opened from code (a shortcut in the text) starts afresh.
        last.current = { byKeys: false, byHover: false, closed: "" };
        if (!view || view.isDestroyed) return true;
        const active = view.dom.ownerDocument.activeElement;
        if (byHover && !active?.closest("[role=menu]")) return false;
        // Back to the button, or on past it with Tab.
        if ((closed === "escape-key" && byKeys && escapeTo === "button") || closed === "focus-out") return true;
        const doc = view.dom.ownerDocument;
        if (closed === "outside-press" && doc.activeElement !== doc.body) return false;
        return view.dom;
      },
    }),
    [view, escapeTo],
  );
}
