import { isDOMElement, isDOMNode } from "@editor-components/core";
import { type FocusEvent, type KeyboardEvent, useMemo, useRef } from "react";

/** Which way a toolbar's items run: a row, or a column (a menu-like popover). */
export type ToolbarOrientation = "horizontal" | "vertical";

/** Options for `useToolbar`. */
export interface UseToolbarOptions {
  /** Which way its items run, and so which arrows move between them. Default `"horizontal"`. */
  orientation?: ToolbarOrientation | undefined;
  /** Whether the arrows go round from the last item to the first. Default true. */
  loop?: boolean | undefined;
}

/** What `useToolbar` returns. */
export interface UseToolbar {
  orientation: ToolbarOrientation;
  /** Spread on the toolbar's element. Give it an `aria-label` too. */
  rootProps: {
    role: "toolbar";
    "aria-orientation": ToolbarOrientation;
    "data-orientation": ToolbarOrientation;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
    onFocus: (event: FocusEvent<HTMLElement>) => void;
  };
}

/** Whether a key or focus here belongs to a field (a link's URL, an editor) rather than to the toolbar. */
const inField = (target: EventTarget | null) =>
  isDOMElement(target) &&
  (("isContentEditable" in target && target.isContentEditable) || target.matches("input, textarea, select, [role=combobox], [role=textbox]"));

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

/** The toolbar's items in order: what can take focus in it and not in a toolbar inside it, disabled ones too, as they stay focusable. */
const itemsOf = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.closest("[role=toolbar]") === root && !el.matches(":disabled") && !el.closest("[hidden], [inert]"),
  );

const itemOf = (root: HTMLElement, target: EventTarget | null) => (isDOMElement(target) ? itemsOf(root).find((item) => item.contains(target)) : undefined);

const isRTL = (root: HTMLElement) =>
  root.closest("[dir]")?.getAttribute("dir") === "rtl" || root.ownerDocument.defaultView?.getComputedStyle(root).direction === "rtl";

/**
 * A toolbar's keys, as WAI-ARIA's toolbar pattern has them and prosemirror-menu's
 * `keyboardMoveFocus` moves by: the arrows along its orientation move between its items (the other
 * way in right-to-left text), Home and End go to the ends, and Tab leaves it, so it is one stop in
 * the page; coming back returns to the item last focused. Its items are what can take focus in it,
 * in order, so a button needs no props of its own. It answers only to its own items: keys typed in a
 * field inside it stay with the field, and a popup an item opens in a portal, whose events React
 * still bubbles through it, keeps its own.
 *
 * ```tsx
 * const { rootProps } = useToolbar({ orientation: "vertical" });
 * <div {...rootProps} aria-label="Formatting">…</div>
 * ```
 */
export function useToolbar({ orientation = "horizontal", loop = true }: UseToolbarOptions = {}): UseToolbar {
  const last = useRef<HTMLElement | null>(null);
  // Tab out goes by way of an end item, which isn't the one to come back to.
  const leaving = useRef(false);
  return useMemo(() => {
    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || inField(event.target)) return;
      const root = event.currentTarget;
      const items = itemsOf(root);
      const at = items.findIndex((item) => isDOMNode(event.target) && item.contains(event.target));
      if (at < 0) return;
      if (event.key === "Tab") {
        // Focus the end it leaves by, and the browser's own Tab goes on from there, out of the toolbar.
        leaving.current = true;
        (event.shiftKey ? items[0] : items[items.length - 1])?.focus();
        leaving.current = false;
        return;
      }
      const back = orientation === "vertical" ? "ArrowUp" : isRTL(root) ? "ArrowRight" : "ArrowLeft";
      const forward = orientation === "vertical" ? "ArrowDown" : isRTL(root) ? "ArrowLeft" : "ArrowRight";
      const step = (delta: number) => {
        const next = at + delta;
        return loop ? (next + items.length) % items.length : Math.min(Math.max(next, 0), items.length - 1);
      };
      const to = event.key === forward ? step(1) : event.key === back ? step(-1) : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
      if (to === null) return;
      event.preventDefault();
      items[to]?.focus();
    };
    const onFocus = (event: FocusEvent<HTMLElement>) => {
      const root = event.currentTarget;
      const item = itemOf(root, event.target);
      if (leaving.current || !item || inField(event.target)) return;
      const from = event.relatedTarget;
      const entering = !(isDOMElement(from) && root.contains(from));
      if (entering && last.current && last.current !== item && last.current.isConnected && root.contains(last.current)) {
        last.current.focus();
        return;
      }
      last.current = item;
    };
    return { orientation, rootProps: { role: "toolbar", "aria-orientation": orientation, "data-orientation": orientation, onKeyDown, onFocus } };
  }, [orientation, loop]);
}
