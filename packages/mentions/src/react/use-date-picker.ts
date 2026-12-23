import { toISODate } from "@editor-components/mentions/dates/format";
import type { Facet } from "@editor-components/core";
import { dateMentions, type DateChange, type DatePicker, type DateValue } from "@editor-components/mentions/dates";
import { hasDatePicker } from "#internal";
import { type CloseOptions, elementAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { type FocusEvent, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { editorError, isDOMElement } from "@editor-components/core";

/** The date mention whose picker is open, and what can be done to it; what a date picker is built from. */
export interface UseDatePicker {
  /** A date mention's picker is open. */
  open: boolean;
  /** What it holds (its `date`, `end`, `timeZone` and `format`), or null while none is open. */
  value: Facet.Filled<DateValue> | null;
  /** The locale to write days in, from `dateMentions({ locale })`; undefined for the runtime's. */
  locale: Intl.LocalesArgument;
  /** Point it at another date (`dateMentions.setDate`) and close the picker, focus back in the text. */
  setDate: (date: string | DateValue) => void;
  /** Change it and keep the picker open (`dateMentions.setDate` with a `DateChange`): days, a time, an end, times, a format, a time zone. */
  change: (change: DateChange) => void;
  /** Close it. The text gets focus back unless `focus` is false (a click went elsewhere). */
  close: (options?: CloseOptions) => void;
  /** The open mention, to position a popover against. */
  anchor: VirtualAnchor | null;
  /** Spread on the popover's popup: its ref and `data-slot`, and focus leaving it for anywhere but the text or a part closes the picker. */
  popupProps: {
    ref: (element: HTMLElement | null) => void;
    "data-slot": "date-picker";
    onBlur: (event: FocusEvent<HTMLElement>) => void;
  };
  /** Spread on every popup the picker opens in a portal of its own (a select's list), so moving focus into it doesn't count as leaving. */
  partProps: {
    "data-date-picker-part": "";
    onBlur: (event: FocusEvent<HTMLElement>) => void;
  };
}

const samePicker = (a: DatePicker | null, b: DatePicker | null) =>
  a === b || (!!a && !!b && a.pos === b.pos && a.date === b.date && a.end === b.end && a.timeZone === b.timeZone && a.format === b.format);

/**
 * The date picker of the nearest `<Editor.Root>`, opened by a click on a date mention, Enter on a
 * selected one, Alt+↓ beside one, or `/date`. It closes when focus leaves both the text and the
 * popup (Tab out, a click on another control), but not when the window itself loses focus. Throws
 * without `dateMentions()`.
 */
export function useDatePicker(): UseDatePicker {
  const view = useEditorView();
  const has = useEditorState(hasDatePicker);
  if (!has) throw editorError("mentions/missing-extension", "useDatePicker needs dateMentions() in the editor's extension.");
  const picker = useEditorState(dateMentions.pickerOf, samePicker);
  const locale = useEditorState(dateMentions.localeOf);
  const pos = picker?.pos ?? null;
  const popup = useRef<HTMLElement | null>(null);

  const close = useCallback(
    ({ focus = true }: CloseOptions = {}) => {
      if (!view || !dateMentions.closePicker(view.state, view.dispatch)) return;
      if (focus) view.focus();
    },
    [view],
  );
  const setDate = useCallback(
    (date: string | DateValue) => {
      if (!view || pos === null) return;
      dateMentions.setDate(date, pos)(view.state, view.dispatch);
      close();
    },
    [view, pos, close],
  );
  const change = useCallback(
    (change: DateChange) => {
      if (view && pos !== null) dateMentions.setDate(change, pos)(view.state, view.dispatch);
    },
    [view, pos],
  );

  // Focus is somewhere new: close unless it is in the text or the popup. Read once the move is
  // over, as `relatedTarget` is null for a move into a portal in some browsers; and kept when the
  // window lost focus (another app, another tab), which leaves the document's `hasFocus()` false.
  const focusMoved = useCallback(() => {
    setTimeout(() => {
      if (!view || view.isDestroyed) return;
      const { ownerDocument } = view.dom;
      if (!ownerDocument.hasFocus()) return;
      const at = ownerDocument.activeElement;
      if (at && (view.dom.contains(at) || popup.current?.contains(at) || at.closest("[data-date-picker-part]"))) return;
      close({ focus: false });
    });
  }, [view, close]);

  const open = pos !== null;
  useEffect(() => {
    if (!open || !view) return;
    view.dom.addEventListener("focusout", focusMoved);
    return () => view.dom.removeEventListener("focusout", focusMoved);
  }, [open, view, focusMoved]);

  const anchor = useMemo(() => {
    if (!view || pos === null) return null;
    return elementAnchor(() => {
      const dom = view.isDestroyed ? null : view.nodeDOM(pos);
      return isDOMElement(dom) ? dom : null;
    }, view.dom);
  }, [view, pos]);
  const ref = useCallback((element: HTMLElement | null) => {
    popup.current = element;
  }, []);
  const popupProps = useMemo<UseDatePicker["popupProps"]>(() => ({ ref, "data-slot": "date-picker", onBlur: focusMoved }), [ref, focusMoved]);
  const partProps = useMemo<UseDatePicker["partProps"]>(() => ({ "data-date-picker-part": "", onBlur: focusMoved }), [focusMoved]);
  const value = useMemo(() => (picker ? { date: picker.date, end: picker.end, timeZone: picker.timeZone, format: picker.format } : null), [picker]);
  return { open, value, locale, setDate, change, close, anchor, popupProps, partProps };
}

/**
 * Today, one store for every component that reads it: one timer to the next local midnight, and one
 * listener for the page showing again after sleeping through one, however many dates are drawn.
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

const changed = () => {
  for (const listener of listeners) listener();
};

function schedule() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  timer = setTimeout(() => {
    changed();
    schedule();
  }, midnight.getTime() - now.getTime());
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    schedule();
    // One clock for every editor on the page, so the page's document: an editor in an iframe shares the top page's day.
    document.addEventListener("visibilitychange", changed);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", changed);
  };
}

/** The same string while the day is the same, so React sees no change until it isn't. */
const today = () => toISODate(new Date());

/**
 * The server, and the page as it hydrates, don't know the reader's day: the server's time zone may
 * be another. Null there, so what they draw matches, and the reader's day comes in the render after.
 */
const unknown = () => null;

/** Today, as ISO 8601, re-rendering the component when the day changes; null while the page is drawn on the server or hydrates. */
export function useToday(): string | null {
  return useSyncExternalStore(subscribe, today, unknown);
}
